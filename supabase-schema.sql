-- Freedom Audit Database Schema
-- Run this in your Supabase SQL editor

CREATE TABLE IF NOT EXISTS assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  client_name TEXT NOT NULL,
  current_question INTEGER DEFAULT 0,
  answers JSONB DEFAULT '{}'::jsonb,
  report JSONB,
  status TEXT DEFAULT 'in_progress', -- 'in_progress', 'complete', 'error'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE,
  access_token TEXT
);

-- Index for fast email lookups
CREATE INDEX IF NOT EXISTS idx_assessments_email ON assessments(email);

-- Index for status queries
CREATE INDEX IF NOT EXISTS idx_assessments_status ON assessments(status);

-- Updated timestamp trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_assessments_updated_at 
  BEFORE UPDATE ON assessments
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security (RLS). Browser roles have no policies.
-- The Next.js server uses the service role key for assessment reads and writes.
ALTER TABLE assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessments FORCE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access"
  ON assessments
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE assessments FROM anon, authenticated, PUBLIC;
GRANT ALL ON TABLE assessments TO service_role;
