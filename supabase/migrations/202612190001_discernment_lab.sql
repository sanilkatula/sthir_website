-- Managed Supabase Auth replaces the reference Worker account/password tables.
create table if not exists public.lab_sessions (
  session_id uuid primary key,
  account_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists lab_sessions_account_idx on public.lab_sessions(account_id);
create table if not exists public.lab_assessment_progress (
  participant_id uuid primary key references auth.users(id) on delete cascade,
  journey jsonb not null default '{}'::jsonb,
  attempts jsonb not null default '[]'::jsonb check (jsonb_typeof(attempts)='array'),
  revision integer not null default 0 check (revision>=0),
  updated_at timestamptz not null default now()
);
create table if not exists public.lab_auth_limits (
  bucket text primary key check(length(bucket)<=100),
  expires_at timestamptz not null,
  attempts integer not null default 0
);
create index if not exists lab_auth_limits_expiry_idx on public.lab_auth_limits(expires_at);
alter table public.lab_sessions enable row level security;
alter table public.lab_assessment_progress enable row level security;
alter table public.lab_auth_limits enable row level security;
revoke all on public.lab_sessions, public.lab_auth_limits, public.lab_assessment_progress from anon, authenticated;
grant all on public.lab_sessions, public.lab_auth_limits, public.lab_assessment_progress to service_role;
grant select on public.lab_assessment_progress to authenticated;

create or replace function public.lab_session_active(p_account uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select p_account=auth.uid() and exists(
   select 1 from public.lab_sessions where account_id=p_account
   and session_id=(auth.jwt()->>'session_id')::uuid and revoked_at is null and expires_at>now()
 );
$$;
revoke all on function public.lab_session_active(uuid) from public,anon;
grant execute on function public.lab_session_active(uuid) to authenticated;
drop policy if exists "Students read own active assessment" on public.lab_assessment_progress;
create policy "Students read own active assessment" on public.lab_assessment_progress
for select to authenticated using(participant_id=auth.uid() and public.lab_session_active(participant_id));

create or replace function public.lab_take_auth_attempt(p_email_bucket text,p_network_bucket text) returns boolean
language plpgsql security definer set search_path='' as $$
declare item record; used integer; allowed boolean:=true;
begin
 delete from public.lab_auth_limits where expires_at<=now();
 for item in select p_email_bucket as bucket,12 as max_count union all select p_network_bucket,50 loop
  insert into public.lab_auth_limits(bucket,expires_at,attempts) values(item.bucket,now()+interval '15 minutes',1)
  on conflict(bucket) do update set attempts=public.lab_auth_limits.attempts+1 returning attempts into used;
  if used>item.max_count then allowed:=false; end if;
 end loop;
 return allowed;
end;
$$;
revoke all on function public.lab_take_auth_attempt(text,text) from public,anon,authenticated;
grant execute on function public.lab_take_auth_attempt(text,text) to service_role;

create or replace function public.lab_save_progress(p_account uuid,p_session uuid,p_revision integer,p_pre jsonb,p_retake boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare current_row public.lab_assessment_progress%rowtype; previous jsonb; history jsonb; i integer;
begin
 if not exists(select 1 from public.lab_sessions where session_id=p_session and account_id=p_account and revoked_at is null and expires_at>now()) then
  raise sqlstate 'PT401' using message='Please sign in again.';
 end if;
 if p_revision is null or p_revision<0 or jsonb_typeof(p_pre) is distinct from 'object' then raise sqlstate 'PT400' using message='Invalid assessment request.';end if;
 select * into current_row from public.lab_assessment_progress where participant_id=p_account for update;
 if found then
  previous:=current_row.journey->'pre';history:=current_row.attempts;
  if previous=p_pre then return to_jsonb(current_row);end if;
  if current_row.revision<>p_revision then raise sqlstate 'PT409' using message='Newer progress was saved elsewhere. Confirm a reload to continue.';end if;
  if p_retake then
   if previous->>'completed' is null or p_pre->>'completed' is not null or p_pre->>'stage'<>'1'
      or p_pre->>'attemptId'=previous->>'attemptId' or p_pre->>'caseId' not in ('builder','creative','research','founder','helper','exploring')
      or p_pre->'first'<>'{}'::jsonb or p_pre->'framing'<>'{}'::jsonb or p_pre->'update'<>'{}'::jsonb
      or p_pre->'opened'<>'[]'::jsonb or (p_pre->'plan')-'personal'<>'{}'::jsonb or coalesce(p_pre->>'personal','')<>'' then
    raise sqlstate 'PT400' using message='A retake must start with a fresh, empty assessment.';
   end if;
   if exists(select 1 from jsonb_array_elements(history) attempt where attempt->>'attemptId'=p_pre->>'attemptId') then
    raise sqlstate 'PT400' using message='Use a new attempt ID.';
   end if;
   history:=history||jsonb_build_array(previous);
  else
   if previous->>'completed' is not null then raise sqlstate 'PT403' using message='Completed attempts cannot be changed. Start a retake instead.';end if;
   if p_pre->>'attemptId' is distinct from previous->>'attemptId' or p_pre->>'caseId' is distinct from coalesce(previous->>'caseId','student')
       or p_pre->>'revision' is distinct from coalesce(previous->>'revision','student-v1') then
    raise sqlstate 'PT403' using message='The active attempt cannot be replaced.';
   end if;
   if jsonb_array_length(coalesce(previous->'opened','[]'::jsonb))>0 then
    for i in 0..jsonb_array_length(previous->'opened')-1 loop
     if previous->'opened'->i is distinct from p_pre->'opened'->i then raise sqlstate 'PT400' using message='Opened evidence cannot be removed or reordered.';end if;
    end loop;
   end if;
  end if;
  update public.lab_assessment_progress set journey=jsonb_build_object('pre',p_pre),attempts=history,revision=revision+1,updated_at=clock_timestamp()
   where participant_id=p_account returning * into current_row;
 else
  if p_revision<>0 then raise sqlstate 'PT409' using message='Reload your saved progress.';end if;
  if p_retake then raise sqlstate 'PT400' using message='Complete an assessment before retaking it.';end if;
  insert into public.lab_assessment_progress(participant_id,journey,revision) values(p_account,jsonb_build_object('pre',p_pre),1)
   on conflict(participant_id) do nothing returning * into current_row;
  if not found then
   select * into current_row from public.lab_assessment_progress where participant_id=p_account;
   if current_row.journey->'pre' is distinct from p_pre then raise sqlstate 'PT409' using message='Newer progress was saved elsewhere.';end if;
  end if;
 end if;
 return to_jsonb(current_row);
end;
$$;
revoke all on function public.lab_save_progress(uuid,uuid,integer,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.lab_save_progress(uuid,uuid,integer,jsonb,boolean) to service_role;
