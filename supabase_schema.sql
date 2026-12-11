-- ==============================================================================
-- منصة الاجتماعية - سكريبت البنية التحتية وقاعدة البيانات (المرحلة الأولى)
-- الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
-- نظام قاعدة البيانات: PostgreSQL / Supabase
-- ==============================================================================

-- تفعيل إضافات PostgreSQL الأساسية
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 1. جدول المنظمات والمؤسسات (organizations)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    logo_url TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- إعدادات المنظمة
CREATE TABLE IF NOT EXISTS organization_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    setting_key VARCHAR(100) NOT NULL,
    setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(organization_id, setting_key)
);

-- ==============================================================================
-- 2. جداول الأدوار والصلاحيات (RBAC: roles, permissions, role_permissions)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    is_system BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    module VARCHAR(50) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY(role_id, permission_id)
);

-- ==============================================================================
-- 3. ملفات المستخدمين والأدوار (user_profiles, user_roles)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS user_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    avatar_url TEXT,
    organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT true,
    last_login_at TIMESTAMPTZ,
    role_slug VARCHAR(50) DEFAULT 'regular_user',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- الترحيل الآمن للجداول الموجودة مسبقاً
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS role_slug VARCHAR(50) DEFAULT 'regular_user';

CREATE TABLE IF NOT EXISTS user_roles (
    user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY(user_id, role_id)
);

-- ==============================================================================
-- 4. إعدادات المنصة العامة (site_settings)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS site_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    key VARCHAR(100) UNIQUE NOT NULL,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    category VARCHAR(50) DEFAULT 'general',
    description TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 5. التصنيفات الموحدة (categories)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(150) UNIQUE NOT NULL,
    module VARCHAR(50) NOT NULL DEFAULT 'pages', -- pages, media, articles, projects, campaigns
    description TEXT,
    parent_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    sort_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 6. مكتبة الوسائط (media)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS media (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    file_extension VARCHAR(20) NOT NULL,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    tags TEXT[] DEFAULT ARRAY[]::TEXT[],
    alt_text TEXT,
    uploaded_by UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    is_archived BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 7. إدارة القوائم والروابط (menus, menu_items)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS menus (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    location VARCHAR(50) UNIQUE NOT NULL, -- header, footer, mobile
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS menu_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    menu_id UUID NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    url VARCHAR(255) NOT NULL,
    target VARCHAR(20) DEFAULT '_self',
    parent_id UUID REFERENCES menu_items(id) ON DELETE CASCADE,
    sort_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 8. إدارة الصفحات الديناميكية (pages, page_sections, page_blocks, page_versions)
-- ==============================================================================
CREATE TYPE page_status_enum AS ENUM ('draft', 'review', 'approved', 'published', 'archived');

CREATE TABLE IF NOT EXISTS pages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(200) NOT NULL,
    slug VARCHAR(200) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    featured_image TEXT,
    icon VARCHAR(50),
    placement VARCHAR(50) DEFAULT 'main', -- main, header, footer, custom
    sort_order INT DEFAULT 0,
    status page_status_enum DEFAULT 'draft',
    seo_title VARCHAR(255),
    seo_description TEXT,
    seo_keywords TEXT[],
    visibility VARCHAR(50) DEFAULT 'public', -- public, authenticated, role_restricted
    allowed_roles TEXT[] DEFAULT ARRAY[]::TEXT[],
    author_id UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS page_sections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    page_id UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    sort_order INT DEFAULT 0,
    is_visible BOOLEAN DEFAULT true,
    settings JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS page_blocks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    section_id UUID NOT NULL REFERENCES page_sections(id) ON DELETE CASCADE,
    page_id UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    block_type VARCHAR(50) NOT NULL, -- hero, text, image, video, metrics, cards, gallery, faq, table, map, partners, news, project, campaign, donation, form, cta, custom
    title VARCHAR(200),
    content JSONB NOT NULL DEFAULT '{}'::jsonb,
    sort_order INT DEFAULT 0,
    is_visible BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS page_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    page_id UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    version_number INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    snapshot JSONB NOT NULL,
    created_by UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    changelog TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 9. سجل العمليات والتدقيق (audit_logs)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    user_email VARCHAR(255),
    action VARCHAR(100) NOT NULL, -- login, logout, create, update, delete, publish, change_role, etc.
    entity_type VARCHAR(100) NOT NULL, -- page, menu, media, role, setting, user
    entity_id VARCHAR(100),
    details JSONB DEFAULT '{}'::jsonb,
    status VARCHAR(50) DEFAULT 'success', -- success, failed
    ip_address VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 10. الفهارس (Indexes)
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_pages_slug ON pages(slug);
CREATE INDEX IF NOT EXISTS idx_pages_status ON pages(status);
CREATE INDEX IF NOT EXISTS idx_page_sections_page_id ON page_sections(page_id);
CREATE INDEX IF NOT EXISTS idx_page_blocks_page_id ON page_blocks(page_id);
CREATE INDEX IF NOT EXISTS idx_media_category ON media(category_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_menu_id ON menu_items(menu_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);

-- ==============================================================================
-- 11. أمان مستوى الصفوف (Row Level Security - RLS)
-- ==============================================================================
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE media ENABLE ROW LEVEL SECURITY;
ALTER TABLE menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE page_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE page_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE page_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- سياسات القراءة العامة للمحتوى المنشور
CREATE POLICY "Public read active site settings" ON site_settings FOR SELECT USING (true);
CREATE POLICY "Allow authenticated manage site_settings" ON site_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon manage site_settings" ON site_settings FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "Public read published pages" ON pages FOR SELECT USING (status = 'published');
CREATE POLICY "Public read active menus" ON menus FOR SELECT USING (is_active = true);
CREATE POLICY "Public read active menu items" ON menu_items FOR SELECT USING (is_active = true);
CREATE POLICY "Public read categories" ON categories FOR SELECT USING (is_active = true);
CREATE POLICY "Public read media" ON media FOR SELECT USING (is_archived = false);
CREATE POLICY "Public read published page sections" ON page_sections FOR SELECT USING (
    EXISTS (SELECT 1 FROM pages WHERE pages.id = page_sections.page_id AND pages.status = 'published')
);
CREATE POLICY "Public read published page blocks" ON page_blocks FOR SELECT USING (
    is_visible = true AND EXISTS (SELECT 1 FROM pages WHERE pages.id = page_blocks.page_id AND pages.status = 'published')
);

-- سياسات المستخدمين والمشرفين
CREATE POLICY "Public and Authenticated read user_profiles" ON user_profiles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Users update own profile" ON user_profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "Admins manage profiles" ON user_profiles FOR ALL TO authenticated USING (true);
CREATE POLICY "Admins full access to all tables" ON audit_logs FOR ALL TO authenticated USING (true);

-- حاوية التخزين لصور الملفات الشخصية (Supabase Storage for Avatars)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('avatars', 'avatars', true) 
ON CONFLICT (id) DO UPDATE SET public = true;

CREATE POLICY "Public Read Avatars" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY "Authenticated Upload Avatars" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars');
CREATE POLICY "Anon Upload Avatars" ON storage.objects FOR INSERT TO anon WITH CHECK (bucket_id = 'avatars');
CREATE POLICY "Users Update Avatars" ON storage.objects FOR UPDATE USING (bucket_id = 'avatars');

-- حاوية التخزين للوسائط والبودكاست والمواد الإعلامية (Supabase Storage for Media)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('media', 'media', true) 
ON CONFLICT (id) DO UPDATE SET public = true;

CREATE POLICY "Public Read Media" ON storage.objects FOR SELECT USING (bucket_id = 'media');
CREATE POLICY "Authenticated Upload Media" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'media');
CREATE POLICY "Anon Upload Media" ON storage.objects FOR INSERT TO anon WITH CHECK (bucket_id = 'media');
CREATE POLICY "Manage Media" ON storage.objects FOR ALL USING (bucket_id = 'media');

-- جدول رسائل التواصل مع الإدارة
CREATE TABLE IF NOT EXISTS contact_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reference_number VARCHAR(100),
    name VARCHAR(200) NOT NULL,
    email VARCHAR(150) NOT NULL,
    phone VARCHAR(50),
    subject VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    department VARCHAR(100) DEFAULT 'الإدارة العامة',
    status VARCHAR(50) DEFAULT 'new' CHECK (status IN ('new', 'read', 'in_progress', 'replied', 'archived')),
    reply_notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public insert contact_messages" ON contact_messages FOR INSERT WITH CHECK (true);
CREATE POLICY "Authenticated read contact_messages" ON contact_messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated manage contact_messages" ON contact_messages FOR ALL TO authenticated USING (true);

-- ==============================================================================
-- 12. البيانات الأولية النظامية (Seed Data)
-- ==============================================================================

-- إدخال الأدوار الأساسية الخمسة المعتمدة
INSERT INTO roles (name, slug, description, is_system) VALUES
('مدير النظام', 'super_admin', 'كامل الصلاحيات الفنية والإدارية والتحكم في إعدادات المنصة', true),
('مدير المنصة', 'platform_manager', 'إدارة المحتوى والمستخدمين والعمليات اليومية', true),
('رئيس الدائرة', 'department_head', 'إدارة واعتماد المحتوى والأنشطة الخاصة بالدائرة', true),
('مدير إدارة', 'division_director', 'إدارة المشاريع والمحتوى التنفيذي للإدارة', true),
('مستخدم للقراءة فقط', 'read_only', 'استعراض البيانات والتقارير دون إمكانية التعديل', true)
ON CONFLICT (slug) DO NOTHING;

-- إعدادات المنصة الرسمية
INSERT INTO site_settings (key, value, category, description) VALUES
('platform_identity', '{
    "name": "الاجتماعية",
    "motto": "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.",
    "logo_url": "/logo-reform.svg",
    "primary_color": "#0d5cde",
    "accent_color": "#c59b27",
    "email": "info@alijtimaiya.com",
    "phone": "+966110000000",
    "timezone": "Asia/Riyadh",
    "locale": "ar"
}'::jsonb, 'identity', 'الهوية الرسمية وبيانات التواصل'),
('seo_defaults', '{
    "meta_title": "الاجتماعية",
    "meta_description": "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع.",
    "canonical_url": "https://alijtimaiya.com",
    "og_image": "/logo-reform.svg",
    "robots": "index, follow"
}'::jsonb, 'seo', 'إعدادات محركات البحث الافتراضية')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
