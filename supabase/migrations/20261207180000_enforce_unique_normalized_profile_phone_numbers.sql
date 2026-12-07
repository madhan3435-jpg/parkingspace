-- Prevent one mobile number from being attached to multiple TPS accounts.
-- Treat 10-digit Indian numbers and their +91 form as the same number.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_phone_normalized_unique
ON public.profiles ((
  CASE
    WHEN length(regexp_replace(phone, '[^0-9]', '', 'g')) = 12
      AND left(regexp_replace(phone, '[^0-9]', '', 'g'), 2) = '91'
    THEN right(regexp_replace(phone, '[^0-9]', '', 'g'), 10)
    ELSE regexp_replace(phone, '[^0-9]', '', 'g')
  END
))
WHERE phone IS NOT NULL
  AND length(regexp_replace(phone, '[^0-9]', '', 'g')) BETWEEN 10 AND 13;
