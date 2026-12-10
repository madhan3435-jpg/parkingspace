-- Deterministic schema fingerprint used to compare a clean migration replay
-- with the live Supabase catalog. Excludes row data and object ownership.
WITH objects AS (
  SELECT 'table_column' AS kind,
         table_schema||'.'||table_name||'.'||column_name AS object_key,
         data_type||'|'||udt_name||'|'||is_nullable||'|'||COALESCE(column_default,'') AS definition
  FROM information_schema.columns
  WHERE table_schema IN ('public','private')
  UNION ALL
  UNION ALL
  SELECT 'column_grant',
         n.nspname||'.'||c.relname||'.'||a.attname||'.'||COALESCE(r.rolname,'PUBLIC'),
         x.privilege_type||'|'||x.is_grantable::text
  FROM pg_attribute a
  JOIN pg_class c ON c.oid=a.attrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace
  CROSS JOIN LATERAL aclexplode(a.attacl) x
  LEFT JOIN pg_roles r ON r.oid=x.grantee
  WHERE a.attnum>0 AND NOT a.attisdropped
    AND n.nspname IN ('public','private')
    AND COALESCE(r.rolname,'PUBLIC') IN ('anon','authenticated','service_role','PUBLIC')
  UNION ALL
  SELECT 'constraint', n.nspname||'.'||c.relname||'.'||con.conname, pg_get_constraintdef(con.oid)
  FROM pg_constraint con
  JOIN pg_class c ON c.oid=con.conrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname IN ('public','private')
  UNION ALL
  SELECT 'index', n.nspname||'.'||tbl.relname||'.'||idx.relname, pg_get_indexdef(i.indexrelid)
  FROM pg_index i
  JOIN pg_class tbl ON tbl.oid=i.indrelid
  JOIN pg_class idx ON idx.oid=i.indexrelid
  JOIN pg_namespace n ON n.oid=tbl.relnamespace
  WHERE n.nspname IN ('public','private')
  UNION ALL
  SELECT 'policy', schemaname||'.'||tablename||'.'||policyname,
         cmd||'|'||roles::text||'|'||COALESCE(qual,'')||'|'||COALESCE(with_check,'')
  FROM pg_policies WHERE schemaname IN ('public','private')
  UNION ALL
  SELECT 'function', n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
         pg_get_functiondef(p.oid)
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname IN ('public','private') AND p.prokind='f'
  UNION ALL
  SELECT 'function_body', n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
         p.prosrc||'|'||l.lanname||'|'||p.prosecdef::text||'|'||p.provolatile::text||'|'||
         p.proisstrict::text||'|'||p.proretset::text||'|'||pg_get_function_result(p.oid)||'|'||
         pg_get_function_arguments(p.oid)
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid=p.pronamespace
  JOIN pg_language l ON l.oid=p.prolang
  WHERE n.nspname IN ('public','private') AND p.prokind='f'
  UNION ALL
  SELECT 'function_config', n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
         COALESCE(array_to_string(p.proconfig, ','), '')
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname IN ('public','private') AND p.prokind='f'
  UNION ALL
  SELECT 'view', n.nspname||'.'||c.relname, pg_get_viewdef(c.oid,true)
  FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname IN ('public','private') AND c.relkind IN ('v','m')
  UNION ALL
  SELECT 'trigger', n.nspname||'.'||c.relname||'.'||t.tgname, pg_get_triggerdef(t.oid,true)
  FROM pg_trigger t
  JOIN pg_class c ON c.oid=t.tgrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname IN ('public','private') AND NOT t.tgisinternal
  UNION ALL
  SELECT 'table_rls', n.nspname||'.'||c.relname,
         c.relrowsecurity::text||'|'||c.relforcerowsecurity::text
  FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname IN ('public','private') AND c.relkind IN ('r','p')
  UNION ALL
  SELECT 'table_grant', table_schema||'.'||table_name||'.'||grantee||'.'||privilege_type,
         is_grantable::text
  FROM information_schema.role_table_grants
  WHERE table_schema IN ('public','private')
    AND grantee IN ('anon','authenticated','service_role')
  UNION ALL
  SELECT 'function_grant', n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||').'||
         grantee.rolname||'.'||privilege_type,
         is_grantable::text
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid=p.pronamespace
  CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f',p.proowner))) acl
  JOIN pg_roles grantee ON grantee.oid=acl.grantee
  WHERE n.nspname IN ('public','private')
    AND p.prokind='f'
    AND grantee.rolname IN ('anon','authenticated','service_role')
    AND acl.privilege_type='EXECUTE'
  UNION ALL
  SELECT 'type', n.nspname||'.'||t.typname,
         t.typtype::text||'|'||COALESCE(string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder),'')
  FROM pg_type t
  JOIN pg_namespace n ON n.oid=t.typnamespace
  LEFT JOIN pg_enum e ON e.enumtypid=t.oid
  WHERE n.nspname IN ('public','private')
  GROUP BY n.nspname,t.typname,t.typtype
  UNION ALL
  SELECT 'extension', e.extname, e.extversion||'|'||n.nspname
  FROM pg_extension e
  JOIN pg_namespace n ON n.oid=e.extnamespace
)
SELECT kind, count(*) AS object_count,
       md5(string_agg(object_key||chr(10)||COALESCE(definition,''), chr(10) ORDER BY object_key)) AS fingerprint
FROM objects
GROUP BY kind
ORDER BY kind;
