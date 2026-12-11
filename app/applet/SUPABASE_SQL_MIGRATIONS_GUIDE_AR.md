# دليل ترحيل وتحديثات وتأمين قاعدة بيانات Supabase - منصة «الاجتماعية»
## سكريبتات SQL المحدثة والمحققة والجاهزة للتنفيذ في Supabase SQL Editor

هذا الدليل الفني مخصص لمدراء النظام ومهندسي أمن قواعد البيانات لتطبيق التحديثات الأمنية والهندسية الشاملة على مشروع Supabase لضمان الحفظ الدائم للتبرعات، حماية RLS، تفكيك الصلاحيات الإدارية وظيفياً (Granular RBAC)، حل تعارض UUID، وسحب الامتيازات المفرطة.

---

## 1. الترتيب الإلزامي لتنفيذ ملفات الـ SQL في Supabase SQL Editor

### الحالة أ: إذا كانت قاعدة البيانات جديدة تماماً (Fresh Database):
1. `supabase_schema.sql` (الجداول الأساسية والمصادقة وإدارة المستخدمين)
2. `supabase_phase2_schema.sql` (جداول التبرعات، المبادرات، المشاريع، لجان الإصلاح، الكيانات)
3. `supabase_phase3_schema.sql` (إعدادات الذكاء الاصطناعي، تقارير الأثر، المنظمات، الإعلانات)
4. `supabase_security_and_rbac_fix.sql` (سكريبت الإحكام الأمني الشامل وسياسات RLS وRBAC التخصصية)

### الحالة ب: إذا كانت قاعدة البيانات الحالية تعمل وبها بيانات إنتاجية (Production Database):
- نفّذ **حصرياً** سكريبت الإحكام الأمني الشامل `supabase_security_and_rbac_fix.sql` المرفق في القسم الثاني؛ حيث تم تصميمه ليكون:
  - متوافقاً تماماً مع بيانات الإنتاج دون أي حذف للجداول أو إفراغ للبيانات أو كسر للمفاتيح الأجنبية.
  - آمناً وقابلاً لإعادة التنفيذ المتكرر (Idempotent).
  - مصحح الصياغة بنسبة 100% لأمر `ALTER DEFAULT PRIVILEGES ... ON TABLES` ليتوافق مع PostgreSQL في Supabase.
  - محكماً لدالة `is_admin_user()` لمنع تسرب الصلاحيات للأدوار الميدانية والوظيفية عبر السياسات القديمة.
  - متوافقاً مع أنواع المعرفات `UUID` لجدولي `donations` و `donation_notifications` دون إسقاط المفتاح الأجنبي السليم `donation_notifications_donation_id_fkey`.
  - مزيلاً لكافة السياسات المفتوحة والقديمة المتعارضة على `user_profiles` و `donations` و `roles` و `audit_logs`.
  - حاجزاً لكافة المحاولات العامة لقراءة تفاصيل المتبرعين عبر عزل جدول `donations` الأصلي، وحجب `receipt_number` والاسم الحقيقي عبر العرض الآمن `public_donations_summary` الذي يرجع دائماً اسم المتبرع كـ `'فاعل خير'`.

---

## 2. سكريبت الإحكام الأمني الشامل والترحيل (SQL Security Patch)

انسخ الكود أدناه بالكامل والصقه في نافذة **SQL Editor** داخل لوحة تحكم Supabase واضغط على **Run**:

```sql
-- ==============================================================================
-- منصة «الاجتماعية» - سكريبت الإصلاح الأمني الشامل وإحكام سياسات RLS و RBAC
-- AL-IJTIMAIAH PLATFORM - PRODUCTION SECURITY HARDENING & GRANULAR RBAC MIGRATION
-- تاريخ الإصدار: 2026-10-21 (النسخة المنقحة والمحققة هندسياً وأمنياً)
--
-- الأهداف المحققة بالسكريبت:
-- 1. تصحيح صياغة ALTER DEFAULT PRIVILEGES بإضافة ON TABLES لمنع أخطاء الصياغة في PostgreSQL.
-- 2. إحكام دالة is_admin_user() لتقتصر حصرياً على مدراء النظام (super_admin, platform_manager)
--    ومنع تسرب الصلاحيات إلى الأدوار غير الإدارية عبر سياسات RLS القديمة.
-- 3. تأمين العرض العام للتبرعات public_donations_summary بحجب receipt_number وعرض
--    اسم المتبرع دائماً كـ 'فاعل خير' لحماية الخصوصية ومنع كشف الهويات بدون موافقة صريحة.
-- 4. ضمان توافق UUID لجدول donation_notifications مع donations(id) دون إسقاط المفتاح
--    الأجنبي الصحيح القائم convalidated=true، واستخدام فهرس استعلامي غير فريد.
-- 5. إسقاط كافة السياسات القديمة المتساهلة والمتعارضة بأوامر DROP POLICY IF EXISTS صريحة.
-- 6. تشديد الامتيازات (Table & Column Level Grants) وحرمان anon من قراءة الجداول الحساسة.
-- 7. حماية الحقول الأمنية (role_slug, is_active) عبر Postgres Trigger يمنع الترقية الذاتية.
-- ==============================================================================

-- 1. تفعيل الإضافات الأساسية
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 2. إزالة الامتيازات الخطرة وغير الضرورية (TRUNCATE, REFERENCES, TRIGGER)
-- ضبط الامتيازات الحالية والمستقبلية بالصياغة القياسية لـ PostgreSQL (محددة بـ ON TABLES)
-- ==============================================================================
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated, public;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated, public;

-- ==============================================================================
-- 3. توحيد وضمان وجود الأدوار المعتمدة في جدول roles
-- ==============================================================================
INSERT INTO public.roles (id, name, slug, description, is_system)
VALUES 
  (gen_random_uuid(), 'مستخدم عادي', 'regular_user', 'مستخدم عام للمنصة دون صلاحيات إدارية', true),
  (gen_random_uuid(), 'نائب رئيس الدائرة', 'deputy_department_head', 'متابعة الخطط والاعتمادات والتقارير التشغيلية ومساندة رئيس الدائرة', true)
ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;

-- توحيد أي مسميات قديمة في user_profiles
UPDATE public.user_profiles
SET role_slug = 'deputy_department_head', updated_at = NOW()
WHERE role_slug = 'deputy_dept_head';

-- تعيين regular_user لمن ليس له دور محدد
UPDATE public.user_profiles
SET role_slug = 'regular_user', updated_at = NOW()
WHERE role_slug IS NULL OR role_slug = '';

-- ==============================================================================
-- 4. مواءمة إسنادات المستخدمين في جدول user_roles بصورة متسقة دون ترقية تلقائية
-- ==============================================================================
INSERT INTO public.user_roles (user_id, role_id)
SELECT up.id, r.id
FROM public.user_profiles up
JOIN public.roles r ON r.slug = up.role_slug
WHERE NOT EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = up.id
)
ON CONFLICT DO NOTHING;

-- ==============================================================================
-- 5. دوال التحقق الأمني المحددة وظيفياً (Granular Security Definer Functions)
-- تعتمد حصرياً على الربط الموثق بين user_roles و roles ولا تعتمد على role_slug المجرد
-- ==============================================================================

-- أ) إدارة النظام والأدوار والمستخدمين (super_admin, platform_manager)
CREATE OR REPLACE FUNCTION public.is_system_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
    AND r.slug IN ('super_admin', 'platform_manager')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- ب) الإدارة المالية والتبرعات والإشعارات (super_admin, platform_manager, donations_officer, accountant)
CREATE OR REPLACE FUNCTION public.is_financial_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
    AND r.slug IN ('super_admin', 'platform_manager', 'donations_officer', 'accountant')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- ج) إدارة المشاريع (super_admin, platform_manager, projects_officer, department_head, department_director, division_director)
CREATE OR REPLACE FUNCTION public.is_projects_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
    AND r.slug IN (
      'super_admin',
      'platform_manager',
      'projects_officer',
      'department_head',
      'department_director',
      'division_director'
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- د) إدارة الحملات (super_admin, platform_manager, campaigns_officer, department_head, deputy_department_head)
CREATE OR REPLACE FUNCTION public.is_campaigns_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
    AND r.slug IN (
      'super_admin',
      'platform_manager',
      'campaigns_officer',
      'department_head',
      'deputy_department_head'
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- هـ) إدارة التطوع (super_admin, platform_manager, volunteering_officer, department_head)
CREATE OR REPLACE FUNCTION public.is_volunteering_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
    AND r.slug IN (
      'super_admin',
      'platform_manager',
      'volunteering_officer',
      'department_head'
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- و) تحرير ونشر المحتوى (super_admin, platform_manager, content_editor, department_head)
CREATE OR REPLACE FUNCTION public.is_content_editor()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
    AND r.slug IN (
      'super_admin',
      'platform_manager',
      'content_editor',
      'department_head'
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- ز) الموظفون الميدانيون والباحثون الاجتماعيون (super_admin, platform_manager, field_employee, field_officer, researcher, social_researcher)
CREATE OR REPLACE FUNCTION public.is_field_staff()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
    AND r.slug IN (
      'super_admin',
      'platform_manager',
      'field_employee',
      'field_officer',
      'researcher',
      'social_researcher'
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- ح) فحص صلاحية الوصول العام للوحة التحكم (أي دور إداري مفوض لمجال وظيفي)
CREATE OR REPLACE FUNCTION public.can_access_admin_panel()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
    AND r.slug NOT IN ('regular_user', 'read_only', 'read_only_user')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- ط) دالة التوافق الخلفي الصارمة (تقتصر حصرياً على مدراء النظام الفعليين)
-- تضمن عدم تسرب الصلاحيات إلى أي دور وظيفي أو ميداني عبر السياسات القديمة
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean AS $$
BEGIN
  RETURN public.is_system_admin();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- ==============================================================================
-- 6. تأمين جدول إشعارات التبرعات (donation_notifications) وتوافق UUID
-- ==============================================================================
-- إنشاء الجدول بـ UUID متوافق تماماً مع donations(id) في حال تهيئة بيئة جديدة
-- في حال وجود الجدول مسبقاً، لا يتم المساس به أو بالمفتاح الأجنبي القائم donation_notifications_donation_id_fkey
CREATE TABLE IF NOT EXISTS public.donation_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    donation_id UUID REFERENCES public.donations(id) ON DELETE CASCADE,
    donor_name VARCHAR(200) NOT NULL,
    amount NUMERIC(14, 2) NOT NULL,
    target_title VARCHAR(255),
    payment_method VARCHAR(50),
    status VARCHAR(50) DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'archived')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    read_at TIMESTAMPTZ
);

-- فهرس غير فريد لسرعة البحث وتجنب أي تعارض مع سجلات قديمة أو متعددة
CREATE INDEX IF NOT EXISTS idx_donation_notifications_donation_id 
ON public.donation_notifications(donation_id);

CREATE INDEX IF NOT EXISTS idx_donation_notifications_status 
ON public.donation_notifications(status);

ALTER TABLE public.donation_notifications ENABLE ROW LEVEL SECURITY;

-- تنظيف كافة السياسات السابقة المتساهلة
DROP POLICY IF EXISTS "Allow admins access donation notifications" ON public.donation_notifications;
DROP POLICY IF EXISTS "Admins access donation notifications" ON public.donation_notifications;
DROP POLICY IF EXISTS "Staff Manage Donation Notifications" ON public.donation_notifications;
DROP POLICY IF EXISTS "Financial staff manage notifications" ON public.donation_notifications;
DROP POLICY IF EXISTS "Financial admins manage donation notifications" ON public.donation_notifications;
DROP POLICY IF EXISTS "Enable all access for admins" ON public.donation_notifications;

-- قراءة وإدارة الإشعارات محصورة حصرياً بالمسؤولين الماليين (super_admin, platform_manager, donations_officer, accountant)
CREATE POLICY "Financial admins manage donation notifications" 
ON public.donation_notifications FOR ALL 
TO authenticated 
USING (public.is_financial_admin())
WITH CHECK (public.is_financial_admin());

-- ==============================================================================
-- 7. تنظيف وإحكام سياسات RLS على جدول التبرعات (donations)
-- ==============================================================================
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;

-- إسقاط كافة السياسات القديمة المتعارضة والمفتوحة بالكامل
DROP POLICY IF EXISTS "Staff Manage All Donations" ON public.donations;
DROP POLICY IF EXISTS "Authenticated Staff Manage Donations" ON public.donations;
DROP POLICY IF EXISTS "Public Submit Donations" ON public.donations;
DROP POLICY IF EXISTS "Allow public donation submission" ON public.donations;
DROP POLICY IF EXISTS "Public Read Confirmed Donations" ON public.donations;
DROP POLICY IF EXISTS "public_read_confirmed_donations" ON public.donations;
DROP POLICY IF EXISTS "Allow select confirmed donations and own records" ON public.donations;
DROP POLICY IF EXISTS "Allow admin update donations" ON public.donations;
DROP POLICY IF EXISTS "Admins manage all donations" ON public.donations;
DROP POLICY IF EXISTS "Admins Manage Donations" ON public.donations;
DROP POLICY IF EXISTS "Admins Delete Donations" ON public.donations;
DROP POLICY IF EXISTS "Financial staff manage donations" ON public.donations;
DROP POLICY IF EXISTS "Financial staff delete donations" ON public.donations;
DROP POLICY IF EXISTS "Donors read own donations" ON public.donations;
DROP POLICY IF EXISTS "Public submit donations" ON public.donations;
DROP POLICY IF EXISTS "Authenticated select donations" ON public.donations;
DROP POLICY IF EXISTS "Financial admins update donations" ON public.donations;
DROP POLICY IF EXISTS "System and financial admins delete donations" ON public.donations;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.donations;
DROP POLICY IF EXISTS "Enable insert for all users" ON public.donations;

-- أ) سياسة إرسال التبرع العام: قيد المراجعة حصراً وبدون اعتماد ذاتي
CREATE POLICY "Public submit donations" 
ON public.donations FOR INSERT 
TO anon, authenticated 
WITH CHECK (
    status IN ('pending', 'verifying')
    AND verified_by IS NULL
    AND verified_at IS NULL
);

-- ب) سياسة قراءة التبرعات من الجدول الأساسي:
-- المتبرع المسجل يقرأ تبرعاته الخاصة فقط، أو المسؤول المالي والمحاسب يقرأ للتدقيق
CREATE POLICY "Authenticated select donations" 
ON public.donations FOR SELECT 
TO authenticated 
USING (
    (auth.uid() IS NOT NULL AND donor_id = auth.uid()::text)
    OR public.is_financial_admin()
);

-- ج) سياسة التعديل والاعتماد المالي: محصورة حصرياً بالمسؤولين الماليين
CREATE POLICY "Financial admins update donations" 
ON public.donations FOR UPDATE 
TO authenticated 
USING (public.is_financial_admin())
WITH CHECK (public.is_financial_admin());

-- د) سياسة الحذف: محصورة بمدير النظام والمسؤول المالي
CREATE POLICY "System and financial admins delete donations" 
ON public.donations FOR DELETE 
TO authenticated 
USING (public.is_system_admin() OR public.is_financial_admin());

-- ==============================================================================
-- 8. حماية جدول الملفات الشخصية (user_profiles) ومنع تصعيد الصلاحيات
-- ==============================================================================
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

-- إسقاط كافة السياسات القديمة والمفتوحة المتعارضة
DROP POLICY IF EXISTS "Admins manage profiles" ON public.user_profiles;
DROP POLICY IF EXISTS "Enable update for all authenticated users" ON public.user_profiles;
DROP POLICY IF EXISTS "Public and Authenticated read user_profiles" ON public.user_profiles;
DROP POLICY IF EXISTS "Users update own profile" ON public.user_profiles;
DROP POLICY IF EXISTS "super_admin_full_access" ON public.user_profiles;
DROP POLICY IF EXISTS "Allow all users to read profiles" ON public.user_profiles;
DROP POLICY IF EXISTS "Allow all profiles read" ON public.user_profiles;
DROP POLICY IF EXISTS "Public profiles read" ON public.user_profiles;
DROP POLICY IF EXISTS "Users view own profile" ON public.user_profiles;
DROP POLICY IF EXISTS "Users read own profile" ON public.user_profiles;
DROP POLICY IF EXISTS "System admins manage profiles" ON public.user_profiles;
DROP POLICY IF EXISTS "System admins manage all profiles" ON public.user_profiles;
DROP POLICY IF EXISTS "Users view own profile or system admins" ON public.user_profiles;
DROP POLICY IF EXISTS "Users update own profile or system admins" ON public.user_profiles;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.user_profiles;

-- أ) قراءة الملفات الشخصية: المستخدم يقرأ ملفه فقط، أو مدير النظام يقرأ للإدارة
CREATE POLICY "Users view own profile or system admins" 
ON public.user_profiles FOR SELECT 
TO authenticated 
USING (
    auth.uid() = id 
    OR public.is_system_admin()
);

-- ب) تحديث الملف الشخصي: المستخدم يعدل بياناته الذاتية، أو مدير النظام
CREATE POLICY "Users update own profile or system admins" 
ON public.user_profiles FOR UPDATE 
TO authenticated 
USING (auth.uid() = id OR public.is_system_admin())
WITH CHECK (auth.uid() = id OR public.is_system_admin());

-- ج) محفز Postgres لحماية الحقول الأمنية ومنع الترقية الذاتية
CREATE OR REPLACE FUNCTION public.protect_user_profile_security_fields()
RETURNS trigger AS $$
BEGIN
  -- منع أي مستخدم غير مدير نظام معتمد في user_roles من تعديل الحقول الأمنية
  IF NOT public.is_system_admin() THEN
    NEW.role_slug := OLD.role_slug;
    NEW.is_active := OLD.is_active;
    NEW.id := OLD.id;
    NEW.email := OLD.email;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_protect_user_profile_security_fields ON public.user_profiles;
CREATE TRIGGER trg_protect_user_profile_security_fields
BEFORE UPDATE ON public.user_profiles
FOR EACH ROW
EXECUTE FUNCTION public.protect_user_profile_security_fields();

-- ==============================================================================
-- 9. تأمين جداول الأدوار والصلاحيات (roles, user_roles, role_permissions)
-- ==============================================================================
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

-- إسقاط السياسات السابقة
DROP POLICY IF EXISTS "Allow authenticated read roles" ON public.roles;
DROP POLICY IF EXISTS "Admins manage roles" ON public.roles;
DROP POLICY IF EXISTS "System admins manage roles" ON public.roles;
DROP POLICY IF EXISTS "Allow authenticated users to read roles" ON public.roles;
DROP POLICY IF EXISTS "Allow read roles" ON public.roles;

DROP POLICY IF EXISTS "Allow authenticated read permissions" ON public.role_permissions;
DROP POLICY IF EXISTS "Admins manage role_permissions" ON public.role_permissions;
DROP POLICY IF EXISTS "System admins manage role_permissions" ON public.role_permissions;
DROP POLICY IF EXISTS "Allow authenticated users to read role_permissions" ON public.role_permissions;

DROP POLICY IF EXISTS "Allow users read own roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins manage user_roles" ON public.user_roles;
DROP POLICY IF EXISTS "System admins manage user_roles" ON public.user_roles;
DROP POLICY IF EXISTS "Allow authenticated users to read user_roles" ON public.user_roles;

-- قراءة الأدوار متاحة للمستخدمين المصادق عليهم
CREATE POLICY "Allow authenticated read roles" 
ON public.roles FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Allow authenticated read permissions" 
ON public.role_permissions FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Allow users read own roles" 
ON public.user_roles FOR SELECT 
TO authenticated 
USING (user_id = auth.uid() OR public.is_system_admin());

-- تعديل وحذف وإضافة الأدوار وإسناداتها محصور حصرياً بمدراء النظام
CREATE POLICY "System admins manage roles" 
ON public.roles FOR ALL 
TO authenticated 
USING (public.is_system_admin()) 
WITH CHECK (public.is_system_admin());

CREATE POLICY "System admins manage user_roles" 
ON public.user_roles FOR ALL 
TO authenticated 
USING (public.is_system_admin()) 
WITH CHECK (public.is_system_admin());

CREATE POLICY "System admins manage role_permissions" 
ON public.role_permissions FOR ALL 
TO authenticated 
USING (public.is_system_admin()) 
WITH CHECK (public.is_system_admin());

-- تأمين جدول سجل التدقيق audit_logs إن وجد
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'audit_logs') THEN
    ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Admins full access to all tables" ON public.audit_logs;
    DROP POLICY IF EXISTS "System admins manage audit_logs" ON public.audit_logs;
    EXECUTE 'CREATE POLICY "System admins manage audit_logs" ON public.audit_logs FOR ALL TO authenticated USING (public.is_system_admin()) WITH CHECK (public.is_system_admin())';
  END IF;
END $$;

-- ==============================================================================
-- 10. تأمين الامتيازات على مستوى الجداول (Grants & Revokes الصارمة)
-- ==============================================================================
-- 1. جدول التبرعات: حظر تام لقراءة أو تعديل أو حذف السجلات للعامة؛ والسماح فقط بتقديم التبرع العام (INSERT)
REVOKE ALL ON public.donations FROM anon, public;
GRANT INSERT ON public.donations TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.donations TO authenticated;

-- 2. إشعارات التبرعات: حظر كامل ومطلق على anon
REVOKE ALL ON public.donation_notifications FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.donation_notifications TO authenticated;

-- 3. الملفات الشخصية: حظر كامل ومطلق على anon
REVOKE ALL ON public.user_profiles FROM anon, public;
GRANT SELECT, UPDATE ON public.user_profiles TO authenticated;

-- 4. جداول الأدوار والصلاحيات: حظر كامل ومطلق على anon
REVOKE ALL ON public.roles, public.user_roles, public.role_permissions FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roles, public.user_roles, public.role_permissions TO authenticated;

-- 5. جدول سجل التدقيق: حظر كامل ومطلق على anon
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'audit_logs') THEN
    REVOKE ALL ON public.audit_logs FROM anon, public;
    GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
  END IF;
END $$;

-- ==============================================================================
-- 11. واجهة برمجية آمنة (Secure View) للملخصات وإحصائيات التبرعات العامة
-- حماية كاملة للهوية: لا يتم عرض receipt_number أو بيانات التحقق أو الاسم الحقيقي،
-- ويتم إرجاع اسم المتبرع دائماً كـ 'فاعل خير' لمنع كشف الخصوصية بدون إثبات موافقة مسبقة
-- ==============================================================================
CREATE OR REPLACE VIEW public.public_donations_summary AS
SELECT 
  id,
  'فاعل خير'::varchar AS donor_name,
  amount,
  currency,
  campaign_id,
  campaign_title,
  project_id,
  initiative_id,
  impact_allocated_to,
  status,
  created_at
FROM public.donations
WHERE status IN ('confirmed', 'completed');

-- منح القراءة للعامة والمصادق عليهم فقط على العرض الآمن المطهر
GRANT SELECT ON public.public_donations_summary TO anon, authenticated;

-- ==============================================================================
-- 12. ضبط صلاحيات تنفيذ الدوال الأمنية (Function Execution Permissions)
-- ==============================================================================
REVOKE EXECUTE ON FUNCTION public.protect_user_profile_security_fields() FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.is_system_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_financial_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_projects_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_campaigns_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_volunteering_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_content_editor() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_field_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_admin_panel() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_user() TO authenticated;

-- ==============================================================================
-- 13. استعلامات الفحص والتحقق بعد التطبيق في Supabase SQL Editor
-- ==============================================================================
-- 1. التأكد من تفعيل RLS على كافة الجداول المعنية:
-- SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' 
-- AND tablename IN ('donations', 'donation_notifications', 'user_profiles', 'roles', 'user_roles', 'role_permissions');

-- 2. مراجعة السياسات المطبقة:
-- SELECT tablename, policyname, roles, cmd FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename;

-- 3. التأكد من عدد الإسنادات في user_roles ومطابقتها للمستخدمين:
-- SELECT COUNT(*) AS total_profiles FROM public.user_profiles;
-- SELECT COUNT(*) AS mapped_roles FROM public.user_roles;

-- 4. التحقق من سلامة العرض الآمن للتبرعات (عدم احتواء أسماء حقيقية أو إيصالات):
-- SELECT * FROM public.public_donations_summary LIMIT 5;
```

---

## 3. التحقق والمطابقة بعد التنفيذ في لوحة التحكم

بعد النقر على **Run** بنجاح في Supabase SQL Editor، قم بتشغيل الاستعلامات التالية للتأكد من انطباق كافة القيود:

1. **التحقق من حظر قراءة donations للعامة:**
```sql
SELECT grantee, privilege_type 
FROM information_schema.role_table_grants 
WHERE table_name = 'donations' AND grantee IN ('anon', 'public');
-- يجب أن تظهر فقط صلاحية INSERT لـ anon
```

2. **التحقق من تفعيل RLS على جميع الجداول:**
```sql
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
  AND tablename IN ('donations', 'donation_notifications', 'user_profiles', 'roles', 'user_roles', 'role_permissions');
-- يجب أن تكون قيمة rowsecurity تساوي true لجميع الجداول
```

3. **التحقق من العرض الآمن للتبرعات:**
```sql
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'public_donations_summary';
-- لا يجب أن يظهر عمود receipt_number أو donor_phone أو donor_email
```
