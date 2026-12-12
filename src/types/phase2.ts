/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * تعريفات نماذج المرحلة الثانية - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

// ==============================================================================
// 1. المشاريع والبرامج (Projects)
// ==============================================================================
export type ProjectStatus = 'upcoming' | 'ongoing' | 'completed';
export type ProjectCategory = 'educational' | 'health' | 'relief' | 'developmental' | 'empowerment';

export interface Project {
  id: string;
  title: string;
  slug: string;
  description: string;
  goal: string;
  beneficiary_group: string;
  category: ProjectCategory;
  location: string;
  duration: string;
  budget: number;
  completion_rate: number; // 0 - 100
  images: string[];
  documents: { title: string; url: string; type: string }[];
  metrics: { label: string; value: string; unit?: string }[];
  impact_summary?: string;
  status: ProjectStatus;
  linked_campaign_id?: string;
  support_link?: string;
  image_url?: string;
  is_visible?: boolean;
  show_social_share?: boolean;
  share_id?: number;
  deleted_at?: string;
  created_at: string;
  updated_at: string;
}

// ==============================================================================
// 2. مختبر المبادرات (Initiatives Lab)
// ==============================================================================
export type InitiativeStage = 
  | 'idea' 
  | 'study' 
  | 'approved' 
  | 'execution' 
  | 'followup' 
  | 'evaluation' 
  | 'closed' 
  | 'impact_measured';

export interface Initiative {
  id: string;
  name: string;
  problem: string;
  goal: string;
  solutions: string;
  beneficiary_group: string;
  location: string;
  period: string;
  team: string[];
  budget: number;
  partners: string[];
  success_indicators: string[];
  stage: InitiativeStage;
  is_visible?: boolean;
  show_social_share?: boolean;
  share_id?: number;
  cover_image?: string;
  image_url?: string;
  // بطاقة أثر المبادرة
  impact_card?: {
    completion_rate: number;
    beneficiaries_count: number;
    actual_cost: number;
    outputs: string[];
    results: string[];
    impact_statement: string;
    beneficiary_satisfaction: number; // percentage
    sustainability_rating: string;
  };
  deleted_at?: string;
  created_at: string;
  updated_at: string;
}

// ==============================================================================
// 3. الحملات (Campaigns)
// ==============================================================================
export type CampaignType =
  | 'urgent'
  | 'disaster'
  | 'seasonal'
  | 'permanent'
  | 'crowdfunding'
  | 'social_solidarity'
  | 'medical'
  | 'sponsorship'
  | 'charity_project'
  | 'ongoing_charity'
  | 'humanitarian'
  | 'emergency'
  | 'other'
  | (string & {});

export type CampaignStatus = 'upcoming' | 'active' | 'completed' | 'paused';

export interface CampaignTypeItem {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
  is_custom?: boolean;
  created_at?: string;
}

export interface Campaign {
  id: string;
  title: string;
  slug: string;
  type: CampaignType;
  status: CampaignStatus;
  goal_statement: string;
  duration: string;
  target_amount: number;
  achieved_amount: number;
  donor_count: number;
  linked_project_id?: string;
  start_date?: string;
  end_date?: string;
  cover_image?: string;
  video_url?: string;
  reports?: any[];
  image_url?: string;
  is_visible?: boolean;
  deleted_at?: string;
  // الوسم الترويجي للبطاقة (تحكم الأدمن الكامل في إظهار/إخفاء/تعديل/حذف وسم إغاثة عاجلة)
  badge_label?: string;
  show_badge?: boolean;
  show_social_share?: boolean;
  share_id?: number;
  custom_type_label?: string;
  created_at: string;
  updated_at: string;
}

// ==============================================================================
// 4. التبرعات والتبرعات الدورية (Donations & Recurring)
// ==============================================================================
export type DonationMethod = 'online' | 'bank_transfer' | 'e_wallet' | 'cash' | (string & {});
export type DonationStatus = 'pending' | 'verifying' | 'confirmed' | 'rejected' | 'cancelled';
export type RecurringFrequency = 'monthly' | 'quarterly' | 'yearly';

export interface DonationMethodItem {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
  details?: {
    bank_name?: string;
    account_number?: string;
    iban?: string;
    account_holder?: string;
    instructions?: string;
    icon?: string;
    category?: string;
    [key: string]: any;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface Donor {
  id: string;
  name: string;
  email: string;
  phone?: string;
  is_anonymous: boolean;
  total_donated: number;
  donations_count: number;
  created_at: string;
}

export type DonationCurrency = 'YER' | 'SAR' | 'USD';

export interface DonationTransferAccount {
  id: string;
  name: string; // اسم الحساب المعروض (مثل: حساب كريمي جوال، بنك الشرق)
  account_number: string; // رقم الحساب أو الآيبان
  beneficiary_name?: string; // اسم صاحب الحساب أو الجهة المستفيدة (اختياري)
  account_type: 'kuraimi' | 'bank_account' | 'e_wallet' | 'cash' | 'other';
  currency: DonationCurrency; // العملة: YER, SAR, USD
  instructions?: string; // تعليمات التحويل
  is_active: boolean; // مفعل / معطل
  is_default?: boolean; // الحساب الافتراضي
  order_index: number; // ترتيب العرض
  require_receipt?: 'default' | 'mandatory' | 'optional'; // إلزامية إرفاق السند
  created_at: string;
  updated_at: string;
}

export interface DonationPlatformSettings {
  default_currency: DonationCurrency;
  allowed_currencies: DonationCurrency[];
  receipt_requirement: 'mandatory' | 'optional'; // إلزامية إرفاق السند (إجباري أو اختياري)
}

export interface Donation {
  id: string;
  receipt_number: string;
  donor_id?: string;
  donor_name: string;
  donor_phone?: string;
  donor_email?: string;
  amount: number;
  campaign_id?: string;
  campaign_title?: string;
  project_id?: string;
  initiative_id?: string;
  impact_allocated_to?: string;
  payment_method: DonationMethod;
  status: DonationStatus;
  receipt_url?: string;
  notes?: string;
  transaction_reference?: string;
  proof_url?: string;
  account_id?: string;
  account_name?: string;
  currency?: DonationCurrency | string;
  verification_notes?: string;
  verified_by?: string;
  verified_at?: string;
  is_certified?: boolean;
  certified_at?: string;
  certified_by?: string;
  rejection_reason?: string;
  created_at: string;
  updated_at: string;
}

export interface RecurringDonation {
  id: string;
  donor_id?: string;
  donor_name: string;
  donor_email?: string;
  donor_phone?: string;
  amount: number;
  frequency: RecurringFrequency;
  is_active: boolean;
  campaign_or_cause: string;
  start_date: string;
  next_billing_date?: string;
  receipts: string[];
  notes?: string;
  created_at: string;
  updated_at?: string;
}

// ==============================================================================
// 5. التطوع ومجتمع المتطوعين (Volunteering)
// ==============================================================================
export type KnownOpportunityType =
  | 'field'
  | 'virtual'
  | 'specialized'
  | 'administrative'
  | 'media'
  | 'initiative'
  | 'educational';

export type OpportunityType = KnownOpportunityType | (string & {});

export interface ManagedOpportunityType {
  id: string;
  label: string;
  is_visible: boolean;
  order_index: number;
  is_system?: boolean;
}

export type OpportunityEventType = 'opportunity' | 'training';
export type RequiredGender = 'male' | 'female' | 'both';
export type NationalityRequirement = 'yemeni' | 'any' | 'custom';
export type ApplicationStatus = 'pending' | 'accepted' | 'rejected' | 'completed';

export interface VolunteerOpportunity {
  id: string;
  title: string;
  description: string;
  type: OpportunityType;
  event_type?: OpportunityEventType;
  organizer_name?: string;
  image_url?: string;
  conditions?: string;
  required_gender?: RequiredGender;
  male_count?: number | null;
  female_count?: number | null;
  nationality_requirement?: NationalityRequirement;
  custom_nationality?: string;
  location: string;
  required_volunteers: number;
  registered_volunteers: number;
  hours_allocated: number;
  points_reward: number;
  start_date: string;
  end_date: string;
  is_open: boolean;
  skills_required: string[];
  created_at: string;
}

export interface VolunteerCardVisibilityConfig {
  image: boolean;
  title: boolean;
  description: boolean;
  type: boolean;
  event_type: boolean;
  organizer_name: boolean;
  location: boolean;
  required_gender: boolean;
  required_nationality: boolean;
  required_count: boolean;
  credit_hours: boolean;
  points_reward: boolean;
  start_date: boolean;
  end_date: boolean;
  conditions: boolean;
  status: boolean;
  remaining_days?: boolean;
}

export interface VolunteerShowcaseConfig {
  slide_interval_seconds: number;
  max_home_cards?: number;
  visibility: VolunteerCardVisibilityConfig;
  opportunity_types?: ManagedOpportunityType[];
  custom_nationalities?: string[];
  config_version?: number;
  updated_at?: string;
}

export interface VolunteerApplication {
  id: string;
  opportunity_id: string;
  opportunity_title: string;
  user_id?: string | null;
  volunteer_name: string;
  volunteer_email: string;
  volunteer_phone: string;
  applicant_gender?: 'male' | 'female' | null;
  applicant_nationality?: string | null;
  applicant_city?: string | null;
  skills: string;
  status: ApplicationStatus;
  logged_hours: number;
  earned_points: number;
  certificate_issued: boolean;
  created_at: string;
}

// ==============================================================================
// 6. الأسر المنتجة وسوق الاجتماعية (Productive Families)
// ==============================================================================
export type ProductCurrency = 'YER' | 'SAR' | 'USD';

export interface ManagedSpecialty {
  id: string;
  name: string;
}

export interface ManagedGovernorate {
  id: string;
  name: string;
  is_visible: boolean;
}

export interface ManagedProductCategory {
  id: string;
  name: string;
}

export interface ProductiveMarketConfig {
  specialties: ManagedSpecialty[];
  governorates: ManagedGovernorate[];
  product_categories: ManagedProductCategory[];
  family_meta?: Record<string, { avatar_url?: string; training_status?: ProductiveFamily['training_status'] }>;
  product_meta?: Record<string, { category?: string; currency?: ProductCurrency; show_price?: boolean; show_stock?: boolean; show_social_share?: boolean }>;
  updated_at?: string;
}

export interface ProductiveFamily {
  id: string;
  family_code: string;
  representative_name: string;
  specialty: string;
  phone: string;
  location: string;
  avatar_url?: string;
  training_status: 'enrolled' | 'graduated' | 'advanced' | 'under_review' | 'suspended';
  is_active: boolean;
  products_count: number;
  sales_total: number;
  created_at: string;
}

export interface Product {
  id: string;
  share_id?: number;
  family_id: string;
  family_name: string;
  name: string;
  description: string;
  category: string;
  price: number;
  currency?: ProductCurrency;
  show_price?: boolean;
  show_stock?: boolean;
  show_social_share?: boolean;
  likes_count?: number;
  rating_average?: number;
  rating_count?: number;
  image_url: string;
  images?: string[];
  stock: number;
  is_available: boolean;
  created_at: string;
}

export interface ProductLike {
  id: string;
  product_id: string;
  user_id: string;
  created_at: string;
}

export interface ProductReview {
  id: string;
  product_id: string;
  user_id: string;
  user_name: string;
  rating: number;
  comment?: string;
  created_at: string;
  updated_at?: string;
}

export interface ProductCustomerPhoto {
  id: string;
  product_id: string;
  user_id: string;
  user_name: string;
  order_id?: string;
  image_url: string;
  caption?: string;
  created_at: string;
}

export interface ProductWishlistItem {
  id: string;
  product_id: string;
  user_id?: string;
  created_at: string;
}

export interface ProductOrder {
  id: string;
  order_number: string;
  user_id?: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  items: { product_id: string; product_name: string; quantity: number; price: number; currency?: ProductCurrency }[];
  total_amount: number;
  currency?: ProductCurrency;
  status: 'pending' | 'preparing' | 'delivered' | 'cancelled';
  created_at: string;
}

// ==============================================================================
// 7. الشركاء والاتفاقيات (Partners)
// ==============================================================================
export type PartnerType = 'organization' | 'institution' | 'university' | 'company' | 'initiative' | 'supporting_body';

export type PartnerSupportType = 'monetary' | 'in_kind' | 'both' | 'strategic';

export interface PartnerMeetingEntry {
  id: string;
  date: string;
  title: string;
  attendees?: string;
  summary: string;
}

export interface PartnerChangeLogEntry {
  at: string;
  by: string;
  action: string;
}

export interface PartnerTransparencyDisclosure {
  support_type?: PartnerSupportType;
  financial_value?: number;
  financial_currency?: string;
  in_kind_description?: string;
}

export interface Partner {
  id: string;
  name: string;
  type: PartnerType;
  role_label?: string; // التصنيف / الدور الظاهر للعامة (مثال: شريك استراتيجي، راعٍ ذهبي)
  show_role?: boolean; // إظهار أو إخفاء التصنيف في الصفحة الرئيسية
  show_text?: boolean; // إظهار أو إخفاء نصوص الشريك (الاسم والتصنيف) والاكتفاء بالصورة والشعار
  sort_order?: number; // ترتيب العرض الداخلي
  cooperation_field: string;
  agreement_title: string;
  contract_number?: string;
  mou_text?: string;
  mou_pdf_url?: string;
  mou_pdf_name?: string;
  start_date: string;
  end_date: string;
  responsible_person: string;
  contact_position?: string;
  contact_email?: string;
  contact_phone?: string;
  support_type?: PartnerSupportType;
  financial_value?: number;
  financial_currency?: string;
  bank_details?: string;
  in_kind_value?: number;
  in_kind_description?: string;
  show_in_transparency?: boolean;
  transparency_disclosure?: PartnerTransparencyDisclosure;
  kpi_rating?: number; // تقييم الالتزام والأداء (1-5)
  internal_notes?: string;
  meetings_log?: PartnerMeetingEntry[];
  joint_projects: string[];
  outcome_summary: string;
  logo_url?: string;
  is_active: boolean;
  is_visible?: boolean;
  created_by?: string;
  updated_by?: string;
  change_log?: PartnerChangeLogEntry[];
  created_at: string;
  updated_at?: string;
}

export interface PartnersInviteCardConfig {
  is_visible: boolean;
  badge: string;
  title: string;
  description: string;
  cta_text: string;
  highlight_note?: string;
}

export interface PartnersShowcaseConfig {
  show_partner_roles: boolean;
  show_partner_texts?: boolean;
  invite_card: PartnersInviteCardConfig;
  updated_at?: string;
}

// ==============================================================================
// 8. الفعاليات (Events)
// ==============================================================================
export type EventType = 'symposium' | 'workshop' | 'field_activity' | 'training' | 'forum';
export type EventStatus = 'upcoming' | 'ongoing' | 'completed' | 'cancelled';

export interface EventItem {
  id: string;
  title: string;
  description?: string;
  date: string;
  time: string;
  location: string;
  type?: EventType;
  seats_limit?: number;
  registered_seats?: number;
  status?: EventStatus;
  objective: string;
  image_url?: string;
  cover_image?: string;
  organizers: string[];
  guests: string[];
  working_teams: string[];
  program_schedule: { time: string; activity: string }[];
  media_coverage?: string[];
  report_summary?: string;
  is_published: boolean;
  attendees_count: number;
  created_at: string;
  updated_at?: string;
}

// ==============================================================================
// 9. القضايا الاجتماعية وإصلاح ذات البين (Social Cases & Mediation)
// ==============================================================================
export type CaseStatus = 
  | 'new' 
  | 'evaluation' 
  | 'processing' 
  | 'mediation' 
  | 'pending_action' 
  | 'resolved' 
  | 'closed';

export type CasePriority = 'high' | 'medium' | 'low' | 'urgent';

export interface SocialCase {
  id: string;
  case_number: string;
  type: string;
  general_location: string;
  start_date: string;
  priority: CasePriority;
  status: CaseStatus;
  assigned_officer: string;
  team: string[];
  actions_taken: { date: string; action: string; by: string }[];
  notes: string;
  follow_up_date?: string;
  // إصلاح ذات البين
  mediation?: {
    sessions: { date: string; minutes: string; mediator: string; outcome?: string }[];
    agreements: string[];
    agreements_status?: { text: string; status: 'in_progress' | 'fulfilled' | 'stalled' }[];
    final_result?: string;
  };
  created_at: string;
  updated_at: string;
}

// ==============================================================================
// 10. دليل المجتمع (Community Directory)
// ==============================================================================
export type CommunityEntityType = 
  | 'social_figure' 
  | 'specialist' 
  | 'reformer' 
  | 'institution' 
  | 'charity' 
  | 'initiative' 
  | 'center' 
  | 'counseling_center'
  | 'neighborhood_committee'
  | 'mediator'
  | 'health_facility' 
  | 'educational_facility' 
  | 'partner';

export interface CommunityDirectoryEntry {
  id: string;
  name: string;
  entity_type: CommunityEntityType;
  field: string;
  general_location: string;
  contact_phone?: string;
  contact_email?: string;
  cooperation_areas: string[];
  initiatives_involved: string[];
  last_contact_date: string;
  is_verified: boolean;
  notes?: string;
  created_at: string;
}

// ==============================================================================
// 11. العمل الميداني (Field Work)
// ==============================================================================
export interface FieldTask {
  id: string;
  task_code: string;
  title: string;
  description: string;
  assigned_to: string;
  location: string;
  scheduled_date: string;
  status: 'pending' | 'in_progress' | 'completed' | 'deferred';
  visit_notes?: string;
  form_submissions?: Record<string, string>;
  attachments?: string[];
  is_visible?: boolean;
  created_at: string;
  updated_at?: string;
}

// ==============================================================================
// 12. مركز الاستجابة الاجتماعية والشكاوى (Response Center & Requests)
// ==============================================================================
export type RequestType = 
  | 'support' 
  | 'social_case' 
  | 'referral' 
  | 'report' 
  | 'mediation' 
  | 'initiative_proposal' 
  | 'cooperation' 
  | 'partnership'
  | 'complaint'
  | 'suggestion'
  | 'grievance';

export type RequestStatus = 'received' | 'reviewing' | 'processing' | 'completed' | 'closed';

export interface ServiceRequest {
  id: string;
  reference_number: string;
  request_type: RequestType;
  applicant_name: string;
  applicant_phone: string;
  applicant_email?: string;
  subject: string;
  details: string;
  general_location: string;
  status: RequestStatus;
  assigned_officer?: string;
  action_history: { date: string; action: string; note?: string }[];
  resolution_summary?: string;
  created_at: string;
  updated_at: string;
}

// ==============================================================================
// 13. الشفافية والتقارير المالية (Transparency & Reports)
// ==============================================================================
export interface TransparencyItem {
  id: string;
  title: string;
  type: 'financial_report' | 'budget' | 'external_audit' | 'project_report' | 'impact_report' | 'policy' | 'procedure';
  year: number;
  period: string;
  summary: string;
  file_url: string;
  verified_by: string;
  is_public: boolean;
  created_at: string;
}

export interface SystemReport {
  id: string;
  report_code: string;
  title: string;
  category: 'projects' | 'campaigns' | 'donations' | 'volunteering' | 'partnerships' | 'events' | 'social_cases' | 'achievements';
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';
  generated_by: string;
  summary: string;
  key_metrics: Record<string, string | number>;
  created_at: string;
}

export interface ContentTypeItem {
  id: string;
  key: string;
  name: string;
  icon: string;
  color?: string;
  badgeBg?: string;
  isVisible: boolean;
  orderIndex: number;
}

export interface AwarenessArticle {
  id: string;
  title: string;
  subtitle?: string;
  slug: string;
  type: 'article' | 'video' | 'podcast' | 'infographic' | 'livestream' | string;
  category: string;
  excerpt: string;
  content: string;
  hashtags?: string[];
  source_name?: string;
  photo_credit?: string;
  media_url?: string;
  image_url?: string;
  thumbnail_url?: string;
  author?: string;
  author_name?: string;
  author_avatar?: string;
  author_role?: string;
  published_at: string;
  is_published: boolean;
  is_visible?: boolean;
  is_featured?: boolean;
  show_in_ticker?: boolean;
  show_in_featured?: boolean;
  show_social_share?: boolean;
  is_reel?: boolean;
  reel_duration?: string;
  share_id?: number;
  views_count: number;
  deleted_at?: string | null;
}

export interface AuthorFollowSummary {
  authorName: string;
  followersCount: number;
  isFollowing: boolean;
}

// ==============================================================================
// 15. الإشعارات (Notifications)
// ==============================================================================
export interface SystemNotification {
  id: string;
  title: string;
  message: string;
  type: 'task' | 'request' | 'donation' | 'campaign' | 'report' | 'case' | 'appointment' | 'system';
  target_url?: string;
  is_read: boolean;
  role_target?: string;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at?: string;
}

// ==============================================================================
// 16. إدارة لجان إصلاح ذات البين (Reconciliation Committees)
// ==============================================================================
export interface ReconciliationMember {
  id: string;
  name: string;
  role: string;
  phone?: string;
  bio?: string;
  avatar_url?: string;
  order_index: number;
  is_active: boolean;
}

export interface ReconciliationCommittee {
  id: string;
  name: string;
  type: 'general' | 'special_case'; // عامة أو خاصة بقضية محددة
  case_id?: string;
  case_title?: string;
  description?: string;
  members: ReconciliationMember[];
  is_visible: boolean;
  order_index?: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string;
}

// ==============================================================================
// 17. شريط أخبار الاجتماعية (News & Updates Ticker)
// ==============================================================================
export type BuiltinNewsTickerCategory =
  | 'news'
  | 'campaign'
  | 'initiative'
  | 'project'
  | 'impact_maker'
  | 'general';

export type NewsTickerCategory = BuiltinNewsTickerCategory | (string & {});

export type NewsTickerCategoryColor =
  | 'blue'
  | 'amber'
  | 'emerald'
  | 'cyan'
  | 'purple'
  | 'rose'
  | 'indigo'
  | 'slate';

export interface NewsTickerCustomCategory {
  id: string;
  slug: string;
  name: string;
  color?: NewsTickerCategoryColor;
  default_badge?: string;
  default_action_url?: string;
  is_system?: boolean;
  created_at?: string;
}

export interface NewsTickerItem {
  id: string;
  title: string;
  summary: string;
  category: NewsTickerCategory;
  badge_text: string;
  show_category?: boolean; // إظهار أو إخفاء التصنيف العام في الشريط لهذا الخبر
  show_in_featured?: boolean; // إظهار الخبر في بطاقة الخبر الرئيسية (يتطلب وجود صورة فعلية للخبر)
  image_url?: string;
  action_url?: string;
  target_id?: string;
  is_active: boolean; // مفعل / موقوف مؤقتاً
  is_visible: boolean; // إظهار / إخفاء
  is_auto_generated: boolean; // هل تم إنشاؤه آلياً عند نشر مشروع/مبادرة/حملة
  priority: number; // الأولوية للترتيب (افتراضي 0)
  start_date?: string; // تاريخ بدء الظهور
  end_date?: string; // تاريخ انتهاء الصلاحية / الظهور
  expires_at?: string | null; // وقت انتهاء الصلاحية الدقيق (باليوم والساعة) خاصة للأخبار العاجلة والهامة
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type TickerSpeedPreset = 'very_slow' | 'slow' | 'normal' | 'fast' | 'custom';

export type TickerBrandIconName =
  | 'Newspaper'
  | 'Radio'
  | 'Megaphone'
  | 'Bell'
  | 'Globe'
  | 'Sparkles'
  | 'Zap'
  | 'ShieldCheck'
  | 'Flame';

export interface SocialTickerBrandConfig {
  title: string;
  icon: TickerBrandIconName;
  text_color: string;
}

export type BreakingTickerSpeedPreset = 'slow' | 'normal' | 'fast' | 'custom';

export interface BreakingTickerConfig {
  is_enabled: boolean;
  default_duration_minutes: number; // المدة الافتراضية بالدقائق (0 تعني مستمر ما لم يُحدد وقت انتهاء)
  speed: BreakingTickerSpeedPreset;
  speed_seconds: number;
  max_items: number; // 1 إلى 10
  pause_on_hover: boolean;
  urgent_bg_color: string; // لون شارة "عاجل"
  urgent_text_color: string;
  important_bg_color: string; // لون شارة "هام"
  important_text_color: string;
  item_expires_at?: Record<string, string>; // خريطة أوقات الانتهاء الدقيقة لكل خبر عاجل/هام لضمان العمل قبل وبعد SQL
}

export interface NewsTickerSettings {
  speed: TickerSpeedPreset;
  speed_seconds: number; // مدة الدورة بالثواني (مثلاً 60 ثانية)
  max_items: number; // أقصى عدد للعناصر المعروضة (0 تعني الكل)
  pause_on_hover: boolean;
  is_enabled: boolean;
  show_category_badge?: boolean; // إظهار/إخفاء التصنيف العام في شريط الأخبار (افتراضي true)
  ticker_categories?: NewsTickerCustomCategory[]; // التصنيفات العامة المخصصة لشريط الأخبار
  custom_categories?: NewsTickerCustomCategory[]; // تصنيفات الأخبار المخصصة القابلة للإدارة (إضافة/تعديل/حذف)
  item_show_category?: Record<string, boolean>; // تفضيل إظهار/إخفاء التصنيف لكل خبر أو مادة
  item_show_featured?: Record<string, boolean>; // تفضيل إظهار الخبر في بطاقة الخبر الرئيسية لضمان العمل قبل وبعد ترقية SQL
  item_category_overrides?: Record<string, string>; // التصنيف المخصص المرتبط بكل خبر
  ticker_brand?: Partial<SocialTickerBrandConfig>; // تخصيص شارة شريط "الاجتماعية" (الاسم + الأيقونة + اللون)
  breaking_ticker?: Partial<BreakingTickerConfig>; // إعدادات شريط الأخبار العاجلة والهامة
  updated_at?: string;
}

// ==============================================================================
// 18. قصص وتقارير الأثر الميداني (Impact Stories & Reports)
// ==============================================================================
export interface ImpactStoryReport {
  id: string;
  initiative_id?: string | null;
  project_id?: string | null;
  impact_maker_id?: string | null;
  title: string;
  story_type?: 'story' | 'report';
  beneficiary_name?: string;
  location?: string;
  image_url?: string;
  beneficiaries_count: number;
  actual_cost: number;
  satisfaction_rate?: number | null;
  summary: string;
  story_text?: string;
  is_verified: boolean;
  consent_approved: boolean;
  is_published: boolean;
  verified_by?: string;
  verified_at?: string | null;
  published_at?: string | null;
  created_at: string;
  updated_at?: string;
}



