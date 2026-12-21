-- Founder-only user engagement and sign-in reporting.
CREATE INDEX IF NOT EXISTS idx_page_visits_user_created_at
  ON public.page_visits (user_id, created_at DESC) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_activity_log_user_action_created_at
  ON public.user_activity_log (user_id, action, created_at DESC);

CREATE OR REPLACE FUNCTION public.record_my_login()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.user_activity_log(user_id, action, resource_type, metadata)
  VALUES (auth.uid(), 'user_login', 'auth', jsonb_build_object('source', 'password_sign_in'));
END;
$$;
REVOKE ALL ON FUNCTION public.record_my_login() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_my_login() TO authenticated;

CREATE OR REPLACE FUNCTION public.founder_get_user_engagement()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE _now timestamptz := now(); _result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can view user engagement' USING ERRCODE = '42501';
  END IF;
  WITH users AS (
    SELECT p.user_id,
      COALESCE(NULLIF(p.full_name, ''), NULLIF(u.raw_user_meta_data->>'full_name', ''), 'User') AS full_name,
      u.email, p.city, p.state, p.created_at AS registered_at, u.last_sign_in_at,
      GREATEST(
        COALESCE((SELECT max(v.created_at) FROM public.page_visits v WHERE v.user_id=p.user_id), '-infinity'::timestamptz),
        COALESCE((SELECT max(a.created_at) FROM public.user_activity_log a WHERE a.user_id=p.user_id), '-infinity'::timestamptz)
      ) AS last_active_at,
      (SELECT count(*) FROM public.user_activity_log a WHERE a.user_id=p.user_id AND a.action='user_login')::bigint AS login_count,
      EXISTS (SELECT 1 FROM public.page_visits v WHERE v.user_id=p.user_id AND v.created_at >= date_trunc('day',_now)) AS active_today,
      EXISTS (SELECT 1 FROM public.page_visits v WHERE v.user_id=p.user_id AND v.created_at >= _now-interval '7 days') AS active_7d,
      EXISTS (SELECT 1 FROM public.page_visits v WHERE v.user_id=p.user_id AND v.created_at >= _now-interval '30 days') AS active_30d
    FROM public.profiles p JOIN auth.users u ON u.id=p.user_id WHERE p.closed_at IS NULL
  )
  SELECT jsonb_build_object(
    'registered',count(*),
    'signed_in',count(*) FILTER (WHERE last_sign_in_at IS NOT NULL),
    'never_signed_in',count(*) FILTER (WHERE last_sign_in_at IS NULL),
    'active_today',count(*) FILTER (WHERE active_today),
    'active_7d',count(*) FILTER (WHERE active_7d),
    'active_30d',count(*) FILTER (WHERE active_30d),
    'login_events_total',COALESCE(sum(login_count),0),
    'users',COALESCE(jsonb_agg(jsonb_build_object(
      'user_id',user_id,'full_name',full_name,'email',email,'city',city,'state',state,
      'registered_at',registered_at,'last_sign_in_at',last_sign_in_at,
      'last_active_at',NULLIF(last_active_at,'-infinity'::timestamptz),
      'login_count',login_count,'active_today',active_today,'active_7d',active_7d,'active_30d',active_30d
    ) ORDER BY COALESCE(last_active_at,registered_at) DESC),'[]'::jsonb)
  ) INTO _result FROM users;
  RETURN _result;
END;
$$;
REVOKE ALL ON FUNCTION public.founder_get_user_engagement() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_get_user_engagement() TO authenticated;
