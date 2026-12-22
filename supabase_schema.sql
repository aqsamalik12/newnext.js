-- ============================================================================
-- Mughal Steel Fabrication — Supabase-only backend schema
-- Run this whole file in Supabase Dashboard -> SQL Editor.
-- It is safe to run more than once.
-- ============================================================================

-- 1. Unified site state -----------------------------------------------------
-- Every admin-managed section (branding, theme, settings, products, quotes,
-- orders, messages, services, projects, team, portfolio, blog, etc.) is stored
-- as a JSON document in this table. This keeps the Next.js app fully
-- customisable without any separate backend server.
CREATE TABLE IF NOT EXISTS public.app_state (
    key        TEXT PRIMARY KEY,
    data       JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.app_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_state_public_read"  ON public.app_state;
DROP POLICY IF EXISTS "app_state_public_write" ON public.app_state;
DROP POLICY IF EXISTS "app_state_public_update" ON public.app_state;

-- Public storefront needs to read the catalogue/settings. Writes are used by
-- the admin panel and by public quote/order/contact forms.
CREATE POLICY "app_state_public_read"
    ON public.app_state FOR SELECT
    USING (true);

CREATE POLICY "app_state_public_write"
    ON public.app_state FOR INSERT
    WITH CHECK (true);

CREATE POLICY "app_state_public_update"
    ON public.app_state FOR UPDATE
    USING (true)
    WITH CHECK (true);

-- 2. Customer profiles ------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email      TEXT,
    first_name TEXT,
    last_name  TEXT,
    phone      TEXT,
    role       TEXT NOT NULL DEFAULT 'customer',
    addresses  JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_self_read"   ON public.profiles;
DROP POLICY IF EXISTS "profiles_self_update" ON public.profiles;

CREATE POLICY "profiles_self_read"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "profiles_self_update"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- 3. Auto-create a profile for every Supabase Auth signup -------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    meta_first TEXT;
    meta_last  TEXT;
    meta_phone TEXT;
    user_role  TEXT;
BEGIN
    meta_first := COALESCE(NEW.raw_user_meta_data->>'firstName',
                           NEW.raw_user_meta_data->>'first_name', '');
    meta_last  := COALESCE(NEW.raw_user_meta_data->>'lastName',
                           NEW.raw_user_meta_data->>'last_name', '');
    meta_phone := COALESCE(NEW.raw_user_meta_data->>'phone', '');

    user_role := CASE
        WHEN lower(COALESCE(NEW.email, '')) = 'mughalsteelfabrication51@gmail.com' THEN 'admin'
        WHEN lower(COALESCE(NEW.email, '')) LIKE 'admin%' THEN 'admin'
        WHEN COALESCE(NEW.raw_user_meta_data->>'role', '') = 'admin' THEN 'admin'
        ELSE 'customer'
    END;

    INSERT INTO public.profiles (id, email, first_name, last_name, phone, role)
    VALUES (NEW.id, NEW.email, meta_first, meta_last, meta_phone, user_role)
    ON CONFLICT (id) DO UPDATE
       SET email = EXCLUDED.email,
           role  = CASE WHEN public.profiles.role = 'admin' THEN 'admin' ELSE EXCLUDED.role END,
           updated_at = NOW();

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 4. Backfill existing auth users (safe if already present) -----------------
INSERT INTO public.profiles (id, email, first_name, last_name, role)
SELECT
    u.id,
    u.email,
    COALESCE(u.raw_user_meta_data->>'firstName', ''),
    COALESCE(u.raw_user_meta_data->>'lastName', ''),
    CASE
        WHEN lower(COALESCE(u.email, '')) = 'mughalsteelfabrication51@gmail.com' THEN 'admin'
        WHEN lower(COALESCE(u.email, '')) LIKE 'admin%' THEN 'admin'
        ELSE 'customer'
    END
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles
SET role = 'admin', updated_at = NOW()
WHERE lower(email) = 'mughalsteelfabrication51@gmail.com';

-- 5. Optional convenience view ---------------------------------------------
CREATE OR REPLACE VIEW public.app_state_keys AS
SELECT key, updated_at, pg_column_size(data) AS size_bytes
FROM public.app_state
ORDER BY key;

-- 6. Enable Supabase Realtime on app_state (idempotent) ---------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'app_state'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.app_state;
    END IF;
END
$$;

-- Done. Next step: create the admin user under Authentication -> Users.
