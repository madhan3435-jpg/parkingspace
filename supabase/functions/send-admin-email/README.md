# Zoho admin email alerts

This feature emails `support@theparkingspace.in` when:
- A new account is created in Supabase Auth.
- A new support ticket is inserted.

It does not change the existing signup, ticket, or in-app notification behaviour. Email failures are intentionally non-blocking.

## Required Supabase Edge Function secrets

Configure these under **Project Settings → Edge Functions → Secrets** before deploying the function:

- `ZOHO_APP_PASSWORD`: the Zoho app-specific password (already created separately).
- `ZOHO_SMTP_HOST`: copy the exact outgoing SMTP server shown in Zoho Mail → Settings → Mail Accounts → primary account → SMTP. Zoho says server details vary by account type and data centre; do not guess this value.
- `ZOHO_SMTP_PORT`: `465` (SSL).
- `ZOHO_SMTP_USER`: `support@theparkingspace.in`.
- `TPS_EMAIL_WEBHOOK_SECRET`: a long random secret (at least 32 characters). Use the exact same value in Supabase Vault as described below.

The function uses SMTP over SSL on port 465. Supabase documents outbound restrictions on ports 25 and 587, so this implementation intentionally uses 465.

## Add the shared webhook secret to Vault

Generate a long random secret in a password manager. Do not commit it or share it in chat. Add it to Edge Function secrets as `TPS_EMAIL_WEBHOOK_SECRET`, then run this once in the Supabase SQL Editor, replacing the placeholder with the same secret:

```sql
select vault.create_secret(
  'PASTE_THE_SAME_RANDOM_SECRET_HERE',
  'tps_email_webhook_secret',
  'Internal authentication for TPS admin email trigger'
);
```

Do not include the secret in source control or screenshots.

## Deployment order

1. Add the required Edge Function secrets.
2. Deploy `send-admin-email`.
3. Apply migration `20261201090000_zoho_admin_email_alerts.sql`.
4. Confirm the exact SMTP host from Zoho account settings before testing.
5. Test with a new test account and a support ticket, then check the support inbox and Supabase function logs.

The Edge Function is deployed with JWT verification disabled because the database triggers call it. It independently checks the shared secret header on every request.
