-- Repair Auth accounts that predate/escaped the profile creation trigger.
-- This is idempotent and preserves the original Auth registration timestamp.
WITH missing AS (
  SELECT
    u.id,
    COALESCE(
      NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
      NULLIF(trim(u.raw_user_meta_data->>'name'), ''),
      'Parking user'
    ) AS full_name,
    CASE
      WHEN u.email ILIKE '%@phone.theparkingspace.in' THEN NULL
      ELSE u.email
    END AS email,
    NULLIF(trim(COALESCE(u.raw_user_meta_data->>'phone', u.phone)), '') AS phone,
    u.created_at,
    u.email_confirmed_at,
    u.phone_confirmed_at
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.user_id = u.id
  WHERE p.user_id IS NULL
  ORDER BY u.created_at, u.id
),
inserted_profiles AS (
  INSERT INTO public.profiles (
    user_id, full_name, email, phone, created_at, updated_at,
    email_verified, email_verified_at, phone_verified
  )
  SELECT
    id, full_name, email, phone, created_at, now(),
    email_confirmed_at IS NOT NULL, email_confirmed_at,
    phone_confirmed_at IS NOT NULL
  FROM missing
  ON CONFLICT (user_id) DO NOTHING
  RETURNING user_id
)
INSERT INTO public.user_roles (user_id, role)
SELECT user_id, 'driver'::public.app_role
FROM inserted_profiles
ON CONFLICT (user_id, role) DO NOTHING;
