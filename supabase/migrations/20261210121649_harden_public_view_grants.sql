REVOKE ALL PRIVILEGES ON TABLE public.owner_bookings_view FROM anon;
GRANT SELECT ON TABLE public.owner_bookings_view TO authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.owner_bookings_view FROM authenticated;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.parking_spaces_public FROM anon, authenticated;
GRANT SELECT ON TABLE public.parking_spaces_public TO anon, authenticated;
