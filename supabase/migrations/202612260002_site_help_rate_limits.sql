-- Store only a short-lived hashed network bucket, never chat messages.
create table if not exists public.site_help_limits (
  bucket text primary key check(length(bucket)=64),
  expires_at timestamptz not null,
  attempts integer not null default 0
);
alter table public.site_help_limits enable row level security;
revoke all on public.site_help_limits from public, anon, authenticated;
grant all on public.site_help_limits to service_role;
create index if not exists site_help_limits_expiry_idx on public.site_help_limits(expires_at);
create or replace function public.site_help_take_attempt(p_bucket text) returns boolean
language plpgsql security definer set search_path='' as $$
declare used integer;
begin
 delete from public.site_help_limits where expires_at<=now();
 insert into public.site_help_limits(bucket,expires_at,attempts) values(p_bucket,now()+interval '15 minutes',1)
 on conflict(bucket) do update set attempts=public.site_help_limits.attempts+1 returning attempts into used;
 return used<=20;
end;
$$;
revoke all on function public.site_help_take_attempt(text) from public, anon, authenticated;
grant execute on function public.site_help_take_attempt(text) to service_role;
