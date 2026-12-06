-- Keep payment transaction writes on the trusted server-side path only.
DROP POLICY IF EXISTS "Users can insert own transactions" ON public.transactions;
REVOKE INSERT ON TABLE public.transactions FROM anon, authenticated;

-- Pin the helper's search path to prevent object-shadowing attacks.
ALTER FUNCTION public.space_is_listed(public.parking_spaces) SET search_path = '';
