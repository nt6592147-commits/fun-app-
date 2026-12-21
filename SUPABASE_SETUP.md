# Hushdrop — Supabase Setup & Deployment Guide

Hushdrop uses **Supabase** (PostgreSQL, Auth, Storage, Realtime, and Edge Functions) as its sole backend. No Firebase services are used.

## 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **Project Settings → API** and copy:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public key** → `VITE_SUPABASE_ANON_KEY`
   - **service_role secret key** → `SUPABASE_SERVICE_ROLE_KEY` (server-only — **never** expose with `VITE_` or in browser code!)

## 2. Configure Local Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
APP_URL=http://localhost:3000
```

## 3. Apply the PostgreSQL Schema, RLS, Storage & Realtime

Option A — **Supabase SQL Editor**:
1. Open **SQL Editor** in your Supabase Dashboard.
2. Paste and run `supabase/migrations/0001_initial_schema.sql`.
3. Paste and run `supabase/migrations/0002_auth_mapping_rpcs.sql` (adds `service_role`-only RPC functions so `private.auth_mappings` never needs to be exposed via PostgREST).
4. If your database was created from an earlier copy of `0001_initial_schema.sql`, also paste and run `supabase/migrations/0003_lock_down_profiles_rls.sql` to remove the old `profiles_select_public_active` policy safely without dropping data.
5. Paste and run `supabase/migrations/0004_admin_audit_logs.sql` to enable append-only audit logging for sensitive administrative actions.
6. Paste and run `supabase/migrations/0005_grant_table_privileges.sql` to ensure explicit least-privilege table grants for `service_role`, `authenticated`, and public read views (`42501` fix on newer Supabase projects).
7. Paste and run `supabase/migrations/0006_push_notifications.sql` to enable Web Push device subscriptions (`public.push_subscriptions`) and per-event preferences (`public.notification_preferences`).

Option B — **Supabase CLI**:
```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

This creates:
- Tables: `public.profiles`, `public.messages`, `public.shared_responses`, `public.notifications`, `public.reports`, `public.blocked_users`, `public.reactions`, `public.push_subscriptions`, `public.notification_preferences`
- Private isolated schema: `private.auth_mappings` (stores username ↔ internal auth mapping, recovery code hash, and optional backup email — never exposed via PostgREST; accessed only through `service_role`-restricted RPC functions), `private.rate_limits`
- Safe view: `public.public_profiles`
- Row Level Security policies on every table
- Triggers for `updated_at`, role protection, and automatic notifications when messages arrive or change status
- Storage buckets & owner-scoped policies: `avatars` (2 MB max) and `response-cards` (5 MB max)
- Realtime publication for `public.messages` and `public.notifications`

## 4. Deploy Supabase Edge Functions

Deploy all four Edge Functions with the Supabase CLI:

```bash
supabase functions deploy auth-username --no-verify-jwt
supabase functions deploy send-anonymous-message --no-verify-jwt
supabase functions deploy admin-actions
supabase functions deploy send-push --no-verify-jwt
```

### Generate & Configure VAPID Keys for Web Push

1. Generate a VAPID keypair locally:
   ```bash
   npx web-push generate-vapid-keys
   ```
2. Add the **public** key to your frontend (Vercel / `.env`):
   - `VITE_VAPID_PUBLIC_KEY=<your-public-key>`
3. Add the **server** secrets to Supabase Edge Functions (never put `VAPID_PRIVATE_KEY` in Vercel or browser code):
   ```bash
   supabase secrets set \
     VAPID_PUBLIC_KEY=<your-public-key> \
     VAPID_PRIVATE_KEY=<your-private-key> \
     VAPID_SUBJECT=mailto:support@yourdomain.com \
     PUSH_DISPATCH_SECRET=$(openssl rand -hex 32)
   ```
   *(If running Express `server.ts`, also set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` in server environment variables.)*

Verify configured secrets:

```bash
supabase secrets list
```

## 5. Promote Your First Administrator

Admin roles are strictly enforced inside PostgreSQL (`public.profiles.role = 'admin'`) and verified on every admin request. After signing up with your own username in the app, promote it in the **SQL Editor**:

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE username = 'your_username';
```

## 6. Auth Settings Check

In **Authentication → Providers → Email**:
- Ensure **Email** provider is enabled (used internally by the trusted `auth-username` Edge Function so users only ever enter a username and password).
- **Confirm email** can remain disabled because internal accounts are created pre-confirmed by the trusted server-side Edge Function.

## 7. Run Locally

```bash
npm install
npm run dev
```

## 8. Deploy to Vercel

1. Push your repository to GitHub/GitLab and import it into Vercel.
2. Add Environment Variables in **Vercel → Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(if deploying Node/serverless API routes — otherwise the deployed Supabase Edge Functions handle all privileged calls directly)*
3. Build settings:
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. Deploy!
