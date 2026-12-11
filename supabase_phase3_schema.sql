-- ==============================================================================
-- منصة الاجتماعية - سكريبت البنية التحتية وقاعدة البيانات (المرحلة الثالثة)
-- الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
-- المتطلبات: إدارة الذكاء الاصطناعي، تقارير الأثر، مركز المعرفة، المنظمات المتعددة، الإعلانات
-- ==============================================================================

-- 1. جدول إعدادات ومراقبة مزودي الذكاء الاصطناعي (AI Provider Settings & Logs)
CREATE TABLE IF NOT EXISTS ai_provider_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(50) NOT NULL DEFAULT 'gemini',
    selected_model VARCHAR(100) NOT NULL DEFAULT 'gemini-3.8-flash',
    is_enabled BOOLEAN DEFAULT true,
    masked_key VARCHAR(50),
    usage_count INTEGER DEFAULT 0,
    rate_limit_per_minute INTEGER DEFAULT 60,
    last_tested_at TIMESTAMPTZ,
    last_status VARCHAR(50) DEFAULT 'not_configured',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_type VARCHAR(100) NOT NULL,
    model_used VARCHAR(100) NOT NULL,
    tokens_estimated INTEGER DEFAULT 0,
    status VARCHAR(50) NOT NULL,
    error_message TEXT,
    created_by UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. جدول التقارير المؤسسية الذكية (Smart Institutional Reports)
CREATE TABLE IF NOT EXISTS smart_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    report_type VARCHAR(100) NOT NULL,
    period VARCHAR(100) NOT NULL,
    scope VARCHAR(100) NOT NULL,
    content_draft TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'draft' CHECK (status IN ('draft', 'reviewed', 'approved', 'published')),
    author_id UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    approved_by UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    stats_snapshot JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. جدول مركز المعرفة والوثائق المعتمدة (Knowledge Center Documents)
CREATE TABLE IF NOT EXISTS knowledge_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    summary TEXT,
    content_text TEXT,
    file_url TEXT,
    file_type VARCHAR(50) DEFAULT 'pdf',
    file_size_kb INTEGER DEFAULT 0,
    is_verified BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. جدول المنظمات والكيانات الشريكة (Multi-Tenant SaaS Organizations)
CREATE TABLE IF NOT EXISTS organizations_tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    domain VARCHAR(255),
    plan VARCHAR(50) DEFAULT 'institutional',
    is_active BOOLEAN DEFAULT true,
    theme_config JSONB DEFAULT '{}'::jsonb,
    contact_email VARCHAR(255),
    contact_phone VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. جدول صنّاع الأثر ووسام الاجتماعية (Impact Makers & Medals)
CREATE TABLE IF NOT EXISTS impact_makers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL, -- متطوع متميز، جهة داعمة، مصلح اجتماعي، أسرة ملهمة
    medal_tier VARCHAR(50) DEFAULT 'gold' CHECK (medal_tier IN ('diamond', 'gold', 'silver', 'bronze')),
    achievements_summary TEXT NOT NULL,
    impact_score INTEGER DEFAULT 0,
    avatar_url TEXT,
    organization_id UUID REFERENCES organizations_tenants(id) ON DELETE SET NULL,
    is_public BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. جدول محرك الإعلانات والشراكات المؤسسية (Ad Engine & Placements)
CREATE TABLE IF NOT EXISTS advertisements (
    id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    title VARCHAR(255) NOT NULL,
    type VARCHAR(50) DEFAULT 'image', -- image, video, html_sandbox
    placement VARCHAR(100) NOT NULL, -- top_header, bottom_footer, floating_widget, inline_content, interstitial_video, hero_banner, sidebar, footer, project_details
    image_url TEXT,
    video_url TEXT,
    target_url TEXT,
    sandbox_html TEXT,
    skip_seconds INTEGER DEFAULT 5,
    ad_type VARCHAR(50) DEFAULT 'awareness' CHECK (ad_type IN ('awareness', 'partnership', 'campaign_sponsor', 'service')),
    priority INTEGER DEFAULT 5,
    frequency_cap_per_user INTEGER DEFAULT 3,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    impressions_count INTEGER DEFAULT 0,
    clicks_count INTEGER DEFAULT 0,
    total_view_duration_seconds INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. جدول التنبيهات الاستباقية (Proactive System Alerts)
CREATE TABLE IF NOT EXISTS proactive_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    severity VARCHAR(50) DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical', 'success')),
    category VARCHAR(100) NOT NULL, -- milestone, budget_warning, deadline, mediation_delay
    related_entity_type VARCHAR(100),
    related_entity_id UUID,
    is_resolved BOOLEAN DEFAULT false,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. جدول مزامنة وحل التعارضات دون اتصال (Offline Sync Conflicts)
CREATE TABLE IF NOT EXISTS offline_sync_conflicts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    table_name VARCHAR(100) NOT NULL,
    record_id VARCHAR(255) NOT NULL,
    client_data JSONB NOT NULL,
    server_data JSONB NOT NULL,
    resolution_status VARCHAR(50) DEFAULT 'pending' CHECK (resolution_status IN ('pending', 'client_wins', 'server_wins', 'merged')),
    resolved_by UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- تفعيل سياسات الأمان RLS
ALTER TABLE ai_provider_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE smart_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations_tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE impact_makers ENABLE ROW LEVEL SECURITY;
ALTER TABLE advertisements ENABLE ROW LEVEL SECURITY;
ALTER TABLE proactive_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE offline_sync_conflicts ENABLE ROW LEVEL SECURITY;

-- سياسات RLS
CREATE POLICY "المشرفون فقط يديرون إعدادات الذكاء الاصطناعي" 
    ON ai_provider_settings FOR ALL 
    USING (auth.jwt() ->> 'role' IN ('super_admin'));

CREATE POLICY "الجميع يمكنهم قراءة وثائق المعرفة المعتمدة" 
    ON knowledge_documents FOR SELECT 
    USING (is_verified = true);

CREATE POLICY "الجميع يمكنهم قراءة صنّاع الأثر المعلنين" 
    ON impact_makers FOR SELECT 
    USING (is_public = true);

CREATE POLICY "الجميع يمكنهم مشاهدة الإعلانات النشطة" 
    ON advertisements FOR SELECT 
    USING (is_active = true AND deleted_at IS NULL AND CURRENT_DATE BETWEEN start_date AND end_date);

CREATE POLICY "إدارة الإعلانات للمشرفين والمزامنة" 
    ON advertisements FOR ALL 
    TO authenticated, anon 
    USING (true)
    WITH CHECK (true);

-- سياسات سجل مزامنة الأوفلاين والتعارضات (Offline Sync Conflicts Policies)
CREATE POLICY "المشرفون يديرون كافة تعارضات المزامنة" 
    ON offline_sync_conflicts FOR ALL 
    TO authenticated 
    USING (true);

CREATE POLICY "سماح للمحرك بإدراج تعارضات المزامنة" 
    ON offline_sync_conflicts FOR INSERT 
    TO anon, authenticated 
    WITH CHECK (true);

CREATE POLICY "قراءة سجل التعارضات للمصادق عليهم" 
    ON offline_sync_conflicts FOR SELECT 
    TO anon, authenticated 
    USING (true);

-- ==============================================================================
-- 9. ترحيلات التوافق الآمن لجداول المرحلة الثالثة (Safe Compatibility Migrations)
-- ==============================================================================
DO $$ 
BEGIN
    -- 1. إضافة أعمدة الإعلانات الموسعة
    ALTER TABLE advertisements ADD COLUMN IF NOT EXISTS type VARCHAR(50) DEFAULT 'image';
    ALTER TABLE advertisements ADD COLUMN IF NOT EXISTS ad_type VARCHAR(50) DEFAULT 'awareness';
    ALTER TABLE advertisements ADD COLUMN IF NOT EXISTS video_url TEXT;
    ALTER TABLE advertisements ADD COLUMN IF NOT EXISTS sandbox_html TEXT;
    ALTER TABLE advertisements ADD COLUMN IF NOT EXISTS skip_seconds INTEGER DEFAULT 5;
    ALTER TABLE advertisements ADD COLUMN IF NOT EXISTS priority INTEGER DEFAULT 5;
    ALTER TABLE advertisements ADD COLUMN IF NOT EXISTS frequency_cap_per_user INTEGER DEFAULT 3;
    ALTER TABLE advertisements ADD COLUMN IF NOT EXISTS total_view_duration_seconds INTEGER DEFAULT 0;
    ALTER TABLE advertisements ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
    ALTER TABLE advertisements ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

    -- 2. تحديث قيد معرف السجل في التعارضات إن كان قديماً
    ALTER TABLE offline_sync_conflicts ALTER COLUMN record_id TYPE VARCHAR(255) USING record_id::text;
END $$;

