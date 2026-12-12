# Mughal Steel Fabrication

Production storefront and admin panel for **Mughal Steel Fabrication**.

- **Framework:** Next.js 16 (App Router)
- **Backend:** Supabase only (Postgres + Auth). No .NET API and no other server.
- **Deployment:** Vercel, with the Next.js app as the Vercel project.
- **Persistence:** local-first in the browser, then synced to one Supabase `app_state` JSONB table.

The admin panel can customise the whole public site: branding, logo, favicon, colours,
fonts, homepage hero, contact details, social links, footer, SEO, products, categories,
services, projects, gallery/portfolio, team, testimonials, blog, quotes, orders,
custom-design requests and contact messages. Saves survive a refresh and, once Supabase
is configured, sync across devices.

## Repository layout

```
MughalSteelNextApplication/   <- production app (deploy this)
  supabase/schema.sql         <- run once in Supabase SQL Editor
  src/...                     <- pages, admin, contexts, services
  .env.example                <- required environment variables
MughalSteelFrontEndApplication/ <- old Vite app, kept only as a fallback
MughalSteelBackEndApplicationApi/ <- legacy .NET project, not used in production
```

## Local development

Requirements: Node.js 20+ and npm.

```powershell
cd MughalSteelNextApplication
npm install
Copy-Item .env.example .env.local   # optional: override the built-in public project
npm run dev
```

Open <http://localhost:3000>. The public Supabase project is preconfigured, so the
site works immediately. If Supabase is unreachable, local-first storage keeps the
UI and admin panel usable and syncs when the connection returns.

Useful commands (run from the repository root):

```powershell
npm run dev          # Next.js dev server
npm run build        # production build
npm run start        # production server
npm run build:vite   # old Vite fallback
npm run dev:vite     # old Vite fallback dev server
```

## Environment variables

Copy `MughalSteelNextApplication/.env.example` to `.env.local` for local work and add
the same variables in Vercel under **Project → Settings → Environment Variables**.

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Recommended | Supabase project URL; defaults to the built-in project |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Recommended | Supabase anon/publishable key (safe for the browser); defaults to the built-in project |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Public site URL, used in auth reset links, e.g. `https://your-app.vercel.app` |
| `NEXT_PUBLIC_FORMSPREE_ENDPOINT` | Optional | Contact-form email fallback; local/Supabase storage always works |

The public URL and publishable key are also built into
`src/services/supabaseClient.ts`, so a Vercel build works even before the dashboard
variables are added. Values set in Vercel override the built-in defaults.

Never add a Supabase **service-role** key or an `sb_secret_*` key to Vercel, to any
`NEXT_PUBLIC_*` variable, or to this repository. Those keys bypass RLS and must stay
server-side only.

## Supabase setup

This workspace is already connected to project **`qggycchsazqgllierbzx`**. The schema
has been applied, and the owner account `mughalsteelfabrication51@gmail.com` exists in
Supabase Auth. Use the steps below for a fresh project or a new environment.

1. Create a project at <https://supabase.com>.
2. Open **SQL Editor**, paste the whole of
   `MughalSteelNextApplication/supabase/schema.sql`, and run it.
   The script is idempotent and creates:
   - `public.app_state` — one JSON document per site section,
   - `public.profiles` — customer/admin profiles,
   - an auth trigger that creates profiles and marks the owner account as admin,
   - row-level security policies.
3. Open **Authentication → Users → Add user** and create the admin account:
   - email: `mughalsteelfabrication51@gmail.com`
   - password: `Qasim@123` (the documented owner password; change it later)
   - enable **Auto Confirm User**.
   The schema marks this email, plus `admin*` emails, as `admin`.
4. Open **Authentication → URL Configuration** and set:
   - **Site URL:** your Vercel domain (or `http://localhost:3000` for local work)
   - **Redirect URLs:** `http://localhost:3000/reset-password` and
     `https://YOUR_DOMAIN/reset-password`
5. Open **Project Settings → API** and copy the project URL and anon key into the
   environment variables above.

The storefront can read `app_state` publicly and quote/order/contact forms can write
their submissions. Admin writes currently use the same anon key, so review the RLS
policies in `schema.sql` before opening the site to heavy public traffic.

## Deploy to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket.
2. In Vercel choose **Add New → Project** and import the repository.
3. Set **Root Directory** to `MughalSteelNextApplication`. This is required; the
   repository root is a monorepo and is not itself the Next.js app.
4. Framework preset: **Next.js**. Leave the build command as `npm run build`.
5. The public Supabase defaults are already in the code, so the app deploys without
   extra variables. For your own project, add the variables from the table above for
   **Production**, **Preview** and **Development**.
6. Deploy, then update `NEXT_PUBLIC_SITE_URL` and the Supabase Site/Redirect URLs
   with the final domain and redeploy if needed.

The old Vite deployment configuration is no longer used for production. The Vite
project still has its own `vercel.json` and can be deployed separately as a fallback,
but the supported production target is `MughalSteelNextApplication`.

## Admin panel

- URL: `/admin`
- Default owner login: `mughalsteelfabrication51@gmail.com` / `Qasim@123`
- Sign-in uses Supabase Auth. If Supabase is unreachable, the app falls back to a
  local admin session so previews and offline demos never lock out. Change the
  password from **Global Settings → Master Administrator Password & Security**.
- The public contact/WhatsApp number is **`0323-2082089`** and is editable from
  **Global Settings** along with every other company field.

All content is edited under the admin sidebar. **Global Settings** contains company
identity, workshop address, brand/theme colours, typography, homepage hero, social
links, SEO defaults and the admin password.

## Persistence model

- The browser keeps an instant local copy (localStorage + IndexedDB) so the site is
  fast and works offline.
- `src/services/remoteStore.ts` pulls and pushes sections to the Supabase
  `app_state` table (`settings`, `products`, `categories`, `services`, `projects`,
   `gallery`, `team_members`, `testimonials`, `blogs`, `quotes`, `orders`,
   `saved_designs`, `contact_messages`, `activity_logs`, and so on).
- Changes are debounced, timestamped and merged with a last-write-wins strategy.
- Customer submissions are saved locally immediately and pushed to Supabase when
  the connection is available.

If the Supabase host cannot be reached, the app stays fully usable in local-only
mode and retries when the browser comes back online.

## Troubleshooting

- **`getaddrinfo ENOTFOUND <project>.supabase.co`** — the Supabase project URL is
  wrong, the project is paused, or DNS is unavailable. Check the URL in
  **Project Settings → API** and resume the project if needed.
- **Admin login fails** — confirm the auth user exists, the email is
  `mughalsteelfabrication51@gmail.com` or starts with `admin`, and the running
  deployment uses the correct Supabase URL/key (remove wrong overrides to use the
  built-in project).
- **Changes disappear after refresh** — check the browser console for
  `app_state` errors, make sure the schema was run, and confirm the anon key belongs
  to the same project as the URL.
- **Deployment builds the wrong app** — set Vercel's Root Directory to
  `MughalSteelNextApplication`.
