-- ==============================================================================
-- تحديث قاعدة بيانات Supabase لدعم:
-- 1. المعرّف الرقمي المتسلسل والثابت لروابط المشاركة المختصرة (share_id: 1, 2, 3...)
--    لا يتغير عند تعديل العنوان ولا يتكرر أبداً:
--    /initiative/[id] | /campaign/[id] | /development/[id] | /media/[id]
-- 2. أزرار إظهار/إخفاء المشاركة الاجتماعية (show_social_share)
-- منصة الاجتماعية | تنفيذ آمن دون فقدان أي بيانات حالية (Idempotent Migration)
-- ==============================================================================

-- 1. جدول الحملات الاجتماعية (campaigns)
ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS show_social_share BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS share_id INTEGER;

-- ترقيم تسلسلي ثابت للسجلات الحالية حسب تاريخ الإنشاء (1، 2، 3...) دون المساس بأي سجل مرقّم مسبقاً
WITH numbered_campaigns AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) AS seq
  FROM public.campaigns
)
UPDATE public.campaigns c
SET
  show_social_share = COALESCE(c.show_social_share, TRUE),
  share_id = COALESCE(c.share_id, nc.seq)
FROM numbered_campaigns nc
WHERE c.id = nc.id;

-- تسلسل تلقائي لأي حملة جديدة تُضاف مستقبلاً
CREATE SEQUENCE IF NOT EXISTS public.campaigns_share_id_seq;
SELECT setval(
  'public.campaigns_share_id_seq',
  COALESCE((SELECT MAX(share_id) FROM public.campaigns), 0) + 1,
  false
);
ALTER TABLE public.campaigns
  ALTER COLUMN share_id SET DEFAULT nextval('public.campaigns_share_id_seq');
CREATE UNIQUE INDEX IF NOT EXISTS idx_campaigns_share_id ON public.campaigns (share_id);

-- 2. جدول المبادرات المجتمعية (initiatives)
ALTER TABLE public.initiatives
  ADD COLUMN IF NOT EXISTS show_social_share BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS share_id INTEGER;

WITH numbered_initiatives AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) AS seq
  FROM public.initiatives
)
UPDATE public.initiatives i
SET
  show_social_share = COALESCE(i.show_social_share, TRUE),
  share_id = COALESCE(i.share_id, ni.seq)
FROM numbered_initiatives ni
WHERE i.id = ni.id;

CREATE SEQUENCE IF NOT EXISTS public.initiatives_share_id_seq;
SELECT setval(
  'public.initiatives_share_id_seq',
  COALESCE((SELECT MAX(share_id) FROM public.initiatives), 0) + 1,
  false
);
ALTER TABLE public.initiatives
  ALTER COLUMN share_id SET DEFAULT nextval('public.initiatives_share_id_seq');
CREATE UNIQUE INDEX IF NOT EXISTS idx_initiatives_share_id ON public.initiatives (share_id);

-- 3. جدول المشاريع التنموية (projects)
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS show_social_share BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS share_id INTEGER;

WITH numbered_projects AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) AS seq
  FROM public.projects
)
UPDATE public.projects p
SET
  show_social_share = COALESCE(p.show_social_share, TRUE),
  share_id = COALESCE(p.share_id, np.seq)
FROM numbered_projects np
WHERE p.id = np.id;

CREATE SEQUENCE IF NOT EXISTS public.projects_share_id_seq;
SELECT setval(
  'public.projects_share_id_seq',
  COALESCE((SELECT MAX(share_id) FROM public.projects), 0) + 1,
  false
);
ALTER TABLE public.projects
  ALTER COLUMN share_id SET DEFAULT nextval('public.projects_share_id_seq');
CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_share_id ON public.projects (share_id);

-- 4. جدول المحتوى الإعلامي والكتابات (awareness_articles)
ALTER TABLE public.awareness_articles
  ADD COLUMN IF NOT EXISTS show_social_share BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS share_id INTEGER;

WITH numbered_articles AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY published_at ASC, id ASC) AS seq
  FROM public.awareness_articles
)
UPDATE public.awareness_articles a
SET
  show_social_share = COALESCE(a.show_social_share, TRUE),
  share_id = COALESCE(a.share_id, na.seq)
FROM numbered_articles na
WHERE a.id = na.id;

CREATE SEQUENCE IF NOT EXISTS public.awareness_articles_share_id_seq;
SELECT setval(
  'public.awareness_articles_share_id_seq',
  COALESCE((SELECT MAX(share_id) FROM public.awareness_articles), 0) + 1,
  false
);
ALTER TABLE public.awareness_articles
  ALTER COLUMN share_id SET DEFAULT nextval('public.awareness_articles_share_id_seq');
CREATE UNIQUE INDEX IF NOT EXISTS idx_awareness_articles_share_id ON public.awareness_articles (share_id);
