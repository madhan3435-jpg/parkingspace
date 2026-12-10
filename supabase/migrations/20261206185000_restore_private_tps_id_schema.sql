-- Restore the private TPS ID allocation subsystem that exists in production
-- but was missing from the repository migration history.

CREATE SCHEMA IF NOT EXISTS private AUTHORIZATION postgres;
ALTER SCHEMA private OWNER TO postgres;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS private.tps_id_counters (
  registration_month text PRIMARY KEY CHECK (registration_month ~ '^[0-9]{4}$'),
  last_sequence bigint NOT NULL DEFAULT 0 CHECK (last_sequence >= 0)
);
CREATE TABLE IF NOT EXISTS private.tps_user_code_counters (
  month_key text PRIMARY KEY CHECK (month_key ~ '^[0-9]{4}$'),
  last_number integer NOT NULL CHECK (last_number >= 0)
);
CREATE TABLE IF NOT EXISTS private.tps_user_ids (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tps_id text NOT NULL UNIQUE CHECK (tps_id ~ '^[0-9]{4}[A-Z]+[0-9]{2}$'),
  registration_month text NOT NULL,
  sequence_number bigint NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON TABLE private.tps_id_counters TO service_role;
GRANT ALL ON TABLE private.tps_user_ids TO service_role;

CREATE OR REPLACE FUNCTION private.tps_alpha_label(p_index bigint)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  n bigint := p_index;
  result text := '';
BEGIN
  IF n < 1 THEN
    RAISE EXCEPTION 'TPS alphabet index must be positive';
  END IF;
  WHILE n > 0 LOOP
    n := n - 1;
    result := chr(65 + (n % 26)::integer) || result;
    n := n / 26;
  END LOOP;
  RETURN result;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.tps_alpha_label(bigint) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.assign_tps_id(
  p_user_id uuid,
  p_created_at timestamptz
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  month_key text;
  next_seq bigint;
  generated_id text;
BEGIN
  month_key := to_char(p_created_at AT TIME ZONE 'Asia/Kolkata', 'YYMM');

  IF EXISTS (SELECT 1 FROM private.tps_user_ids WHERE user_id = p_user_id) THEN
    SELECT tps_id INTO generated_id
    FROM private.tps_user_ids
    WHERE user_id = p_user_id;
    RETURN generated_id;
  END IF;

  INSERT INTO private.tps_id_counters(registration_month, last_sequence)
  VALUES (month_key, 1)
  ON CONFLICT (registration_month)
  DO UPDATE SET last_sequence = private.tps_id_counters.last_sequence + 1
  RETURNING last_sequence INTO next_seq;

  generated_id := month_key
    || private.tps_alpha_label(((next_seq - 1) / 99) + 1)
    || lpad((((next_seq - 1) % 99) + 1)::text, 2, '0');

  INSERT INTO private.tps_user_ids(user_id, tps_id, registration_month, sequence_number)
  VALUES (p_user_id, generated_id, month_key, next_seq);

  RETURN generated_id;
END;
$$;

CREATE OR REPLACE FUNCTION private.handle_new_auth_user_tps_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assign_tps_id(NEW.id, NEW.created_at);
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.assign_tps_id(uuid, timestamptz) FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION private.handle_new_auth_user_tps_id() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS on_auth_user_created_assign_tps_id ON auth.users;
CREATE TRIGGER on_auth_user_created_assign_tps_id
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION private.handle_new_auth_user_tps_id();

CREATE OR REPLACE FUNCTION public.tps_user_code_for_number(_month_key text, _n integer)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  _series integer;
  _suffix integer;
  _letters text := '';
  _value integer;
BEGIN
  IF _n < 1 THEN
    RAISE EXCEPTION 'User code sequence must be positive';
  END IF;
  _series := (_n - 1) / 99;
  _suffix := ((_n - 1) % 99) + 1;
  _value := _series + 1;
  WHILE _value > 0 LOOP
    _value := _value - 1;
    _letters := chr(65 + (_value % 26)) || _letters;
    _value := _value / 26;
  END LOOP;
  RETURN _month_key || _letters || lpad(_suffix::text, 2, '0');
END;
$$;
