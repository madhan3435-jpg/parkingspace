CREATE TABLE IF NOT EXISTS public.signup_rate_limits (
  ip_hash text PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0
);
ALTER TABLE public.signup_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.signup_rate_limits FROM anon, authenticated;
GRANT ALL ON public.signup_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.allow_tps_signup(_ip_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_row public.signup_rate_limits%ROWTYPE;
BEGIN
  INSERT INTO public.signup_rate_limits(ip_hash, window_started_at, attempts)
  VALUES (_ip_hash, now(), 1)
  ON CONFLICT (ip_hash) DO UPDATE
    SET window_started_at = CASE
          WHEN public.signup_rate_limits.window_started_at < now() - interval '1 hour' THEN now()
          ELSE public.signup_rate_limits.window_started_at
        END,
        attempts = CASE
          WHEN public.signup_rate_limits.window_started_at < now() - interval '1 hour' THEN 1
          ELSE public.signup_rate_limits.attempts + 1
        END
  RETURNING * INTO current_row;
  RETURN current_row.attempts <= 5;
END;
$$;
REVOKE ALL ON FUNCTION public.allow_tps_signup(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.allow_tps_signup(text) TO service_role;
