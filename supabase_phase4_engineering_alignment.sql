-- ==============================================================================
-- اسم الملف: supabase_phase4_engineering_alignment.sql
-- المشروع: منصة «الاجتماعية» (SOCIALIA)
-- الإصدار: Phase 4 — Database Alignment & Additive Migration (2026-11-28)
--
-- سبب التغيير:
--   1. توحيد أعمدة جدول مركز المعرفة (knowledge_documents) وجدول دليل المجتمع
--      (community_entities) مع الحقول الفعلية التي تحفظها وتقرؤها نماذج المنصة
--      (db_phase2.ts / offline_sync.ts) بدلاً من الاقتصار على التخزين الظلي فقط.
--   2. إضافة فهارس غير هدّامة (Non-destructive B-Tree Indexes) لتسريع المزامنة
--      التزايدية والترقيم (Pagination) واستعلامات الجداول الفرعية المرتبطة.
--
-- الجداول المتأثرة:
--   - public.knowledge_documents (إضافة أعمدة: file_name, page_count, uploaded_by, access_level)
--   - public.community_entities (إضافة أعمدة: notes, cooperation_areas, initiatives_involved, last_contact_date)
--   - فهارس مساعدة على: knowledge_documents, community_entities, system_notifications,
--     volunteer_profiles, donation_receipts, page_versions, field_visits,
--     field_submissions, event_tasks, event_media, partnerships, partnership_documents
--
-- طريقة الحفاظ على البيانات السابقة:
--   - جميع العمليات إضافية (Additive) وقابلة لإعادة التشغيل بأمان (Idempotent) عبر IF NOT EXISTS.
--   - لا يتضمن الملف أي أوامر حذف (DROP / TRUNCATE) أو تعديل سياسات أمان (RLS / GRANT)
--     أو إعادة بناء جداول قائمة أو تغيير أنواع مفاتيح أساسية.
--   - السجلات الموجودة مسبقاً تحصل تلقائياً على القيم الافتراضية الآمنة دون أي فقدان.
--
-- تعليمات التراجع الآمن (للاستخدام اليدوي فقط عند الضرورة القصوى):
--   - لحذف الفهارس المضافة فقط: DROP INDEX IF EXISTS <index_name>;
--   - يُنصح بعدم إسقاط الأعمدة بعد بدء الحفظ عليها في الإنتاج لتفادي فقد البيانات.
--
-- تنبيه تنفيذي:
--   هذا الملف مُجهّز للمراجعة والتنفيذ على مشروع Supabase الفعلي؛ ولم يتم تطبيقه
--   تلقائياً من بيئة التطوير.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- [1] فحوصات ما قبل التنفيذ (Pre-flight Read-Only Verification)
-- ------------------------------------------------------------------------------
SELECT
  table_name,
  COUNT(*) AS existing_columns_count
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('knowledge_documents', 'community_entities')
GROUP BY table_name
ORDER BY table_name;

-- ------------------------------------------------------------------------------
-- [2] إضافة الأعمدة المفقودة لجدول مركز المعرفة (public.knowledge_documents)
-- ------------------------------------------------------------------------------
ALTER TABLE public.knowledge_documents
  ADD COLUMN IF NOT EXISTS file_name text,
  ADD COLUMN IF NOT EXISTS page_count integer,
  ADD COLUMN IF NOT EXISTS uploaded_by text,
  ADD COLUMN IF NOT EXISTS access_level text DEFAULT 'staff';

-- ------------------------------------------------------------------------------
-- [3] إضافة الأعمدة المفقودة لجدول دليل المجتمع (public.community_entities)
-- ------------------------------------------------------------------------------
ALTER TABLE public.community_entities
  ADD COLUMN IF NOT EXISTS notes text DEFAULT '',
  ADD COLUMN IF NOT EXISTS cooperation_areas jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS initiatives_involved jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS last_contact_date text;

-- ------------------------------------------------------------------------------
-- [4] فهارس تسريع المزامنة التزايدية والترقيم واستعلامات الجداول الفرعية
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_knowledge_documents_updated_at
  ON public.knowledge_documents USING btree (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_community_entities_created_at
  ON public.community_entities USING btree (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_system_notifications_updated_at
  ON public.system_notifications USING btree (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_volunteer_profiles_accumulated_hours
  ON public.volunteer_profiles USING btree (accumulated_hours DESC);

CREATE INDEX IF NOT EXISTS idx_donation_receipts_donation_id
  ON public.donation_receipts USING btree (donation_id);

CREATE INDEX IF NOT EXISTS idx_page_versions_page_id_created_at
  ON public.page_versions USING btree (page_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_field_visits_task_id
  ON public.field_visits USING btree (task_id);

CREATE INDEX IF NOT EXISTS idx_field_submissions_task_form
  ON public.field_submissions USING btree (task_id, form_id);

CREATE INDEX IF NOT EXISTS idx_event_tasks_event_id
  ON public.event_tasks USING btree (event_id);

CREATE INDEX IF NOT EXISTS idx_event_media_event_id
  ON public.event_media USING btree (event_id);

CREATE INDEX IF NOT EXISTS idx_partnerships_partner_id
  ON public.partnerships USING btree (partner_id);

CREATE INDEX IF NOT EXISTS idx_partnership_documents_partnership_id
  ON public.partnership_documents USING btree (partnership_id);

-- ------------------------------------------------------------------------------
-- [5] فحوصات ما بعد التنفيذ (Post-flight Verification)
-- ------------------------------------------------------------------------------
SELECT
  table_name,
  column_name,
  data_type,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'knowledge_documents' AND column_name IN ('file_name', 'page_count', 'uploaded_by', 'access_level'))
    OR
    (table_name = 'community_entities' AND column_name IN ('notes', 'cooperation_areas', 'initiatives_involved', 'last_contact_date'))
  )
ORDER BY table_name, column_name;

SELECT
  tablename,
  indexname
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
    'idx_knowledge_documents_updated_at',
    'idx_community_entities_created_at',
    'idx_system_notifications_updated_at',
    'idx_volunteer_profiles_accumulated_hours',
    'idx_donation_receipts_donation_id',
    'idx_page_versions_page_id_created_at',
    'idx_field_visits_task_id',
    'idx_field_submissions_task_form',
    'idx_event_tasks_event_id',
    'idx_event_media_event_id',
    'idx_partnerships_partner_id',
    'idx_partnership_documents_partnership_id'
  )
ORDER BY tablename, indexname;
