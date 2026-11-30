-- Clients could only see profiles from their own company, and staff have no
-- company, so a support engineer's name showed up blank to clients on replies,
-- the assignee and the timeline. Like the Laravel app, clients may see who
-- from the support team is working on their ticket.
--
-- RLS works per row, not per column, so this shows staff emails too. That is
-- fine for a support desk; to hide them, expose names through a view instead.

create policy "Everyone sees staff profiles"
  on public.profiles for select to authenticated
  using (role in ('admin', 'internal'));
