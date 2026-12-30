-- Additive, non-destructive: give each assessment an unguessable access token.
-- Existing rows keep their answers, reports, and contact fields unchanged.
-- Apply this before deploying the app change that writes tokens.

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS access_token TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_assessments_access_token
  ON public.assessments (access_token)
  WHERE access_token IS NOT NULL;
