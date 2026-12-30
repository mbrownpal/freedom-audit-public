-- Lock down anonymous access after the app reads/writes assessments with the
-- service role key. Do not apply this until production is running that app
-- version. This migration does not delete or rewrite assessment rows.

-- Assessments: drop every public/anon policy, keep RLS enabled, revoke table
-- privileges from browser roles. service_role bypasses RLS.
DROP POLICY IF EXISTS "Anyone can create assessments" ON public.assessments;
DROP POLICY IF EXISTS "Users can read their own assessments" ON public.assessments;
DROP POLICY IF EXISTS "Users can update their own assessments" ON public.assessments;
DROP POLICY IF EXISTS "Public read access" ON public.assessments;
DROP POLICY IF EXISTS "Anon insert access" ON public.assessments;
DROP POLICY IF EXISTS "Anon update access" ON public.assessments;
DROP POLICY IF EXISTS "Service role full access" ON public.assessments;

ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments FORCE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access"
  ON public.assessments
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE public.assessments FROM anon, authenticated, PUBLIC;
GRANT ALL ON TABLE public.assessments TO service_role;

-- The dashboard view currently bypasses assessments RLS and exposes names/emails.
REVOKE ALL ON TABLE public.assessments_dashboard FROM anon, authenticated, PUBLIC;
GRANT SELECT ON TABLE public.assessments_dashboard TO service_role;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'assessments_dashboard' AND c.relkind = 'v'
  ) THEN
    EXECUTE 'ALTER VIEW public.assessments_dashboard SET (security_invoker = true)';
  END IF;
END $$;

-- coaching_calls is in the same project and currently allows public read/update.
DROP POLICY IF EXISTS "Public read access" ON public.coaching_calls;
DROP POLICY IF EXISTS "Anon insert access" ON public.coaching_calls;
DROP POLICY IF EXISTS "Anon update access" ON public.coaching_calls;
DROP POLICY IF EXISTS "Service role full access" ON public.coaching_calls;

ALTER TABLE public.coaching_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coaching_calls FORCE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access"
  ON public.coaching_calls
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE public.coaching_calls FROM anon, authenticated, PUBLIC;
GRANT ALL ON TABLE public.coaching_calls TO service_role;

-- These tables already deny anonymous reads via RLS with no public policies.
-- Revoke leftover table grants so a future policy mistake cannot reopen them.
ALTER TABLE public.lead_signups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_signups FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.lead_signups FROM anon, authenticated, PUBLIC;
GRANT ALL ON TABLE public.lead_signups TO service_role;

ALTER TABLE public.free_chapter_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.free_chapter_subscribers FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.free_chapter_subscribers FROM anon, authenticated, PUBLIC;
GRANT ALL ON TABLE public.free_chapter_subscribers TO service_role;
