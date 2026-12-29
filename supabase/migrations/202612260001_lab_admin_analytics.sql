-- Private projection for the admin-only Lab endpoint. Never grant browser roles
-- access: the function verifies Auth and public.users.is_admin on every request.
create or replace view public.lab_admin_progress with (security_barrier=true) as
select p.participant_id, u.email, p.journey, p.attempts, p.updated_at
from public.lab_assessment_progress p join auth.users u on u.id=p.participant_id;
revoke all on public.lab_admin_progress from public, anon, authenticated;
grant select on public.lab_admin_progress to service_role;
