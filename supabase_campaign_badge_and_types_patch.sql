-- ==============================================================================
-- سكريبت تحديث قاعدة بيانات Supabase: وسم الحملات وتوسيع وإدارة أنواع الحملات
-- التحديث الأخير: إضافة التحكم في وسم "إغاثة عاجلة" وجدول أنواع الحملات الموسع
-- ==============================================================================

-- 1. إضافة أعمدة التحكم بالوسم والأنواع المخصصة لجدول الحملات (campaigns)
ALTER TABLE public.campaigns 
ADD COLUMN IF NOT EXISTS badge_label VARCHAR(100) DEFAULT 'إغاثة عاجلة';

ALTER TABLE public.campaigns 
ADD COLUMN IF NOT EXISTS show_badge BOOLEAN DEFAULT true;

ALTER TABLE public.campaigns 
ADD COLUMN IF NOT EXISTS custom_type_label VARCHAR(150) DEFAULT '';

-- 2. تحديث قيد التحقق (CHECK CONSTRAINT) على نوع الحملة لدعم الأنواع الجديدة
DO $$
BEGIN
    ALTER TABLE public.campaigns DROP CONSTRAINT IF EXISTS campaigns_type_check;
    ALTER TABLE public.campaigns ADD CONSTRAINT campaigns_type_check 
    CHECK (type IN (
        'urgent',
        'disaster',
        'seasonal',
        'permanent',
        'crowdfunding',
        'social_solidarity',
        'medical',
        'sponsorship',
        'charity_project',
        'ongoing_charity',
        'humanitarian',
        'emergency',
        'other'
    ));
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END $$;

-- 3. إنشاء جدول إدارة أنواع الحملات الاجتماعية (campaign_types)
CREATE TABLE IF NOT EXISTS public.campaign_types (
    id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    is_active BOOLEAN DEFAULT true,
    is_custom BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. إدراج وتثبيت الأنواع الأساسية المعتمدة (Seed Data)
INSERT INTO public.campaign_types (id, name, slug, is_active, is_custom)
VALUES
    ('type_urgent', 'حملة عاجلة', 'urgent', true, false),
    ('type_disaster', 'الكوارث والأزمات', 'disaster', true, false),
    ('type_social_solidarity', 'تكافل اجتماعي', 'social_solidarity', true, false),
    ('type_medical', 'علاجية', 'medical', true, false),
    ('type_sponsorship', 'كفالة', 'sponsorship', true, false),
    ('type_charity_project', 'مشروع خيري', 'charity_project', true, false),
    ('type_ongoing_charity', 'صدقة جارية', 'ongoing_charity', true, false),
    ('type_humanitarian', 'إنساني', 'humanitarian', true, false),
    ('type_emergency', 'حالة طارئة', 'emergency', true, false),
    ('type_seasonal', 'موسمية', 'seasonal', true, false),
    ('type_permanent', 'دائمة', 'permanent', true, false),
    ('type_crowdfunding', 'تمويل جماعي', 'crowdfunding', true, false),
    ('type_other', 'أخرى (يحددها الأدمن)', 'other', true, false)
ON CONFLICT (slug) DO UPDATE
SET 
    name = EXCLUDED.name,
    is_active = EXCLUDED.is_active;

-- 5. تفعيل أمان مستوى الصفوف (Row Level Security - RLS)
ALTER TABLE public.campaign_types ENABLE ROW LEVEL SECURITY;

-- 6. سياسات الوصول والحماية (RLS Policies)
DROP POLICY IF EXISTS "Public can view active campaign types" ON public.campaign_types;
CREATE POLICY "Public can view active campaign types"
ON public.campaign_types
FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Admins and authenticated users can manage campaign types" ON public.campaign_types;
CREATE POLICY "Admins and authenticated users can manage campaign types"
ON public.campaign_types
FOR ALL
TO authenticated
USING (true)
WITH CHECK (true);

-- 7. منح الصلاحيات للأدوار المعتمدة في Supabase
GRANT SELECT ON public.campaign_types TO anon;
GRANT ALL ON public.campaign_types TO authenticated;
GRANT ALL ON public.campaign_types TO service_role;
