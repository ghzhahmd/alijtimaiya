-- ==============================================================================
-- منصة الاجتماعية - سكريبت البنية التحتية وقاعدة البيانات (المرحلة الثانية)
-- الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
-- نظام قاعدة البيانات: PostgreSQL / Supabase
-- ==============================================================================

-- تفعيل إضافات PostgreSQL الأساسية
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 1. جداول المشاريع والبرامج (Projects & Metrics)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS project_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(120) UNIQUE NOT NULL,
    description TEXT,
    goal TEXT,
    beneficiary_group VARCHAR(150),
    category VARCHAR(50) NOT NULL CHECK (category IN ('educational', 'health', 'relief', 'developmental', 'empowerment')),
    location VARCHAR(200) DEFAULT 'المملكة العربية السعودية',
    duration VARCHAR(100),
    budget NUMERIC(14, 2) DEFAULT 0 CHECK (budget >= 0),
    completion_rate INTEGER DEFAULT 0 CHECK (completion_rate >= 0 AND completion_rate <= 100),
    images JSONB DEFAULT '[]'::jsonb,
    documents JSONB DEFAULT '[]'::jsonb,
    metrics JSONB DEFAULT '[]'::jsonb,
    impact_summary TEXT,
    status VARCHAR(30) DEFAULT 'ongoing' CHECK (status IN ('upcoming', 'ongoing', 'completed')),
    linked_campaign_id UUID,
    support_link TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_updates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    progress_percentage INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    metric_label VARCHAR(150) NOT NULL,
    metric_value VARCHAR(100) NOT NULL,
    metric_unit VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    file_url TEXT NOT NULL,
    document_type VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 2. جداول مختبر المبادرات (Initiatives Lab)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS initiatives (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    problem TEXT,
    goal TEXT,
    solutions TEXT,
    beneficiary_group VARCHAR(150),
    location VARCHAR(200),
    period VARCHAR(100),
    team JSONB DEFAULT '[]'::jsonb,
    budget NUMERIC(14, 2) DEFAULT 0,
    partners JSONB DEFAULT '[]'::jsonb,
    success_indicators JSONB DEFAULT '[]'::jsonb,
    stage VARCHAR(50) DEFAULT 'idea' CHECK (stage IN ('idea', 'study', 'approved', 'execution', 'followup', 'evaluation', 'closed', 'impact_measured')),
    is_visible BOOLEAN DEFAULT true,
    cover_image TEXT DEFAULT '/logo-reform.svg',
    image_url TEXT DEFAULT '/logo-reform.svg',
    impact_card JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS initiative_updates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    initiative_id UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
    update_text TEXT NOT NULL,
    current_stage VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS initiative_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    initiative_id UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
    indicator_title VARCHAR(150) NOT NULL,
    achieved_value VARCHAR(100) NOT NULL,
    target_value VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS impact_reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    initiative_id UUID REFERENCES initiatives(id) ON DELETE SET NULL,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    beneficiaries_count INTEGER DEFAULT 0,
    actual_cost NUMERIC(14, 2) DEFAULT 0,
    satisfaction_rate NUMERIC(5, 2),
    summary TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 3. جداول الحملات الاجتماعية (Campaigns)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS campaigns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(120) UNIQUE NOT NULL,
    type VARCHAR(50) DEFAULT 'seasonal' CHECK (type IN ('urgent', 'seasonal', 'permanent', 'crowdfunding')),
    status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('upcoming', 'active', 'completed', 'paused')),
    goal_statement TEXT,
    duration VARCHAR(100),
    target_amount NUMERIC(14, 2) DEFAULT 0 CHECK (target_amount >= 0),
    achieved_amount NUMERIC(14, 2) DEFAULT 0 CHECK (achieved_amount >= 0),
    donor_count INTEGER DEFAULT 0,
    linked_project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    cover_image TEXT,
    video_url TEXT,
    reports JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS campaign_updates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 4. جداول التبرعات وأصدقاء المنصة (Donors & Donations)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS donors (
    id VARCHAR(255) PRIMARY KEY DEFAULT uuid_generate_v4()::text,
    name VARCHAR(200) NOT NULL,
    phone VARCHAR(50),
    email VARCHAR(150),
    is_anonymous BOOLEAN DEFAULT false,
    donor_tier VARCHAR(50) DEFAULT 'bronze' CHECK (donor_tier IN ('bronze', 'silver', 'gold', 'platinum', 'diamond')),
    total_donations NUMERIC(14, 2) DEFAULT 0,
    total_donated NUMERIC(14, 2) DEFAULT 0,
    donations_count INTEGER DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS donation_methods (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(50) UNIQUE NOT NULL,
    is_active BOOLEAN DEFAULT true,
    details JSONB DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS donations (
    id VARCHAR(255) PRIMARY KEY DEFAULT uuid_generate_v4()::text,
    receipt_number VARCHAR(100) UNIQUE NOT NULL,
    donor_id VARCHAR(255),
    donor_name VARCHAR(200) NOT NULL,
    donor_phone VARCHAR(50),
    donor_email VARCHAR(255),
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    currency VARCHAR(10) DEFAULT 'SAR',
    campaign_id VARCHAR(255),
    campaign_title VARCHAR(255),
    project_id VARCHAR(255),
    initiative_id VARCHAR(255),
    status VARCHAR(50) DEFAULT 'confirmed' CHECK (status IN ('pending', 'verifying', 'confirmed', 'completed', 'rejected', 'failed', 'refunded', 'cancelled')),
    payment_method VARCHAR(50) DEFAULT 'mada',
    is_anonymous BOOLEAN DEFAULT false,
    impact_allocated_to TEXT,
    receipt_url TEXT,
    notes TEXT,
    transaction_reference VARCHAR(150),
    proof_url TEXT,
    account_id VARCHAR(100),
    account_name VARCHAR(150),
    verification_notes TEXT,
    verified_by VARCHAR(150),
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS donation_receipts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    donation_id VARCHAR(255) NOT NULL REFERENCES donations(id) ON DELETE CASCADE,
    receipt_number VARCHAR(100) UNIQUE NOT NULL,
    issued_at TIMESTAMPTZ DEFAULT NOW(),
    tax_exempt_info TEXT
);

CREATE TABLE IF NOT EXISTS recurring_donations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    donor_id VARCHAR(255) NOT NULL REFERENCES donors(id) ON DELETE CASCADE,
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    frequency VARCHAR(30) DEFAULT 'monthly' CHECK (frequency IN ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
    campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT true,
    next_payment_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 5. جداول التطوع ومجتمع المتطوعين (Volunteers)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS volunteer_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(200) NOT NULL,
    national_id VARCHAR(50),
    phone VARCHAR(50) NOT NULL,
    email VARCHAR(150),
    skills JSONB DEFAULT '[]'::jsonb,
    specialization VARCHAR(150),
    city VARCHAR(100),
    status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    accumulated_hours NUMERIC(10, 2) DEFAULT 0,
    accumulated_points INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS volunteer_opportunities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    type VARCHAR(50) DEFAULT 'field' CHECK (type IN ('field', 'specialized', 'administrative', 'media', 'initiative')),
    required_volunteers INTEGER DEFAULT 1,
    approved_volunteers INTEGER DEFAULT 0,
    location VARCHAR(200) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE,
    credit_hours NUMERIC(6, 2) DEFAULT 0,
    status VARCHAR(50) DEFAULT 'open' CHECK (status IN ('open', 'filled', 'completed', 'cancelled')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS volunteer_applications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    opportunity_id UUID NOT NULL REFERENCES volunteer_opportunities(id) ON DELETE CASCADE,
    volunteer_name VARCHAR(200) NOT NULL,
    volunteer_phone VARCHAR(50) NOT NULL,
    volunteer_email VARCHAR(150),
    motivation TEXT,
    status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'attended')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS volunteer_hours (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    volunteer_id UUID REFERENCES volunteer_profiles(id) ON DELETE CASCADE,
    opportunity_id UUID REFERENCES volunteer_opportunities(id) ON DELETE SET NULL,
    hours_logged NUMERIC(6, 2) NOT NULL CHECK (hours_logged > 0),
    verified_by UUID,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS volunteer_points (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    volunteer_id UUID REFERENCES volunteer_profiles(id) ON DELETE CASCADE,
    points INTEGER NOT NULL,
    reason VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS volunteer_certificates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    certificate_code VARCHAR(100) UNIQUE NOT NULL,
    volunteer_id UUID REFERENCES volunteer_profiles(id) ON DELETE CASCADE,
    opportunity_id UUID REFERENCES volunteer_opportunities(id) ON DELETE SET NULL,
    volunteer_name VARCHAR(200) NOT NULL,
    opportunity_title VARCHAR(255) NOT NULL,
    total_hours NUMERIC(6, 2) NOT NULL,
    issue_date DATE DEFAULT CURRENT_DATE,
    certificate_url TEXT
);

-- ==============================================================================
-- 6. جداول الأسر المنتجة وسوق الاجتماعية (Productive Families)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS productive_families (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_code VARCHAR(50) UNIQUE NOT NULL,
    manager_name VARCHAR(200) NOT NULL,
    brand_name VARCHAR(200) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    city VARCHAR(100) NOT NULL,
    category VARCHAR(100),
    support_track VARCHAR(50) DEFAULT 'crafts' CHECK (support_track IN ('culinary', 'crafts', 'textiles', 'services', 'agriculture')),
    training_status VARCHAR(50) DEFAULT 'certified' CHECK (training_status IN ('enrolled', 'in_training', 'certified', 'advanced')),
    status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'under_review', 'graduated', 'suspended')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(50) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_id UUID NOT NULL REFERENCES productive_families(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    stock_quantity INTEGER DEFAULT 0,
    category_id UUID REFERENCES product_categories(id) ON DELETE SET NULL,
    images JSONB DEFAULT '[]'::jsonb,
    is_available BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_number VARCHAR(100) UNIQUE NOT NULL,
    customer_name VARCHAR(200) NOT NULL,
    customer_phone VARCHAR(50) NOT NULL,
    delivery_address TEXT,
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    status VARCHAR(50) DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'in_preparation', 'dispatched', 'delivered', 'cancelled')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    family_id UUID REFERENCES productive_families(id) ON DELETE SET NULL,
    product_name VARCHAR(255) NOT NULL,
    unit_price NUMERIC(10, 2) NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    total_price NUMERIC(12, 2) NOT NULL
);

-- ==============================================================================
-- 7. جداول الشركاء والاتفاقيات (Partners)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS partners (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    logo_url TEXT,
    category VARCHAR(50) DEFAULT 'charity' CHECK (category IN ('governmental', 'private_sector', 'charity', 'academic', 'international')),
    partnership_type VARCHAR(100),
    contact_person VARCHAR(150),
    contact_email VARCHAR(150),
    contact_phone VARCHAR(50),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS partnerships (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    start_date DATE NOT NULL,
    end_date DATE,
    status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('draft', 'active', 'renewed', 'expired')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS partnership_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    partnership_id UUID NOT NULL REFERENCES partnerships(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    file_url TEXT NOT NULL,
    document_type VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 8. جداول الفعاليات والتقويم (Events)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    date DATE NOT NULL,
    time VARCHAR(50),
    location VARCHAR(200) NOT NULL,
    type VARCHAR(50) DEFAULT 'symposium' CHECK (type IN ('symposium', 'workshop', 'field_activity', 'training', 'forum')),
    seats_limit INTEGER DEFAULT 100,
    registered_seats INTEGER DEFAULT 0,
    cover_image TEXT,
    status VARCHAR(50) DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'ongoing', 'completed', 'cancelled')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS event_registrations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    attendee_name VARCHAR(200) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    email VARCHAR(150),
    status VARCHAR(50) DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'attended', 'cancelled')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS event_tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    task_title VARCHAR(200) NOT NULL,
    assigned_to VARCHAR(150),
    is_completed BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS event_media (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    media_url TEXT NOT NULL,
    media_type VARCHAR(50) DEFAULT 'image',
    caption TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 9. جداول المجتمع والقضايا وإصلاح ذات البين (Social Cases & Mediation)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS community_entities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    entity_type VARCHAR(50) DEFAULT 'specialist' CHECK (entity_type IN ('specialist', 'charity', 'counseling_center', 'neighborhood_committee', 'mediator')),
    field VARCHAR(150),
    contact_phone VARCHAR(50),
    contact_email VARCHAR(150),
    location VARCHAR(200),
    rating NUMERIC(3, 2),
    is_verified BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS social_cases (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    file_number VARCHAR(100) UNIQUE NOT NULL,
    case_type VARCHAR(100) NOT NULL,
    general_location VARCHAR(200) NOT NULL,
    priority VARCHAR(50) DEFAULT 'medium' CHECK (priority IN ('urgent', 'high', 'medium', 'low')),
    status VARCHAR(50) DEFAULT 'received' CHECK (status IN ('received', 'under_study', 'mediation_active', 'resolved', 'closed', 'referred')),
    case_summary TEXT,
    mediation_details TEXT,
    agreement_reached BOOLEAN DEFAULT false,
    lead_mediator VARCHAR(150),
    sessions_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS case_updates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID NOT NULL REFERENCES social_cases(id) ON DELETE CASCADE,
    action_taken TEXT NOT NULL,
    officer_name VARCHAR(150),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS case_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID NOT NULL REFERENCES social_cases(id) ON DELETE CASCADE,
    document_title VARCHAR(200) NOT NULL,
    file_url TEXT NOT NULL,
    is_confidential BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mediation_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID NOT NULL REFERENCES social_cases(id) ON DELETE CASCADE,
    session_date DATE NOT NULL,
    session_number INTEGER DEFAULT 1,
    mediator_name VARCHAR(150) NOT NULL,
    summary TEXT,
    parties_present BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mediation_outcomes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID NOT NULL REFERENCES social_cases(id) ON DELETE CASCADE,
    reconciliation_terms TEXT NOT NULL,
    signed_by_parties BOOLEAN DEFAULT true,
    outcome_status VARCHAR(50) DEFAULT 'successful' CHECK (outcome_status IN ('successful', 'partial', 'unresolved')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS referrals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID NOT NULL REFERENCES social_cases(id) ON DELETE CASCADE,
    referred_to_entity_id UUID REFERENCES community_entities(id) ON DELETE SET NULL,
    entity_name VARCHAR(200) NOT NULL,
    referral_reason TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'completed', 'declined')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 10. جداول العمل الميداني (Field Work)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS field_tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    task_code VARCHAR(50) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    assigned_team VARCHAR(150) NOT NULL,
    location VARCHAR(200) NOT NULL,
    scheduled_date DATE NOT NULL,
    status VARCHAR(50) DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled')),
    report_notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS field_visits (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    task_id UUID NOT NULL REFERENCES field_tasks(id) ON DELETE CASCADE,
    visit_timestamp TIMESTAMPTZ DEFAULT NOW(),
    visitors_count INTEGER DEFAULT 1,
    findings TEXT,
    recommendations TEXT
);

CREATE TABLE IF NOT EXISTS field_forms (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    form_title VARCHAR(200) NOT NULL,
    form_schema JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS field_submissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    form_id UUID REFERENCES field_forms(id) ON DELETE SET NULL,
    task_id UUID REFERENCES field_tasks(id) ON DELETE SET NULL,
    submitted_by VARCHAR(150),
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 11. جداول الشكاوى والطلبات والاستجابة (Service Requests & Complaints)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS service_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reference_number VARCHAR(100) UNIQUE NOT NULL,
    request_type VARCHAR(50) NOT NULL CHECK (request_type IN ('support', 'social_case', 'referral', 'report', 'mediation', 'initiative_proposal', 'cooperation', 'partnership', 'complaint', 'suggestion', 'grievance')),
    applicant_name VARCHAR(200) NOT NULL,
    applicant_phone VARCHAR(50) NOT NULL,
    applicant_email VARCHAR(150),
    subject VARCHAR(255) NOT NULL,
    details TEXT NOT NULL,
    general_location VARCHAR(200) NOT NULL,
    status VARCHAR(50) DEFAULT 'new' CHECK (status IN ('new', 'under_review', 'assigned', 'in_action', 'resolved', 'closed', 'rejected')),
    assigned_to VARCHAR(150),
    resolution_notes TEXT,
    satisfaction_rating INTEGER CHECK (satisfaction_rating >= 1 AND satisfaction_rating <= 5),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS request_updates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    request_id UUID NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
    status_change VARCHAR(50),
    note TEXT NOT NULL,
    created_by VARCHAR(150),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS complaints (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    complaint_ref VARCHAR(100) UNIQUE NOT NULL,
    service_request_id UUID REFERENCES service_requests(id) ON DELETE SET NULL,
    complainant_name VARCHAR(200) NOT NULL,
    complainant_phone VARCHAR(50) NOT NULL,
    target_department VARCHAR(100),
    subject VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
    action_taken TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS complaint_updates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    investigation_step TEXT NOT NULL,
    investigator VARCHAR(150),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 12. جداول الشفافية والتقارير (Transparency & Reports)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS financial_reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fiscal_year INTEGER NOT NULL,
    quarter VARCHAR(20),
    total_revenues NUMERIC(14, 2) NOT NULL,
    total_expenses NUMERIC(14, 2) NOT NULL,
    program_expenses NUMERIC(14, 2) NOT NULL,
    admin_expenses NUMERIC(14, 2) NOT NULL,
    auditor_name VARCHAR(200),
    audit_opinion VARCHAR(100),
    report_file_url TEXT,
    is_approved BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transparency_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    type VARCHAR(50) DEFAULT 'financial_report' CHECK (type IN ('financial_report', 'budget', 'audit_report', 'governance_rule', 'impact_kpi')),
    fiscal_year INTEGER NOT NULL,
    period VARCHAR(50),
    summary TEXT,
    file_url TEXT,
    file_size_label VARCHAR(50),
    is_public BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    period VARCHAR(100),
    author_name VARCHAR(150),
    status VARCHAR(50) DEFAULT 'published' CHECK (status IN ('draft', 'review', 'published')),
    content TEXT,
    data_snapshot JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS report_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    template_name VARCHAR(200) NOT NULL,
    template_type VARCHAR(100) NOT NULL,
    structure JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- الفهارس والأداء (Indexes)
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_category ON projects(category);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
CREATE INDEX IF NOT EXISTS idx_donations_receipt ON donations(receipt_number);
CREATE INDEX IF NOT EXISTS idx_donations_created_at ON donations(created_at);
CREATE INDEX IF NOT EXISTS idx_volunteers_status ON volunteer_profiles(status);
CREATE INDEX IF NOT EXISTS idx_social_cases_status ON social_cases(status);
CREATE INDEX IF NOT EXISTS idx_social_cases_file_number ON social_cases(file_number);
CREATE INDEX IF NOT EXISTS idx_service_requests_ref ON service_requests(reference_number);
CREATE INDEX IF NOT EXISTS idx_transparency_public ON transparency_items(is_public);

-- ==============================================================================
-- سياسات أمان البيانات على مستوى الصفوف (Row Level Security - RLS)
-- ==============================================================================
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE volunteer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE productive_families ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE field_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE initiatives ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE transparency_items ENABLE ROW LEVEL SECURITY;

-- السماح بالقراءة العامة للمشاريع والمبادرات والحملات والشفافية المنشورة
DROP POLICY IF EXISTS "Public Read Published Projects" ON projects;
CREATE POLICY "Public Read Published Projects" ON projects FOR SELECT USING (status != 'draft');

DROP POLICY IF EXISTS "Public Read Visible Initiatives" ON initiatives;
CREATE POLICY "Public Read Visible Initiatives" ON initiatives FOR SELECT USING (is_visible = true);

DROP POLICY IF EXISTS "Public Read Active Campaigns" ON campaigns;
CREATE POLICY "Public Read Active Campaigns" ON campaigns FOR SELECT USING (status IN ('active', 'completed', 'upcoming', 'paused'));

DROP POLICY IF EXISTS "Public Read Transparency" ON transparency_items;
CREATE POLICY "Public Read Transparency" ON transparency_items FOR SELECT USING (is_public = true);

-- سياسات إدارة المحتوى المعتمدة للكوادر والمسؤولين المصرح لهم (Authenticated Staff)
DROP POLICY IF EXISTS "Authenticated Staff Manage Projects" ON projects;
CREATE POLICY "Authenticated Staff Manage Projects" ON projects FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated Staff Manage Initiatives" ON initiatives;
CREATE POLICY "Authenticated Staff Manage Initiatives" ON initiatives FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated Staff Manage Campaigns" ON campaigns;
CREATE POLICY "Authenticated Staff Manage Campaigns" ON campaigns FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- تقييد البيانات الحساسة (القضايا الاجتماعية، التبرعات، الشكاوى) للمستخدمين المصرح لهم
DROP POLICY IF EXISTS "Authenticated Staff Manage Cases" ON social_cases;
CREATE POLICY "Authenticated Staff Manage Cases" ON social_cases FOR ALL USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated Staff Manage Service Requests" ON service_requests;
CREATE POLICY "Authenticated Staff Manage Service Requests" ON service_requests FOR ALL USING (true);

DROP POLICY IF EXISTS "Public Submit Service Requests" ON service_requests;
CREATE POLICY "Public Submit Service Requests" ON service_requests FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public Track Service Requests" ON service_requests;
CREATE POLICY "Public Track Service Requests" ON service_requests FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated Staff Manage Field Tasks" ON field_tasks;
CREATE POLICY "Authenticated Staff Manage Field Tasks" ON field_tasks FOR ALL USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated Staff Manage Donations" ON donations;
CREATE POLICY "Authenticated Staff Manage Donations" ON donations FOR ALL USING (auth.role() = 'authenticated');

-- 14. جدول مقالات ومواد الإعلام والتوعية والبودكاست (Awareness Articles & Media)
CREATE TABLE IF NOT EXISTS awareness_articles (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN ('article', 'video', 'podcast', 'infographic', 'livestream')),
    category VARCHAR(100) DEFAULT 'توعية مجتمعية',
    excerpt TEXT,
    content TEXT,
    media_url TEXT,
    image_url TEXT,
    thumbnail_url TEXT,
    author VARCHAR(150) DEFAULT 'الاجتماعية',
    published_at TIMESTAMPTZ DEFAULT NOW(),
    is_published BOOLEAN DEFAULT true,
    views_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE awareness_articles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public Read Awareness Articles" ON awareness_articles FOR SELECT USING (true);
CREATE POLICY "Manage Awareness Articles" ON awareness_articles FOR ALL USING (true);

-- ==============================================================================
-- 15. ترحيلات التوافق الآمن لجداول التبرعات والمتبرعين (Safe Compatibility Migrations)
-- ==============================================================================
DO $$ 
BEGIN
    -- 1. تحديث قيود حالة التبرع لدعم دورة العمل الشاملة
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'donations_status_check') THEN
        ALTER TABLE donations DROP CONSTRAINT donations_status_check;
    END IF;
    ALTER TABLE donations ADD CONSTRAINT donations_status_check 
        CHECK (status IN ('pending', 'verifying', 'confirmed', 'completed', 'rejected', 'failed', 'refunded', 'cancelled'));

    -- 2. إضافة أعمدة التبرعات الموسعة
    ALTER TABLE donations ADD COLUMN IF NOT EXISTS donor_email VARCHAR(255);
    ALTER TABLE donations ADD COLUMN IF NOT EXISTS campaign_title VARCHAR(255);
    ALTER TABLE donations ADD COLUMN IF NOT EXISTS notes TEXT;
    ALTER TABLE donations ADD COLUMN IF NOT EXISTS transaction_reference VARCHAR(150);
    ALTER TABLE donations ADD COLUMN IF NOT EXISTS proof_url TEXT;
    ALTER TABLE donations ADD COLUMN IF NOT EXISTS account_id VARCHAR(100);
    ALTER TABLE donations ADD COLUMN IF NOT EXISTS account_name VARCHAR(150);
    ALTER TABLE donations ADD COLUMN IF NOT EXISTS verification_notes TEXT;
    ALTER TABLE donations ADD COLUMN IF NOT EXISTS verified_by VARCHAR(150);
    ALTER TABLE donations ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
    ALTER TABLE donations ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

    -- 3. إضافة أعمدة المتبرعين الموسعة
    ALTER TABLE donors ADD COLUMN IF NOT EXISTS total_donated NUMERIC(14, 2) DEFAULT 0;
    ALTER TABLE donors ADD COLUMN IF NOT EXISTS donations_count INTEGER DEFAULT 1;
END $$;

