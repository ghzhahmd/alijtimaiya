-- ==============================================================================
-- ترقية جدول قصص وتقارير الأثر (public.impact_reports) - منصة الاجتماعية
-- يدعم التوثيق الميداني، التصريح والموافقة الصريحة على النشر، وحالة النشر العام، والربط بصنّاع الأثر.
-- هذا السكربت متكرر وآمن (Idempotent) ويمكن تنفيذه مباشرة في Supabase SQL Editor.
-- ==============================================================================

ALTER TABLE public.impact_reports
  ADD COLUMN IF NOT EXISTS story_type TEXT NOT NULL DEFAULT 'story',
  ADD COLUMN IF NOT EXISTS beneficiary_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS location TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS impact_maker_id UUID REFERENCES public.impact_makers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS story_text TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS consent_approved BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS verified_by TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_impact_reports_public_stories
  ON public.impact_reports (is_published, is_verified, consent_approved, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_impact_reports_impact_maker
  ON public.impact_reports (impact_maker_id);
