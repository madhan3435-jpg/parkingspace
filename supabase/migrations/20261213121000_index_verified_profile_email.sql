create index if not exists profiles_email_recovery_lookup_idx
  on public.profiles (email)
  where email_verified = true and email is not null;
