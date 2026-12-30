-- Keep recovery records hidden and protected from ordinary profile deletion.
alter policy "Users can delete people they created" on public.people using (auth.uid()=created_by_user_id and merged_into_person_id is null);
revoke all on function family_calendar_private.guard_archived_person() from public,anon,authenticated,service_role;
