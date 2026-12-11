-- ==============================================================================
-- ترقية قاعدة البيانات لمنصة «الاجتماعية» — قسم الإعلام والكتابات ومتابعة الكتّاب
-- آمن للتنفيذ المتكرر (Idempotent) دون التأثير على أي بيانات أو جداول قائمة
-- ==============================================================================

-- 1) إضافة الأعمدة التحريرية وأعمدة التحكم في الظهور على جدول awareness_articles
ALTER TABLE public.awareness_articles
  ADD COLUMN IF NOT EXISTS show_in_ticker BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS show_in_featured BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS author_avatar TEXT,
  ADD COLUMN IF NOT EXISTS author_role VARCHAR(150),
  ADD COLUMN IF NOT EXISTS source_name VARCHAR(200),
  ADD COLUMN IF NOT EXISTS hashtags JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS photo_credit VARCHAR(200);

-- فهارس لتسريع تصفية الشريط المتحرك والخبر الرئيسي والوسوم
CREATE INDEX IF NOT EXISTS idx_awareness_articles_display_zones
  ON public.awareness_articles (is_published, show_in_featured, show_in_ticker, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_awareness_articles_hashtags_gin
  ON public.awareness_articles USING GIN (hashtags);

-- 2) جدول متابعة الكتّاب وصناع المحتوى (Author Follows)
CREATE TABLE IF NOT EXISTS public.author_follows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_key VARCHAR(200) NOT NULL,
  author_name VARCHAR(200) NOT NULL,
  visitor_id VARCHAR(180) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_author_follows_author_visitor UNIQUE (author_key, visitor_id)
);

CREATE INDEX IF NOT EXISTS idx_author_follows_author_key
  ON public.author_follows (author_key);

ALTER TABLE public.author_follows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read author_follows" ON public.author_follows;
CREATE POLICY "Public read author_follows"
  ON public.author_follows
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public insert author_follows" ON public.author_follows;
CREATE POLICY "Public insert author_follows"
  ON public.author_follows
  FOR INSERT
  WITH CHECK (length(trim(author_key)) > 0 AND length(trim(visitor_id)) > 0);

DROP POLICY IF EXISTS "Public delete author_follows" ON public.author_follows;
CREATE POLICY "Public delete author_follows"
  ON public.author_follows
  FOR DELETE
  USING (length(trim(visitor_id)) > 0);

GRANT SELECT, INSERT, DELETE ON public.author_follows TO anon, authenticated;

-- تفعيل مزامنة جدول المتابعة العلائقي تلقائياً عند تنفيذ الترقية
INSERT INTO public.site_settings (key, value, category, description, updated_at)
VALUES (
  'editorial_author_metrics',
  '{"counts": {}, "author_follows_ready": true}'::jsonb,
  'editorial',
  'إحصائيات متابعي الكتاب وصناع المحتوى',
  NOW()
)
ON CONFLICT (key) DO UPDATE
  SET value = COALESCE(public.site_settings.value, '{}'::jsonb) || '{"author_follows_ready": true}'::jsonb,
      updated_at = NOW();
