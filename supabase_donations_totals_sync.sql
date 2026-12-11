-- ==============================================================================
-- تحديث ومزامنة أرصدة التبرعات الفعلية للحملات والمشاريع والمبادرات في Supabase
-- منصة الاجتماعية | Idempotent Safe Migration & Trigger
-- ==============================================================================

-- 1. ضمان وجود العرض الآمن للتبرعات المؤكدة للزوار والجمهور (بدون كشف بيانات شخصية حساسة)
CREATE OR REPLACE VIEW public.public_donations_summary
WITH (security_barrier = true) AS
SELECT
  id,
  receipt_number,
  CASE WHEN COALESCE(is_anonymous, false) THEN 'فاعل خير' ELSE donor_name END AS donor_name,
  amount,
  currency,
  campaign_id,
  campaign_title,
  project_id,
  initiative_id,
  impact_allocated_to,
  status,
  is_anonymous,
  created_at
FROM public.donations
WHERE status IN ('confirmed', 'completed');

GRANT SELECT ON public.public_donations_summary TO anon, authenticated;

-- 2. دالة إعادة احتساب مبالغ وعدد المساهمين للحملات من التبرعات المؤكدة الفعلية فقط
CREATE OR REPLACE FUNCTION public.recalculate_campaign_donation_totals(target_campaign_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.campaigns AS c
  SET
    achieved_amount = COALESCE(agg.total_amount, 0),
    donor_count = COALESCE(agg.donor_total, 0),
    updated_at = NOW()
  FROM (
    SELECT
      c2.id AS campaign_id,
      COALESCE(SUM(CASE
        WHEN d.id IS NOT NULL
          AND d.status IN ('confirmed', 'completed')
          AND COALESCE(d.amount, 0) > 0
        THEN d.amount
        ELSE 0
      END), 0) AS total_amount,
      COUNT(DISTINCT CASE
        WHEN d.id IS NOT NULL
          AND d.status IN ('confirmed', 'completed')
          AND COALESCE(d.amount, 0) > 0
        THEN COALESCE(
          NULLIF(d.donor_id::text, ''),
          NULLIF(TRIM(d.donor_phone), ''),
          NULLIF(LOWER(TRIM(d.donor_email)), ''),
          CASE
            WHEN NULLIF(TRIM(d.donor_name), '') IS NOT NULL AND TRIM(d.donor_name) <> 'فاعل خير'
            THEN 'nm:' || TRIM(d.donor_name)
            ELSE 'don:' || d.id::text
          END
        )
        ELSE NULL
      END)::int AS donor_total
    FROM public.campaigns c2
    LEFT JOIN public.donations d
      ON (
        d.campaign_id = c2.id
        OR (
          d.campaign_id IS NULL
          AND d.project_id IS NULL
          AND d.initiative_id IS NULL
          AND NULLIF(TRIM(REGEXP_REPLACE(LOWER(COALESCE(c2.title, '')), '^(حملة|مبادرة|مشروع)[[:space:]]*:?[[:space:]]*', '')), '') IS NOT NULL
          AND (
            TRIM(REGEXP_REPLACE(LOWER(COALESCE(d.campaign_title, '')), '^(حملة|مبادرة|مشروع)[[:space:]]*:?[[:space:]]*', '')) =
              TRIM(REGEXP_REPLACE(LOWER(COALESCE(c2.title, '')), '^(حملة|مبادرة|مشروع)[[:space:]]*:?[[:space:]]*', ''))
            OR LOWER(COALESCE(d.impact_allocated_to, '')) LIKE '%' || TRIM(REGEXP_REPLACE(LOWER(COALESCE(c2.title, '')), '^(حملة|مبادرة|مشروع)[[:space:]]*:?[[:space:]]*', '')) || '%'
          )
        )
      )
    WHERE target_campaign_id IS NULL OR c2.id = target_campaign_id
    GROUP BY c2.id
  ) AS agg
  WHERE c.id = agg.campaign_id;
END;
$$;

-- 3. تصفير أي أرقام قديمة أو وهمية غير مدعومة بتبرعات مؤكدة وإعادة الاحتساب فوراً
SELECT public.recalculate_campaign_donation_totals(NULL);

-- 4. المشغّل التلقائي لتحديث الحملة عند إضافة / اعتماد / تعديل / رفض / حذف أي تبرع
CREATE OR REPLACE FUNCTION public.handle_donation_change_sync_campaigns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.recalculate_campaign_donation_totals(NULL);
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_campaign_donation_totals ON public.donations;
CREATE TRIGGER trg_sync_campaign_donation_totals
AFTER INSERT OR UPDATE OR DELETE ON public.donations
FOR EACH STATEMENT
EXECUTE FUNCTION public.handle_donation_change_sync_campaigns();

-- 5. تهيئة افتراضيات خيارات إظهار/إخفاء النص الوصفي وتذييل الصفحة داخل JSONB في site_settings (بدون تغيير هيكل الجدول)
UPDATE public.site_settings
SET value = jsonb_build_object(
      'show_hero_description', COALESCE((value->>'show_hero_description')::boolean, true),
      'show_footer_text', COALESCE((value->>'show_footer_text')::boolean, true)
    ) || COALESCE(value, '{}'::jsonb),
    updated_at = NOW()
WHERE key IN ('platform_identity', 'general')
  AND (
    NOT (value ? 'show_hero_description')
    OR NOT (value ? 'show_footer_text')
  );
