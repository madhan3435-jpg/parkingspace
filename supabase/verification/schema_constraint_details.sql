-- Focused diagnostics for the remaining schema fingerprint differences.
SELECT 'constraint' AS kind, c.relname AS object_name, con.conname AS detail,
       pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class c ON c.oid=con.conrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public'
  AND con.conname IN (
    'event_parking_vehicle_types_check',
    'event_parking_submissions_vehicle_types_check'
  )
UNION ALL
SELECT 'column_default', 'parking_spaces', 'status',
       pg_get_expr(ad.adbin, ad.adrelid)
FROM pg_attrdef ad
JOIN pg_class c ON c.oid=ad.adrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=ad.adnum
WHERE n.nspname='public' AND c.relname='parking_spaces' AND a.attname='status'
UNION ALL
SELECT 'extension', e.extname, n.nspname, e.extversion
FROM pg_extension e
JOIN pg_namespace n ON n.oid=e.extnamespace
WHERE e.extname='supabase_vault'
ORDER BY 1,2,3;
