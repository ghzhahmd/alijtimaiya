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
  - متوافقاً تماماً مع بيانات الإنتاج دون أي حذف للجداول أو إفراغ للبيانات.
  - آمناً وقابلاً لإعادة التنفيذ المتكرر (Idempotent).
  - متوافقاً مع أنواع المعرفات `UUID` لجدولي `donations` و `donation_notifications`.
  - مزيلاً لكافة السياسات المفتوحة والقديمة المتعارضة على `user_profiles` و `donations`.
  - حاجزاً لكافة المحاولات العامة لقراءة تفاصيل المتبرعين عبر عزل جدول `donations` الأصلي وتوفير العرض الآمن `public_donations_summary`.

---

## 2. سكريبت الإحكام الأمني الشامل والترحيل (SQL Security Patch)

انسخ الكود أدناه بالكامل والصقه في نافذة **SQL Editor** داخل لوحة تحكم Supabase واضغط على **Run**:

```sql
-- ==============================================================================
-- منصة «الاجتماعية» - سكريبت الإصلاح الأمني الشامل وإحكام سياسات RLS و RBAC
-- AL-IJTIMAIAH PLATFORM - PRODUCTION SECURITY HARDENING & GRANULAR RBAC MIGRATION
-- تاريخ الإصدار: 2026-10-20 (النسخة المنقحة والمحققة)
-- ==============================================================================

-- 1. تفعيل الإضافات الأساسية
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. إزالة الامتيازات الخطرة وغير الضرورية (TRUNCATE, REFERENCES, TRIGGER)
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated, public;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE TRUNCATE, REFERENCES, TRIGGER FROM anon, authenticated;

-- 3. توحيد وضمان وجود الأدوار المعتمدة في جدول roles
INSERT INTO public.roles (id, name, slug, description, is_system)
VALUES 
  (gen_random_uuid(), 'مستخدم عادي', 'regular_user', 'مستخدم عام للمنصة دون صلاحيات إدارية', true),
  (gen_random_uuid(), 'نائب رئيس الدائرة', 'deputy_department_head', 'متابعة الخطط والاعتمادات والتقارير التشغيلية ومساندة رئيس الدائرة', true)
ON CONFLICT (slug) DO UPDATE 
SET name = EXCLUDED.name, description = EXCLUDED.description;

-- توحيد أي مسميات قديمة في user_profiles
UPDATE public.user_profiles
SET role_slug = 'deputy_department_head', updated_at = NOW()
WHERE role_slug = 'deputy_dept_head';

-- تعيين regular_user لمن ليس له دور محدد
UPDATE public.user_profiles
SET role_slug = 'regular_user', updated_at = NOW()
WHERE role_slug IS NULL OR role_slug = '';

-- 4. مواءمة إسنادات المستخدمين في جدول user_roles بصورة متسقة دون ترقية تلقائية
INSERT INTO public.user_roles (user_id, role_id)
SELECT up.id, r.id
FROM public.user_profiles up
JOIN public.roles r ON r.slug = up.role_slug
WHERE NOT EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = up.id
)
ON CONFLICT DO NOTHING;

-- 5. دوال التحقق الأمني المحددة وظيفياً (Granular Security Definer Functions)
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

-- ط) دالة التوافق الخلفي للأنظمة السابقة
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean AS $$
BEGIN
  RETURN public.can_access_admin_panel();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- 6. تأمين جدول إشعارات التبرعات (donation_notifications) وتصحيح تعارض UUID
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

CREATE INDEX IF NOT EXISTS idx_donation_notifications_donation_id 
ON public.donation_notifications(donation_id);

CREATE INDEX IF NOT EXISTS idx_donation_notifications_status 
ON public.donation_notifications(status);

ALTER TABLE public.donation_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow admins access donation notifications" ON public.donation_notifications;
DROP POLICY IF EXISTS "Admins access donation notifications" ON public.donation_notifications;
DROP POLICY IF EXISTS "Staff Manage Donation Notifications" ON public.donation_notifications;
DROP POLICY IF EXISTS "Financial staff manage notifications" ON public.donation_notifications;
DROP POLICY IF EXISTS "Financial admins manage donation notifications" ON public.donation_notifications;

CREATE POLICY "Financial admins manage donation notifications" 
ON public.donation_notifications 
FOR ALL 
TO authenticated 
USING (public.is_financial_admin())
WITH CHECK (public.is_financial_admin());

-- 7. تنظيف وإحكام سياسات RLS على جدول التبرعات (donations)
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff Manage All Donations" ON public.donations;
DROP POLICY IF EXISTS "Authenticated Staff Manage Donations" ON public.donations;
DROP POLICY IF EXISTS "Public Submit Donations" ON public.donations;
DROP POLICY IF EXISTS "Allow public donation submission" ON public.donations;
DROP POLICY IF EXISTS "Public Read Confirmed Donations" ON public.donations;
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

-- أ) سياسة إرسال التبرع العام: قيد المراجعة حصراً وبدون اعتماد ذاتي
CREATE POLICY "Public submit donations" 
ON public.donations 
FOR INSERT 
TO anon, authenticated 
WITH CHECK (
    status IN ('pending', 'verifying')
    AND verified_by IS NULL
    AND verified_at IS NULL
);

-- ب) سياسة قراءة التبرعات من الجدول الأساسي
CREATE POLICY "Authenticated select donations" 
ON public.donations 
FOR SELECT 
TO authenticated 
USING (
    (auth.uid() IS NOT NULL AND donor_id = auth.uid()::text)
    OR public.is_financial_admin()
);

-- ج) سياسة التعديل والاعتماد المالي: محصورة حصرياً بالمسؤولين الماليين
CREATE POLICY "Financial admins update donations" 
ON public.donations 
FOR UPDATE 
TO authenticated 
USING (public.is_financial_admin())
WITH CHECK (public.is_financial_admin());

-- د) سياسة الحذف: محصورة بمدير النظام والمسؤول المالي
CREATE POLICY "System and financial admins delete donations" 
ON public.donations 
FOR DELETE 
TO authenticated 
USING (public.is_system_admin() OR public.is_financial_admin());

-- 8. حماية جدول الملفات الشخصية (user_profiles) ومحفز الحقول الأمنية
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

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

CREATE POLICY "Users view own profile or system admins" 
ON public.user_profiles 
FOR SELECT 
TO authenticated 
USING (
    auth.uid() = id 
    OR public.is_system_admin()
);

CREATE POLICY "Users update own profile or system admins" 
ON public.user_profiles 
FOR UPDATE 
TO authenticated 
USING (auth.uid() = id OR public.is_system_admin())
WITH CHECK (auth.uid() = id OR public.is_system_admin());

CREATE OR REPLACE FUNCTION public.protect_user_profile_security_fields()
RETURNS trigger AS $$
BEGIN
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

-- 9. تأمين جداول الأدوار والصلاحيات (roles, user_roles, role_permissions)
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read roles" ON public.roles;
DROP POLICY IF EXISTS "Admins manage roles" ON public.roles;
DROP POLICY IF EXISTS "System admins manage roles" ON public.roles;

DROP POLICY IF EXISTS "Allow authenticated read permissions" ON public.role_permissions;
DROP POLICY IF EXISTS "Admins manage role_permissions" ON public.role_permissions;
DROP POLICY IF EXISTS "System admins manage role_permissions" ON public.role_permissions;

DROP POLICY IF EXISTS "Allow users read own roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins manage user_roles" ON public.user_roles;
DROP POLICY IF EXISTS "System admins manage user_roles" ON public.user_roles;

CREATE POLICY "Allow authenticated read roles" 
ON public.roles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated read permissions" 
ON public.role_permissions FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow users read own roles" 
ON public.user_roles FOR SELECT TO authenticated 
USING (user_id = auth.uid() OR public.is_system_admin());

CREATE POLICY "System admins manage roles" 
ON public.roles FOR ALL TO authenticated 
USING (public.is_system_admin()) WITH CHECK (public.is_system_admin());

CREATE POLICY "System admins manage user_roles" 
ON public.user_roles FOR ALL TO authenticated 
USING (public.is_system_admin()) WITH CHECK (public.is_system_admin());

CREATE POLICY "System admins manage role_permissions" 
ON public.role_permissions FOR ALL TO authenticated 
USING (public.is_system_admin()) WITH CHECK (public.is_system_admin());

-- 10. تأمين الامتيازات على مستوى الجداول (Grants & Revokes الصارمة)
REVOKE ALL ON public.donations FROM anon, public;
GRANT INSERT ON public.donations TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.donations TO authenticated;

REVOKE ALL ON public.donation_notifications FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.donation_notifications TO authenticated;

REVOKE ALL ON public.user_profiles FROM anon, public;
GRANT SELECT, UPDATE ON public.user_profiles TO authenticated;

REVOKE ALL ON public.roles, public.user_roles, public.role_permissions FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roles, public.user_roles, public.role_permissions TO authenticated;

-- 11. واجهة برمجية آمنة (Secure View) للملخصات وإحصائيات التبرعات العامة
CREATE OR REPLACE VIEW public.public_donations_summary AS
SELECT 
  id,
  receipt_number,
  CASE WHEN is_anonymous THEN 'فاعل خير' ELSE donor_name END AS donor_name,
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

-- 12. ضبط صلاحيات تنفيذ الدوال الأمنية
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
```

---

## 3. استعلامات الفحص والتحقق بعد التطبيق في Supabase SQL Editor

نفّذ الاستعلام التالي للتحقق من أن RLS مفعل وجميع السياسات تعمل بصورة متخصصة:
```sql
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN ('donations', 'donation_notifications', 'user_profiles', 'roles', 'user_roles', 'role_permissions');
```
يجب أن ترجع القيمة `true` لكافة الجداول الستة المذكورة.
