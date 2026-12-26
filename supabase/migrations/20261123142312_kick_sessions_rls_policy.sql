create policy "Only internal database functions can manage kick records"
  on private.kicked_sessions
  for all
  to postgres
  using (true)
  with check (true);
