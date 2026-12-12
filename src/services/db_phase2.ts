/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * محرك العمليات وقاعدة بيانات المرحلة الثانية - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import {
  Project,
  Initiative,
  Campaign,
  Donor,
  Donation,
  RecurringDonation,
  VolunteerOpportunity,
  OpportunityType,
  OpportunityEventType,
  RequiredGender,
  NationalityRequirement,
  VolunteerShowcaseConfig,
  VolunteerApplication,
  ProductiveFamily,
  Product,
  ProductLike,
  ProductReview,
  ProductCustomerPhoto,
  ProductWishlistItem,
  ProductOrder,
  ProductCurrency,
  ProductiveMarketConfig,
  Partner,
  PartnersShowcaseConfig,
  PartnerSupportType,
  PartnerMeetingEntry,
  PartnerChangeLogEntry,
  EventItem,
  SocialCase,
  CommunityDirectoryEntry,
  FieldTask,
  ServiceRequest,
  TransparencyItem,
  SystemReport,
  AwarenessArticle,
  SystemNotification,
  ContentTypeItem,
  DonationMethodItem,
  CampaignTypeItem,
  ReconciliationCommittee,
  ReconciliationMember,
  NewsTickerItem,
  NewsTickerCategory,
  NewsTickerSettings,
  TickerSpeedPreset,
} from '../types/phase2';
import { KnowledgeDocument, ProactiveAlert, SmartReportDraft } from '../types/phase3';
import { DEFAULT_AWARENESS_ARTICLES, DEFAULT_CONTENT_TYPES } from '../data/awareness_articles_default';
import { dbService } from './db';
import { getLocal } from './db/cache';
import type { TrashItemRecord } from '../utils/trashHelpers';
import {
  DEFAULT_SUPABASE_ANON_KEY,
  DEFAULT_SUPABASE_URL,
  getStoredSupabaseConfig,
  getSupabaseClient,
} from './supabase';
import { localDb } from './local_db';
import { offlineSync } from './offline_sync_bridge';
import { assignSequentialShareIds } from '../utils/shareLinks';
import {
  collectActiveAssetReferenceKeys,
  collectEntityAssetUrls,
  filterOrphanedStorageUrls,
  matchesLinkedNewsTickerItem,
} from '../utils/mediaCleanup';
import {
  computeBlobSha256,
  extractSha256FromTags,
  UploadProgressInfo,
} from '../utils/mediaProcessing';
import {
  globalPublishGuard,
  normalizePublishFingerprint,
} from '../utils/publishIdempotency';
import { saasService } from './saas';
import {
  DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE,
  resolveVolunteerCertificateTemplate,
  VolunteerCertificateTemplateConfig,
} from '../utils/volunteerCertificateTemplate';
import { filterUserActivityPayload, UserIdentityScope } from '../utils/userProfileHelpers';
import {
  resolveLocalStoreKey,
  migrateLegacyLocalStoresNonDestructive,
  smartReportToDbReportRow,
  dbReportRowToSmartReport,
  transparencyItemToDbReportRow,
  dbReportRowToTransparencyItem,
} from './schema_registry';
import {
  DEFAULT_VOLUNTEER_SHOWCASE_CONFIG,
  VOLUNTEER_SHOWCASE_CONFIG_VERSION,
  computeRemainingRegistrationDays,
  generateCertificateVerificationCode,
  isNationalityCompatible,
  resolveVolunteerShowcaseConfig,
  sanitizeVolunteerImageUrl,
  sanitizeVolunteerLocation,
} from '../utils/volunteerHelpers';
import { normalizeEditorialHashtags } from '../utils/editorialContent';
import { upgradeYouTubeThumbnailUrl } from '../utils/featuredNewsSlider';
import { applyAuthorFollowToggle, normalizeAuthorKey } from '../utils/authorAnalytics';
import {
  DEFAULT_BREAKING_TICKER_CONFIG,
  DEFAULT_SOCIAL_TICKER_BRAND,
  DEFAULT_TICKER_CATEGORIES,
  isBuiltinTickerCategoryForDb,
  selectNewsTickerOverflowIdsToHide,
  sortNewsTickerNewestFirst,
} from '../utils/newsTickerHelpers';

export function isConfirmedDonation(d: Partial<Donation> & { deleted_at?: string | null }): boolean {
  if (!d || d.deleted_at) return false;
  const status = String(d.status || '').toLowerCase();
  if (status !== 'confirmed' && status !== 'completed') return false;
  return Number(d.amount) > 0;
}

function mapSocialCaseFromDb(r: any, loc?: SocialCase): SocialCase {
  const rawSt = String(r?.status || loc?.status || 'new');
  const statusMap: Record<string, SocialCase['status']> = {
    received: 'new',
    under_study: 'evaluation',
    mediation_active: 'mediation',
    referred: 'pending_action',
  };
  const mappedStatus = statusMap[rawSt] || (rawSt as SocialCase['status']);
  const createdStr = r?.created_at || loc?.created_at || new Date().toISOString();
  return {
    id: r.id,
    case_number: r.file_number || r.case_number || loc?.case_number || `CASE-${String(r.id || '').slice(0, 6)}`,
    type: r.case_type || r.type || loc?.type || 'خلافات أسرية',
    general_location: r.general_location || loc?.general_location || 'المركز الرئيسي',
    start_date: r.start_date || (createdStr ? String(createdStr).slice(0, 10) : new Date().toISOString().slice(0, 10)),
    priority: r.priority || loc?.priority || 'medium',
    status: mappedStatus,
    assigned_officer: r.lead_mediator || r.assigned_officer || loc?.assigned_officer || 'لجنة الصلح الميدانية',
    team: Array.isArray(r.team) ? r.team : (loc?.team || ['باحث مختص', 'مصلح اجتماعي']),
    actions_taken: Array.isArray(r.actions_taken) && r.actions_taken.length > 0
      ? r.actions_taken
      : (loc?.actions_taken || [{ date: String(createdStr).slice(0, 10), action: 'استلام القضية وتسجيلها', by: r.lead_mediator || 'النظام' }]),
    notes: r.case_summary || r.notes || loc?.notes || '',
    follow_up_date: r.follow_up_date || loc?.follow_up_date,
    mediation: loc?.mediation || {
      sessions: [],
      agreements: r.mediation_details ? [String(r.mediation_details)] : [],
      final_result: r.agreement_reached ? 'تم التوصل لاتفاق وتوثيقه' : undefined,
    },
    created_at: createdStr,
    updated_at: r?.updated_at || loc?.updated_at || createdStr,
  };
}

function mapTransparencyFromDb(r: any, loc?: TransparencyItem): TransparencyItem {
  const rawUrl = r.file_url || loc?.file_url || '';
  return {
    id: r.id,
    title: r.title || loc?.title || 'تقرير شفافية',
    type: r.type === 'governance_rule' ? 'policy' : (r.type || loc?.type || 'financial_report'),
    year: Number(r.fiscal_year ?? r.year ?? loc?.year ?? new Date().getFullYear()),
    period: r.period || loc?.period || 'التقرير المعتمد',
    summary: r.summary || loc?.summary || '',
    file_url: rawUrl === '/logo-reform.svg' ? '' : rawUrl,
    verified_by: r.verified_by || loc?.verified_by || 'إدارة الحوكمة والتدقيق',
    is_public: r.is_public !== undefined ? r.is_public !== false : (loc?.is_public ?? true),
    created_at: r.created_at || loc?.created_at || new Date().toISOString(),
  };
}

function mapCommunityEntityFromDb(r: any, loc?: CommunityDirectoryEntry): CommunityDirectoryEntry {
  return {
    id: r.id,
    name: r.name || loc?.name || 'جهة مجتمعية',
    entity_type: r.entity_type || loc?.entity_type || 'specialist',
    field: r.field || loc?.field || 'إرشاد واستشارات أسرية',
    general_location: r.location || r.general_location || loc?.general_location || 'غير محدد',
    contact_phone: r.contact_phone ?? loc?.contact_phone ?? '',
    contact_email: r.contact_email ?? loc?.contact_email ?? '',
    cooperation_areas: Array.isArray(r.cooperation_areas) ? r.cooperation_areas : (loc?.cooperation_areas || []),
    initiatives_involved: Array.isArray(r.initiatives_involved) ? r.initiatives_involved : (loc?.initiatives_involved || []),
    last_contact_date: r.last_contact_date || (r.created_at ? String(r.created_at).slice(0, 10) : new Date().toISOString().slice(0, 10)),
    is_verified: r.is_verified !== undefined ? Boolean(r.is_verified) : (loc?.is_verified ?? true),
    notes: r.notes || loc?.notes || '',
    created_at: r.created_at || loc?.created_at || new Date().toISOString(),
  };
}

function mapVolunteerAppFromDb(
  r: any,
  loc?: VolunteerApplication,
  oppTitleMap?: Map<string, string>
): VolunteerApplication {
  const rawSt = String(r?.status || loc?.status || 'pending');
  const mappedStatus: VolunteerApplication['status'] =
    rawSt === 'approved' ? 'accepted' : rawSt === 'attended' ? 'completed' : (rawSt as VolunteerApplication['status']);
  const hours = Number(r?.logged_hours ?? loc?.logged_hours ?? 0) || 0;
  const rawGender = r?.applicant_gender ?? loc?.applicant_gender ?? null;
  const normalizedGender: 'male' | 'female' | null =
    rawGender === 'male' || rawGender === 'female' ? rawGender : null;
  return {
    id: r.id,
    opportunity_id: r.opportunity_id || loc?.opportunity_id || '',
    opportunity_title:
      r.opportunity_title ||
      (r.opportunity_id ? oppTitleMap?.get(r.opportunity_id) : undefined) ||
      loc?.opportunity_title ||
      'فرصة تطوعية',
    user_id: r?.user_id ?? loc?.user_id ?? null,
    volunteer_name: r.volunteer_name || r.applicant_name || loc?.volunteer_name || 'متطوع',
    volunteer_email: r.volunteer_email || r.applicant_email || loc?.volunteer_email || '',
    volunteer_phone: r.volunteer_phone || r.applicant_phone || loc?.volunteer_phone || '',
    applicant_gender: normalizedGender,
    applicant_nationality: r?.applicant_nationality ?? loc?.applicant_nationality ?? null,
    applicant_city: r?.applicant_city ?? loc?.applicant_city ?? null,
    skills: r.motivation || r.skills_and_experience || r.skills || loc?.skills || '',
    status: mappedStatus,
    logged_hours: hours,
    earned_points: Number(r?.earned_points ?? loc?.earned_points ?? hours * 10) || 0,
    certificate_issued: r?.certificate_issued !== undefined ? Boolean(r.certificate_issued) : Boolean(loc?.certificate_issued),
    created_at: r.created_at || loc?.created_at || new Date().toISOString(),
  };
}

function mapKnowledgeDocFromDb(r: any, loc?: KnowledgeDocument): KnowledgeDocument {
  const rawSummary = r.summary ?? r.content_summary ?? loc?.content_summary ?? '';
  const rawPageCount = r.page_count ?? loc?.page_count;
  return {
    id: r.id,
    title: r.title || loc?.title || 'وثيقة معرفية',
    category: (r.category || loc?.category || 'guide') as KnowledgeDocument['category'],
    file_name: r.file_name || loc?.file_name || `${r.title || 'doc'}.${r.file_type || 'pdf'}`,
    file_url: r.file_url || loc?.file_url || '',
    file_type: (r.file_type || loc?.file_type || 'pdf') as KnowledgeDocument['file_type'],
    page_count:
      rawPageCount !== undefined && rawPageCount !== null && Number.isFinite(Number(rawPageCount))
        ? Number(rawPageCount)
        : undefined,
    file_size_kb: Number(r.file_size_kb ?? loc?.file_size_kb ?? 0) || 0,
    is_verified: r.is_verified !== undefined ? Boolean(r.is_verified) : (loc?.is_verified ?? true),
    content_summary: rawSummary,
    full_text: r.content_text ?? r.full_text ?? loc?.full_text ?? rawSummary,
    uploaded_by: r.uploaded_by || loc?.uploaded_by || 'إدارة المعرفة',
    access_level: (r.access_level || loc?.access_level || 'staff') as KnowledgeDocument['access_level'],
    created_at: r.created_at || loc?.created_at || new Date().toISOString(),
  };
}

function mapSmartReportFromDb(r: any, loc?: SmartReportDraft): SmartReportDraft {
  return {
    id: r.id,
    title: r.title || loc?.title || 'تقرير ذكي',
    period: r.period || loc?.period || 'الفترة الحالية',
    scope: r.scope || loc?.scope || 'عام',
    field: r.field || r.scope || loc?.field || 'العمل الاجتماعي',
    reportType: r.report_type || r.reportType || loc?.reportType || 'تقرير الأداء المؤسسي',
    status: (r.status || loc?.status || 'draft') as SmartReportDraft['status'],
    contentMarkdown: r.content_draft ?? r.contentMarkdown ?? loc?.contentMarkdown ?? '',
    statsSnapshot: (r.stats_snapshot ?? r.statsSnapshot ?? loc?.statsSnapshot ?? {}) as Record<string, any>,
    certifiedBy: r.approved_by || r.certifiedBy || loc?.certifiedBy,
    certifiedAt: r.approved_at || r.certifiedAt || loc?.certifiedAt,
    created_at: r.created_at || loc?.created_at || new Date().toISOString(),
    updated_at: r.updated_at || loc?.updated_at || r.created_at || new Date().toISOString(),
  };
}

function mapProactiveAlertFromDb(r: any): ProactiveAlert {
  return {
    id: r.id,
    title: r.title || 'تنبيه تشغيلي',
    description: r.message ?? r.description ?? '',
    severity: (r.severity === 'critical' || r.severity === 'warning' ? r.severity : 'info') as ProactiveAlert['severity'],
    category: (r.category || 'low_activity') as ProactiveAlert['category'],
    entity_id: r.related_entity_id || r.entity_id || '',
    entity_type: r.related_entity_type || r.entity_type || 'general',
    action_url: r.action_url || '/admin',
    action_label: r.action_label || 'مراجعة السجل',
    detected_at: r.created_at || r.detected_at || new Date().toISOString(),
    is_dismissed: Boolean(r.is_resolved ?? r.is_dismissed ?? false),
  };
}

function mapSystemReportFromDb(r: any): SystemReport {
  return {
    id: r.id,
    report_code: r.report_code || `REP-${String(r.id || '').slice(0, 6).toUpperCase()}`,
    title: r.title || 'تقرير مؤسسي',
    category: (r.category || 'projects') as SystemReport['category'],
    frequency: (r.period || r.frequency || 'monthly') as SystemReport['frequency'],
    generated_by: r.author_name || r.generated_by || 'إدارة المنصة',
    summary: r.content || r.summary || '',
    key_metrics: (r.data_snapshot || r.key_metrics || {}) as Record<string, string | number>,
    created_at: r.created_at || new Date().toISOString(),
  };
}

function mapServiceRequestFromDb(r: any, updatesMap?: Map<string, any[]>): ServiceRequest {
  const rawUpdates = updatesMap?.get(r.id) || (Array.isArray(r.updates) ? r.updates : []);
  const actionHistory =
    rawUpdates.length > 0
      ? rawUpdates.map((u: any) => ({
          date: String(u.created_at || new Date().toISOString()).split('T')[0],
          action: u.status_change || 'تحديث حالة الطلب',
          note: u.note || undefined,
        }))
      : [
          {
            date: String(r.created_at || new Date().toISOString()).split('T')[0],
            action: 'قيد الطلب في مركز الاستجابة',
          },
        ];

  return {
    id: r.id,
    reference_number: r.reference_number || `REQ-${String(r.id || '').slice(0, 8)}`,
    request_type: r.request_type || 'support',
    applicant_name: r.applicant_name || 'مستفيد',
    applicant_phone: r.applicant_phone || '',
    applicant_email: r.applicant_email || undefined,
    subject: r.subject || '',
    details: r.details || '',
    general_location: r.general_location || 'المركز الرئيسي',
    status:
      r.status === 'new'
        ? 'received'
        : r.status === 'under_review'
          ? 'reviewing'
          : r.status === 'in_action'
            ? 'processing'
            : r.status === 'resolved'
              ? 'completed'
              : r.status || 'received',
    assigned_officer: r.assigned_to || r.assigned_officer || undefined,
    action_history: actionHistory,
    resolution_summary: r.resolution_notes || r.resolution_summary || undefined,
    created_at: r.created_at || new Date().toISOString(),
    updated_at: r.updated_at || r.created_at || new Date().toISOString(),
  };
}

function normalizeDonationTargetTitle(value?: string | null): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/^(?:حملة|مبادرة|مشروع)\s*:?\s*/u, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeInitiativeProgressFromDonations(
  init: Pick<Initiative, 'id' | 'name' | 'budget'>,
  donations: Donation[]
): { rate: number; totalContributions: number; budget: number } {
  const budget = Number(init.budget) || 0;
  const cleanName = normalizeDonationTargetTitle(init.name);
  const initId = init.id;

  const relevantDonations = donations.filter((d) => {
    if (!isConfirmedDonation(d)) return false;
    const matchDirectId =
      (d.initiative_id && d.initiative_id === initId) ||
      (d.campaign_id && d.campaign_id === initId) ||
      (d.project_id && d.project_id === initId);
    if (matchDirectId) return true;

    const boundToOtherId =
      (d.initiative_id && d.initiative_id !== initId) ||
      (d.campaign_id && d.campaign_id !== initId) ||
      (d.project_id && d.project_id !== initId);
    if (boundToOtherId || !cleanName) return false;

    const dTitle = normalizeDonationTargetTitle(d.campaign_title);
    const dAlloc = normalizeDonationTargetTitle(d.impact_allocated_to);
    return (
      (dTitle.length > 0 && dTitle === cleanName) ||
      (dAlloc.length > 0 && (dAlloc === cleanName || dAlloc.includes(cleanName)))
    );
  });

  const totalContributions = relevantDonations.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
  const rate = budget > 0 ? Math.min(100, Math.max(0, Math.round((totalContributions / budget) * 100))) : 0;

  return { rate, totalContributions, budget };
}

export function computeProjectProgressFromDonations(
  proj: Pick<Project, 'id' | 'title' | 'budget'>,
  donations: Donation[]
): { rate: number; totalContributions: number; budget: number } {
  const budget = Number(proj.budget) || 0;
  const cleanTitle = normalizeDonationTargetTitle(proj.title);
  const projId = proj.id;

  const relevantDonations = donations.filter((d) => {
    if (!isConfirmedDonation(d)) return false;
    const matchDirectId =
      (d.project_id && d.project_id === projId) ||
      (d.campaign_id && d.campaign_id === projId);
    if (matchDirectId) return true;

    const boundToOtherId =
      (d.project_id && d.project_id !== projId) ||
      (d.campaign_id && d.campaign_id !== projId) ||
      (d.initiative_id && d.initiative_id !== projId);
    if (boundToOtherId || !cleanTitle) return false;

    const dTitle = normalizeDonationTargetTitle(d.campaign_title);
    const dAlloc = normalizeDonationTargetTitle(d.impact_allocated_to);
    return (
      (dTitle.length > 0 && dTitle === cleanTitle) ||
      (dAlloc.length > 0 && (dAlloc === cleanTitle || dAlloc.includes(cleanTitle)))
    );
  });

  const totalContributions = relevantDonations.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
  const rate = budget > 0 ? Math.min(100, Math.max(0, Math.round((totalContributions / budget) * 100))) : 0;

  return { rate, totalContributions, budget };
}

export function computeCampaignProgressFromDonations(
  camp: Pick<Campaign, 'id' | 'title' | 'target_amount'>,
  donations: Donation[]
): { rate: number; totalContributions: number; target: number; donorCount: number } {
  const target = Number(camp.target_amount) || 0;
  const cleanTitle = normalizeDonationTargetTitle(camp.title);
  const campId = camp.id;

  const relevantDonations = donations.filter((d) => {
    if (!isConfirmedDonation(d)) return false;
    if (d.campaign_id && d.campaign_id === campId) return true;

    const boundToOtherId =
      (d.campaign_id && d.campaign_id !== campId) ||
      (d.project_id && d.project_id !== campId) ||
      (d.initiative_id && d.initiative_id !== campId);
    if (boundToOtherId || !cleanTitle) return false;

    const dTitle = normalizeDonationTargetTitle(d.campaign_title);
    const dAlloc = normalizeDonationTargetTitle(d.impact_allocated_to);
    return (
      (dTitle.length > 0 && dTitle === cleanTitle) ||
      (dAlloc.length > 0 && (dAlloc === cleanTitle || dAlloc.includes(cleanTitle)))
    );
  });

  const totalContributions = relevantDonations.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
  const uniqueDonors = new Set(
    relevantDonations.map((d) => {
      if (d.donor_id) return `id:${d.donor_id}`;
      if (d.donor_phone) return `ph:${d.donor_phone.trim()}`;
      if (d.donor_email) return `em:${d.donor_email.trim().toLowerCase()}`;
      const name = (d.donor_name || '').trim();
      if (name && name !== 'فاعل خير') return `nm:${name}`;
      return `don:${d.id}`;
    })
  ).size;
  const donorCount = relevantDonations.length === 0 ? 0 : uniqueDonors;
  const rate = target > 0 ? Math.min(100, Math.max(0, Math.round((totalContributions / target) * 100))) : 0;

  return { rate, totalContributions, target, donorCount };
}

export const DEFAULT_NEWS_TICKER_ITEMS: NewsTickerItem[] = [];

export const DEFAULT_NEWS_TICKER_SETTINGS: NewsTickerSettings = {
  speed: 'slow',
  speed_seconds: 60,
  max_items: 8,
  pause_on_hover: true,
  is_enabled: true,
  show_category_badge: true,
  ticker_categories: DEFAULT_TICKER_CATEGORIES.map((c) => ({ ...c })),
  custom_categories: undefined,
  item_show_category: {},
  item_show_featured: {},
  item_category_overrides: {},
  ticker_brand: { ...DEFAULT_SOCIAL_TICKER_BRAND },
  breaking_ticker: { ...DEFAULT_BREAKING_TICKER_CONFIG },
};

export const DEFAULT_DONATION_METHODS: DonationMethodItem[] = [
  {
    id: 'dm-bank-transfer',
    name: 'تحويل بنكي مباشر',
    slug: 'bank_transfer',
    is_active: true,
    details: {
      bank_name: '',
      account_number: '',
      account_holder: '',
      instructions: 'يرجى إرفاق صورة إشعار التحويل البنكي أو كتابة الرقم المرجعي للعملية للتحقق منها وتوثيقها.',
      icon: 'Building2',
    },
  },
  {
    id: 'dm-online',
    name: 'دفع إلكتروني (بطاقة مدى / ائتمان)',
    slug: 'online',
    is_active: true,
    details: {
      bank_name: 'بوابة الدفع الإلكتروني المعتمدة',
      instructions: 'الدفع المباشر عبر بطاقات مدى وفيزا وماستركارد بأمان وتشفير كامل.',
      icon: 'CreditCard',
    },
  },
  {
    id: 'dm-e-wallet',
    name: 'محفظة إلكترونية',
    slug: 'e_wallet',
    is_active: true,
    details: {
      bank_name: '',
      account_number: '',
      account_holder: '',
      instructions: 'التحويل عبر المحافظ الإلكترونية المعتمدة وإدخال رقم عملية الحوالة.',
      icon: 'Wallet',
    },
  },
  {
    id: 'dm-cash',
    name: 'نقد معتمد',
    slug: 'cash',
    is_active: true,
    details: {
      bank_name: 'صندوق التبرعات النقدي بالمركز الرئيسي',
      instructions: 'التسليم المباشر لمندوب الجمعية المعتمد واستلام سند قبض رسمي.',
      icon: 'Banknote',
    },
  },
];

export const DEFAULT_CAMPAIGN_TYPES: CampaignTypeItem[] = [
  { id: 'ct-1', name: 'حملة عاجلة', slug: 'urgent', is_active: true },
  { id: 'ct-2', name: 'الكوارث والأزمات', slug: 'disaster', is_active: true },
  { id: 'ct-3', name: 'موسمية', slug: 'seasonal', is_active: true },
  { id: 'ct-4', name: 'دائمة', slug: 'permanent', is_active: true },
  { id: 'ct-5', name: 'تمويل جماعي', slug: 'crowdfunding', is_active: true },
  { id: 'ct-6', name: 'تكافل اجتماعي', slug: 'social_solidarity', is_active: true },
  { id: 'ct-7', name: 'علاجية', slug: 'medical', is_active: true },
  { id: 'ct-8', name: 'كفالة', slug: 'sponsorship', is_active: true },
  { id: 'ct-9', name: 'مشروع خيري', slug: 'charity_project', is_active: true },
  { id: 'ct-10', name: 'صدقة جارية', slug: 'ongoing_charity', is_active: true },
  { id: 'ct-11', name: 'إنساني', slug: 'humanitarian', is_active: true },
  { id: 'ct-12', name: 'حالة طارئة', slug: 'emergency', is_active: true },
  { id: 'ct-13', name: 'أخرى (يحددها الادمن)', slug: 'other', is_active: true },
];

export const PRODUCT_CURRENCIES: Record<ProductCurrency, { label: string; short: string }> = {
  YER: { label: 'ريال يمني (ر.ي)', short: 'ر.ي' },
  SAR: { label: 'ريال سعودي (ر.س)', short: 'ر.س' },
  USD: { label: 'دولار أمريكي ($)', short: '$' },
};

export function getCurrencyShortLabel(currency?: ProductCurrency | string): string {
  if (currency === 'YER') return 'ر.ي';
  if (currency === 'USD') return '$';
  return 'ر.س';
}

export function normalizeProductCategoryName(category?: string): string {
  const raw = (category || '').trim();
  if (!raw) return 'أغذية وحلويات';
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (
    normalized === 'مجالس عربي' ||
    normalized === 'مجالس عربية' ||
    normalized === 'مفروشات ومجالس عربي' ||
    normalized === 'مفروشات ومجالس عربية' ||
    normalized === 'مفروشات'
  ) {
    return 'مفروشات';
  }
  return normalized;
}

function deduplicateNamedOptions<T extends { id: string; name: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const cleanName = normalizeProductCategoryName(item.name);
    const key = cleanName.toLowerCase();
    if (!cleanName || seen.has(key)) continue;
    seen.add(key);
    result.push({ ...item, name: cleanName });
  }
  return result;
}

export const DEFAULT_PRODUCTIVE_MARKET_CONFIG: ProductiveMarketConfig = {
  specialties: [
    { id: 'sp-1', name: 'حرف يدوية وخياطة' },
    { id: 'sp-2', name: 'أغذية وحلويات ومخبوزات' },
    { id: 'sp-3', name: 'عطور وبخور' },
    { id: 'sp-4', name: 'مفروشات' },
    { id: 'sp-5', name: 'فساتين وعبايات وشيلان' },
    { id: 'sp-6', name: 'منتجات زراعية وعسل' },
    { id: 'sp-7', name: 'فنون وديكور وهدايا' },
    { id: 'sp-8', name: 'تجميل ومنتجات طبيعية' },
  ],
  governorates: [
    { id: 'gov-1', name: 'أمانة العاصمة (صنعاء)', is_visible: true },
    { id: 'gov-2', name: 'محافظة صنعاء', is_visible: true },
    { id: 'gov-3', name: 'عدن', is_visible: true },
    { id: 'gov-4', name: 'تعز', is_visible: true },
    { id: 'gov-5', name: 'الحديدة', is_visible: true },
    { id: 'gov-6', name: 'إب', is_visible: true },
    { id: 'gov-7', name: 'ذمار', is_visible: true },
    { id: 'gov-8', name: 'مأرب', is_visible: true },
    { id: 'gov-9', name: 'حضرموت', is_visible: true },
    { id: 'gov-10', name: 'شبوة', is_visible: true },
    { id: 'gov-11', name: 'أبين', is_visible: true },
    { id: 'gov-12', name: 'لحج', is_visible: true },
    { id: 'gov-13', name: 'الضالع', is_visible: true },
    { id: 'gov-14', name: 'البيضاء', is_visible: true },
    { id: 'gov-15', name: 'الجوف', is_visible: true },
    { id: 'gov-16', name: 'حجة', is_visible: true },
    { id: 'gov-17', name: 'صعدة', is_visible: true },
    { id: 'gov-18', name: 'المحويت', is_visible: true },
    { id: 'gov-19', name: 'ريمة', is_visible: true },
    { id: 'gov-20', name: 'عمران', is_visible: true },
    { id: 'gov-21', name: 'المهرة', is_visible: true },
    { id: 'gov-22', name: 'أرخبيل سقطرى', is_visible: true },
  ],
  product_categories: [
    { id: 'cat-1', name: 'عطور' },
    { id: 'cat-2', name: 'شيلان' },
    { id: 'cat-3', name: 'مفروشات' },
    { id: 'cat-5', name: 'فساتين' },
    { id: 'cat-6', name: 'عبايات' },
    { id: 'cat-7', name: 'أغذية وحلويات' },
    { id: 'cat-8', name: 'حرف يدوية وتراثيات' },
    { id: 'cat-9', name: 'خياطة وتطريز' },
    { id: 'cat-10', name: 'عطور وبخور' },
    { id: 'cat-11', name: 'منتجات زراعية وعسل' },
    { id: 'cat-12', name: 'فنون وديكور' },
  ],
  family_meta: {},
  product_meta: {},
};

const P2_PREFIX = 'al_ijtimaiah_p2_';

// مخزن الذاكرة الفوري (In-Memory Cache) لانعدام زمن الاستجابة (Zero Latency)
const p2MemoryCache = new Map<string, any>();

function purgeLegacyMockData(table: string, data: any): any {
  if (Array.isArray(data)) {
    if (table === 'awareness_articles') {
      return data.filter(
        (item: any) =>
          item &&
          !item.id?.startsWith('art-pod-') &&
          !item.id?.startsWith('art-vid-') &&
          !item.id?.startsWith('art-art-')
      );
    }
    if (table === 'projects' || table === 'initiatives' || table === 'campaigns') {
      return data.filter(
        (item: any) =>
          item &&
          !item.deleted_at &&
          !String(item.id || '').startsWith('mock-') &&
          !String(item.id || '').startsWith('demo-')
      );
    }
    if (table === 'donations') {
      // فقط استبعاد المعرفات الوهمية الصريحة المولدة مسبقاً برمجياً وليس سجلات قاعدة البيانات الحقيقية
      return data.filter(
        (item: any) =>
          item &&
          !item.deleted_at &&
          !String(item.id || '').startsWith('mock-') &&
          !String(item.receipt_number || '').includes('MOCK-HARDCODED')
      );
    }
    if (table === 'recurring_donations') {
      return data.filter(
        (item: any) =>
          item &&
          !String(item.id || '').startsWith('mock-')
      );
    }
    if (table === 'donors') {
      return data.filter(
        (item: any) =>
          item &&
          !String(item.id || '').startsWith('mock-')
      );
    }
  }
  return data;
}

export function warmP2CacheFromIndexedDbItem(name: string, data: any): void {
  const rawTable = name.startsWith('p2_') ? name.slice(3) : name;
  const table = resolveLocalStoreKey(rawTable);
  const cleaned = purgeLegacyMockData(table, data);
  const existing = p2MemoryCache.get(table);
  if (!p2MemoryCache.has(table) || (Array.isArray(existing) && existing.length === 0 && Array.isArray(cleaned) && cleaned.length > 0)) {
    p2MemoryCache.set(table, cleaned);
  }
}

export function syncP2MemoryCacheFromStore(table: string, data: any): void {
  const canonicalKey = resolveLocalStoreKey(table);
  const cleaned = purgeLegacyMockData(canonicalKey, data);
  p2MemoryCache.set(canonicalKey, cleaned);
}

if (typeof window !== 'undefined') {
  window.addEventListener('al_ijtimaiah_p2_cache_sync', (ev: Event) => {
    const detail = (ev as CustomEvent)?.detail;
    if (detail?.table && detail.data !== undefined) {
      if (detail.warmOnly) {
        warmP2CacheFromIndexedDbItem(detail.table, detail.data);
      } else {
        syncP2MemoryCacheFromStore(detail.table, detail.data);
      }
    }
  });
}

function getP2Local<T>(table: string, fallback: T): T {
  const canonicalKey = resolveLocalStoreKey(table);
  // 1. الفحص الفوري في الذاكرة (0ms Latency)
  if (p2MemoryCache.has(canonicalKey)) {
    const raw = p2MemoryCache.get(canonicalKey);
    const cleaned = purgeLegacyMockData(canonicalKey, raw);
    return cleaned as T;
  }

  // 2. الفحص في localStorage المتزامن مع دعم المفاتيح الموروثة وتنظيف أي بيانات تجريبية سابقة
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      let data = localStorage.getItem(`${P2_PREFIX}${canonicalKey}`);
      if (!data && canonicalKey !== table) {
        data = localStorage.getItem(`${P2_PREFIX}${table}`);
      }
      if (data) {
        const parsed = JSON.parse(data);
        const cleaned = purgeLegacyMockData(canonicalKey, parsed);
        p2MemoryCache.set(canonicalKey, cleaned);
        return cleaned as T;
      }
    }
  } catch (err) {
    console.warn(`خطأ قراءة جدول ${canonicalKey}:`, err);
  }

  p2MemoryCache.set(canonicalKey, fallback);
  return fallback;
}

export function generatePhase2Uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isValidPhase2Uuid(id?: string | null): boolean {
  return typeof id === 'string' && UUID_REGEX.test(id.trim());
}

function deterministicPhase2Uuid(seed: string): string {
  const input = String(seed || 'default');
  if (isValidPhase2Uuid(input)) return input;
  const hash = (s: string, init: number) => {
    let h = init >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  };
  const h1 = hash(`a:${input}`, 0x811c9dc5);
  const h2 = hash(`b:${input}`, 0x9e3779b1);
  const h3 = hash(`c:${input}`, 0x85ebca6b);
  const h4 = hash(`d:${input}`, 0xc2b2ae35);
  const variantNibble = ((parseInt(h3.slice(0, 1), 16) & 0x3) | 0x8).toString(16);
  return `${h1}-${h2.slice(0, 4)}-4${h2.slice(5, 8)}-${variantNibble}${h3.slice(1, 4)}-${h3.slice(4, 8)}${h4}`;
}

function setP2Local<T>(table: string, data: T): void {
  const canonicalKey = resolveLocalStoreKey(table);
  // 1. التحديث الفوري في الذاكرة السريعة
  p2MemoryCache.set(canonicalKey, data);

  // 2. التخزين في localStorage على المفتاح المركزي الموحّد
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(`${P2_PREFIX}${canonicalKey}`, JSON.stringify(data));
    }
  } catch (err) {
    console.warn(`خطأ حفظ جدول ${canonicalKey} في localStorage:`, err);
  }

  // 3. إطلاق حدث تحديث تفاعلي لمكونات React (Reactive Event Dispatch)
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_p2_updated', { detail: { table: canonicalKey } }));
    } catch {
      // ignore event dispatch error
    }
  }

  // 4. التخزين المتين في IndexedDB للعمل دون اتصال في الخلفية
  try {
    localDb.collections.put({
      name: `p2_${canonicalKey}`,
      data,
      updated_at: new Date().toISOString(),
    }).catch(() => {});
  } catch {
    // Ignore async indexedDB error
  }
}

// استخراج معرّف يوتيوب النظيف من شتى أشكال الروابط (Watch, Short, Embed, YouTu.be)
export function extractYouTubeId(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;
  const match = url.match(regExp);
  return match && match[1] ? match[1] : null;
}

// جلب صورة المعاينة الحقيقية للفيديو أو الصورة المباشرة (بدقة HD خالية من الأشرطة السوداء)
export function getVideoThumbnail(mediaUrl?: string, customImage?: string): string {
  if (customImage && customImage.trim() !== '') {
    return upgradeYouTubeThumbnailUrl(customImage);
  }
  const ytId = extractYouTubeId(mediaUrl);
  if (ytId) {
    return `https://img.youtube.com/vi/${ytId}/maxresdefault.jpg`;
  }
  return '';
}

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getStoredAuthToken(): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('al_ijtimaiah_auth_user');
      if (stored) {
        const parsed = JSON.parse(stored);
        return parsed.token || null;
      }
    }
  } catch {}
  return null;
}

const ADMIN_ROLE_SLUGS = new Set([
  'super_admin',
  'platform_manager',
  'department_head',
  'department_director',
  'division_director',
  'administration_manager',
  'deputy_department_head',
  'deputy_dept_head',
  'campaigns_officer',
  'projects_officer',
  'donations_officer',
  'volunteering_officer',
  'content_editor',
  'accountant',
]);

export function getStoredAuthContext(): {
  isAdmin: boolean;
  userLabel: string;
  userId: string | null;
  fullName: string;
} {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('al_ijtimaiah_auth_user');
      if (stored) {
        const parsed = JSON.parse(stored);
        const roleSlug = parsed?.role?.slug || parsed?.user?.role || '';
        const rawUserId = parsed?.user?.id || parsed?.id || null;
        const userId = isValidPhase2Uuid(rawUserId) ? String(rawUserId).trim() : null;
        const fullName = String(
          parsed?.user?.full_name || parsed?.user?.name || parsed?.user?.email || ''
        ).trim();
        const userLabel =
          parsed?.user?.email || parsed?.user?.full_name || parsed?.user?.id || '';
        return {
          isAdmin: ADMIN_ROLE_SLUGS.has(String(roleSlug)),
          userLabel: String(userLabel || ''),
          userId,
          fullName,
        };
      }
    }
  } catch {}
  return { isAdmin: false, userLabel: '', userId: null, fullName: '' };
}

export const DEFAULT_PARTNERS_SHOWCASE_CONFIG: PartnersShowcaseConfig = {
  show_partner_roles: true,
  show_partner_texts: true,
  invite_card: {
    is_visible: true,
    badge: 'فرص الشراكة المؤسسية',
    title: 'كن شريكاً في صناعة الأثر الاجتماعي المستدام',
    description:
      'نرحب بالشراكات الاستراتيجية، الرعايات المؤسسية، ومذكرات التفاهم مع الجهات المانحة وشركات القطاع الخاص والمؤسسات التنموية لتعظيم الأثر في المجتمع.',
    cta_text: 'انضم كشريك',
    highlight_note: 'تجاوب مؤسسي سريع ومذكرات تفاهم موثقة',
  },
};

function canvasHasAlphaTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const sample = ctx.getImageData(0, 0, width, height).data;
    const step = Math.max(4, Math.floor(sample.length / 4 / 2000) * 4);
    for (let i = 3; i < sample.length; i += step) {
      if (sample[i] < 250) return true;
    }
  } catch {
    // ignore getImageData failures
  }
  return false;
}

async function optimizeImageToWebp(
  file: File,
  options?: { preservePngTransparency?: boolean }
): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return file;
  const mime = (file.type || '').toLowerCase();
  if (
    !mime.startsWith('image/') ||
    mime === 'image/svg+xml' ||
    mime === 'image/gif'
  ) {
    return file;
  }

  return new Promise<File>((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const MAX_DIM = 1600;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (!width || !height) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        const wasResized = width > MAX_DIM || height > MAX_DIM;
        if (wasResized) {
          const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        const isPng = mime === 'image/png' || /\.png$/i.test(file.name);
        const keepTransparentPng =
          isPng && (options?.preservePngTransparency === true || canvasHasAlphaTransparency(ctx, width, height));

        if (keepTransparentPng && !wasResized) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        const targetMime = keepTransparentPng ? 'image/png' : 'image/webp';
        const targetExt = keepTransparentPng ? 'png' : 'webp';

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size === 0) {
              resolve(file);
              return;
            }
            if ((mime === targetMime || keepTransparentPng) && blob.size >= file.size && !wasResized) {
              resolve(file);
              return;
            }
            const baseName = file.name.replace(/\.[^/.]+$/, '') || 'image';
            const optimizedFile = new File([blob], `${baseName}.${targetExt}`, {
              type: targetMime,
              lastModified: Date.now(),
            });
            resolve(optimizedFile);
          },
          targetMime,
          keepTransparentPng ? undefined : 0.85
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

const VALID_EVENT_TYPES = new Set(['symposium', 'workshop', 'field_activity', 'training', 'forum']);
const VALID_EVENT_STATUSES = new Set(['upcoming', 'ongoing', 'completed', 'cancelled']);

function normalizeEventDateString(rawDate?: string): string {
  const cleaned = typeof rawDate === 'string' ? rawDate.trim().slice(0, 10) : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return cleaned;
  }
  return new Date().toISOString().split('T')[0];
}

function buildEventDbPayload(saved: EventItem, nowIso: string): Record<string, any> {
  const rawImg = saved.image_url || saved.cover_image || '';
  const cleanImg = rawImg && rawImg !== '/logo-reform.svg' ? rawImg.trim() : null;
  const desc = saved.description ?? saved.objective ?? '';
  const obj = saved.objective ?? saved.description ?? '';

  return {
    id: isValidPhase2Uuid(saved.id) ? saved.id : generatePhase2Uuid(),
    title: (saved.title || 'فعالية مجتمعية').trim(),
    description: desc,
    objective: obj,
    date: normalizeEventDateString(saved.date),
    time: (saved.time || '4:00 عصراً').trim(),
    location: (saved.location || 'المقر الاجتماعي الرئيسي').trim() || 'المقر الاجتماعي الرئيسي',
    type: saved.type && VALID_EVENT_TYPES.has(saved.type) ? saved.type : 'symposium',
    seats_limit: Math.max(0, Number(saved.seats_limit ?? 100) || 100),
    registered_seats: Math.max(0, Number(saved.registered_seats ?? 0) || 0),
    cover_image: cleanImg,
    image_url: cleanImg,
    status: saved.status && VALID_EVENT_STATUSES.has(saved.status) ? saved.status : 'upcoming',
    is_published: saved.is_published !== false,
    attendees_count: Math.max(0, Number(saved.attendees_count ?? 0) || 0),
    created_at: saved.created_at || nowIso,
    updated_at: saved.updated_at || nowIso,
  };
}

const PARTNER_TYPE_TO_CATEGORY: Record<string, string> = {
  organization: 'international',
  institution: 'charity',
  university: 'academic',
  company: 'private_sector',
  initiative: 'charity',
  supporting_body: 'governmental',
  governmental: 'governmental',
  private_sector: 'private_sector',
  charity: 'charity',
  academic: 'academic',
  international: 'international',
};

const CATEGORY_TO_PARTNER_TYPE: Record<string, Partner['type']> = {
  international: 'organization',
  charity: 'institution',
  academic: 'university',
  private_sector: 'company',
  governmental: 'supporting_body',
};

function mapPartnerFromDb(row: any, localFallback?: Partner): Partner {
  let meta: any = {};
  if (typeof row?.partnership_type === 'string' && row.partnership_type.trim().startsWith('{')) {
    try {
      meta = JSON.parse(row.partnership_type);
    } catch {}
  }

  const resolvedType: Partner['type'] =
    (row?.type as Partner['type']) ||
    (meta?.type as Partner['type']) ||
    CATEGORY_TO_PARTNER_TYPE[row?.category] ||
    localFallback?.type ||
    'institution';

  const isActive = row?.is_active !== false;
  const isVisible =
    row?.is_visible !== undefined
      ? row.is_visible !== false
      : meta?.is_visible !== undefined
        ? meta.is_visible !== false
        : isActive;

  const showRole =
    row?.show_role !== undefined
      ? row.show_role !== false
      : meta?.show_role !== undefined
        ? meta.show_role !== false
        : localFallback?.show_role !== undefined
          ? localFallback.show_role !== false
          : true;

  const showText =
    row?.show_text !== undefined
      ? row.show_text !== false
      : meta?.show_text !== undefined
        ? meta.show_text !== false
        : localFallback?.show_text !== undefined
          ? localFallback.show_text !== false
          : true;

  const rawStartDate =
    row.start_date || meta.start_date || localFallback?.start_date || '';
  const rawEndDate =
    row.end_date || meta.end_date || localFallback?.end_date || '';

  return {
    id: row.id,
    name: row.name || localFallback?.name || 'شريك استراتيجي',
    type: resolvedType,
    role_label:
      row?.role_label !== undefined
        ? (row.role_label || '')
        : meta?.role_label ?? localFallback?.role_label ?? '',
    show_role: showRole,
    show_text: showText,
    sort_order: Number.isFinite(Number(row?.sort_order ?? meta?.sort_order ?? localFallback?.sort_order))
      ? Number(row?.sort_order ?? meta?.sort_order ?? localFallback?.sort_order)
      : 0,
    cooperation_field:
      row.cooperation_field ||
      meta.cooperation_field ||
      localFallback?.cooperation_field ||
      '',
    agreement_title:
      row.agreement_title ||
      meta.agreement_title ||
      (typeof row.partnership_type === 'string' && !row.partnership_type.trim().startsWith('{') ? row.partnership_type : '') ||
      localFallback?.agreement_title ||
      '',
    contract_number: row.contract_number || meta.contract_number || localFallback?.contract_number || '',
    mou_text: row.mou_text || meta.mou_text || localFallback?.mou_text || '',
    mou_pdf_url: row.mou_pdf_url || meta.mou_pdf_url || localFallback?.mou_pdf_url || '',
    mou_pdf_name: row.mou_pdf_name || meta.mou_pdf_name || localFallback?.mou_pdf_name || '',
    start_date: rawStartDate ? String(rawStartDate).slice(0, 10) : '',
    end_date: rawEndDate ? String(rawEndDate).slice(0, 10) : '',
    responsible_person:
      row.responsible_person || row.contact_person || meta.responsible_person || localFallback?.responsible_person || '',
    contact_position: row.contact_position || meta.contact_position || localFallback?.contact_position || '',
    contact_email:
      row.contact_email || meta.contact_email || localFallback?.contact_email || '',
    contact_phone:
      row.contact_phone || meta.contact_phone || localFallback?.contact_phone || '',
    support_type: (row.support_type || meta.support_type || localFallback?.support_type || 'strategic') as PartnerSupportType,
    financial_value: Number(row.financial_value ?? meta.financial_value ?? localFallback?.financial_value ?? 0),
    financial_currency: row.financial_currency || meta.financial_currency || localFallback?.financial_currency || 'ر.س',
    bank_details: row.bank_details || meta.bank_details || localFallback?.bank_details || '',
    in_kind_value: Number(row.in_kind_value ?? meta.in_kind_value ?? localFallback?.in_kind_value ?? 0),
    in_kind_description: row.in_kind_description || meta.in_kind_description || localFallback?.in_kind_description || '',
    show_in_transparency:
      row.show_in_transparency !== undefined
        ? Boolean(row.show_in_transparency)
        : meta.show_in_transparency !== undefined
          ? Boolean(meta.show_in_transparency)
          : Boolean(localFallback?.show_in_transparency),
    transparency_disclosure: row.transparency_disclosure || localFallback?.transparency_disclosure,
    kpi_rating: Number(row.kpi_rating ?? meta.kpi_rating ?? localFallback?.kpi_rating ?? 5),
    internal_notes: row.internal_notes || meta.internal_notes || localFallback?.internal_notes || '',
    meetings_log: Array.isArray(row.meetings_log)
      ? row.meetings_log
      : Array.isArray(meta.meetings_log)
        ? meta.meetings_log
        : localFallback?.meetings_log || [],
    joint_projects: Array.isArray(row.joint_projects)
      ? row.joint_projects
      : Array.isArray(meta.joint_projects)
        ? meta.joint_projects
        : localFallback?.joint_projects || [],
    outcome_summary: row.outcome_summary || meta.outcome_summary || localFallback?.outcome_summary || '',
    logo_url: (row.logo_url && row.logo_url !== '/logo-reform.svg' ? row.logo_url : '') || (localFallback?.logo_url && localFallback.logo_url !== '/logo-reform.svg' ? localFallback.logo_url : '') || '/logo-alijtimaiah.png',
    is_active: isActive,
    is_visible: isVisible,
    created_by: row.created_by || meta.created_by || localFallback?.created_by || '',
    updated_by: row.updated_by || meta.updated_by || localFallback?.updated_by || '',
    change_log: Array.isArray(row.change_log)
      ? row.change_log
      : Array.isArray(meta.change_log)
        ? meta.change_log
        : localFallback?.change_log || [],
    created_at: row.created_at || localFallback?.created_at || new Date().toISOString(),
    updated_at: row.updated_at || localFallback?.updated_at,
  };
}

function buildPartnerDbPayloads(saved: Partner, nowIso: string): { full: Record<string, any>; core: Record<string, any> } {
  const validId = isValidPhase2Uuid(saved.id) ? saved.id : generatePhase2Uuid();
  const isVisible = saved.is_visible !== false;
  const isActive = saved.is_active !== false && isVisible;
  const category = PARTNER_TYPE_TO_CATEGORY[saved.type] || 'charity';
  const packedMeta = JSON.stringify({
    type: saved.type || 'institution',
    role_label: (saved.role_label || '').trim(),
    show_role: saved.show_role !== false,
    show_text: saved.show_text !== false,
    sort_order: Number.isFinite(Number(saved.sort_order)) ? Number(saved.sort_order) : 0,
    agreement_title: saved.agreement_title || '',
    contract_number: saved.contract_number || '',
    cooperation_field: saved.cooperation_field || '',
    start_date: saved.start_date || '',
    end_date: saved.end_date || '',
    responsible_person: saved.responsible_person || '',
    contact_position: saved.contact_position || '',
    outcome_summary: saved.outcome_summary || '',
    contact_email: saved.contact_email || '',
    contact_phone: saved.contact_phone || '',
    mou_text: saved.mou_text || '',
    mou_pdf_url: saved.mou_pdf_url || '',
    mou_pdf_name: saved.mou_pdf_name || '',
    support_type: saved.support_type || 'strategic',
    financial_value: Number(saved.financial_value || 0),
    financial_currency: saved.financial_currency || 'ر.س',
    bank_details: saved.bank_details || '',
    in_kind_value: Number(saved.in_kind_value || 0),
    in_kind_description: saved.in_kind_description || '',
    show_in_transparency: Boolean(saved.show_in_transparency),
    kpi_rating: saved.kpi_rating !== undefined ? Number(saved.kpi_rating) : 5,
    internal_notes: saved.internal_notes || '',
    meetings_log: Array.isArray(saved.meetings_log) ? saved.meetings_log : [],
    joint_projects: Array.isArray(saved.joint_projects) ? saved.joint_projects : [],
    created_by: saved.created_by || '',
    updated_by: saved.updated_by || '',
    change_log: Array.isArray(saved.change_log) ? saved.change_log.slice(0, 15) : [],
    is_visible: isVisible,
  });

  const core: Record<string, any> = {
    id: validId,
    name: (String(saved.name || 'شريك استراتيجي').trim() || 'شريك استراتيجي').slice(0, 255),
    logo_url: (saved.logo_url && saved.logo_url !== '/logo-reform.svg' ? saved.logo_url : '') || '/logo-alijtimaiah.png',
    category: category.slice(0, 50),
    partnership_type: packedMeta,
    contact_person: (saved.responsible_person || '').trim().slice(0, 150),
    contact_email: saved.contact_email ? saved.contact_email.trim().slice(0, 150) : null,
    contact_phone: saved.contact_phone ? saved.contact_phone.trim().slice(0, 50) : null,
    is_active: isActive,
    is_visible: isVisible,
    created_at: saved.created_at || nowIso,
    updated_at: saved.updated_at || nowIso,
  };

  return { full: core, core };
}

function generateNextFamilyCode(existingFamilies: ProductiveFamily[]): string {
  const existingCodes = new Set(existingFamilies.map((f) => String(f.family_code || '').trim().toUpperCase()));
  let maxNum = 0;
  existingFamilies.forEach((f) => {
    const match = String(f.family_code || '').match(/FAM-(\d+)/i);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  });
  let candidateNum = Math.max(maxNum + 1, existingFamilies.length + 1);
  let candidate = `FAM-${String(candidateNum).padStart(4, '0')}`;
  while (existingCodes.has(candidate.toUpperCase())) {
    candidateNum += 1;
    candidate = `FAM-${String(candidateNum).padStart(4, '0')}`;
  }
  return candidate.slice(0, 50);
}

function inferFamilySupportTrack(specialty?: string): 'culinary' | 'crafts' | 'textiles' | 'services' | 'agriculture' {
  const cat = String(specialty || '');
  if (/(أغذية|حلويات|مخبوزات|معجنات|قهوة|عسل)/.test(cat)) return 'culinary';
  if (/(خياطة|تطريز|نسيج|ملابس|شالات)/.test(cat)) return 'textiles';
  if (/(عطور|بخور|خدمات|منزلية)/.test(cat)) return 'services';
  if (/(زراع|نبات|تغليف)/.test(cat)) return 'agriculture';
  return 'crafts';
}

function buildProductiveFamilyDbPayloads(saved: ProductiveFamily): { full: Record<string, any>; core: Record<string, any> } {
  const validId = isValidPhase2Uuid(saved.id) ? saved.id : generatePhase2Uuid();
  const dbStatus = !saved.is_active
    ? 'suspended'
    : saved.training_status === 'under_review'
    ? 'under_review'
    : saved.training_status === 'suspended'
    ? 'suspended'
    : saved.training_status === 'graduated'
    ? 'graduated'
    : 'active';

  const fallbackTrainingStatus =
    saved.training_status === 'graduated'
      ? 'certified'
      : saved.training_status === 'under_review'
      ? 'in_training'
      : saved.training_status === 'suspended'
      ? 'enrolled'
      : saved.training_status;

  const cleanName = (String(saved.representative_name || 'أسرة منتجة').trim() || 'أسرة منتجة').slice(0, 200);
  const cleanCategory = (String(saved.specialty || 'حرف يدوية وخياطة').trim() || 'حرف يدوية وخياطة').slice(0, 100);
  const cleanCode = (String(saved.family_code || `FAM-${Date.now().toString().slice(-6)}`).trim()).slice(0, 50);
  const cleanPhone = String(saved.phone ?? '').trim().slice(0, 50);
  const cleanCity = (String(saved.location || 'أمانة العاصمة (صنعاء)').trim() || 'أمانة العاصمة (صنعاء)').slice(0, 100);

  const core: Record<string, any> = {
    id: validId,
    family_code: cleanCode,
    brand_name: cleanName,
    manager_name: cleanName,
    category: cleanCategory,
    support_track: inferFamilySupportTrack(cleanCategory),
    phone: cleanPhone,
    city: cleanCity,
    training_status: fallbackTrainingStatus,
    status: dbStatus,
  };

  const full: Record<string, any> = {
    ...core,
    avatar_url: saved.avatar_url ? String(saved.avatar_url).trim() : '',
    training_status: saved.training_status,
  };

  return { full, core };
}

function buildProductDbPayloads(
  saved: Product,
  resolvedCategoryId?: string | null
): { full: Record<string, any>; core: Record<string, any> } {
  const validId = isValidPhase2Uuid(saved.id) ? saved.id : generatePhase2Uuid();
  const imagesArr = saved.image_url && saved.image_url !== '/logo-reform.svg' ? [saved.image_url] : [];

  const core: Record<string, any> = {
    id: validId,
    family_id: saved.family_id,
    name: (String(saved.name || 'منتج').trim() || 'منتج').slice(0, 255),
    description: String(saved.description ?? '').trim(),
    price: Math.max(0, Number(saved.price ?? 0) || 0),
    stock_quantity: Math.max(0, Math.round(Number(saved.stock ?? 0) || 0)),
    images: imagesArr,
    is_available: saved.is_available !== false,
  };

  const full: Record<string, any> = {
    ...core,
    share_id: saved.share_id,
    category: (String(saved.category || 'أغذية وحلويات').trim() || 'أغذية وحلويات').slice(0, 100),
    currency: (String(saved.currency || 'SAR').trim() || 'SAR').slice(0, 50),
    show_price: saved.show_price !== false,
    show_stock: saved.show_stock !== false,
    show_social_share: saved.show_social_share !== false,
  };
  if (resolvedCategoryId && isValidPhase2Uuid(resolvedCategoryId)) {
    full.category_id = resolvedCategoryId;
  }

  return { full, core };
}

function mapFieldTaskFromDb(row: any, localFallback?: FieldTask): FieldTask {
  const rawStatus = String(row?.status || localFallback?.status || 'pending');
  const status: FieldTask['status'] =
    rawStatus === 'scheduled'
      ? 'pending'
      : rawStatus === 'cancelled'
        ? 'deferred'
        : rawStatus === 'in_progress' || rawStatus === 'completed' || rawStatus === 'pending' || rawStatus === 'deferred'
          ? rawStatus
          : 'pending';

  return {
    id: row.id,
    task_code: row.task_code || localFallback?.task_code || `TSK-${Date.now().toString().slice(-5)}`,
    title: row.title || localFallback?.title || 'مهمة ميدانية',
    description: row.description ?? localFallback?.description ?? '',
    assigned_to: row.assigned_team || row.assigned_to || localFallback?.assigned_to || 'فريق المسح الميداني الأول',
    location: row.location || localFallback?.location || 'الموقع الميداني',
    scheduled_date: (row.scheduled_date || localFallback?.scheduled_date || new Date().toISOString()).slice(0, 10),
    status,
    visit_notes: row.report_notes ?? row.visit_notes ?? localFallback?.visit_notes ?? '',
    form_submissions: row.form_submissions || localFallback?.form_submissions || {},
    attachments: row.attachments || localFallback?.attachments || [],
    is_visible: row.is_visible !== undefined ? row.is_visible !== false : (localFallback?.is_visible !== false),
    created_at: row.created_at || localFallback?.created_at || new Date().toISOString(),
    updated_at: row.updated_at || localFallback?.updated_at,
  };
}

function buildFieldTaskDbPayloads(saved: FieldTask, nowIso: string): { full: Record<string, any>; core: Record<string, any> } {
  const validId = isValidPhase2Uuid(saved.id) ? saved.id : generatePhase2Uuid();
  const dbStatus =
    saved.status === 'pending'
      ? 'scheduled'
      : saved.status === 'deferred'
        ? 'cancelled'
        : ['scheduled', 'in_progress', 'completed', 'cancelled'].includes(saved.status)
          ? saved.status
          : 'scheduled';

  const rawDate = typeof saved.scheduled_date === 'string' ? saved.scheduled_date.trim().slice(0, 10) : '';
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : nowIso.slice(0, 10);

  const core: Record<string, any> = {
    id: validId,
    task_code: saved.task_code,
    title: saved.title,
    description: saved.description || '',
    assigned_team: saved.assigned_to || 'فريق المسح الميداني الأول',
    location: saved.location || 'الموقع الميداني',
    scheduled_date: safeDate,
    status: dbStatus,
    report_notes: saved.visit_notes || '',
    created_at: saved.created_at || nowIso,
    updated_at: saved.updated_at || nowIso,
  };

  const full: Record<string, any> = {
    ...core,
    is_visible: saved.is_visible !== false,
  };

  return { full, core };
}

class Phase2DatabaseService {
  private hasSyncedLikesFromRemote = false;

  constructor() {
    dbService.setActiveAssetKeysProvider(() => this.buildActiveAssetReferenceKeys());
    this.initSync();
  }

  private buildActiveAssetReferenceKeys(): Set<string> {
    return collectActiveAssetReferenceKeys({
      siteSettingsValue: dbService.getSettings()?.value,
      awarenessArticles: this.getAwarenessArticles(),
      projects: this.getProjects(),
      initiatives: this.getInitiatives(),
      campaigns: this.getCampaigns(),
      events: this.getEvents(),
      eventMedia: this.getEventMedia(),
      products: this.getProducts(),
      productiveFamilies: this.getProductiveFamilies(),
      partners: this.getPartners(),
      impactMakers: (() => {
        try {
          const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('al_ijtimaiah_impact_makers') : null;
          return raw ? JSON.parse(raw) : [];
        } catch {
          return [];
        }
      })(),
      newsTickerItems: this.getNewsTickerItems(),
    });
  }

  private async cleanupOrphanedEntityAssetsAsync(candidateUrls: ReadonlyArray<string>): Promise<void> {
    if (!candidateUrls || candidateUrls.length === 0) return;
    try {
      const activeKeys = this.buildActiveAssetReferenceKeys();
      const orphanedUrls = filterOrphanedStorageUrls(candidateUrls, activeKeys);
      if (orphanedUrls.length === 0) return;
      for (const url of orphanedUrls) {
        await dbService.removeStorageObjectByPublicUrl(url);
      }
      await dbService.deleteMediaCatalogRowsByUrlsAsync(orphanedUrls);
    } catch {
      // ignore non-fatal storage cleanup issues
    }
  }

  private async cleanupLinkedNewsTickerItemsAsync(
    targetId: string,
    options?: {
      entityPrefix?: 'campaign' | 'initiative' | 'development' | 'project' | 'media' | 'article' | 'product';
      shareId?: number;
      slug?: string;
    }
  ): Promise<void> {
    try {
      const linkedItems = this.getNewsTickerItems().filter((t) =>
        matchesLinkedNewsTickerItem(t, targetId, options)
      );
      for (const item of linkedItems) {
        await this.deleteNewsTickerItem(item.id);
      }
    } catch {
      // ignore linked ticker cleanup warning
    }
  }

  private async removeEditorialArticleMetaRemoteAsync(articleId: string): Promise<void> {
    try {
      const now = new Date().toISOString();
      const existingCfg = getP2Local<Record<string, any>>('editorial_articles_config', {});
      const nextMeta = { ...(existingCfg?.articles_meta || {}) };
      const hadKey = Object.prototype.hasOwnProperty.call(nextMeta, articleId);
      if (hadKey) {
        delete nextMeta[articleId];
      }
      const nextLocalCfg = {
        ...existingCfg,
        updated_at: now,
        articles_meta: nextMeta,
      };
      setP2Local('editorial_articles_config', nextLocalCfg);

      const client = getSupabaseClient();
      if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          await this.ensureFreshSupabaseSession();
          const { data: remoteRow } = await client
            .from('site_settings')
            .select('value')
            .eq('key', 'editorial_articles_config')
            .maybeSingle();
          const remoteVal =
            remoteRow?.value && typeof remoteRow.value === 'object'
              ? (remoteRow.value as Record<string, any>)
              : {};
          const remoteMeta = { ...(remoteVal.articles_meta || {}) };
          if (Object.prototype.hasOwnProperty.call(remoteMeta, articleId) || hadKey) {
            delete remoteMeta[articleId];
            const deletedIds = getP2Local<string[]>('deleted_awareness_article_ids', []);
            for (const delId of deletedIds) {
              delete remoteMeta[delId];
            }
            const nextRemoteValue = {
              ...remoteVal,
              updated_at: now,
              articles_meta: remoteMeta,
            };
            const { error } = await client.from('site_settings').upsert(
              {
                key: 'editorial_articles_config',
                value: nextRemoteValue,
                category: 'editorial',
                description: 'بيانات التحرير والسيو وحالات النشر لمقالات المنصة',
                updated_at: now,
              },
              { onConflict: 'key' }
            );
            if (error && typeof fetch !== 'undefined') {
              const headers = await this.getApiAuthHeaders();
              await fetch('/api/content/site_settings', {
                method: 'POST',
                headers,
                credentials: 'include',
                body: JSON.stringify({
                  key: 'editorial_articles_config',
                  value: nextRemoteValue,
                  category: 'editorial',
                  updated_at: now,
                }),
              });
            }
          }
        } catch {}
      }
    } catch {}
  }

  private async persistProductiveMarketConfigAsync(updated: ProductiveMarketConfig): Promise<void> {
    const client = getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    try {
      await this.ensureFreshSupabaseSession();
      const settingPayload = {
        key: 'productive_market_config',
        value: updated,
        category: 'marketplace',
        description: 'إعدادات سوق الاجتماعية (المجالات، المحافظات اليمنية، تصنيفات المنتجات)',
        updated_at: updated.updated_at,
      };
      const { error } = await client.from('site_settings').upsert(settingPayload, { onConflict: 'key' });
      if (error) {
        const { error: updErr } = await client
          .from('site_settings')
          .update({ value: updated, updated_at: updated.updated_at })
          .eq('key', 'productive_market_config');
        if (updErr && typeof fetch !== 'undefined') {
          const headers = await this.getApiAuthHeaders();
          await fetch('/api/content/site_settings', {
            method: 'POST',
            headers,
            credentials: 'include',
            body: JSON.stringify(settingPayload),
          });
        }
      }
    } catch {}
  }

  private migrateLegacyIdsIfNeeded(): void {
    try {
      // 1. Projects
      const projs = getP2Local<Project[]>('projects', []);
      let projsChanged = false;
      const updatedProjs = projs.map((p) => {
        if (!isValidPhase2Uuid(p.id)) {
          projsChanged = true;
          return { ...p, id: generatePhase2Uuid() };
        }
        return p;
      });
      if (projsChanged) {
        setP2Local('projects', updatedProjs);
      }

      // 2. Initiatives
      const inits = getP2Local<Initiative[]>('initiatives', []);
      let initsChanged = false;
      const updatedInits = inits.map((i) => {
        let changed = false;
        let newInit = { ...i };
        if (!isValidPhase2Uuid(i.id)) {
          newInit.id = generatePhase2Uuid();
          changed = true;
        }
        if (newInit.is_visible === undefined) {
          newInit.is_visible = true;
          changed = true;
        }
        if (changed) initsChanged = true;
        return newInit;
      });
      if (initsChanged) {
        setP2Local('initiatives', updatedInits);
      }

      // 3. Campaigns
      const camps = getP2Local<Campaign[]>('campaigns', []);
      let campsChanged = false;
      const updatedCamps = camps.map((c) => {
        if (!isValidPhase2Uuid(c.id)) {
          campsChanged = true;
          return { ...c, id: generatePhase2Uuid() };
        }
        return c;
      });
      if (campsChanged) {
        setP2Local('campaigns', updatedCamps);
      }

      // 4. Events
      const evts = getP2Local<EventItem[]>('events', []);
      let evtsChanged = false;
      const updatedEvts = evts.map((ev) => {
        if (!isValidPhase2Uuid(ev.id)) {
          evtsChanged = true;
          return { ...ev, id: generatePhase2Uuid() };
        }
        return ev;
      });
      if (evtsChanged) {
        setP2Local('events', updatedEvts);
      }

      // 5. Partners
      const ptns = getP2Local<Partner[]>('partners', []);
      let ptnsChanged = false;
      const updatedPtns = ptns.map((pt) => {
        let changed = false;
        const nextPt = { ...pt };
        if (!isValidPhase2Uuid(pt.id)) {
          nextPt.id = generatePhase2Uuid();
          changed = true;
        }
        if (nextPt.is_visible === undefined) {
          nextPt.is_visible = nextPt.is_active !== false;
          changed = true;
        }
        if (changed) ptnsChanged = true;
        return nextPt;
      });
      if (ptnsChanged) {
        setP2Local('partners', updatedPtns);
      }

      // 6. Field Tasks
      const fTasks = getP2Local<FieldTask[]>('field_tasks', []);
      let fTasksChanged = false;
      const updatedTasks = fTasks.map((t) => {
        let changed = false;
        const nextTask = { ...t };
        if (!isValidPhase2Uuid(t.id)) {
          nextTask.id = generatePhase2Uuid();
          changed = true;
        }
        if (nextTask.is_visible === undefined) {
          nextTask.is_visible = true;
          changed = true;
        }
        if (changed) fTasksChanged = true;
        return nextTask;
      });
      if (fTasksChanged) {
        setP2Local('field_tasks', updatedTasks);
      }
    } catch (e) {
      console.warn('تنبيه أثناء فحص ترحيل المعرفات القديمة:', e);
    }
  }

  private isJwtExpired(token?: string | null): boolean {
    if (!token || typeof token !== 'string') return true;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded));
      if (typeof payload?.exp === 'number') {
        return payload.exp * 1000 < Date.now() + 45000;
      }
    } catch {}
    return false;
  }

  private async ensureFreshSupabaseSession(): Promise<string | null> {
    try {
      const client = getSupabaseClient();
      if (!client) return null;
      const { data } = await client.auth.getSession();
      let session = data?.session || null;
      const expMs = session?.expires_at ? session.expires_at * 1000 : 0;
      if (!session || !session.access_token || (expMs > 0 && expMs < Date.now() + 60000)) {
        const refreshed = await client.auth.refreshSession().catch(() => null);
        if (refreshed?.data?.session?.access_token) {
          session = refreshed.data.session;
        }
      }
      return session?.access_token || null;
    } catch {
      return null;
    }
  }

  private async getApiAuthHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const storedToken = getStoredAuthToken();
    const freshSupaToken = await this.ensureFreshSupabaseSession();

    if (freshSupaToken) {
      headers['x-supabase-auth'] = freshSupaToken;
    }

    if (storedToken && !this.isJwtExpired(storedToken)) {
      headers['Authorization'] = `Bearer ${storedToken}`;
    } else if (freshSupaToken) {
      headers['Authorization'] = `Bearer ${freshSupaToken}`;
    } else if (storedToken) {
      headers['Authorization'] = `Bearer ${storedToken}`;
    }

    return headers;
  }

  private volunteerSyncError: string | null = null;

  public getVolunteerSyncError(): string | null {
    return this.volunteerSyncError;
  }

  private initSync(): void {
    // ترحيل غير إتلافي لمفاتيح التخزين المحلي القديمة إلى الأسماء المركزية الموحّدة
    migrateLegacyLocalStoresNonDestructive();

    // ترحيل أي معرفات نصية قديمة إلى UUID صالح
    this.migrateLegacyIdsIfNeeded();

    // مزامنة فورية عند بدء التطبيق
    this.syncAllFromSupabase().catch(() => {});

    // الاستماع لعودة الاتصال بالإنترنت لإعادة المزامنة التلقائية
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.syncAllFromSupabase().catch(() => {});
      });
    }
  }

  private syncPromise: Promise<void> | null = null;
  private lastSyncDoneAt = 0;
  private mediaContentTypesWriteCount = 0;
  private lastLocalContentTypesMutationAt = 0;
  private lastLocalNewsTickerSettingsMutationAt = 0;

  /**
   * جلب ومزامنة البيانات الحقيقية من جداول Supabase المعتمدة وتحديث الذاكرة و IndexedDB
   */
  public async syncAllFromSupabase(force = false): Promise<void> {
    const client = getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }
    if (this.syncPromise) {
      return this.syncPromise;
    }
    if (!force && this.lastSyncDoneAt > 0 && Date.now() - this.lastSyncDoneAt < 5000) {
      return;
    }
    this.syncPromise = this.performSyncAllFromSupabase(client).finally(() => {
      this.syncPromise = null;
      this.lastSyncDoneAt = Date.now();
    });
    return this.syncPromise;
  }

  private async performSyncAllFromSupabase(client: NonNullable<ReturnType<typeof getSupabaseClient>>): Promise<void> {

    try {
      const authCtx = getStoredAuthContext();
      if (authCtx.isAdmin || getStoredAuthToken()) {
        await this.ensureFreshSupabaseSession();
      }
      const [
        { data: projs, error: pErr },
        { data: inits, error: iErr },
        { data: camps, error: cErr },
        { data: dons, error: dErr },
        { data: dnrs, error: dnrErr },
        { data: vOpps, error: voErr },
        { data: vApps, error: vaErr },
        { data: parts, error: partErr },
        { data: cases, error: caseErr },
        { data: trans, error: tErr },
        { data: arts, error: aErr },
        { data: sReqs, error: sErr },
        { data: dMethods, error: dmErr },
        { data: nTicker, error: ntErr },
        { data: recDons, error: recErr },
        { data: fams, error: famErr },
        { data: prods, error: prodErr },
        { data: mConfigRow, error: mcErr },
        { data: partnersCfgRow, error: pCfgErr },
        { data: volCfgRow, error: vCfgErr },
        { data: mediaTypesRow, error: mtErr },
        { data: remoteOrders, error: ordErr },
        { data: remoteEvents, error: evErr },
        { data: remoteFieldTasks, error: ftErr },
        { data: remoteEventRegs, error: evRegErr },
        { data: editorialCfgRow, error: edCfgErr },
        { data: authorMetricsRow, error: amCfgErr },
        { data: newsTickerCfgRow, error: ntCfgErr },
        { data: volCertTplRow, error: vcTplErr },
      ] = await Promise.all([
        client.from('projects').select('*'),
        client.from('initiatives').select('*'),
        client.from('campaigns').select('*'),
        authCtx.isAdmin
          ? client.from('donations').select('*')
          : client.from('public_donations_summary').select('*'),
        client.from('donors').select('*'),
        client.from('volunteer_opportunities').select('*'),
        authCtx.isAdmin
          ? client.from('volunteer_applications').select('*')
          : Promise.resolve({ data: null, error: null }),
        authCtx.isAdmin
          ? client.from('partners').select('*').order('created_at', { ascending: false })
          : client.from('public_partners_showcase').select('*'),
        client.from('social_cases').select('*'),
        client.from('reports').select('*').order('created_at', { ascending: false }),
        client.from('awareness_articles').select('*'),
        client.from('service_requests').select('*'),
        client.from('donation_methods').select('*'),
        client.from('news_ticker').select('*').order('created_at', { ascending: false }),
        client.from('recurring_donations').select('*'),
        client.from('productive_families').select('*'),
        client.from('products').select('*'),
        client.from('site_settings').select('key, value').eq('key', 'productive_market_config').maybeSingle(),
        client.from('site_settings').select('key, value').eq('key', 'partners_showcase_config').maybeSingle(),
        client.from('site_settings').select('key, value').eq('key', 'volunteer_showcase_config').maybeSingle(),
        client.from('site_settings').select('key, value, updated_at').eq('key', 'media_content_types').maybeSingle(),
        client.from('orders').select('*').order('created_at', { ascending: false }),
        client.from('events').select('*').order('created_at', { ascending: false }),
        client.from('field_tasks').select('*').order('created_at', { ascending: false }),
        authCtx.isAdmin
          ? client.from('event_registrations').select('*').order('created_at', { ascending: false })
          : Promise.resolve({ data: null, error: null }),
        client.from('site_settings').select('key, value').eq('key', 'editorial_articles_config').maybeSingle(),
        client.from('site_settings').select('key, value').eq('key', 'editorial_author_metrics').maybeSingle(),
        client.from('site_settings').select('key, value, updated_at').eq('key', 'news_ticker_settings').maybeSingle(),
        client.from('site_settings').select('key, value, updated_at').eq('key', 'volunteer_certificate_template').maybeSingle(),
      ]);

      let pendingProjectDeleteIds = new Set<string>();
      let pendingProjectUpsertIds = new Set<string>();
      let pendingInitiativeDeleteIds = new Set<string>();
      let pendingInitiativeUpsertIds = new Set<string>();
      let pendingCampaignDeleteIds = new Set<string>();
      let pendingCampaignUpsertIds = new Set<string>();
      let pendingDonationDeleteIds = new Set<string>();
      let pendingDonationUpsertIds = new Set<string>();
      let pendingPartnerDeleteIds = new Set<string>();
      let pendingFieldTaskDeleteIds = new Set<string>();
      let pendingVolunteerOppDeleteIds = new Set<string>();
      let pendingVolunteerOppWriteIds = new Set<string>();
      let pendingEventDeleteIds = new Set<string>();
      let pendingEventWriteIds = new Set<string>();
      let pendingFamilyDeleteIds = new Set<string>();
      let pendingProductDeleteIds = new Set<string>();
      let pendingAwarenessDeleteIds = new Set<string>();
      let pendingAwarenessUpsertIds = new Set<string>();
      let hasPendingMediaContentTypesWrite = false;
      let hasPendingNewsTickerSettingsWrite = false;
      try {
        const pendingItems = await localDb.sync_queue
          .filter((item) => item.syncStatus !== 'synced')
          .toArray();
        pendingItems.forEach((p: any) => {
          if (
            p.table === 'site_settings' &&
            (p.action === 'insert' || p.action === 'update') &&
            (p?.data?.key === 'media_content_types' ||
              p?.data?.id === 'media_content_types' ||
              p?.record_id === 'media_content_types')
          ) {
            hasPendingMediaContentTypesWrite = true;
          }
          if (
            p.table === 'site_settings' &&
            (p.action === 'insert' || p.action === 'update') &&
            (p?.data?.key === 'news_ticker_settings' ||
              p?.data?.id === 'news_ticker_settings' ||
              p?.record_id === 'news_ticker_settings')
          ) {
            hasPendingNewsTickerSettingsWrite = true;
          }
          const id = p?.data?.id || p?.record_id;
          if (!id) return;
          if (p.action === 'delete') {
            if (p.table === 'projects') pendingProjectDeleteIds.add(id);
            else if (p.table === 'initiatives') pendingInitiativeDeleteIds.add(id);
            else if (p.table === 'campaigns') pendingCampaignDeleteIds.add(id);
            else if (p.table === 'donations') pendingDonationDeleteIds.add(id);
            else if (p.table === 'partners') pendingPartnerDeleteIds.add(id);
            else if (p.table === 'field_tasks') pendingFieldTaskDeleteIds.add(id);
            else if (p.table === 'volunteer_opportunities') pendingVolunteerOppDeleteIds.add(id);
            else if (p.table === 'events') pendingEventDeleteIds.add(id);
            else if (p.table === 'productive_families') pendingFamilyDeleteIds.add(id);
            else if (p.table === 'products') pendingProductDeleteIds.add(id);
            else if (p.table === 'awareness_articles') pendingAwarenessDeleteIds.add(id);
          } else if (p.action === 'insert' || p.action === 'update') {
            if (p.table === 'projects') pendingProjectUpsertIds.add(id);
            else if (p.table === 'initiatives') pendingInitiativeUpsertIds.add(id);
            else if (p.table === 'campaigns') pendingCampaignUpsertIds.add(id);
            else if (p.table === 'donations') pendingDonationUpsertIds.add(id);
            else if (p.table === 'volunteer_opportunities') pendingVolunteerOppWriteIds.add(id);
            else if (p.table === 'events') pendingEventWriteIds.add(id);
            else if (p.table === 'awareness_articles') pendingAwarenessUpsertIds.add(id);
          }
        });
      } catch {}

      let remoteProjectsRaw: any[] | null = null;
      if (!pErr && Array.isArray(projs)) {
        remoteProjectsRaw = projs;
      } else {
        try {
          const res = await fetch('/api/content/projects');
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              remoteProjectsRaw = json.data;
            }
          }
        } catch {
          // ignore fallback error
        }
      }
      if (remoteProjectsRaw !== null) {
        const filteredProjs = remoteProjectsRaw.filter(
          (p: any) => !p.deleted_at && !pendingProjectDeleteIds.has(p.id)
        );
        const remoteProjIds = new Set(filteredProjs.map((p: any) => p.id));
        const localProjs = getP2Local<Project[]>('projects', []);
        for (const loc of localProjs) {
          if (
            pendingProjectUpsertIds.has(loc.id) &&
            !pendingProjectDeleteIds.has(loc.id) &&
            !remoteProjIds.has(loc.id)
          ) {
            filteredProjs.push(loc);
          }
        }
        setP2Local('projects', filteredProjs);
      }

      let remoteInitiativesRaw: any[] | null = null;
      if (!iErr && Array.isArray(inits)) {
        remoteInitiativesRaw = inits;
      } else {
        try {
          const res = await fetch('/api/content/initiatives');
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              remoteInitiativesRaw = json.data;
            }
          }
        } catch {
          // ignore fallback error
        }
      }
      if (remoteInitiativesRaw !== null) {
        const filteredInits = remoteInitiativesRaw.filter(
          (i: any) => !i.deleted_at && !pendingInitiativeDeleteIds.has(i.id)
        );
        const remoteInitIds = new Set(filteredInits.map((i: any) => i.id));
        const localInits = getP2Local<Initiative[]>('initiatives', []);
        for (const loc of localInits) {
          if (
            pendingInitiativeUpsertIds.has(loc.id) &&
            !pendingInitiativeDeleteIds.has(loc.id) &&
            !remoteInitIds.has(loc.id)
          ) {
            filteredInits.push(loc);
          }
        }
        setP2Local('initiatives', filteredInits);
      }

      const mergeCampaigns = (remoteList: any[]) => {
        const currentLocal = getP2Local<Campaign[]>('campaigns', []);
        const localMap = new Map<string, Campaign>();
        currentLocal.forEach((c) => localMap.set(c.id, c));

        const cleanRemote = remoteList.filter(
          (c: any) => !c.deleted_at && !pendingCampaignDeleteIds.has(c.id)
        );

        const mappedRemote = cleanRemote.map((remoteCamp: any) => {
          const loc = pendingCampaignUpsertIds.has(remoteCamp.id) ? localMap.get(remoteCamp.id) : undefined;

          // استخراج البيانات الوصفية والوسم ونوع الحملة المخصص من التقارير jsonb
          let metaBadgeLabel: string | undefined = undefined;
          let metaShowBadge: boolean | undefined = undefined;
          let metaShowSocialShare: boolean | undefined = undefined;
          let metaCustomTypeLabel: string | undefined = undefined;
          let metaOriginalType: string | undefined = undefined;

          if (Array.isArray(remoteCamp.reports)) {
            const meta = remoteCamp.reports.find((r: any) => r && r.type === 'campaign_meta');
            if (meta) {
              metaBadgeLabel = meta.badge_label;
              metaShowBadge = meta.show_badge;
              metaShowSocialShare = meta.show_social_share;
              metaCustomTypeLabel = meta.custom_type_label;
              metaOriginalType = meta.original_type;
            }
          }

          const badgeLabel = loc?.badge_label !== undefined
            ? loc.badge_label
            : (metaBadgeLabel !== undefined
                ? metaBadgeLabel
                : (remoteCamp.badge_label !== undefined
                    ? remoteCamp.badge_label
                    : (remoteCamp.type === 'urgent' ? 'إغاثة عاجلة' : '')));

          const showBadge = loc?.show_badge !== undefined
            ? loc.show_badge
            : (metaShowBadge !== undefined
                ? metaShowBadge
                : (remoteCamp.show_badge !== undefined ? remoteCamp.show_badge : true));

          const showSocialShare = loc?.show_social_share !== undefined
            ? loc.show_social_share
            : (metaShowSocialShare !== undefined
                ? metaShowSocialShare
                : (remoteCamp.show_social_share !== undefined ? remoteCamp.show_social_share : true));

          const customTypeLabel = loc?.custom_type_label || metaCustomTypeLabel || remoteCamp.custom_type_label || '';
          const finalType = loc?.type || metaOriginalType || remoteCamp.type || 'urgent';

          return {
            ...remoteCamp,
            ...(loc || {}),
            ...remoteCamp,
            type: finalType,
            badge_label: badgeLabel,
            show_badge: showBadge,
            show_social_share: showSocialShare,
            custom_type_label: customTypeLabel,
            cover_image: (remoteCamp.cover_image && remoteCamp.cover_image !== '/logo-reform.svg')
              ? remoteCamp.cover_image
              : (loc?.cover_image && loc.cover_image !== '/logo-reform.svg' ? loc.cover_image : (remoteCamp.image_url && remoteCamp.image_url !== '/logo-reform.svg' ? remoteCamp.image_url : '')),
            image_url: (remoteCamp.cover_image && remoteCamp.cover_image !== '/logo-reform.svg')
              ? remoteCamp.cover_image
              : (loc?.cover_image && loc.cover_image !== '/logo-reform.svg' ? loc.cover_image : (remoteCamp.image_url && remoteCamp.image_url !== '/logo-reform.svg' ? remoteCamp.image_url : '')),
          };
        });

        const remoteIds = new Set(cleanRemote.map((r: any) => r.id));
        for (const loc of currentLocal) {
          if (
            pendingCampaignUpsertIds.has(loc.id) &&
            !pendingCampaignDeleteIds.has(loc.id) &&
            !remoteIds.has(loc.id)
          ) {
            mappedRemote.push(loc);
          }
        }

        setP2Local('campaigns', mappedRemote);
      };

      if (!cErr && Array.isArray(camps)) {
        mergeCampaigns(camps);
      } else {
        try {
          const res = await fetch('/api/content/campaigns');
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              mergeCampaigns(json.data);
            }
          }
        } catch {
          // ignore fallback error
        }
      }
      const mergeDonations = (remoteList: any[]) => {
        const mappedRemote = remoteList
          .filter((d: any) => !d.deleted_at && !pendingDonationDeleteIds.has(d.id))
          .map((d: any) => ({
            ...d,
            status: d.status === 'completed' ? 'confirmed' : d.status === 'failed' ? 'rejected' : (d.status || 'pending'),
            amount: Number(d.amount || 0),
          }));
        const currentLocal = this.getDonations();
        const remoteMap = new Map<string, any>();
        mappedRemote.forEach((d: any) => remoteMap.set(d.id, d));

        const merged = [...mappedRemote];
        for (const loc of currentLocal) {
          if (
            pendingDonationUpsertIds.has(loc.id) &&
            !pendingDonationDeleteIds.has(loc.id)
          ) {
            if (!remoteMap.has(loc.id)) {
              merged.push(loc);
            } else {
              const rem = remoteMap.get(loc.id);
              if (loc.status === 'confirmed' && rem.status !== 'confirmed') {
                const idx = merged.findIndex((m) => m.id === loc.id);
                if (idx !== -1) {
                  merged[idx] = { ...rem, ...loc, status: 'confirmed' };
                }
              }
            }
          }
        }
        setP2Local('donations', merged);
      };

      let resolvedDonations: any[] | null = null;
      if (!dErr && Array.isArray(dons)) {
        if (dons.length > 0 || !authCtx.isAdmin) {
          resolvedDonations = dons;
        } else {
          try {
            const { data: pubDons, error: pubErr } = await client
              .from('public_donations_summary')
              .select('*');
            resolvedDonations = !pubErr && Array.isArray(pubDons) ? pubDons : dons;
          } catch {
            resolvedDonations = dons;
          }
        }
      } else {
        try {
          const { data: pubDons, error: pubErr } = await client
            .from('public_donations_summary')
            .select('*');
          if (!pubErr && Array.isArray(pubDons)) {
            resolvedDonations = pubDons;
          }
        } catch {}

        if (resolvedDonations === null) {
          try {
            const headers = await this.getApiAuthHeaders();
            const res = await fetch('/api/content/donations', { headers });
            if (res.ok) {
              const json = await res.json();
              if (json.success && Array.isArray(json.data)) {
                resolvedDonations = json.data;
              }
            }
          } catch {
            // preserve existing local donations
          }
        }
      }

      if (resolvedDonations !== null) {
        mergeDonations(resolvedDonations);
      }
      if (!dnrErr && Array.isArray(dnrs)) {
        const mappedDnrs = dnrs.map((dnr: any) => ({
          ...dnr,
          total_donated: Number(dnr.total_donated || dnr.total_donations || 0),
          donations_count: Number(dnr.donations_count || 1),
        }));
        setP2Local('donors', mappedDnrs);
      }
      let remoteVolOpps: any[] | null = null;
      let volSyncErrMsg: string | null = null;
      if (!voErr && Array.isArray(vOpps) && (vOpps.length > 0 || authCtx.isAdmin)) {
        remoteVolOpps = vOpps;
      } else {
        try {
          const endpoint = authCtx.isAdmin
            ? '/api/content/volunteer_opportunities'
            : '/api/public/volunteer-opportunities';
          const headers = authCtx.isAdmin
            ? await this.getApiAuthHeaders()
            : { 'Content-Type': 'application/json' };
          const res = await fetch(endpoint, { headers });
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const json = await res.json().catch(() => ({}));
            if (res.ok && json?.success && Array.isArray(json.data)) {
              remoteVolOpps = json.data;
            } else {
              volSyncErrMsg = json?.error || `تعذر قراءة الفرص التطوعية من الخادم (HTTP ${res.status}).`;
            }
          } else if (!voErr && Array.isArray(vOpps)) {
            remoteVolOpps = vOpps;
          }
        } catch (err: any) {
          if (!voErr && Array.isArray(vOpps)) {
            remoteVolOpps = vOpps;
          } else {
            volSyncErrMsg = err?.message || 'تعذر الاتصال بخادم المنصة لقراءة الفرص التطوعية.';
          }
        }
      }
      const prevVolSyncErr = this.volunteerSyncError;
      this.volunteerSyncError = volSyncErrMsg;
      if (remoteVolOpps !== null) {
        const currentLocalOpps = this.getVolunteerOpportunities();
        const localOppMap = new Map<string, VolunteerOpportunity>();
        currentLocalOpps.forEach((o) => localOppMap.set(o.id, o));
        const mergedOpps = remoteVolOpps
          .filter((o: any) => !pendingVolunteerOppDeleteIds.has(o.id))
          .map((o: any) => this.normalizeVolunteerOppFromDb(o, localOppMap.get(o.id)));
        const remoteOppIds = new Set(mergedOpps.map((o) => o.id));
        if (authCtx.isAdmin) {
          for (const loc of currentLocalOpps) {
            if (
              !remoteOppIds.has(loc.id) &&
              pendingVolunteerOppWriteIds.has(loc.id) &&
              !pendingVolunteerOppDeleteIds.has(loc.id)
            ) {
              mergedOpps.push(loc);
            }
          }
        }
        setP2Local('volunteer_opportunities', mergedOpps);
      } else if (volSyncErrMsg && volSyncErrMsg !== prevVolSyncErr && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('al_ijtimaiah_p2_updated', { detail: { table: 'volunteer_opportunities' } }));
      }
      if (authCtx.isAdmin) {
        let remoteVolApps: any[] | null = !vaErr && Array.isArray(vApps) ? vApps : null;
        if (remoteVolApps === null) {
          try {
            const headers = await this.getApiAuthHeaders();
            const res = await fetch('/api/content/volunteer_applications', { headers });
            if (res.ok) {
              const json = await res.json();
              if (json.success && Array.isArray(json.data)) remoteVolApps = json.data;
            }
          } catch {}
        }
        if (remoteVolApps !== null) {
          const localAppMap = new Map(this.getVolunteerApplications().map((a) => [a.id, a]));
          const oppTitleMap = new Map(this.getVolunteerOpportunities().map((o) => [o.id, o.title]));
          setP2Local(
            'volunteer_applications',
            remoteVolApps.map((va: any) => mapVolunteerAppFromDb(va, localAppMap.get(va.id), oppTitleMap))
          );
        }
      }

      // مزامنة الشركاء والاتفاقيات المؤسسية مع عزل كامل للبيانات الخاصة عن الزوار
      let remotePartnersRaw: any[] | null = null;
      if (!partErr && Array.isArray(parts)) {
        remotePartnersRaw = parts;
      } else {
        try {
          const headers = authCtx.isAdmin ? await this.getApiAuthHeaders() : { 'Content-Type': 'application/json' };
          const res = await fetch('/api/content/partners', { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              remotePartnersRaw = json.data;
            }
          }
        } catch {}
      }

      if (remotePartnersRaw !== null) {
        if (!authCtx.isAdmin) {
          // للزوار: استبدال كلي بالبيانات العامة المطهرة دون دمج أي بيانات خاصة محلية
          const publicMapped = remotePartnersRaw
            .filter((r: any) => !pendingPartnerDeleteIds.has(r.id))
            .map((r: any) => mapPartnerFromDb(r));
          setP2Local('partners', publicMapped);
        } else {
          const currentLocal = this.getPartners();
          const localMap = new Map<string, Partner>();
          currentLocal.forEach((p) => localMap.set(p.id, p));

          const pendingPartnerWriteIds = new Set<string>();
          try {
            const pendingWrites = await localDb.sync_queue
              .filter(
                (item) =>
                  item.table === 'partners' &&
                  (item.action === 'insert' || item.action === 'update') &&
                  item.syncStatus !== 'synced'
              )
              .toArray();
            pendingWrites.forEach((p: any) => {
              const id = p?.record_id || p?.data?.id;
              if (id) pendingPartnerWriteIds.add(id);
            });
          } catch {}

          const remoteIds = new Set<string>();
          const mapped = remotePartnersRaw
            .filter((r: any) => !pendingPartnerDeleteIds.has(r.id))
            .map((r: any) => {
              remoteIds.add(r.id);
              return mapPartnerFromDb(r, localMap.get(r.id));
            });

          currentLocal.forEach((loc) => {
            if (!remoteIds.has(loc.id) && pendingPartnerWriteIds.has(loc.id) && !pendingPartnerDeleteIds.has(loc.id)) {
              mapped.unshift(loc);
            }
          });

          setP2Local('partners', mapped);
        }
      }

      // مزامنة مهام العمل الميداني والزيارات التفقدية
      const mergeFieldTasksFromRemote = (remoteList: any[]) => {
        const currentLocal = this.getFieldTasks();
        const localMap = new Map<string, FieldTask>();
        currentLocal.forEach((t) => localMap.set(t.id, t));
        const mapped = remoteList
          .filter((r: any) => !pendingFieldTaskDeleteIds.has(r.id))
          .map((r: any) => mapFieldTaskFromDb(r, localMap.get(r.id)));
        setP2Local('field_tasks', mapped);
      };
      if (!ftErr && Array.isArray(remoteFieldTasks)) {
        mergeFieldTasksFromRemote(remoteFieldTasks);
      } else {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/field_tasks', { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              mergeFieldTasksFromRemote(json.data);
            }
          }
        } catch {}
      }

      let remoteCasesRaw: any[] | null = !caseErr && Array.isArray(cases) ? cases : null;
      if (remoteCasesRaw === null) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/social_cases', { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) remoteCasesRaw = json.data;
          }
        } catch {}
      }
      if (remoteCasesRaw !== null) {
        const localCaseMap = new Map(this.getSocialCases().map((c) => [c.id, c]));
        setP2Local(
          'social_cases',
          remoteCasesRaw.map((c: any) => mapSocialCaseFromDb(c, localCaseMap.get(c.id)))
        );
      }

      const isTransparencyReportRow = (r: any) =>
        r?.data_snapshot?.__kind === 'transparency_item' || String(r?.category || '').startsWith('transparency:');
      const isSmartReportRow = (r: any) =>
        r?.data_snapshot?.__kind === 'smart_report' || String(r?.category || '').startsWith('smart_report:');

      let remoteTransRaw: any[] | null =
        !tErr && Array.isArray(trans)
          ? trans.filter(isTransparencyReportRow).map((r: any) => dbReportRowToTransparencyItem(r))
          : null;
      if (remoteTransRaw === null) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/transparency_items', { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) remoteTransRaw = json.data;
          }
        } catch {}
      }
      if (remoteTransRaw !== null) {
        const localTransMap = new Map(this.getTransparencyItems().map((t) => [t.id, t]));
        setP2Local(
          'transparency_items',
          remoteTransRaw.map((t: any) => mapTransparencyFromDb(t, localTransMap.get(t.id)))
        );
      }
      let remoteArtsRaw: any[] | null = null;
      if (!aErr && Array.isArray(arts)) {
        remoteArtsRaw = arts;
      } else {
        try {
          const res = await fetch('/api/content/awareness_articles');
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              remoteArtsRaw = json.data;
            }
          }
        } catch {
          // ignore fallback error
        }
      }
      const deletedArticleIdSet = new Set<string>([
        ...Array.from(pendingAwarenessDeleteIds),
        ...getP2Local<string[]>('deleted_awareness_article_ids', []),
      ]);
      let editorialArticlesConfigVal: Record<string, any> =
        !edCfgErr && editorialCfgRow?.value && typeof editorialCfgRow.value === 'object'
          ? (editorialCfgRow.value as Record<string, any>)
          : getP2Local<Record<string, any>>('editorial_articles_config', {});
      if (!edCfgErr && editorialCfgRow?.value && typeof editorialCfgRow.value === 'object') {
        const localEd = getP2Local<Record<string, any>>('editorial_articles_config', {});
        const mergedMeta = {
          ...(localEd?.articles_meta || {}),
          ...(editorialCfgRow.value.articles_meta || {}),
        };
        for (const delId of deletedArticleIdSet) {
          delete mergedMeta[delId];
        }
        editorialArticlesConfigVal = {
          ...localEd,
          ...editorialCfgRow.value,
          articles_meta: mergedMeta,
        };
        setP2Local('editorial_articles_config', editorialArticlesConfigVal);
      }
      const editorialMetaById: Record<string, any> =
        editorialArticlesConfigVal?.articles_meta && typeof editorialArticlesConfigVal.articles_meta === 'object'
          ? editorialArticlesConfigVal.articles_meta
          : {};

      const authorMetricsVal =
        !amCfgErr && authorMetricsRow?.value && typeof authorMetricsRow.value === 'object'
          ? (authorMetricsRow.value as Record<string, any>)
          : null;

      if (authorMetricsVal) {
        const remoteCounts = authorMetricsVal.counts;
        if (remoteCounts && typeof remoteCounts === 'object') {
          const localCounts = getP2Local<Record<string, number>>('author_follows_counts', {});
          const mergedCounts: Record<string, number> = { ...localCounts };
          Object.entries(remoteCounts).forEach(([k, v]) => {
            const num = Math.max(0, Math.round(Number(v) || 0));
            mergedCounts[k] = num;
          });
          setP2Local('author_follows_counts', mergedCounts);
        }

        const visitorId = this.getVisitorTrackingId();
        const remoteVisitorFollows = authorMetricsVal.visitor_follows;
        if (
          visitorId &&
          remoteVisitorFollows &&
          typeof remoteVisitorFollows === 'object' &&
          Array.isArray(remoteVisitorFollows[visitorId])
        ) {
          setP2Local(
            'author_following_keys',
            remoteVisitorFollows[visitorId].map((k: unknown) => normalizeAuthorKey(String(k || ''))).filter(Boolean)
          );
        }
      }

      if (authorMetricsVal?.author_follows_ready === true) {
        const { data: authorFollowRows, error: afErr } = await client
          .from('author_follows')
          .select('author_key, visitor_id');

        if (!afErr && Array.isArray(authorFollowRows)) {
          const tableCounts: Record<string, number> = {};
          const visitorId = this.getVisitorTrackingId();
          const visitorKeys: string[] = [];
          authorFollowRows.forEach((row: any) => {
            const aKey = normalizeAuthorKey(row?.author_key);
            if (!aKey) return;
            tableCounts[aKey] = (tableCounts[aKey] || 0) + 1;
            if (row?.visitor_id && visitorId && String(row.visitor_id) === visitorId) {
              visitorKeys.push(aKey);
            }
          });
          const existingCounts = getP2Local<Record<string, number>>('author_follows_counts', {});
          const nextCounts: Record<string, number> = { ...existingCounts };
          Object.entries(tableCounts).forEach(([k, v]) => {
            nextCounts[k] = Math.max(v, Number(nextCounts[k] || 0));
          });
          setP2Local('author_follows_counts', nextCounts);
          if (visitorKeys.length > 0) {
            const existingKeys = new Set(getP2Local<string[]>('author_following_keys', []));
            visitorKeys.forEach((k) => existingKeys.add(k));
            setP2Local('author_following_keys', Array.from(existingKeys));
          }
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('author_follows_changed'));
          }
        }
      }

      if (remoteArtsRaw !== null) {
        const localArts = getP2Local<AwarenessArticle[]>('awareness_articles', []);
        const localArtMap = new Map(localArts.map((a) => [a.id, a]));
        const mappedArts: AwarenessArticle[] = remoteArtsRaw
          .filter((r: any) => r && !r.deleted_at && !pendingAwarenessDeleteIds.has(r.id))
          .map((r: any) => {
            const loc = localArtMap.get(r.id);
            const meta = editorialMetaById[r.id] || {};
            const authorVal = r.author || r.author_name || loc?.author || '';
            const isPub = r.is_published !== undefined ? r.is_published !== false : (loc?.is_published !== false);
            const resolvedShowTicker =
              r.show_in_ticker !== undefined && r.show_in_ticker !== null
                ? Boolean(r.show_in_ticker)
                : meta.show_in_ticker !== undefined
                  ? Boolean(meta.show_in_ticker)
                  : Boolean(loc?.show_in_ticker);
            const resolvedShowFeatured =
              r.show_in_featured !== undefined && r.show_in_featured !== null
                ? r.show_in_featured !== false
                : meta.show_in_featured !== undefined
                  ? meta.show_in_featured !== false
                  : loc?.show_in_featured !== undefined
                    ? loc.show_in_featured !== false
                    : true;
            const resolvedHashtags = normalizeEditorialHashtags(
              r.hashtags !== undefined && r.hashtags !== null
                ? r.hashtags
                : meta.hashtags ?? meta.tags ?? meta.keywords ?? loc?.hashtags
            );
            const resolvedIsReel =
              r.is_reel !== undefined && r.is_reel !== null
                ? Boolean(r.is_reel)
                : meta.is_reel !== undefined
                  ? Boolean(meta.is_reel)
                  : loc?.is_reel;
            const resolvedReelDuration = String(
              r.reel_duration ?? meta.reel_duration ?? meta.duration ?? loc?.reel_duration ?? ''
            ).trim();
            return {
              ...r,
              author: authorVal,
              author_name: authorVal,
              author_avatar: r.author_avatar || meta.author_avatar || loc?.author_avatar || '',
              author_role: r.author_role || meta.author_role || loc?.author_role || '',
              source_name: r.source_name || meta.source_name || meta.source || loc?.source_name || '',
              photo_credit: r.photo_credit || meta.photo_credit || loc?.photo_credit || '',
              hashtags: resolvedHashtags,
              show_in_ticker: resolvedShowTicker,
              show_in_featured: resolvedShowFeatured,
              ...(resolvedIsReel !== undefined ? { is_reel: resolvedIsReel } : {}),
              ...(resolvedReelDuration ? { reel_duration: resolvedReelDuration } : {}),
              is_published: isPub,
              is_visible: r.is_visible !== undefined ? r.is_visible !== false : isPub,
              is_featured: r.is_featured !== undefined ? Boolean(r.is_featured) : Boolean(loc?.is_featured),
              show_social_share:
                r.show_social_share !== undefined
                  ? r.show_social_share !== false
                  : (loc?.show_social_share !== false),
            };
          });
        const trashedArtIds = new Set(
          (getLocal<TrashItemRecord[]>('trash_bin', []) || [])
            .filter((t) => t.entity_type === 'awareness_article')
            .map((t) => t.id)
        );
        const filteredMappedArts = mappedArts.filter((a) => !trashedArtIds.has(a.id));
        const remoteArtIds = new Set(filteredMappedArts.map((a) => a.id));
        for (const loc of localArts) {
          if (
            !loc.deleted_at &&
            !trashedArtIds.has(loc.id) &&
            pendingAwarenessUpsertIds.has(loc.id) &&
            !pendingAwarenessDeleteIds.has(loc.id) &&
            !remoteArtIds.has(loc.id)
          ) {
            filteredMappedArts.push(loc);
          }
        }
        setP2Local('awareness_articles', filteredMappedArts);
      }
      let remoteServiceRequestsRaw: any[] | null = !sErr && Array.isArray(sReqs) ? sReqs : null;
      if (remoteServiceRequestsRaw === null) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/service_requests', { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) remoteServiceRequestsRaw = json.data;
          }
        } catch {}
      }
      if (remoteServiceRequestsRaw !== null) {
        const mappedReqs = remoteServiceRequestsRaw.map((r: any) => mapServiceRequestFromDb(r));
        setP2Local('service_requests', mappedReqs);
      }

      if (!dmErr && Array.isArray(dMethods) && dMethods.length > 0) {
        setP2Local('donation_methods', dMethods);
      } else {
        try {
          const res = await fetch('/api/content/donation_methods');
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data) && json.data.length > 0) {
              setP2Local('donation_methods', json.data);
            }
          }
        } catch {
          // ignore fallback error
        }
      }

      let pendingNewsDeleteIds = new Set<string>();
      let pendingNewsUpsertIds = new Set<string>();
      try {
        const pending = await localDb.sync_queue
          .filter((item) => item.table === 'news_ticker' && item.syncStatus !== 'synced')
          .toArray();
        pending.forEach((p: any) => {
          const targetId = p?.data?.id || p?.record_id;
          if (!targetId) return;
          if (p.action === 'delete') pendingNewsDeleteIds.add(targetId);
          else if (p.action === 'insert' || p.action === 'update') pendingNewsUpsertIds.add(targetId);
        });
      } catch {}

      let remoteTickerCfgVal: Partial<NewsTickerSettings> | null =
        !ntCfgErr && newsTickerCfgRow?.value && typeof newsTickerCfgRow.value === 'object'
          ? (newsTickerCfgRow.value as Partial<NewsTickerSettings>)
          : null;
      if (!remoteTickerCfgVal) {
        try {
          const res = await fetch('/api/content/site_settings');
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              const found = json.data.find((row: any) => row?.key === 'news_ticker_settings');
              if (found?.value && typeof found.value === 'object') {
                remoteTickerCfgVal = found.value as Partial<NewsTickerSettings>;
              }
            }
          }
        } catch {}
      }

      const remoteTickerSettingsUpdatedAtMs = remoteTickerCfgVal?.updated_at
        ? new Date(remoteTickerCfgVal.updated_at).getTime() || 0
        : 0;
      const isLocalNewsTickerSettingsNewer =
        this.lastLocalNewsTickerSettingsMutationAt > 0 &&
        (remoteTickerSettingsUpdatedAtMs === 0 ||
          remoteTickerSettingsUpdatedAtMs < this.lastLocalNewsTickerSettingsMutationAt);

      if (!hasPendingNewsTickerSettingsWrite && !isLocalNewsTickerSettingsNewer && remoteTickerCfgVal) {
        const localTickerCfg = this.getNewsTickerSettings();
        const mergedTickerCfg: NewsTickerSettings = {
          ...DEFAULT_NEWS_TICKER_SETTINGS,
          ...localTickerCfg,
          ...remoteTickerCfgVal,
          ticker_categories:
            Array.isArray(remoteTickerCfgVal.ticker_categories) && remoteTickerCfgVal.ticker_categories.length > 0
              ? remoteTickerCfgVal.ticker_categories
              : localTickerCfg.ticker_categories || DEFAULT_TICKER_CATEGORIES,
          custom_categories: Array.isArray(remoteTickerCfgVal.custom_categories)
            ? remoteTickerCfgVal.custom_categories
            : localTickerCfg.custom_categories,
          item_show_category: {
            ...(localTickerCfg.item_show_category || {}),
            ...(remoteTickerCfgVal.item_show_category || {}),
          },
          item_show_featured: {
            ...(localTickerCfg.item_show_featured || {}),
            ...(remoteTickerCfgVal.item_show_featured || {}),
          },
          item_category_overrides: {
            ...(localTickerCfg.item_category_overrides || {}),
            ...(remoteTickerCfgVal.item_category_overrides || {}),
          },
          ticker_brand: {
            ...DEFAULT_SOCIAL_TICKER_BRAND,
            ...(localTickerCfg.ticker_brand || {}),
            ...(remoteTickerCfgVal.ticker_brand || {}),
          },
          breaking_ticker: {
            ...DEFAULT_BREAKING_TICKER_CONFIG,
            ...(localTickerCfg.breaking_ticker || {}),
            ...(remoteTickerCfgVal.breaking_ticker || {}),
            item_expires_at: {
              ...(localTickerCfg.breaking_ticker?.item_expires_at || {}),
              ...(remoteTickerCfgVal.breaking_ticker?.item_expires_at || {}),
            },
          },
        };
        setP2Local('news_ticker_settings', mergedTickerCfg);
      }

      const trashedNewsIds = new Set(
        (getLocal<TrashItemRecord[]>('trash_bin', []) || [])
          .filter((t) => t.entity_type === 'news_ticker')
          .map((t) => t.id)
      );
      if (!ntErr && Array.isArray(nTicker)) {
        const localTickerMap = new Map(getP2Local<NewsTickerItem[]>('news_ticker', []).map((t) => [t.id, t]));
        const mergeTickerRow = (remote: any) => {
          const localRec = localTickerMap.get(remote.id);
          if (!localRec) return remote;
          if (pendingNewsUpsertIds.has(remote.id)) return localRec;
          const localUpdatedMs = Date.parse(localRec.updated_at || '') || 0;
          const remoteUpdatedMs = Date.parse(remote.updated_at || '') || 0;
          if (localUpdatedMs > remoteUpdatedMs) return localRec;
          return remote;
        };
        if (nTicker.length > 0) {
          const filteredTicker = nTicker
            .filter((t: any) => !t?.deleted_at && !trashedNewsIds.has(t.id) && !pendingNewsDeleteIds.has(t.id))
            .map(mergeTickerRow);
          setP2Local('news_ticker', sortNewsTickerNewestFirst(filteredTicker));
          if (typeof window !== 'undefined') {
            window.localStorage.setItem('al_ijtimaiah_p2_news_ticker_seeded', 'true');
          }
        } else {
          try {
            const headers = await this.getApiAuthHeaders();
            const res = await fetch('/api/content/news_ticker', { headers });
            if (res.ok) {
              const json = await res.json();
              if (json.success && Array.isArray(json.data)) {
                const filteredApi = json.data
                  .filter((t: any) => !t?.deleted_at && !trashedNewsIds.has(t.id) && !pendingNewsDeleteIds.has(t.id))
                  .map(mergeTickerRow);
                const wasSeeded = typeof window !== 'undefined' && window.localStorage.getItem('al_ijtimaiah_p2_news_ticker_seeded') === 'true';
                if (filteredApi.length > 0 || wasSeeded) {
                  setP2Local('news_ticker', sortNewsTickerNewestFirst(filteredApi));
                }
              }
            }
          } catch {}
        }
      } else {
        try {
          const localTickerMap = new Map(getP2Local<NewsTickerItem[]>('news_ticker', []).map((t) => [t.id, t]));
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/news_ticker', { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              const filteredApi = json.data
                .filter((t: any) => !t?.deleted_at && !trashedNewsIds.has(t.id) && !pendingNewsDeleteIds.has(t.id))
                .map((t: any) => {
                  const localRec = localTickerMap.get(t.id);
                  if (!localRec) return t;
                  if (pendingNewsUpsertIds.has(t.id)) return localRec;
                  const localUpdatedMs = Date.parse(localRec.updated_at || '') || 0;
                  const remoteUpdatedMs = Date.parse(t.updated_at || '') || 0;
                  return localUpdatedMs > remoteUpdatedMs ? localRec : t;
                });
              if (filteredApi.length > 0) {
                setP2Local('news_ticker', sortNewsTickerNewestFirst(filteredApi));
              }
            }
          }
        } catch {}
      }

      if (!recErr && Array.isArray(recDons)) {
        setP2Local('recurring_donations', recDons);
      }

      if (!mcErr && mConfigRow?.value && typeof mConfigRow.value === 'object') {
        const remoteCfg = mConfigRow.value as Partial<ProductiveMarketConfig>;
        const localCfg = this.getProductiveMarketConfig();
        const rawSpecs = Array.isArray(remoteCfg.specialties) && remoteCfg.specialties.length > 0 ? remoteCfg.specialties : localCfg.specialties;
        const rawCats = Array.isArray(remoteCfg.product_categories) && remoteCfg.product_categories.length > 0 ? remoteCfg.product_categories : localCfg.product_categories;
        const mergedProductMeta = { ...(localCfg.product_meta || {}), ...(remoteCfg.product_meta || {}) };
        for (const pid of pendingProductDeleteIds) {
          delete mergedProductMeta[pid];
        }
        Object.keys(mergedProductMeta).forEach((pid) => {
          if (mergedProductMeta[pid]?.category) {
            mergedProductMeta[pid] = {
              ...mergedProductMeta[pid],
              category: normalizeProductCategoryName(mergedProductMeta[pid].category),
            };
          }
        });
        const mergedFamilyMeta = { ...(localCfg.family_meta || {}), ...(remoteCfg.family_meta || {}) };
        for (const fid of pendingFamilyDeleteIds) {
          delete mergedFamilyMeta[fid];
        }
        const mergedCfg: ProductiveMarketConfig = {
          specialties: deduplicateNamedOptions(rawSpecs),
          governorates: Array.isArray(remoteCfg.governorates) && remoteCfg.governorates.length > 0 ? remoteCfg.governorates : localCfg.governorates,
          product_categories: deduplicateNamedOptions(rawCats),
          family_meta: mergedFamilyMeta,
          product_meta: mergedProductMeta,
          updated_at: remoteCfg.updated_at || localCfg.updated_at,
        };
        setP2Local('productive_market_config', mergedCfg);

        // ترحيل صامت إذا كانت القيم المخزنة على Supabase ما زالت تحوي التصنيفات القديمة المزدوجة
        const hadLegacyInRemote =
          rawSpecs.some((s) => s.name !== normalizeProductCategoryName(s.name)) ||
          rawCats.some((c) => c.name !== normalizeProductCategoryName(c.name)) ||
          rawCats.length !== mergedCfg.product_categories.length ||
          rawSpecs.length !== mergedCfg.specialties.length;
        if (hadLegacyInRemote) {
          this.saveProductiveMarketConfig(mergedCfg);
        }
      }

      if (!pCfgErr && partnersCfgRow?.value) {
        const remotePCfg = partnersCfgRow.value as Partial<PartnersShowcaseConfig>;
        const mergedPCfg: PartnersShowcaseConfig = {
          show_partner_roles:
            remotePCfg.show_partner_roles !== undefined
              ? remotePCfg.show_partner_roles !== false
              : DEFAULT_PARTNERS_SHOWCASE_CONFIG.show_partner_roles,
          show_partner_texts:
            remotePCfg.show_partner_texts !== undefined
              ? remotePCfg.show_partner_texts !== false
              : DEFAULT_PARTNERS_SHOWCASE_CONFIG.show_partner_texts,
          invite_card: {
            ...DEFAULT_PARTNERS_SHOWCASE_CONFIG.invite_card,
            ...(remotePCfg.invite_card || {}),
          },
          updated_at: remotePCfg.updated_at,
        };
        setP2Local('partners_showcase_config', mergedPCfg);
      }

      let remoteVolCfgVal: any = !vCfgErr && volCfgRow?.value ? volCfgRow.value : null;
      if (!remoteVolCfgVal) {
        try {
          const res = await fetch('/api/content/site_settings');
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              const found = json.data.find((row: any) => row?.key === 'volunteer_showcase_config');
              if (found?.value && typeof found.value === 'object') {
                remoteVolCfgVal = found.value;
              }
            }
          }
        } catch {}
      }
      if (remoteVolCfgVal) {
        const mergedVCfg = resolveVolunteerShowcaseConfig(
          remoteVolCfgVal as Partial<VolunteerShowcaseConfig>
        );
        setP2Local('volunteer_showcase_config', mergedVCfg);
      }

      let remoteVolCertTplVal: any = !vcTplErr && volCertTplRow?.value ? volCertTplRow.value : null;
      if (!remoteVolCertTplVal) {
        try {
          const res = await fetch('/api/content/site_settings');
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              const found = json.data.find((row: any) => row?.key === 'volunteer_certificate_template');
              if (found?.value && typeof found.value === 'object') {
                remoteVolCertTplVal = found.value;
              }
            }
          }
        } catch {}
      }
      if (remoteVolCertTplVal) {
        setP2Local(
          'volunteer_certificate_template',
          resolveVolunteerCertificateTemplate(remoteVolCertTplVal)
        );
      }

      let remoteMediaTypesVal: any =
        !mtErr && mediaTypesRow?.value && typeof mediaTypesRow.value === 'object'
          ? mediaTypesRow.value
          : null;
      if (!remoteMediaTypesVal) {
        try {
          const res = await fetch('/api/content/site_settings');
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              const found = json.data.find((row: any) => row?.key === 'media_content_types');
              if (found?.value && typeof found.value === 'object') {
                remoteMediaTypesVal = found.value;
              }
            }
          }
        } catch {}
      }
      const remoteMediaUpdatedAtMs = remoteMediaTypesVal?.updated_at
        ? new Date(remoteMediaTypesVal.updated_at).getTime() || 0
        : 0;
      const isLocalContentTypesNewer =
        this.mediaContentTypesWriteCount > 0 ||
        (this.lastLocalContentTypesMutationAt > 0 &&
          remoteMediaUpdatedAtMs > 0 &&
          remoteMediaUpdatedAtMs < this.lastLocalContentTypesMutationAt);

      if (!hasPendingMediaContentTypesWrite && !isLocalContentTypesNewer && remoteMediaTypesVal) {
        const remoteDeletedKeys = Array.isArray(remoteMediaTypesVal.deleted_keys)
          ? remoteMediaTypesVal.deleted_keys.map((k: any) => String(k))
          : null;
        if (remoteDeletedKeys) {
          setP2Local('deleted_content_type_keys', remoteDeletedKeys);
        }
        if (Array.isArray(remoteMediaTypesVal.items)) {
          setP2Local('content_types', remoteMediaTypesVal.items);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('content_types_changed', {
                detail: { synced: true, count: remoteMediaTypesVal.items.length },
              })
            );
          }
        }
      }

      const marketCfg = this.getProductiveMarketConfig();

      let remoteFamsRaw: any[] | null = !famErr && Array.isArray(fams) ? fams : null;
      if (remoteFamsRaw === null) {
        try {
          const headers = authCtx.isAdmin ? await this.getApiAuthHeaders() : { 'Content-Type': 'application/json' };
          const res = await fetch('/api/content/productive_families', { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              remoteFamsRaw = json.data;
            }
          }
        } catch {}
      }

      if (remoteFamsRaw !== null) {
        const currentLocalFams = this.getProductiveFamilies();
        const localFamMap = new Map<string, ProductiveFamily>();
        currentLocalFams.forEach((f) => localFamMap.set(f.id, f));

        const pendingFamilyWriteIds = new Set<string>();
        try {
          const pendingWrites = await localDb.sync_queue
            .filter(
              (item) =>
                item.table === 'productive_families' &&
                (item.action === 'insert' || item.action === 'update') &&
                item.syncStatus !== 'synced'
            )
            .toArray();
          pendingWrites.forEach((p: any) => {
            const id = p?.record_id || p?.data?.id;
            if (id) pendingFamilyWriteIds.add(id);
          });
        } catch {}

        const remoteFamIds = new Set<string>();
        const legacyFamIdsToUpdate: Array<{ id: string; specialty: string }> = [];
        const mappedFamilies: ProductiveFamily[] = remoteFamsRaw
          .filter((f: any) => !pendingFamilyDeleteIds.has(f.id))
          .map((f: any) => {
            remoteFamIds.add(f.id);
            const loc = localFamMap.get(f.id);
            if (pendingFamilyWriteIds.has(f.id) && loc) {
              return loc;
            }
            const meta = marketCfg.family_meta?.[f.id];
            const resolvedTrainingStatus: ProductiveFamily['training_status'] =
              meta?.training_status ||
              (f.status === 'under_review' || f.status === 'suspended' || f.status === 'graduated'
                ? f.status
                : f.training_status === 'certified'
                ? 'graduated'
                : f.training_status === 'in_training'
                ? 'enrolled'
                : f.training_status || loc?.training_status || 'enrolled');

            const rawSpec = f.category || f.support_track || 'حرف يدوية وخياطة';
            const normalizedSpec = normalizeProductCategoryName(rawSpec);
            if (f.category && f.category !== normalizedSpec) {
              legacyFamIdsToUpdate.push({ id: f.id, specialty: normalizedSpec });
            }

            return {
              id: f.id,
              family_code: f.family_code || `FAM-${f.id.slice(0, 4)}`,
              representative_name: f.brand_name || f.manager_name || 'أسرة منتجة',
              specialty: normalizedSpec,
              phone: f.phone || '',
              location: f.city || 'أمانة العاصمة (صنعاء)',
              avatar_url: f.avatar_url || meta?.avatar_url || loc?.avatar_url || '',
              training_status: resolvedTrainingStatus,
              is_active: f.status !== 'suspended' && f.is_active !== false,
              products_count: Number(f.products_count ?? loc?.products_count ?? 0),
              sales_total: Number(f.sales_total ?? loc?.sales_total ?? 0),
              created_at: f.created_at || new Date().toISOString(),
            };
          });

        currentLocalFams.forEach((loc) => {
          if (!remoteFamIds.has(loc.id) && pendingFamilyWriteIds.has(loc.id) && !pendingFamilyDeleteIds.has(loc.id)) {
            mappedFamilies.unshift(loc);
          }
        });

        setP2Local('productive_families', mappedFamilies);

        if (legacyFamIdsToUpdate.length > 0 && authCtx.isAdmin) {
          Promise.allSettled(
            legacyFamIdsToUpdate.map((item) =>
              client.from('productive_families').update({ category: item.specialty }).eq('id', item.id)
            )
          ).catch(() => {});
        }
      }

      let remoteProdsRaw: any[] | null = !prodErr && Array.isArray(prods) ? prods : null;
      if (remoteProdsRaw === null) {
        try {
          const headers = authCtx.isAdmin ? await this.getApiAuthHeaders() : { 'Content-Type': 'application/json' };
          const res = await fetch('/api/content/products', { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              remoteProdsRaw = json.data;
            }
          }
        } catch {}
      }

      if (remoteProdsRaw !== null) {
        const familyList = this.getProductiveFamilies();
        const familyMap = new Map<string, string>();
        familyList.forEach((f) => familyMap.set(f.id, f.representative_name));

        const currentLocalProds = this.getProducts();
        const localProdMap = new Map<string, Product>();
        currentLocalProds.forEach((p) => localProdMap.set(p.id, p));

        const pendingProductWriteIds = new Set<string>();
        try {
          const pendingWrites = await localDb.sync_queue
            .filter(
              (item) =>
                item.table === 'products' &&
                (item.action === 'insert' || item.action === 'update') &&
                item.syncStatus !== 'synced'
            )
            .toArray();
          pendingWrites.forEach((p: any) => {
            const id = p?.record_id || p?.data?.id;
            if (id) pendingProductWriteIds.add(id);
          });
        } catch {}

        const remoteProdIds = new Set<string>();
        const legacyProdCategoriesToUpdate: Array<{ id: string; category: string }> = [];
        const mappedProducts: Product[] = remoteProdsRaw
          .filter((p: any) => !pendingProductDeleteIds.has(p.id))
          .map((p: any) => {
            remoteProdIds.add(p.id);
            const loc = localProdMap.get(p.id);
            if (pendingProductWriteIds.has(p.id) && loc) {
              return loc;
            }
            const meta = marketCfg.product_meta?.[p.id];
            const rawImg = Array.isArray(p.images) && p.images.length > 0
              ? p.images[0]
              : (typeof p.images === 'string' && p.images ? p.images : (p.image_url || loc?.image_url || ''));
            const cleanImg = rawImg === '/logo-reform.svg' ? '' : rawImg;

            const rawCategory = p.category || meta?.category || loc?.category || p.category_id || 'أغذية وحلويات';
            const normalizedCategory = normalizeProductCategoryName(rawCategory);
            if (p.category && p.category !== normalizedCategory) {
              legacyProdCategoriesToUpdate.push({ id: p.id, category: normalizedCategory });
            }

            return {
              id: p.id,
              share_id: p.share_id ?? loc?.share_id,
              family_id: p.family_id,
              family_name: familyMap.get(p.family_id) || p.family_name || loc?.family_name || 'أسرة منتجة معتمدة',
              name: p.name,
              description: p.description || '',
              category: normalizedCategory,
              price: Number(p.price ?? 0),
              currency: (p.currency || meta?.currency || loc?.currency || 'SAR') as ProductCurrency,
              show_price: p.show_price !== undefined ? Boolean(p.show_price) : (meta?.show_price !== undefined ? meta.show_price : (loc?.show_price !== undefined ? loc.show_price : true)),
              show_stock: p.show_stock !== undefined ? Boolean(p.show_stock) : (meta?.show_stock !== undefined ? meta.show_stock : (loc?.show_stock !== undefined ? loc.show_stock : true)),
              show_social_share: p.show_social_share !== undefined ? Boolean(p.show_social_share) : (meta?.show_social_share !== undefined ? meta.show_social_share : (loc?.show_social_share !== undefined ? loc.show_social_share : true)),
              likes_count: Number(p.likes_count ?? loc?.likes_count ?? 0),
              rating_average: Number(p.rating_average ?? loc?.rating_average ?? 0),
              rating_count: Number(p.rating_count ?? loc?.rating_count ?? 0),
              image_url: cleanImg,
              stock: Number(p.stock_quantity ?? p.stock ?? 0),
              is_available: p.is_available !== false,
              created_at: p.created_at || new Date().toISOString(),
            };
          });

        currentLocalProds.forEach((loc) => {
          if (!remoteProdIds.has(loc.id) && pendingProductWriteIds.has(loc.id) && !pendingProductDeleteIds.has(loc.id)) {
            mappedProducts.unshift(loc);
          }
        });

        setP2Local('products', assignSequentialShareIds(mappedProducts));

        if (legacyProdCategoriesToUpdate.length > 0 && authCtx.isAdmin) {
          Promise.allSettled(
            legacyProdCategoriesToUpdate.map((item) =>
              client.from('products').update({ category: item.category }).eq('id', item.id)
            )
          ).catch(() => {});
        }
      }

      // تنظيف أي مفاتيح يتيمة داخل productive_market_config بعد مزامنة الأسر والمنتجات
      try {
        const storedRawCfg = getP2Local<Partial<ProductiveMarketConfig>>('productive_market_config', {});
        if (storedRawCfg && (storedRawCfg.family_meta || storedRawCfg.product_meta)) {
          const prevFamCount = Object.keys(storedRawCfg.family_meta || {}).length;
          const prevProdCount = Object.keys(storedRawCfg.product_meta || {}).length;
          const cleanedCfg = this.getProductiveMarketConfig();
          const nextFamCount = Object.keys(cleanedCfg.family_meta || {}).length;
          const nextProdCount = Object.keys(cleanedCfg.product_meta || {}).length;
          if (nextFamCount < prevFamCount || nextProdCount < prevProdCount) {
            setP2Local('productive_market_config', cleanedCfg);
            if (authCtx.isAdmin) {
              this.saveProductiveMarketConfig(cleanedCfg);
            }
          }
        }
      } catch {}

      const applyRemoteEvents = (eventsList: any[]) => {
        const currentLocalEvents = this.getEvents();
        const localEventMap = new Map<string, EventItem>();
        currentLocalEvents.forEach((e) => localEventMap.set(e.id, e));
        const remoteIds = new Set<string>();
        const mappedEvents: EventItem[] = eventsList
          .filter((ev: any) => !pendingEventDeleteIds.has(ev.id))
          .map((ev: any) => {
            remoteIds.add(ev.id);
            const loc = localEventMap.get(ev.id);
            const rawImg = ev.image_url || ev.cover_image || loc?.image_url || loc?.cover_image || '';
            const cleanImg = rawImg === '/logo-reform.svg' ? '' : rawImg;
            return {
              id: ev.id,
              title: ev.title,
              description: ev.description || ev.objective || loc?.description || '',
              date: normalizeEventDateString(ev.date || loc?.date),
              time: ev.time || loc?.time || '10:00 صباحاً',
              location: ev.location || loc?.location || 'المقر الاجتماعي الرئيسي',
              type: VALID_EVENT_TYPES.has(ev.type) ? ev.type : (loc?.type || 'symposium'),
              seats_limit: Number(ev.seats_limit ?? loc?.seats_limit ?? 100),
              registered_seats: Number(ev.registered_seats ?? loc?.registered_seats ?? 0),
              status: VALID_EVENT_STATUSES.has(ev.status) ? ev.status : (loc?.status || 'upcoming'),
              objective: ev.objective || ev.description || loc?.objective || '',
              image_url: cleanImg,
              cover_image: cleanImg,
              organizers: Array.isArray(ev.organizers) ? ev.organizers : (loc?.organizers || ['فريق العمل الاجتماعي']),
              guests: Array.isArray(ev.guests) ? ev.guests : (loc?.guests || []),
              working_teams: Array.isArray(ev.working_teams) ? ev.working_teams : (loc?.working_teams || []),
              program_schedule: Array.isArray(ev.program_schedule)
                ? ev.program_schedule
                : (loc?.program_schedule || [{ time: '10:00', activity: 'الافتتاح' }]),
              media_coverage: Array.isArray(ev.media_coverage) ? ev.media_coverage : (loc?.media_coverage || []),
              report_summary: ev.report_summary || loc?.report_summary || '',
              is_published:
                ev.is_published !== undefined
                  ? Boolean(ev.is_published)
                  : (loc?.is_published !== undefined ? loc.is_published : true),
              attendees_count: Number(ev.attendees_count ?? ev.registered_seats ?? loc?.attendees_count ?? 0),
              created_at: ev.created_at || new Date().toISOString(),
              updated_at: ev.updated_at || ev.created_at || new Date().toISOString(),
            };
          });
        currentLocalEvents.forEach((loc) => {
          if (!remoteIds.has(loc.id) && pendingEventWriteIds.has(loc.id) && !pendingEventDeleteIds.has(loc.id)) {
            mappedEvents.unshift(loc);
          }
        });
        setP2Local('events', mappedEvents);
      };

      if (!evErr && Array.isArray(remoteEvents)) {
        applyRemoteEvents(remoteEvents);
      } else {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/events', { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              applyRemoteEvents(json.data);
            }
          }
        } catch {
          // ignore fallback error
        }
      }

      if (authCtx.isAdmin) {
        let resolvedEventRegs: any[] | null = !evRegErr && Array.isArray(remoteEventRegs) ? remoteEventRegs : null;
        if (resolvedEventRegs === null && getStoredAuthToken()) {
          try {
            const headers = await this.getApiAuthHeaders();
            const res = await fetch('/api/content/event_registrations', { headers });
            if (res.ok) {
              const json = await res.json();
              if (json.success && Array.isArray(json.data)) {
                resolvedEventRegs = json.data;
              }
            }
          } catch {}
        }
        if (Array.isArray(resolvedEventRegs)) {
          const localRegs = getP2Local<any[]>('event_registrations', []);
          const remoteRegIds = new Set(resolvedEventRegs.map((r: any) => r.id));
          const mergedRegs = [...resolvedEventRegs];
          for (const lr of localRegs) {
            if (!remoteRegIds.has(lr.id)) mergedRegs.push(lr);
          }
          setP2Local('event_registrations', mergedRegs);
        }
      }

      let resolvedOrders: any[] | null = !ordErr && Array.isArray(remoteOrders) ? remoteOrders : null;
      if ((resolvedOrders === null || (resolvedOrders.length === 0 && authCtx.isAdmin)) && getStoredAuthToken()) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/orders', { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) resolvedOrders = json.data;
          }
        } catch {}
      }
      if (Array.isArray(resolvedOrders) && resolvedOrders.length > 0) {
        const currentLocalOrders = this.getProductOrders();
        const localOrderMap = new Map<string, ProductOrder>();
        currentLocalOrders.forEach((o) => localOrderMap.set(o.id, o));
        const mappedOrders: ProductOrder[] = resolvedOrders.map((o: any) => {
          const loc = localOrderMap.get(o.id);
          const statusMap: Record<string, ProductOrder['status']> = {
            new: 'pending',
            pending: 'pending',
            confirmed: 'preparing',
            in_preparation: 'preparing',
            preparing: 'preparing',
            dispatched: 'preparing',
            delivered: 'delivered',
            cancelled: 'cancelled',
          };
          return {
            id: o.id,
            order_number: o.order_number,
            user_id: o.user_id || loc?.user_id || undefined,
            customer_name: o.customer_name,
            customer_phone: o.customer_phone,
            customer_address: o.delivery_address || o.customer_address || 'المركز الرئيسي',
            items: Array.isArray(o.items) && o.items.length > 0 ? o.items : (loc?.items || []),
            total_amount: Number(o.total_amount ?? loc?.total_amount ?? 0),
            currency: (o.currency || loc?.currency || o.items?.[0]?.currency || 'SAR') as ProductCurrency,
            status: statusMap[o.status] || loc?.status || 'pending',
            created_at: o.created_at || new Date().toISOString(),
          };
        });
        const remoteIds = new Set(mappedOrders.map((o) => o.id));
        for (const loc of currentLocalOrders) {
          if (!remoteIds.has(loc.id)) mappedOrders.push(loc);
        }
        setP2Local('orders', mappedOrders);
      }

      // مزامنة جداول التفاعل في سوق الاجتماعية (الإعجابات، التقييم الذهبي، صور العملاء بعد الشراء، المفضلة) بأمان تام
      try {
        const [likesRes, reviewsRes, photosRes, wishlistRes] = await Promise.allSettled([
          client.from('product_likes').select('*').order('created_at', { ascending: false }),
          client.from('product_reviews').select('*').order('created_at', { ascending: false }),
          client.from('product_customer_photos').select('*').order('created_at', { ascending: false }),
          client.from('product_wishlists').select('*').order('created_at', { ascending: false }),
        ]);

        if (likesRes.status === 'fulfilled' && !likesRes.value.error && Array.isArray(likesRes.value.data)) {
          this.hasSyncedLikesFromRemote = true;
          const remoteLikes: ProductLike[] = likesRes.value.data.map((l: any) => ({
            id: l.id,
            product_id: l.product_id,
            user_id: l.user_id,
            created_at: l.created_at || new Date().toISOString(),
          }));
          setP2Local('product_likes', remoteLikes);

          // توحيد عداد الإعجابات في قائمة المنتجات المحلية مع سجل product_likes الفعلي
          const likesCountMap = new Map<string, number>();
          remoteLikes.forEach((l) => {
            likesCountMap.set(l.product_id, (likesCountMap.get(l.product_id) || 0) + 1);
          });
          const currentLocalProds = this.getProducts();
          if (currentLocalProds.length > 0) {
            setP2Local(
              'products',
              currentLocalProds.map((p) => ({
                ...p,
                likes_count: likesCountMap.get(p.id) ?? 0,
              }))
            );
          }
        }

        if (reviewsRes.status === 'fulfilled' && !reviewsRes.value.error && Array.isArray(reviewsRes.value.data)) {
          const remoteReviews: ProductReview[] = reviewsRes.value.data.map((r: any) => ({
            id: r.id,
            product_id: r.product_id,
            user_id: r.user_id,
            user_name: r.user_name || 'عضو مسجل',
            rating: Number(r.rating) || 5,
            comment: r.comment || '',
            created_at: r.created_at || new Date().toISOString(),
            updated_at: r.updated_at || r.created_at,
          }));
          setP2Local('product_reviews', remoteReviews);
        }

        if (photosRes.status === 'fulfilled' && !photosRes.value.error && Array.isArray(photosRes.value.data)) {
          const remotePhotos: ProductCustomerPhoto[] = photosRes.value.data.map((ph: any) => ({
            id: ph.id,
            product_id: ph.product_id,
            user_id: ph.user_id,
            user_name: ph.user_name || 'مشتري موثق',
            order_id: ph.order_id || undefined,
            image_url: ph.image_url,
            caption: ph.caption || '',
            created_at: ph.created_at || new Date().toISOString(),
          }));
          setP2Local('product_customer_photos', remotePhotos);
        }

        let remoteWishlistData: any[] | null =
          wishlistRes.status === 'fulfilled' && !wishlistRes.value.error && Array.isArray(wishlistRes.value.data)
            ? wishlistRes.value.data
            : null;

        // في حال المصادقة عبر توكن الخادم دون جلسة Supabase مباشرة أو فشل RLS، نستخدم مسار الخادم الموثق
        if ((remoteWishlistData === null || (remoteWishlistData.length === 0 && getStoredAuthToken())) && getStoredAuthToken()) {
          try {
            const headers = await this.getApiAuthHeaders();
            const apiResp = await fetch('/api/marketplace/wishlist', { headers });
            if (apiResp.ok) {
              const apiJson = await apiResp.json();
              if (apiJson?.success && Array.isArray(apiJson.items)) {
                remoteWishlistData = apiJson.items;
              }
            }
          } catch {}
        }

        if (Array.isArray(remoteWishlistData)) {
          const localWishlist = getP2Local<ProductWishlistItem[]>('product_wishlists', []);
          const mergedWishlist: ProductWishlistItem[] = remoteWishlistData.map((w: any) => ({
            id: w.id,
            product_id: w.product_id,
            user_id: w.user_id || undefined,
            created_at: w.created_at || new Date().toISOString(),
          }));
          const seenKeys = new Set(mergedWishlist.map((w) => `${w.product_id}::${w.user_id || 'local'}`));
          // نحتفظ فقط بعناصر الزائر المحلي دون إعادة إحياء عناصر المستخدمين المحذوفة من السحابة
          for (const lw of localWishlist) {
            const isVisitorItem = !lw.user_id || lw.user_id === 'local_visitor';
            if (!isVisitorItem) continue;
            const key = `${lw.product_id}::local_visitor`;
            if (!seenKeys.has(key)) mergedWishlist.push(lw);
          }
          setP2Local('product_wishlists', mergedWishlist);
        }
      } catch {
        // جداول التفاعل قد لا تكون منشأة بعد في Supabase؛ نحافظ على البيانات المحلية دون تأثير
      }

      // مزامنة مركزية لجدول الإشعارات وإشعارات التبرعات ولجان إصلاح ذات البين بأمان تام
      try {
        const notifPromises = [
          client.from('donation_notifications').select('*').order('created_at', { ascending: false }).limit(50),
          client.from('system_notifications').select('*').order('created_at', { ascending: false }).limit(50),
          client.from('reconciliation_committees').select('*').order('order_index', { ascending: true }),
        ];
        const [dNotifsRes, sNotifsRes, commRes] = await Promise.allSettled(notifPromises);

        const liveNotifs: any[] = [];
        if (dNotifsRes.status === 'fulfilled' && Array.isArray((dNotifsRes.value as any)?.data)) {
          (dNotifsRes.value as any).data.forEach((dn: any) => {
            liveNotifs.push({
              id: dn.id,
              title: dn.status === 'unread' ? 'تبرع جديد بحاجة للمراجعة' : 'إشعار تبرع',
              message: `تبرع بمبلغ ${dn.amount} ر.س من ${dn.donor_name} لصالح [${dn.target_title || 'الدعم العام'}]`,
              type: 'donation',
              target_url: '/admin/donations',
              is_read: dn.status === 'read',
              created_at: dn.created_at,
              updated_at: dn.read_at || dn.created_at,
            });
          });
        }
        if (sNotifsRes.status === 'fulfilled' && Array.isArray((sNotifsRes.value as any)?.data)) {
          liveNotifs.push(...(sNotifsRes.value as any).data);
        }

        if (liveNotifs.length > 0) {
          const currentLocal = this.getNotifications();
          const remoteMap = new Map<string, any>();
          liveNotifs.forEach((n: any) => remoteMap.set(n.id, n));
          const mergedNotifs = [...liveNotifs];
          for (const loc of currentLocal) {
            if (!remoteMap.has(loc.id)) {
              mergedNotifs.push(loc);
            }
          }
          setP2Local('system_notifications', mergedNotifs.slice(0, 100));
        }

        if (commRes.status === 'fulfilled' && Array.isArray((commRes.value as any)?.data) && (commRes.value as any).data.length > 0) {
          setP2Local('reconciliation_committees', (commRes.value as any).data);
        }
      } catch {
        // fallback ignored
      }

      // مزامنة جداول المرحلة الثانية والثالثة والتوابع الميدانية بأمان دون تعطيل المزامنة الأساسية
      try {
        const fetchContentFallback = async (tableName: string): Promise<any[] | null> => {
          try {
            const headers = await this.getApiAuthHeaders();
            const res = await fetch(`/api/content/${encodeURIComponent(tableName)}`, { headers });
            if (res.ok) {
              const json = await res.json();
              if (json.success && Array.isArray(json.data)) return json.data;
            }
          } catch {}
          return null;
        };

        const stage3Queries = await Promise.allSettled([
          client.from('knowledge_documents').select('*').order('created_at', { ascending: false }),
          client.from('financial_reports').select('*').order('created_at', { ascending: false }),
          client.from('proactive_alerts').select('*').order('created_at', { ascending: false }),
          client.from('community_entities').select('*').order('created_at', { ascending: false }),
          client.from('request_updates').select('*').order('created_at', { ascending: true }),
          client.from('complaints').select('*').order('created_at', { ascending: false }),
          client.from('complaint_updates').select('*').order('created_at', { ascending: true }),
          client.from('case_updates').select('*').order('created_at', { ascending: true }),
          client.from('case_documents').select('*').order('created_at', { ascending: false }),
          client.from('mediation_sessions').select('*').order('session_date', { ascending: false }),
          client.from('mediation_outcomes').select('*').order('created_at', { ascending: false }),
          client.from('referrals').select('*').order('created_at', { ascending: false }),
          authCtx.isAdmin
            ? client.from('volunteer_hours').select('*').order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          authCtx.isAdmin
            ? client.from('volunteer_certificates').select('*').order('issue_date', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          authCtx.isAdmin
            ? client.from('volunteer_points').select('*').order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          client.from('project_updates').select('*').order('created_at', { ascending: false }),
          client.from('project_documents').select('*').order('created_at', { ascending: false }),
          client.from('project_metrics').select('*').order('created_at', { ascending: false }),
          client.from('initiative_updates').select('*').order('created_at', { ascending: false }),
          client.from('initiative_metrics').select('*').order('created_at', { ascending: false }),
          client.from('campaign_updates').select('*').order('created_at', { ascending: false }),
          client.from('event_registrations').select('*').order('created_at', { ascending: false }),
          client.from('donation_receipts').select('*').order('issued_at', { ascending: false }),
          client.from('product_categories').select('*').order('created_at', { ascending: true }),
          authCtx.isAdmin
            ? client.from('volunteer_profiles').select('*').order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          authCtx.isAdmin
            ? client.from('field_forms').select('*').order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          authCtx.isAdmin
            ? client.from('field_submissions').select('*').order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          authCtx.isAdmin
            ? client.from('field_visits').select('*').order('visit_timestamp', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          client.from('event_media').select('*').order('created_at', { ascending: false }),
          authCtx.isAdmin
            ? client.from('event_tasks').select('*').order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          authCtx.isAdmin
            ? client.from('partnerships').select('*').order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          authCtx.isAdmin
            ? client.from('partnership_documents').select('*').order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          client.from('impact_reports').select('*').order('created_at', { ascending: false }),
          authCtx.isAdmin
            ? client.from('report_templates').select('*').order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          client
            .from('site_settings')
            .select('key, value')
            .in('key', ['knowledge_documents_ext_meta', 'community_entities_ext_meta', 'impact_stories_ext_meta']),
        ]);

        const extractSettledRows = (res: PromiseSettledResult<any>) =>
          res.status === 'fulfilled' && !res.value?.error && Array.isArray(res.value?.data)
            ? res.value.data
            : null;

        let [
          kDocsRaw,
          finRepsRaw,
          alertsRaw,
          commEntitiesRaw,
          reqUpdatesRaw,
          complaintsRaw,
          compUpdatesRaw,
          caseUpdatesRaw,
          caseDocsRaw,
          medSessionsRaw,
          medOutcomesRaw,
          referralsRaw,
          volHoursRaw,
          volCertsRaw,
          volPointsRaw,
          projUpdatesRaw,
          projDocsRaw,
          projMetricsRaw,
          initUpdatesRaw,
          initMetricsRaw,
          campUpdatesRaw,
          evRegsRaw,
          donationReceiptsRaw,
          productCategoriesRaw,
          volunteerProfilesRaw,
          fieldFormsRaw,
          fieldSubmissionsRaw,
          fieldVisitsRaw,
          eventMediaRaw,
          eventTasksRaw,
          partnershipsRaw,
          partnershipDocsRaw,
          impactReportsRaw,
          reportTemplatesRaw,
          extMetaRowsRaw,
        ] = stage3Queries.map(extractSettledRows);

        // دعم مسار الخادم الآمن عند تعذر القراءة المباشرة من عميل Supabase
        const [kDocsFb, sRepsFb, sysRepsFb, finRepsFb, alertsFb, commFb, complaintsFb] = await Promise.all([
          kDocsRaw === null ? fetchContentFallback('knowledge_documents') : Promise.resolve(null),
          tErr || !Array.isArray(trans) ? fetchContentFallback('smart_reports') : Promise.resolve(null),
          tErr || !Array.isArray(trans) ? fetchContentFallback('reports') : Promise.resolve(null),
          finRepsRaw === null ? fetchContentFallback('financial_reports') : Promise.resolve(null),
          alertsRaw === null ? fetchContentFallback('proactive_alerts') : Promise.resolve(null),
          commEntitiesRaw === null ? fetchContentFallback('community_entities') : Promise.resolve(null),
          complaintsRaw === null ? fetchContentFallback('complaints') : Promise.resolve(null),
        ]);

        if (kDocsRaw === null && kDocsFb) kDocsRaw = kDocsFb;
        if (finRepsRaw === null && finRepsFb) finRepsRaw = finRepsFb;
        if (alertsRaw === null && alertsFb) alertsRaw = alertsFb;
        if (commEntitiesRaw === null && commFb) commEntitiesRaw = commFb;
        if (complaintsRaw === null && complaintsFb) complaintsRaw = complaintsFb;

        const kDocsExtMeta: Record<string, any> = {
          ...getP2Local<Record<string, any>>('knowledge_documents_ext_meta', {}),
        };
        const commExtMeta: Record<string, any> = {
          ...getP2Local<Record<string, any>>('community_entities_ext_meta', {}),
        };
        const impactStoriesExtMeta: Record<string, any> = {
          ...getP2Local<Record<string, any>>('impact_stories_ext_meta', {}),
        };
        if (Array.isArray(extMetaRowsRaw)) {
          for (const row of extMetaRowsRaw) {
            if (row?.key === 'knowledge_documents_ext_meta' && row?.value && typeof row.value === 'object') {
              Object.assign(kDocsExtMeta, row.value);
            } else if (row?.key === 'community_entities_ext_meta' && row?.value && typeof row.value === 'object') {
              Object.assign(commExtMeta, row.value);
            } else if (row?.key === 'impact_stories_ext_meta' && row?.value && typeof row.value === 'object') {
              Object.assign(impactStoriesExtMeta, row.value);
            }
          }
          setP2Local('knowledge_documents_ext_meta', kDocsExtMeta);
          setP2Local('community_entities_ext_meta', commExtMeta);
          setP2Local('impact_stories_ext_meta', impactStoriesExtMeta);
        }

        const hydrateWithExt = (row: any, metaMap: Record<string, any>) => {
          const extra = row?.id ? metaMap[String(row.id)] : null;
          if (!extra || typeof extra !== 'object') return row;
          const out = { ...row };
          for (const [k, v] of Object.entries(extra)) {
            if (out[k] === undefined || out[k] === null || out[k] === '') {
              out[k] = v;
            }
          }
          return out;
        };

        const sRepsRaw =
          !tErr && Array.isArray(trans)
            ? trans.filter(isSmartReportRow).map((r: any) => dbReportRowToSmartReport(r))
            : sRepsFb;
        const sysRepsRaw =
          !tErr && Array.isArray(trans)
            ? trans.filter((r: any) => !isSmartReportRow(r) && !isTransparencyReportRow(r))
            : sysRepsFb;

        if (kDocsRaw) {
          const localKDocs = new Map(this.getKnowledgeDocuments().map((d) => [d.id, d]));
          setP2Local(
            'knowledge_documents',
            kDocsRaw.map((d: any) => mapKnowledgeDocFromDb(hydrateWithExt(d, kDocsExtMeta), localKDocs.get(d.id)))
          );
        }
        if (sRepsRaw) {
          const localSReps = new Map(this.getSmartReports().map((r) => [r.id, r]));
          setP2Local('smart_reports', sRepsRaw.map((r: any) => mapSmartReportFromDb(r, localSReps.get(r.id))));
        }
        if (sysRepsRaw) {
          setP2Local('reports', sysRepsRaw.map((r: any) => mapSystemReportFromDb(r)));
        }
        if (finRepsRaw) {
          setP2Local('financial_reports', finRepsRaw);
        }
        if (alertsRaw) {
          setP2Local('proactive_alerts', alertsRaw.map((a: any) => mapProactiveAlertFromDb(a)));
        }
        if (commEntitiesRaw) {
          const localDir = new Map(this.getCommunityDirectory().map((e) => [e.id, e]));
          setP2Local(
            'community_entities',
            commEntitiesRaw.map((e: any) => mapCommunityEntityFromDb(hydrateWithExt(e, commExtMeta), localDir.get(e.id)))
          );
        }

        if (reqUpdatesRaw && reqUpdatesRaw.length > 0) {
          const updatesMap = new Map<string, any[]>();
          reqUpdatesRaw.forEach((u: any) => {
            if (!u.request_id) return;
            const arr = updatesMap.get(u.request_id) || [];
            arr.push(u);
            updatesMap.set(u.request_id, arr);
          });
          const curReqs = this.getServiceRequests();
          if (curReqs.length > 0) {
            setP2Local(
              'service_requests',
              curReqs.map((reqItem) => {
                const updates = updatesMap.get(reqItem.id);
                if (!updates || updates.length === 0) return reqItem;
                return {
                  ...reqItem,
                  action_history: updates.map((u: any) => ({
                    date: String(u.created_at || new Date().toISOString()).split('T')[0],
                    action: u.status_change || 'تحديث حالة الطلب',
                    note: u.note || undefined,
                  })),
                };
              })
            );
          }
        }

        if (complaintsRaw) setP2Local('complaints', complaintsRaw);
        if (compUpdatesRaw) setP2Local('complaint_updates', compUpdatesRaw);
        if (caseUpdatesRaw) setP2Local('case_updates', caseUpdatesRaw);
        if (caseDocsRaw) setP2Local('case_documents', caseDocsRaw);
        if (medSessionsRaw) setP2Local('mediation_sessions', medSessionsRaw);
        if (medOutcomesRaw) setP2Local('mediation_outcomes', medOutcomesRaw);
        if (referralsRaw) setP2Local('referrals', referralsRaw);

        // دمج التحديثات وجلسات الصلح في بطاقات القضايا المحملة
        if (caseUpdatesRaw || medSessionsRaw || medOutcomesRaw) {
          const curCases = this.getSocialCases();
          if (curCases.length > 0) {
            setP2Local(
              'social_cases',
              curCases.map((sc) => {
                const updates = (caseUpdatesRaw || []).filter((u: any) => u.case_id === sc.id);
                const sessions = (medSessionsRaw || []).filter((s: any) => s.case_id === sc.id);
                const outcomes = (medOutcomesRaw || []).filter((o: any) => o.case_id === sc.id);
                return {
                  ...sc,
                  actions_taken:
                    updates.length > 0
                      ? updates.map((u: any) => ({
                          date: String(u.created_at || new Date().toISOString()).split('T')[0],
                          action: u.action_taken || u.update_text || u.note || 'تحديث ملف القضية',
                          by: u.officer_name || u.author_name || 'الباحث المختص',
                        }))
                      : sc.actions_taken,
                  mediation: {
                    sessions:
                      sessions.length > 0
                        ? sessions.map((s: any) => ({
                            date: s.session_date || String(s.created_at || '').slice(0, 10),
                            minutes: s.summary || s.minutes || '',
                            mediator: s.mediator_name || 'لجنة الصلح',
                            outcome: '',
                          }))
                        : (sc.mediation?.sessions || []),
                    agreements:
                      outcomes.length > 0
                        ? outcomes.map((o: any) => o.reconciliation_terms || o.agreement_terms || o.outcome_summary || '').filter(Boolean)
                        : (sc.mediation?.agreements || []),
                    final_result: outcomes[0]?.outcome_status || sc.mediation?.final_result,
                  },
                };
              })
            );
          }
        }

        if (volHoursRaw) {
          const prevHours = getP2Local<any[]>('volunteer_hours', []);
          const prevHoursById = new Map<string, any>();
          prevHours.forEach((h) => {
            if (h?.id) prevHoursById.set(h.id, h);
          });
          setP2Local(
            'volunteer_hours',
            volHoursRaw.map((h: any) => {
              const prev = prevHoursById.get(h?.id);
              const verifiedByUuid = isValidPhase2Uuid(h?.verified_by) ? h.verified_by : null;
              return {
                ...h,
                verified_by: verifiedByUuid,
                verified_by_name:
                  prev?.verified_by_name ||
                  h?.verified_by_name ||
                  (!verifiedByUuid && h?.verified_by ? String(h.verified_by) : 'إدارة التطوع'),
                volunteer_name: prev?.volunteer_name || h?.volunteer_name,
                opportunity_title: prev?.opportunity_title || h?.opportunity_title,
              };
            })
          );
        }
        if (volCertsRaw) {
          setP2Local('volunteer_certificates', volCertsRaw);
          // مزامنة علم إصدار الشهادة لطلبات التطوع المكتملة أو التي صدرت لها شهادة فعلية
          const curApps = this.getVolunteerApplications();
          if (curApps.length > 0 && Array.isArray(volCertsRaw)) {
            let changedApps = false;
            const syncedApps = curApps.map((app) => {
              const hasCert = volCertsRaw.some(
                (c: any) =>
                  (c?.opportunity_id && app.opportunity_id && c.opportunity_id === app.opportunity_id &&
                    String(c?.volunteer_name || '').trim() === String(app.volunteer_name || '').trim()) ||
                  (app.status === 'completed' &&
                    String(c?.volunteer_name || '').trim() === String(app.volunteer_name || '').trim() &&
                    String(c?.opportunity_title || '').trim() === String(app.opportunity_title || '').trim())
              );
              if (hasCert && !app.certificate_issued) {
                changedApps = true;
                return { ...app, certificate_issued: true };
              }
              return app;
            });
            if (changedApps) setP2Local('volunteer_applications', syncedApps);
          }
        }
        if (volPointsRaw) setP2Local('volunteer_points', volPointsRaw);
        if (projUpdatesRaw) setP2Local('project_updates', projUpdatesRaw);
        if (projDocsRaw) setP2Local('project_documents', projDocsRaw);
        if (projMetricsRaw) setP2Local('project_metrics', projMetricsRaw);
        if (initUpdatesRaw) setP2Local('initiative_updates', initUpdatesRaw);
        if (initMetricsRaw) setP2Local('initiative_metrics', initMetricsRaw);
        if (campUpdatesRaw) setP2Local('campaign_updates', campUpdatesRaw);
        if (evRegsRaw) {
          setP2Local(
            'event_registrations',
            evRegsRaw.map((r: any) => ({
              ...r,
              status:
                r?.status === 'registered' || r?.status === 'approved'
                  ? 'confirmed'
                  : r?.status || 'confirmed',
            }))
          );
        }
        if (donationReceiptsRaw) setP2Local('donation_receipts', donationReceiptsRaw);
        if (productCategoriesRaw) setP2Local('product_categories', productCategoriesRaw);
        if (volunteerProfilesRaw) setP2Local('volunteer_profiles', volunteerProfilesRaw);
        if (fieldFormsRaw) setP2Local('field_forms', fieldFormsRaw);
        if (fieldSubmissionsRaw) setP2Local('field_submissions', fieldSubmissionsRaw);
        if (fieldVisitsRaw) setP2Local('field_visits', fieldVisitsRaw);
        if (eventMediaRaw) setP2Local('event_media', eventMediaRaw);
        if (eventTasksRaw) setP2Local('event_tasks', eventTasksRaw);
        if (partnershipsRaw) setP2Local('partnerships', partnershipsRaw);
        if (partnershipDocsRaw) setP2Local('partnership_documents', partnershipDocsRaw);
        const resolvedImpactReportsRaw =
          impactReportsRaw ?? (await fetchContentFallback('impact_reports'));
        if (resolvedImpactReportsRaw) {
          setP2Local(
            'impact_reports',
            resolvedImpactReportsRaw.map((row: any) => hydrateWithExt(row, impactStoriesExtMeta))
          );
        }
        if (reportTemplatesRaw) setP2Local('report_templates', reportTemplatesRaw);

        await saasService.fetchImpactMakersAsync().catch(() => {});
      } catch {
        // secondary Stage 2/3 sync fallback ignored
      }
    } catch (err) {
      console.warn('تنبيه أثناء مزامنة بيانات المرحلة الثانية من Supabase:', err);
    }
  }

  // ==============================================================================
  // 1. المشاريع والبرامج (Projects)
  // ==============================================================================
  public getProjects(): Project[] {
    const list = getP2Local<Project[]>('projects', []);
    return assignSequentialShareIds(
      (list || []).map((p) => ({
        ...p,
        show_social_share: p.show_social_share !== false,
      }))
    );
  }

  public getProjectById(id: string): Project | null {
    return this.getProjects().find((p) => p.id === id) || null;
  }

  public saveProject(projectData: Partial<Project> & { title: string; category: Project['category'] }): Project {
    const list = this.getProjects();
    const idx = list.findIndex((p) => p.id === projectData.id);
    const isUpdate = idx >= 0;

    let saved: Project;
    const now = new Date().toISOString();
    const showSocialShare = projectData.show_social_share !== undefined
      ? projectData.show_social_share
      : (isUpdate && list[idx].show_social_share !== undefined ? list[idx].show_social_share : true);
    const isVisible = projectData.is_visible !== undefined
      ? projectData.is_visible
      : (isUpdate && list[idx].is_visible !== undefined ? list[idx].is_visible : true);
    const nextShareId = list.reduce((max, p) => Math.max(max, Number(p.share_id) || 0), 0) + 1;

    const rawImg =
      projectData.image_url !== undefined
        ? projectData.image_url
        : isUpdate
          ? list[idx].image_url
          : undefined;
    const cleanCustomImg =
      rawImg && rawImg.trim() !== '' && rawImg.trim() !== '/logo-reform.svg'
        ? rawImg.trim()
        : '';
    const resolvedImageUrl = cleanCustomImg || '';
    const resolvedImages = cleanCustomImg
      ? [cleanCustomImg]
      : Array.isArray(projectData.images)
        ? projectData.images.filter((img) => Boolean(img && img !== '/logo-reform.svg'))
        : [];

    if (isUpdate) {
      saved = {
        ...list[idx],
        ...projectData,
        image_url: resolvedImageUrl,
        images: resolvedImages,
        is_visible: isVisible,
        share_id: list[idx].share_id || projectData.share_id || nextShareId,
        show_social_share: showSocialShare,
        updated_at: now,
      };
      list[idx] = saved;
      dbService.logAction('update', 'page', saved.id, saved.title, { module: 'projects' });
    } else {
      const projectId = projectData.id && isValidPhase2Uuid(projectData.id) ? projectData.id : generatePhase2Uuid();
      saved = {
        id: projectId,
        share_id: projectData.share_id || nextShareId,
        title: projectData.title,
        slug: projectData.slug || `project-${Date.now()}`,
        description: projectData.description || '',
        goal: projectData.goal || '',
        beneficiary_group: projectData.beneficiary_group || 'عام',
        category: projectData.category,
        location: projectData.location || 'الجمهورية اليمنية',
        duration: projectData.duration || 'مستمر',
        budget: Number(projectData.budget) || 0,
        completion_rate: Number(projectData.completion_rate) || 0,
        image_url: resolvedImageUrl,
        images: resolvedImages,
        documents: projectData.documents || [],
        metrics: projectData.metrics || [],
        impact_summary: projectData.impact_summary || '',
        status: projectData.status || 'ongoing',
        linked_campaign_id: projectData.linked_campaign_id,
        support_link: projectData.support_link,
        is_visible: isVisible,
        show_social_share: showSocialShare,
        created_at: now,
        updated_at: now,
      };
      list.unshift(saved);
      dbService.logAction('create', 'page', saved.id, saved.title, { module: 'projects' });
      this.addNotification('مشروع جديد', `تم إطلاق مشروع جديد: ${saved.title}`, 'task', `/admin/projects`);
    }

    // حفظ محلي في IndexedDB وذاكرة التطبيق
    setP2Local('projects', list);

    // النشر التلقائي المباشر في شريط أخبار الاجتماعية
    this.autoPublishToTicker('project', saved);

    // مزامنة مباشرة مع Supabase مع بديل فوري عبر مسار الخادم الآمن
    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          let { error } = await client.from('projects').upsert(saved);
          if (error && /(share_id|show_social_share|is_visible|image_url|PGRST204|column)/i.test(error.message || '')) {
            const { share_id: _s, show_social_share: _sh, ...safeSaved } = saved as any;
            const retry = await client.from('projects').upsert(safeSaved);
            error = retry.error;
          }
          if (error) {
            console.warn('تنبيه حفظ المشروع في Supabase، جاري الحفظ عبر المسار الخادمي:', error.message);
            const headers = await this.getApiAuthHeaders();
            await fetch('/api/content/projects', {
              method: 'POST',
              headers,
              body: JSON.stringify(saved),
            });
          }
        } catch (err) {
          console.warn('خطأ حفظ المشروع:', err);
        }
      })();
    }
    offlineSync.queueOfflineAction('projects', isUpdate ? 'update' : 'insert', saved);

    return saved;
  }

  public toggleProjectVisibility(id: string, isVisible?: boolean): boolean {
    const list = this.getProjects();
    const target = list.find((p) => p.id === id);
    if (!target) return false;
    const current = target.is_visible !== false;
    target.is_visible = isVisible !== undefined ? isVisible : !current;
    target.updated_at = new Date().toISOString();
    setP2Local('projects', list);
    dbService.logAction('update', 'page', id, `تعديل ظهور المشروع: ${target.is_visible ? 'إظهار' : 'إخفاء'}`, {
      is_visible: target.is_visible,
    });

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          const { error } = await client
            .from('projects')
            .update({ is_visible: target.is_visible, updated_at: target.updated_at })
            .eq('id', id);
          if (error) {
            const headers = await this.getApiAuthHeaders();
            await fetch(`/api/content/projects/${id}`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ is_visible: target.is_visible }),
            });
          }
        } catch {}
      })();
    }

    return target.is_visible;
  }

  public toggleProjectSocialShare(id: string, showSocialShare?: boolean): boolean {
    const list = this.getProjects();
    const target = list.find((p) => p.id === id);
    if (!target) return false;
    const current = target.show_social_share !== false;
    target.show_social_share = showSocialShare !== undefined ? showSocialShare : !current;
    target.updated_at = new Date().toISOString();
    setP2Local('projects', list);
    dbService.logAction('update', 'page', id, `تعديل أزرار المشاركة للمشروع: ${target.show_social_share ? 'إظهار' : 'إخفاء'}`, {
      show_social_share: target.show_social_share,
    });

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          await client.from('projects').update({
            show_social_share: target.show_social_share,
            updated_at: target.updated_at,
          }).eq('id', id);
        } catch {}
      })();
    }

    return target.show_social_share;
  }

  public async deleteProject(id: string): Promise<boolean> {
    const list = this.getProjects();
    const target = list.find((p) => p.id === id);
    if (!target) return false;
    const candidateAssets = collectEntityAssetUrls(target);
    setP2Local('projects', list.filter((p) => p.id !== id));
    dbService.logAction('delete', 'page', id, target.title, { module: 'projects' });
    await this.clearPendingQueueForTableId('projects', id);

    let syncedToCloud = !isValidPhase2Uuid(id);
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    const headers = await this.getApiAuthHeaders();

    if (isOnline && isValidPhase2Uuid(id)) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client.from('projects').delete().eq('id', id);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud && typeof fetch !== 'undefined') {
        try {
          const res = await fetch(`/api/content/projects/${encodeURIComponent(id)}`, { method: 'DELETE', headers });
          const json = await res.json().catch(() => null);
          if (res.ok && json?.success !== false) syncedToCloud = true;
        } catch {}
      }
    }

    if (!syncedToCloud && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('projects', 'delete', { id });
    }

    await this.cleanupLinkedNewsTickerItemsAsync(id, {
      entityPrefix: 'project',
      shareId: target.share_id,
    });
    await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);

    return true;
  }

  // ==============================================================================
  // 2. مختبر المبادرات (Initiatives Lab)
  // ==============================================================================
  public getInitiatives(): Initiative[] {
    const list = getP2Local<Initiative[]>('initiatives', []);
    return assignSequentialShareIds(
      (list || []).map((i) => ({
        ...i,
        show_social_share: i.show_social_share !== false,
      }))
    );
  }

  public saveInitiative(initData: Partial<Initiative> & { name: string }): Initiative {
    const list = this.getInitiatives();
    const idx = list.findIndex((i) => i.id === initData.id);
    const isUpdate = idx >= 0;
    const now = new Date().toISOString();

    let saved: Initiative;
    const coverImage = initData.cover_image || initData.image_url || '';
    const showSocialShare = initData.show_social_share !== undefined
      ? initData.show_social_share
      : (isUpdate && list[idx].show_social_share !== undefined ? list[idx].show_social_share : true);
    const nextShareId = list.reduce((max, i) => Math.max(max, Number(i.share_id) || 0), 0) + 1;

    const existingInitCover =
      isUpdate && list[idx].cover_image && list[idx].cover_image !== '/logo-reform.svg'
        ? list[idx].cover_image
        : '';
    const existingInitImg =
      isUpdate && list[idx].image_url && list[idx].image_url !== '/logo-reform.svg'
        ? list[idx].image_url
        : '';
    const cleanInitCover = coverImage && coverImage !== '/logo-reform.svg' ? coverImage : '';

    if (isUpdate) {
      saved = {
        ...list[idx],
        ...initData,
        share_id: list[idx].share_id || initData.share_id || nextShareId,
        show_social_share: showSocialShare,
        cover_image: cleanInitCover || existingInitCover || existingInitImg || '',
        image_url: cleanInitCover || existingInitImg || existingInitCover || '',
        updated_at: now,
      };
      list[idx] = saved;
      dbService.logAction('update', 'page', saved.id, saved.name, { module: 'initiatives' });
    } else {
      const initId = initData.id && isValidPhase2Uuid(initData.id) ? initData.id : generatePhase2Uuid();
      saved = {
        id: initId,
        share_id: initData.share_id || nextShareId,
        name: initData.name,
        problem: initData.problem || '',
        goal: initData.goal || '',
        solutions: initData.solutions || '',
        beneficiary_group: initData.beneficiary_group || 'المجتمع',
        location: initData.location || '',
        period: initData.period || '',
        team: initData.team || [],
        budget: Number(initData.budget) || 0,
        partners: initData.partners || [],
        success_indicators: initData.success_indicators || [],
        stage: initData.stage || 'idea',
        is_visible: initData.is_visible !== undefined ? initData.is_visible : true,
        show_social_share: showSocialShare,
        cover_image: cleanInitCover || '',
        image_url: cleanInitCover || '',
        impact_card: initData.impact_card,
        created_at: now,
        updated_at: now,
      };
      list.unshift(saved);
      dbService.logAction('create', 'page', saved.id, saved.name, { module: 'initiatives' });
    }

    setP2Local('initiatives', list);

    // النشر التلقائي المباشر في شريط أخبار الاجتماعية
    this.autoPublishToTicker('initiative', saved);

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          let { error } = await client.from('initiatives').upsert(saved);
          if (error && /(share_id|show_social_share|PGRST204|column)/i.test(error.message || '')) {
            const { share_id: _s, show_social_share: _sh, ...safeSaved } = saved as any;
            const retry = await client.from('initiatives').upsert(safeSaved);
            error = retry.error;
          }
          if (error) {
            console.warn('تنبيه حفظ المبادرة في Supabase، جاري الحفظ عبر المسار الخادمي:', error.message);
            const headers = await this.getApiAuthHeaders();
            await fetch('/api/content/initiatives', {
              method: 'POST',
              headers,
              body: JSON.stringify(saved),
            });
          }
        } catch (err) {
          console.warn('خطأ حفظ المبادرة:', err);
        }
      })();
    }
    offlineSync.queueOfflineAction('initiatives', isUpdate ? 'update' : 'insert', saved);

    return saved;
  }

  public toggleInitiativeVisibility(id: string, isVisible?: boolean): boolean {
    const list = this.getInitiatives();
    const target = list.find((i) => i.id === id);
    if (!target) return false;
    const current = target.is_visible !== false;
    target.is_visible = isVisible !== undefined ? isVisible : !current;
    target.updated_at = new Date().toISOString();
    setP2Local('initiatives', list);
    dbService.logAction('update', 'page', id, `تعديل ظهور المبادرة: ${target.is_visible ? 'إظهار' : 'إخفاء'}`, {
      is_visible: target.is_visible,
    });

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          const { error } = await client.from('initiatives').update({ is_visible: target.is_visible }).eq('id', id);
          if (error) {
            await fetch(`/api/content/initiatives/${id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ is_visible: target.is_visible, updated_at: target.updated_at }),
            });
          }
        } catch (err) {
          console.warn('خطأ تعديل ظهور المبادرة:', err);
        }
      })();
    }

    return true;
  }

  public toggleInitiativeSocialShare(id: string, showSocialShare?: boolean): boolean {
    const list = this.getInitiatives();
    const target = list.find((i) => i.id === id);
    if (!target) return false;
    const current = target.show_social_share !== false;
    target.show_social_share = showSocialShare !== undefined ? showSocialShare : !current;
    target.updated_at = new Date().toISOString();
    setP2Local('initiatives', list);
    dbService.logAction('update', 'page', id, `تعديل أزرار المشاركة للمبادرة: ${target.show_social_share ? 'إظهار' : 'إخفاء'}`, {
      show_social_share: target.show_social_share,
    });

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          await client.from('initiatives').update({
            show_social_share: target.show_social_share,
            updated_at: target.updated_at,
          }).eq('id', id);
        } catch {}
      })();
    }

    return target.show_social_share;
  }

  public async deleteInitiative(id: string): Promise<boolean> {
    const list = this.getInitiatives();
    const target = list.find((i) => i.id === id);
    if (!target) return false;
    const candidateAssets = collectEntityAssetUrls(target);
    setP2Local('initiatives', list.filter((p) => p.id !== id));
    dbService.logAction('delete', 'page', id, target.name, { module: 'initiatives' });
    await this.clearPendingQueueForTableId('initiatives', id);

    let syncedToCloud = !isValidPhase2Uuid(id);
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline && isValidPhase2Uuid(id)) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client.from('initiatives').delete().eq('id', id);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch(`/api/content/initiatives/${encodeURIComponent(id)}`, { method: 'DELETE', headers });
          const json = await res.json().catch(() => null);
          if (res.ok && json?.success !== false) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('initiatives', 'delete', { id });
    }

    await this.cleanupLinkedNewsTickerItemsAsync(id, {
      entityPrefix: 'initiative',
      shareId: target.share_id,
    });
    await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);

    return true;
  }

  /**
   * حساب إجمالي المساهمات الفعلية ونسبة التقدم الحقيقية للمبادرة
   * بناءً على: (إجمالي التبرعات الفعلية / إجمالي الموازنة المطلوبة) * 100
   * مع ضمان عدم تجاوز 100% والبدء من 0%
   */
  public getInitiativeProgress(init: Initiative): {
    rate: number;
    totalContributions: number;
    budget: number;
  } {
    return computeInitiativeProgressFromDonations(init, this.getDonations());
  }

  /**
   * حساب إجمالي المساهمات الفعلية ونسبة التقدم الحقيقية للمشروع التنموي
   * بناءً على: (إجمالي التبرعات الفعلية المؤكدة / إجمالي الموازنة المطلوبة) * 100
   * مع ضمان عدم تجاوز 100% والبدء من 0%
   */
  public getProjectProgress(proj: Project): {
    rate: number;
    totalContributions: number;
    budget: number;
  } {
    return computeProjectProgressFromDonations(proj, this.getDonations());
  }

  /**
   * حساب نسبة التقدم وتغطية الحملة الاجتماعية بدقة من واقع التبرعات المؤكدة
   */
  public getCampaignProgress(camp: Campaign): {
    rate: number;
    totalContributions: number;
    target: number;
    donorCount: number;
  } {
    return computeCampaignProgressFromDonations(camp, this.getDonations());
  }

  // ==============================================================================
  // 3. الحملات (Campaigns)
  // ==============================================================================
  public getCampaigns(): Campaign[] {
    const list = getP2Local<Campaign[]>('campaigns', []);
    if (!list || list.length === 0) return [];

    const donations = this.getDonations();

    const hydrated = list.map((camp) => {
      const { totalContributions: computedAchieved, donorCount: computedDonors } =
        computeCampaignProgressFromDonations(camp, donations);

      // استخراج البيانات الوصفية والوسم ونوع الحملة المخصص وخيار المشاركة والرقم التسلسلي الثابت
      let badgeLabel = camp.badge_label;
      let showBadge = camp.show_badge;
      let showSocialShare = camp.show_social_share;
      let shareId = camp.share_id;
      let customTypeLabel = camp.custom_type_label;
      let actualType = camp.type;

      if (Array.isArray(camp.reports)) {
        const meta = camp.reports.find((r: any) => r && r.type === 'campaign_meta');
        if (meta) {
          if (badgeLabel === undefined && meta.badge_label !== undefined) badgeLabel = meta.badge_label;
          if (showBadge === undefined && meta.show_badge !== undefined) showBadge = meta.show_badge;
          if (showSocialShare === undefined && meta.show_social_share !== undefined) showSocialShare = meta.show_social_share;
          if (shareId === undefined && typeof meta.share_id === 'number') shareId = meta.share_id;
          if (!customTypeLabel && meta.custom_type_label) customTypeLabel = meta.custom_type_label;
          if (meta.original_type) actualType = meta.original_type;
        }
      }

      return {
        ...camp,
        type: actualType || 'urgent',
        achieved_amount: computedAchieved,
        donor_count: computedDonors,
        badge_label: badgeLabel !== undefined ? badgeLabel : (actualType === 'urgent' ? 'إغاثة عاجلة' : ''),
        show_badge: showBadge !== undefined ? showBadge : true,
        show_social_share: showSocialShare !== undefined ? showSocialShare : true,
        share_id: shareId,
        custom_type_label: customTypeLabel || '',
      };
    });

    return assignSequentialShareIds(hydrated);
  }

  public saveCampaign(campData: Partial<Campaign> & { title: string }): Campaign {
    const list = this.getCampaigns();
    const idx = list.findIndex((c) => c.id === campData.id);
    const isUpdate = idx >= 0;
    const now = new Date().toISOString();

    const donations = this.getDonations();
    const campId = campData.id && isValidPhase2Uuid(campData.id) ? campData.id : (isUpdate ? list[idx].id : generatePhase2Uuid());
    const campTitle = campData.title || (isUpdate ? list[idx].title : '');
    const campTarget = Number(campData.target_amount ?? (isUpdate ? list[idx].target_amount : 0)) || 0;

    const { totalContributions: computedAchieved, donorCount: computedDonors } =
      computeCampaignProgressFromDonations({ id: campId, title: campTitle, target_amount: campTarget }, donations);
    const nextShareId = list.reduce((max, c) => Math.max(max, Number(c.share_id) || 0), 0) + 1;

    let saved: Campaign;
    if (isUpdate) {
      const existingReports = Array.isArray(campData.reports || list[idx].reports)
        ? (campData.reports || list[idx].reports)!.filter((r: any) => r && r.type !== 'campaign_meta')
        : [];

      const bLabel = campData.badge_label !== undefined ? campData.badge_label : list[idx].badge_label;
      const sBadge = campData.show_badge !== undefined ? campData.show_badge : (list[idx].show_badge !== undefined ? list[idx].show_badge : true);
      const sShare = campData.show_social_share !== undefined ? campData.show_social_share : (list[idx].show_social_share !== undefined ? list[idx].show_social_share : true);
      const persistentShareId = list[idx].share_id || campData.share_id || nextShareId;
      const cType = campData.type || list[idx].type || 'urgent';
      const cLabel = campData.custom_type_label !== undefined ? campData.custom_type_label : list[idx].custom_type_label;

      const metaReport = {
        type: 'campaign_meta',
        badge_label: bLabel,
        show_badge: sBadge,
        show_social_share: sShare,
        share_id: persistentShareId,
        custom_type_label: cLabel,
        original_type: cType,
      };

      saved = {
        ...list[idx],
        ...campData,
        id: list[idx].id,
        share_id: persistentShareId,
        achieved_amount: computedAchieved,
        donor_count: computedDonors,
        badge_label: bLabel,
        show_badge: sBadge,
        show_social_share: sShare,
        custom_type_label: cLabel,
        reports: [...existingReports, metaReport],
        updated_at: now,
      };
      list[idx] = saved;
      dbService.logAction('update', 'page', saved.id, saved.title, { module: 'campaigns' });
    } else {
      const bLabel = campData.badge_label !== undefined ? campData.badge_label : (campData.type === 'urgent' ? 'إغاثة عاجلة' : '');
      const sBadge = campData.show_badge !== undefined ? campData.show_badge : true;
      const sShare = campData.show_social_share !== undefined ? campData.show_social_share : true;
      const persistentShareId = campData.share_id || nextShareId;
      const cType = campData.type || 'urgent';
      const cLabel = campData.custom_type_label || '';

      const metaReport = {
        type: 'campaign_meta',
        badge_label: bLabel,
        show_badge: sBadge,
        show_social_share: sShare,
        share_id: persistentShareId,
        custom_type_label: cLabel,
        original_type: cType,
      };

      saved = {
        id: campId,
        share_id: persistentShareId,
        title: campData.title,
        slug: campData.slug || `campaign-${Date.now()}`,
        type: cType,
        status: campData.status || 'active',
        goal_statement: campData.goal_statement || '',
        duration: campData.duration || 'مستمرة',
        target_amount: Number(campData.target_amount) || 0,
        achieved_amount: computedAchieved,
        donor_count: computedDonors,
        linked_project_id: campData.linked_project_id,
        cover_image: campData.cover_image && campData.cover_image !== '/logo-reform.svg' ? campData.cover_image : '',
        image_url: (campData.image_url && campData.image_url !== '/logo-reform.svg' ? campData.image_url : '') || (campData.cover_image && campData.cover_image !== '/logo-reform.svg' ? campData.cover_image : ''),
        video_url: campData.video_url,
        reports: [...(campData.reports || []), metaReport],
        badge_label: bLabel,
        show_badge: sBadge,
        show_social_share: sShare,
        custom_type_label: cLabel,
        created_at: now,
        updated_at: now,
      };
      list.unshift(saved);
      dbService.logAction('create', 'page', saved.id, saved.title, { module: 'campaigns' });
    }

    setP2Local('campaigns', list);

    // النشر التلقائي المباشر في شريط أخبار الاجتماعية
    this.autoPublishToTicker('campaign', saved);

    // تحضير سجل قاعدة البيانات المركزية Supabase بما يتوافق بدقة مع بنية الجدول وقيد CHECK
    const allowedPgTypes = ['urgent', 'seasonal', 'permanent', 'crowdfunding'];
    const pgType = allowedPgTypes.includes(saved.type) ? saved.type : 'urgent';

    const supabasePayload: any = {
      id: saved.id,
      share_id: saved.share_id,
      title: saved.title,
      slug: saved.slug,
      type: pgType,
      status: saved.status,
      goal_statement: saved.goal_statement,
      duration: saved.duration,
      target_amount: saved.target_amount,
      achieved_amount: saved.achieved_amount,
      donor_count: saved.donor_count,
      linked_project_id: saved.linked_project_id || null,
      cover_image: saved.cover_image,
      image_url: saved.image_url || saved.cover_image,
      video_url: saved.video_url || null,
      reports: saved.reports || [],
      is_visible: saved.is_visible !== false,
      show_social_share: saved.show_social_share !== false,
      created_at: saved.created_at,
      updated_at: saved.updated_at,
    };

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          let { error } = await client.from('campaigns').upsert(supabasePayload);
          if (error && /(share_id|show_social_share|PGRST204|column)/i.test(error.message || '')) {
            const { share_id: _s, show_social_share: _sh, ...safePayload } = supabasePayload;
            const retry = await client.from('campaigns').upsert(safePayload);
            error = retry.error;
          }
          if (error) {
            console.warn('تنبيه حفظ الحملة في Supabase، جاري الحفظ عبر المسار الخادمي:', error.message);
            const headers = await this.getApiAuthHeaders();
            await fetch('/api/content/campaigns', {
              method: 'POST',
              headers,
              body: JSON.stringify(supabasePayload),
            });
          }
        } catch (err) {
          console.warn('خطأ حفظ الحملة:', err);
        }
      })();
    }
    offlineSync.queueOfflineAction('campaigns', isUpdate ? 'update' : 'insert', supabasePayload);

    return saved;
  }

  public updateCampaignBadge(id: string, badge_label: string, show_badge: boolean): Campaign | null {
    const list = this.getCampaigns();
    const idx = list.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    const now = new Date().toISOString();

    const existingReports = Array.isArray(list[idx].reports)
      ? list[idx].reports.filter((r: any) => r && r.type !== 'campaign_meta')
      : [];
    const metaReport = {
      type: 'campaign_meta',
      badge_label: badge_label.trim(),
      show_badge,
      custom_type_label: list[idx].custom_type_label,
      original_type: list[idx].type,
    };
    const updatedReports = [...existingReports, metaReport];

    list[idx] = {
      ...list[idx],
      badge_label: badge_label.trim(),
      show_badge,
      reports: updatedReports,
      updated_at: now,
    };
    setP2Local('campaigns', list);
    dbService.logAction('update', 'page', id, `تعديل وسم الحملة إلى: ${badge_label} (${show_badge ? 'مرئي' : 'مخفي'})`, { module: 'campaigns' });

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          await client.from('campaigns').update({
            reports: updatedReports,
            updated_at: now,
          }).eq('id', id);
        } catch {
          // Fallback or ignore
        }
      })();
    }
    return list[idx];
  }

  public updateCampaignSocialShare(id: string, show_social_share: boolean): Campaign | null {
    const list = this.getCampaigns();
    const idx = list.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    const now = new Date().toISOString();

    const existingReports = Array.isArray(list[idx].reports)
      ? list[idx].reports.filter((r: any) => r && r.type !== 'campaign_meta')
      : [];
    const metaReport = {
      type: 'campaign_meta',
      badge_label: list[idx].badge_label,
      show_badge: list[idx].show_badge,
      show_social_share,
      custom_type_label: list[idx].custom_type_label,
      original_type: list[idx].type,
    };
    const updatedReports = [...existingReports, metaReport];

    list[idx] = {
      ...list[idx],
      show_social_share,
      reports: updatedReports,
      updated_at: now,
    };
    setP2Local('campaigns', list);
    dbService.logAction('update', 'page', id, `تعديل أزرار المشاركة الاجتماعية للحملة: ${show_social_share ? 'إظهار' : 'إخفاء'}`, { module: 'campaigns' });

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          await client.from('campaigns').update({
            reports: updatedReports,
            show_social_share,
            updated_at: now,
          }).eq('id', id);
        } catch {}
      })();
    }
    return list[idx];
  }

  // ------------------------------------------------------------------------------
  // إدارة خيارات أنواع الحملات (Campaign Types Management)
  // ------------------------------------------------------------------------------
  public getCampaignTypes(): CampaignTypeItem[] {
    const list = getP2Local<CampaignTypeItem[]>('campaign_types', []);
    if (!list || list.length === 0) {
      setP2Local('campaign_types', DEFAULT_CAMPAIGN_TYPES);
      return [...DEFAULT_CAMPAIGN_TYPES];
    }
    const existingSlugs = new Set(list.map((item) => item.slug));
    let hasNew = false;
    for (const def of DEFAULT_CAMPAIGN_TYPES) {
      if (!existingSlugs.has(def.slug)) {
        list.push(def);
        hasNew = true;
      }
    }
    if (hasNew) {
      setP2Local('campaign_types', list);
    }
    return list;
  }

  public getActiveCampaignTypes(): CampaignTypeItem[] {
    return this.getCampaignTypes().filter((t) => t.is_active);
  }

  public saveCampaignType(item: Partial<CampaignTypeItem> & { name: string }): CampaignTypeItem {
    const list = [...this.getCampaignTypes()];
    const idx = list.findIndex((t) => (item.id && t.id === item.id) || (item.slug && t.slug === item.slug));
    const now = new Date().toISOString();
    let saved: CampaignTypeItem;

    if (idx >= 0) {
      saved = {
        ...list[idx],
        name: item.name.trim(),
        is_active: item.is_active !== undefined ? item.is_active : list[idx].is_active,
      };
      list[idx] = saved;
      dbService.logAction('update', 'page', saved.id, `تعديل نوع حملة: ${saved.name}`, { module: 'campaign_types' });
    } else {
      const slug = item.slug || `type_${Date.now()}`;
      saved = {
        id: item.id || `ct-${Date.now()}`,
        name: item.name.trim(),
        slug,
        is_active: item.is_active !== undefined ? item.is_active : true,
        is_custom: true,
        created_at: now,
      };
      list.push(saved);
      dbService.logAction('create', 'page', saved.id, `إضافة نوع حملة جديد: ${saved.name}`, { module: 'campaign_types' });
    }

    setP2Local('campaign_types', list);
    return saved;
  }

  public toggleCampaignTypeStatus(id: string): boolean {
    const list = [...this.getCampaignTypes()];
    const item = list.find((t) => t.id === id);
    if (!item) return false;
    item.is_active = !item.is_active;
    setP2Local('campaign_types', list);
    dbService.logAction('update', 'page', id, `${item.is_active ? 'تفعيل' : 'إخفاء'} نوع حملة: ${item.name}`, { module: 'campaign_types' });
    return true;
  }

  public deleteCampaignType(id: string): boolean {
    const list = this.getCampaignTypes();
    const target = list.find((t) => t.id === id);
    if (!target) return false;
    const filtered = list.filter((t) => t.id !== id);
    setP2Local('campaign_types', filtered);
    dbService.logAction('delete', 'page', id, `حذف نوع حملة: ${target.name}`, { module: 'campaign_types' });
    return true;
  }

  public async deleteCampaignAsync(
    id: string
  ): Promise<{ deleted: boolean; syncedToCloud: boolean; error?: string }> {
    const list = this.getCampaigns();
    const target = list.find((c) => c.id === id);
    if (!target) return { deleted: false, syncedToCloud: false, error: 'الحملة غير موجودة' };
    const candidateAssets = collectEntityAssetUrls(target);
    setP2Local('campaigns', list.filter((c) => c.id !== id));
    dbService.logAction('delete', 'page', id, target.title, { module: 'campaigns' });
    await this.clearPendingQueueForTableId('campaigns', id);

    let syncedToCloud = !isValidPhase2Uuid(id);
    let lastError: string | undefined;
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;

    if (isOnline && isValidPhase2Uuid(id)) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client.from('campaigns').delete().eq('id', id);
          if (!error) syncedToCloud = true;
          else lastError = error.message;
        } catch (err: any) {
          lastError = err?.message;
        }
      }
      if (!syncedToCloud && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch(`/api/content/campaigns/${encodeURIComponent(id)}`, { method: 'DELETE', headers });
          const json = await res.json().catch(() => null);
          if (res.ok && json?.success !== false) {
            syncedToCloud = true;
          } else {
            lastError = json?.error || lastError || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else if (!isOnline) {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    if (!syncedToCloud && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('campaigns', 'delete', { id });
    }

    await this.cleanupLinkedNewsTickerItemsAsync(id, {
      entityPrefix: 'campaign',
      shareId: target.share_id,
    });
    await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);

    return { deleted: true, syncedToCloud, error: lastError };
  }

  public deleteCampaign(id: string): boolean {
    const list = this.getCampaigns();
    const target = list.find((c) => c.id === id);
    if (!target) return false;
    void this.deleteCampaignAsync(id);
    return true;
  }

  private async syncCampaignTotalsFromDonations(): Promise<void> {
    const rawCampaigns = getP2Local<Campaign[]>('campaigns', []);
    if (!rawCampaigns || rawCampaigns.length === 0) return;

    const donations = this.getDonations();
    const now = new Date().toISOString();
    const changedCampaigns: Array<{ id: string; achieved_amount: number; donor_count: number }> = [];

    const updatedCampaigns = rawCampaigns.map((camp) => {
      const { totalContributions, donorCount } = computeCampaignProgressFromDonations(camp, donations);
      if (Number(camp.achieved_amount) !== totalContributions || Number(camp.donor_count) !== donorCount) {
        changedCampaigns.push({
          id: camp.id,
          achieved_amount: totalContributions,
          donor_count: donorCount,
        });
      }
      return {
        ...camp,
        achieved_amount: totalContributions,
        donor_count: donorCount,
      };
    });

    setP2Local('campaigns', updatedCampaigns);

    const client = getSupabaseClient();
    if (changedCampaigns.length > 0 && client && (typeof navigator === 'undefined' || navigator.onLine)) {
      await Promise.allSettled(
        changedCampaigns.map(async (item) => {
          try {
            await client
              .from('campaigns')
              .update({
                achieved_amount: item.achieved_amount,
                donor_count: item.donor_count,
                updated_at: now,
              })
              .eq('id', item.id);
          } catch {}
        })
      );
    }
  }

  // ==============================================================================
  // 4. التبرعات والمتبرعون وأصدقاء الاجتماعية (Donations & Recurring)
  // ==============================================================================

  // ------------------------------------------------------------------------------
  // إدارة طرق ووسائل السداد (Donation Methods Management - جدول donation_methods)
  // ------------------------------------------------------------------------------
  public getDonationMethods(): DonationMethodItem[] {
    const list = getP2Local<DonationMethodItem[]>('donation_methods', []);
    if (list.length > 0) return list;
    return DEFAULT_DONATION_METHODS;
  }

  public getActiveDonationMethods(): DonationMethodItem[] {
    return this.getDonationMethods().filter((m) => m.is_active);
  }

  public async saveDonationMethod(item: Partial<DonationMethodItem>): Promise<{ success: boolean; data?: DonationMethodItem; error?: string }> {
    const list = [...this.getDonationMethods()];
    const now = new Date().toISOString();
    const id = item.id && isValidPhase2Uuid(item.id) ? item.id : generatePhase2Uuid();
    const slug = (item.slug || item.name || id).trim().toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');

    const fullItem: DonationMethodItem = {
      id,
      name: item.name ? item.name.trim() : 'طريقة سداد جديدة',
      slug: slug || `method_${Date.now()}`,
      is_active: item.is_active !== undefined ? item.is_active : true,
      details: item.details || {},
      created_at: item.created_at || now,
      updated_at: now,
    };

    const existingIndex = list.findIndex((m) => m.id === id || m.slug === fullItem.slug);
    if (existingIndex >= 0) {
      list[existingIndex] = { ...list[existingIndex], ...fullItem };
    } else {
      list.push(fullItem);
    }

    setP2Local('donation_methods', list);

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        await client.from('donation_methods').upsert({
          id: fullItem.id,
          name: fullItem.name,
          slug: fullItem.slug,
          is_active: fullItem.is_active,
          details: fullItem.details,
        });
      } catch (err) {
        console.warn('تنبيه تحديث جدول donation_methods في Supabase:', err);
      }
    }

    try {
      fetch('/api/content/donation_methods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fullItem),
      }).catch(() => {});
    } catch {
      // ignore
    }

    offlineSync.queueOfflineAction('donation_methods', existingIndex >= 0 ? 'update' : 'insert', fullItem);
    dbService.logAction(
      existingIndex >= 0 ? 'update' : 'create',
      'page',
      fullItem.id,
      `${existingIndex >= 0 ? 'تعديل' : 'إضافة'} طريقة سداد: ${fullItem.name}`,
      { slug: fullItem.slug, is_active: fullItem.is_active }
    );

    return { success: true, data: fullItem };
  }

  public async toggleDonationMethodStatus(id: string): Promise<boolean> {
    const list = [...this.getDonationMethods()];
    const item = list.find((m) => m.id === id);
    if (!item) return false;

    item.is_active = !item.is_active;
    item.updated_at = new Date().toISOString();
    setP2Local('donation_methods', list);

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        await client.from('donation_methods').upsert({
          id: item.id,
          name: item.name,
          slug: item.slug,
          is_active: item.is_active,
          details: item.details,
        });
      } catch (err) {
        console.warn('تنبيه تبديل حالة طريقة السداد في Supabase:', err);
      }
    }

    try {
      fetch(`/api/content/donation_methods/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      }).catch(() => {});
    } catch {
      // ignore
    }

    offlineSync.queueOfflineAction('donation_methods', 'update', item);
    dbService.logAction(
      'update',
      'page',
      item.id,
      `${item.is_active ? 'تفعيل' : 'تعطيل'} طريقة السداد: ${item.name}`,
      { is_active: item.is_active, slug: item.slug }
    );

    return item.is_active;
  }

  public async deleteDonationMethod(id: string): Promise<boolean> {
    let list = [...this.getDonationMethods()];
    const item = list.find((m) => m.id === id);
    if (!item) return false;

    list = list.filter((m) => m.id !== id);
    setP2Local('donation_methods', list);

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        await client.from('donation_methods').delete().eq('id', id);
      } catch (err) {
        console.warn('تنبيه حذف طريقة السداد من Supabase:', err);
      }
    }

    try {
      fetch(`/api/content/donation_methods/${id}`, {
        method: 'DELETE',
      }).catch(() => {});
    } catch {
      // ignore
    }

    offlineSync.queueOfflineAction('donation_methods', 'delete', { id });
    dbService.logAction('delete', 'page', id, `حذف طريقة السداد: ${item.name}`, { slug: item.slug });

    return true;
  }

  public getDonors(): Donor[] {
    return getP2Local<Donor[]>('donors', []);
  }

  public getDonations(): Donation[] {
    return getP2Local<Donation[]>('donations', []);
  }

  public recordDonation(donationData: {
    donor_name: string;
    donor_phone?: string;
    donor_email?: string;
    amount: number;
    campaign_id?: string;
    campaign_title?: string;
    project_id?: string;
    initiative_id?: string;
    impact_allocated_to?: string;
    payment_method: Donation['payment_method'];
    notes?: string;
    transaction_reference?: string;
    proof_url?: string;
    status?: Donation['status'];
    verified_by?: string;
  }): Donation {
    const list = this.getDonations();
    const receiptNum = `RCPT-${new Date().getFullYear()}-${String(list.length + 1).padStart(5, '0')}`;
    const now = new Date().toISOString();

    // الحالة الأولية دائماً قيد المراجعة أو معلقة للعميل العام لمنع أي تلاعب ذاتي
    const initialStatus = donationData.status === 'confirmed' && donationData.verified_by
      ? 'confirmed'
      : (donationData.transaction_reference || donationData.proof_url ? 'verifying' : 'pending');

    const newDonation: Donation = {
      id: generateUUID(),
      receipt_number: receiptNum,
      donor_name: donationData.donor_name || 'فاعل خير',
      donor_phone: donationData.donor_phone,
      donor_email: donationData.donor_email,
      amount: Number(donationData.amount),
      campaign_id: donationData.campaign_id,
      campaign_title: donationData.campaign_title,
      project_id: donationData.project_id,
      initiative_id: donationData.initiative_id,
      impact_allocated_to: donationData.impact_allocated_to,
      payment_method: donationData.payment_method,
      status: initialStatus,
      receipt_url: `/receipts/${receiptNum}`,
      notes: donationData.notes,
      transaction_reference: donationData.transaction_reference,
      proof_url: donationData.proof_url,
      verified_by: initialStatus === 'confirmed' ? (donationData.verified_by || 'مدير النظام') : undefined,
      verified_at: initialStatus === 'confirmed' ? now : undefined,
      created_at: now,
      updated_at: now,
    };

    list.unshift(newDonation);
    setP2Local('donations', list);

    // إذا كانت مؤكدة، نحدّث ملف المتبرع والحملة فوراً
    if (initialStatus === 'confirmed') {
      if (donationData.donor_email || donationData.donor_phone) {
        const donors = this.getDonors();
        const existing = donors.find(
          (d) =>
            (donationData.donor_email && d.email === donationData.donor_email) ||
            (donationData.donor_phone && d.phone === donationData.donor_phone)
        );

        if (existing) {
          existing.total_donated += Number(donationData.amount);
          existing.donations_count += 1;
        } else {
          donors.push({
            id: `dnr-${Date.now()}`,
            name: donationData.donor_name,
            email: donationData.donor_email || '',
            phone: donationData.donor_phone,
            is_anonymous: !donationData.donor_name || donationData.donor_name === 'فاعل خير',
            total_donated: Number(donationData.amount),
            donations_count: 1,
            created_at: now,
          });
        }
        setP2Local('donors', donors);
      }

      this.syncCampaignTotalsFromDonations().catch(() => {});
    }

    dbService.logAction('create', 'page', newDonation.id, `تسجيل تبرع بمبلغ ${newDonation.amount} ر.س (${initialStatus})`, {
      receipt_number: receiptNum,
      donor: newDonation.donor_name,
      status: initialStatus,
    });

    this.addNotification(
      initialStatus === 'confirmed' ? 'تبرع معتمد' : 'عملية دفع بانتظار المراجعة والاعتماد',
      `تم تسجيل تبرع بمبلغ ${newDonation.amount} ر.س من ${newDonation.donor_name} [${initialStatus === 'confirmed' ? 'معتمد' : 'يتطلب مراجعة الأدمن'}]`,
      'donation',
      '/admin/donations'
    );

    // مزامنة مباشرة مع Supabase عند الاتصال أو حفظ في طابور الأوفلاين
    const client = getSupabaseClient();
    const token = getStoredAuthToken();
    const reqHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) reqHeaders['Authorization'] = `Bearer ${token}`;

    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          const { error } = await client.from('donations').upsert(newDonation);
          if (error) {
            await fetch('/api/content/donations', {
              method: 'POST',
              headers: reqHeaders,
              body: JSON.stringify(newDonation),
            });
          }
        } catch {
          try {
            await fetch('/api/content/donations', {
              method: 'POST',
              headers: reqHeaders,
              body: JSON.stringify(newDonation),
            });
          } catch {
            // offline sync
          }
        }
      })();
    }
    offlineSync.queueOfflineAction('donations', 'insert', newDonation);

    return newDonation;
  }

  // التحقق والاعتماد الحصري للدفع من قِبل الأدمن أو المخولين مع الحفظ الدائم في قاعدة البيانات
  public async verifyDonation(
    id: string,
    action: 'approve' | 'reject',
    verifierName: string,
    notes?: string
  ): Promise<{ success: boolean; message: string; donation?: Donation }> {
    const list = this.getDonations();
    const donation = list.find((d) => d.id === id);
    if (!donation) {
      return { success: false, message: 'سند التبرع غير موجود' };
    }

    const now = new Date().toISOString();
    if (action === 'approve') {
      const wasConfirmed = donation.status === 'confirmed';
      donation.status = 'confirmed';
      donation.verified_by = verifierName;
      donation.verified_at = now;
      if (notes) donation.verification_notes = notes;
      donation.updated_at = now;

      // تحديث سجل المتبرع
      if (!wasConfirmed && (donation.donor_email || donation.donor_phone)) {
        const donors = this.getDonors();
        const existing = donors.find(
          (d) =>
            (donation.donor_email && d.email === donation.donor_email) ||
            (donation.donor_phone && d.phone === donation.donor_phone)
        );
        if (existing) {
          existing.total_donated += Number(donation.amount);
          existing.donations_count += 1;
        } else {
          donors.push({
            id: `dnr-${Date.now()}`,
            name: donation.donor_name,
            email: donation.donor_email || '',
            phone: donation.donor_phone,
            is_anonymous: !donation.donor_name || donation.donor_name === 'فاعل خير',
            total_donated: Number(donation.amount),
            donations_count: 1,
            created_at: now,
          });
        }
        setP2Local('donors', donors);
      }

      setP2Local('donations', list);
      await this.syncCampaignTotalsFromDonations().catch(() => {});

      // المزامنة الدائمة مع Supabase والمسار الخادمي لضمان عدم ضياع التبرع
      const client = getSupabaseClient();
      const authToken = getStoredAuthToken();
      const reqHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) reqHeaders['Authorization'] = `Bearer ${authToken}`;

      if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const { error } = await client.from('donations').upsert(donation);
          if (error) {
            await fetch(`/api/content/donations/${donation.id}`, {
              method: 'PUT',
              headers: reqHeaders,
              body: JSON.stringify(donation),
            });
          }
        } catch {
          try {
            await fetch(`/api/content/donations/${donation.id}`, {
              method: 'PUT',
              headers: reqHeaders,
              body: JSON.stringify(donation),
            });
          } catch {
            // offline sync
          }
        }
      }
      offlineSync.queueOfflineAction('donations', 'update', donation);

      dbService.logAction('update', 'page', donation.id, `اعتماد وتأكيد تبرع بقيمة ${donation.amount} ر.س`, {
        verifier: verifierName,
        receipt: donation.receipt_number,
      });

      this.addNotification(
        'اعتماد دفعة رسمية',
        `تم تأكيد واعتماد مبلغ ${donation.amount} ر.س رسمياً من قِبل ${verifierName}`,
        'donation',
        '/admin/donations'
      );

      return { success: true, message: 'تم اعتماد وتأكيد الدفعة بنجاح وإدراجها في الإحصائيات الرسمية', donation };
    } else {
      // رفض العملية لمنع التلاعب
      donation.status = 'rejected';
      donation.verified_by = verifierName;
      donation.verified_at = now;
      donation.verification_notes = notes || 'تم رفض العملية لعدم ثبوت التحويل البنكي أو نقص الإثبات';
      donation.updated_at = now;

      setP2Local('donations', list);
      await this.syncCampaignTotalsFromDonations().catch(() => {});
      const client = getSupabaseClient();
      const authToken = getStoredAuthToken();
      const reqHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) reqHeaders['Authorization'] = `Bearer ${authToken}`;

      if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const { error } = await client.from('donations').upsert(donation);
          if (error) {
            await fetch(`/api/content/donations/${donation.id}`, {
              method: 'PUT',
              headers: reqHeaders,
              body: JSON.stringify(donation),
            });
          }
        } catch {
          try {
            await fetch(`/api/content/donations/${donation.id}`, {
              method: 'PUT',
              headers: reqHeaders,
              body: JSON.stringify(donation),
            });
          } catch {
            // offline sync
          }
        }
      }
      offlineSync.queueOfflineAction('donations', 'update', donation);

      dbService.logAction('update', 'page', donation.id, `رفض تبرع غير محقق بقيمة ${donation.amount} ر.س`, {
        verifier: verifierName,
        reason: notes,
      });

      return { success: true, message: 'تم رفض العملية وإلغاء قيدها لمنع أي تلاعب بالأرقام', donation };
    }
  }

  // ميزة تأكيد الدفع للمتبرعين والمساهمين
  public confirmPayment(
    donationIdOrReceipt: string,
    proofData: { transaction_reference?: string; proof_url?: string; notes?: string; donor_name?: string; donor_phone?: string }
  ): { success: boolean; message: string; donation?: Donation } {
    const list = this.getDonations();
    const donation = list.find((d) => d.id === donationIdOrReceipt || d.receipt_number === donationIdOrReceipt);
    if (!donation) {
      return { success: false, message: 'لم يتم العثور على السجل المطلوب' };
    }

    donation.status = 'verifying';
    if (proofData.transaction_reference) donation.transaction_reference = proofData.transaction_reference;
    if (proofData.proof_url) donation.proof_url = proofData.proof_url;
    if (proofData.notes) donation.notes = (donation.notes ? donation.notes + ' | ' : '') + proofData.notes;
    if (proofData.donor_name) donation.donor_name = proofData.donor_name;
    if (proofData.donor_phone) donation.donor_phone = proofData.donor_phone;
    donation.updated_at = new Date().toISOString();

    setP2Local('donations', list);
    this.addNotification(
      'طلب تأكيد دفع جديد',
      `وصل إشعار تحويل برقم مرجعي: ${donation.transaction_reference || donation.receipt_number} يتطلب المراجعة`,
      'donation',
      '/admin/donations'
    );

    return { success: true, message: 'تم تسجيل إشعار تأكيد الدفع وإحالته للإدارة المالية للتدقيق والاعتماد', donation };
  }

  public getRecurringDonations(): RecurringDonation[] {
    return getP2Local<RecurringDonation[]>('recurring_donations', []);
  }

  public subscribeRecurring(data: Omit<RecurringDonation, 'id' | 'is_active' | 'created_at' | 'receipts'>): RecurringDonation {
    const list = this.getRecurringDonations();
    const item: RecurringDonation = {
      ...data,
      id: `rec-${Date.now()}`,
      is_active: true,
      receipts: [`RCPT-INIT-${Date.now()}`],
      created_at: new Date().toISOString(),
    };
    list.unshift(item);
    setP2Local('recurring_donations', list);
    dbService.logAction('create', 'page', item.id, `اشتراك أصدقاء الاجتماعية (${item.donor_name})`, { frequency: item.frequency });
    return item;
  }

  public toggleRecurring(id: string): boolean {
    const list = this.getRecurringDonations();
    const item = list.find((r) => r.id === id);
    if (!item) return false;
    item.is_active = !item.is_active;
    setP2Local('recurring_donations', list);
    return true;
  }

  public async deleteDonation(id: string): Promise<boolean> {
    const list = this.getDonations();
    const target = list.find((d) => d.id === id);
    if (!target) return false;

    const updated = list.filter((d) => d.id !== id);
    setP2Local('donations', updated);
    await this.syncCampaignTotalsFromDonations().catch(() => {});
    dbService.logAction('delete', 'page', id, `حذف سند التبرع ${target.receipt_number}`, {
      donor: target.donor_name,
      amount: target.amount,
    });

    const client = getSupabaseClient();
    const token = getStoredAuthToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        await client.from('donations').delete().eq('id', id);
      } catch (err) {
        console.warn('تنبيه حذف التبرع من Supabase:', err);
      }
    }

    try {
      fetch(`/api/content/donations/${id}`, { method: 'DELETE', headers }).catch(() => {});
    } catch {}

    offlineSync.queueOfflineAction('donations', 'delete', { id });
    return true;
  }

  public async updateDonation(
    id: string,
    updates: Partial<Donation>
  ): Promise<{ success: boolean; message: string; donation?: Donation }> {
    const list = this.getDonations();
    const idx = list.findIndex((d) => d.id === id);
    if (idx === -1) {
      return { success: false, message: 'سند التبرع غير موجود' };
    }

    const current = list[idx];
    const now = new Date().toISOString();
    const updated: Donation = {
      ...current,
      ...updates,
      updated_at: now,
    };

    list[idx] = updated;
    setP2Local('donations', list);
    await this.syncCampaignTotalsFromDonations().catch(() => {});

    dbService.logAction('update', 'page', id, `تعديل سند التبرع ${updated.receipt_number}`, {
      donor: updated.donor_name,
      amount: updated.amount,
      status: updated.status,
    });

    const client = getSupabaseClient();
    const token = getStoredAuthToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        await client.from('donations').upsert(updated);
      } catch (err) {
        console.warn('تنبيه تحديث التبرع في Supabase:', err);
      }
    }

    try {
      fetch(`/api/content/donations/${id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(updated),
      }).catch(() => {});
    } catch {}

    offlineSync.queueOfflineAction('donations', 'update', updated);
    return { success: true, message: 'تم تحديث بيانات سند التبرع بنجاح', donation: updated };
  }

  public getDonationReceipts(donationId?: string): any[] {
    const all = getP2Local<any[]>('donation_receipts', []);
    return donationId ? all.filter((r) => r.donation_id === donationId) : all;
  }

  public async fetchDonationReceiptsAsync(donationId?: string): Promise<any[]> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let raw: any[] | null = null;
    if (isOnline && client) {
      try {
        const { data, error } = await client
          .from('donation_receipts')
          .select('*')
          .order('issued_at', { ascending: false });
        if (!error && Array.isArray(data)) raw = data;
      } catch {}
    }
    if (raw === null && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/donation_receipts', { headers });
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.data)) raw = json.data;
        }
      } catch {}
    }
    if (raw !== null) {
      setP2Local('donation_receipts', raw);
      return donationId ? raw.filter((r) => r.donation_id === donationId) : raw;
    }
    return this.getDonationReceipts(donationId);
  }

  public async certifyDonationReceipt(
    id: string,
    certifiedBy: string,
    notes?: string
  ): Promise<{ success: boolean; message: string; donation?: Donation; receipt?: any }> {
    const list = this.getDonations();
    const idx = list.findIndex((d) => d.id === id);
    if (idx === -1) {
      return { success: false, message: 'سند التبرع غير موجود' };
    }

    const current = list[idx];
    const now = new Date().toISOString();
    const updated: Donation = {
      ...current,
      status: 'confirmed',
      is_certified: true,
      certified_at: now,
      certified_by: certifiedBy,
      verified_by: certifiedBy,
      verified_at: current.verified_at || now,
      verification_notes: notes || current.verification_notes || 'تم إصدار واعتماد السند رسمياً في الحسابات',
      updated_at: now,
    };

    list[idx] = updated;
    setP2Local('donations', list);
    await this.syncCampaignTotalsFromDonations().catch(() => {});

    const existingReceipts = this.getDonationReceipts();
    const existingReceipt = existingReceipts.find(
      (r) => r.donation_id === id || r.receipt_number === updated.receipt_number
    );
    const receiptRow = {
      id: existingReceipt?.id && isValidPhase2Uuid(existingReceipt.id)
        ? existingReceipt.id
        : deterministicPhase2Uuid(`donation_receipt:${id}`),
      donation_id: id,
      receipt_number: updated.receipt_number,
      issued_at: now,
      tax_exempt_info:
        notes ||
        `سند قبض رسمي معتمد من منصة الاجتماعية — تم الاعتماد بواسطة: ${certifiedBy} — المبلغ: ${updated.amount} ${updated.currency || 'SAR'}`,
    };
    const nextReceipts = existingReceipt
      ? existingReceipts.map((r) => (r.id === existingReceipt.id || r.donation_id === id ? receiptRow : r))
      : [receiptRow, ...existingReceipts];
    setP2Local('donation_receipts', nextReceipts);

    dbService.logAction('update', 'page', id, `إصدار واعتماد السند المالي الرسمي ${updated.receipt_number}`, {
      certified_by: certifiedBy,
      amount: updated.amount,
      receipt_id: receiptRow.id,
    });

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    const headers = await this.getApiAuthHeaders();
    let donationSynced = false;
    let receiptSynced = false;

    if (isOnline) {
      if (client) {
        try {
          const { error } = await client.from('donations').upsert(updated);
          if (!error) donationSynced = true;
        } catch (err) {
          console.warn('تنبيه اعتماد السند في Supabase:', err);
        }
      }
      if (!donationSynced) {
        try {
          const res = await fetch(`/api/content/donations/${encodeURIComponent(id)}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify(updated),
          });
          if (res.ok) donationSynced = true;
        } catch {}
      }

      if (isValidPhase2Uuid(id)) {
        if (client) {
          try {
            const { error } = await client
              .from('donation_receipts')
              .upsert(receiptRow, { onConflict: 'receipt_number' });
            if (!error) receiptSynced = true;
          } catch {}
        }
        if (!receiptSynced) {
          try {
            const res = await fetch('/api/content/donation_receipts', {
              method: 'POST',
              headers,
              body: JSON.stringify(receiptRow),
            });
            if (res.ok) receiptSynced = true;
          } catch {}
        }
      }
    }

    if (!donationSynced) {
      offlineSync.queueOfflineAction('donations', 'update', updated);
    }
    if (!receiptSynced && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('donation_receipts', existingReceipt ? 'update' : 'insert', receiptRow);
    }

    this.addNotification(
      'سند قبض معتمد',
      `تم اعتماد وإصدار السند الرسمي ${updated.receipt_number} بمبلغ ${updated.amount} ر.س`,
      'donation',
      '/admin/donations'
    );

    return {
      success: true,
      message: `تم إصدار واعتماد سند القبض رقم ${updated.receipt_number} رسمياً بنجاح`,
      donation: updated,
      receipt: receiptRow,
    };
  }

  public async saveRecurringDonation(
    recurringData: Partial<RecurringDonation> & { donor_name: string }
  ): Promise<RecurringDonation> {
    const list = this.getRecurringDonations();
    const idx = list.findIndex((r) => r.id === recurringData.id);
    const isUpdate = idx >= 0;
    const now = new Date().toISOString();

    let saved: RecurringDonation;
    if (isUpdate) {
      saved = {
        ...list[idx],
        ...recurringData,
        updated_at: now,
      };
      list[idx] = saved;
      dbService.logAction('update', 'page', saved.id, `تعديل اشتراك أصدقاء الاجتماعية (${saved.donor_name})`, {
        frequency: saved.frequency,
        amount: saved.amount,
      });
    } else {
      const recId = recurringData.id && isValidPhase2Uuid(recurringData.id) ? recurringData.id : generatePhase2Uuid();
      const donorId = recurringData.donor_id && isValidPhase2Uuid(recurringData.donor_id) ? recurringData.donor_id : undefined;
      saved = {
        id: recId,
        donor_id: donorId,
        donor_name: recurringData.donor_name,
        donor_email: recurringData.donor_email || '',
        donor_phone: recurringData.donor_phone || '',
        amount: Number(recurringData.amount) || 100,
        frequency: recurringData.frequency || 'monthly',
        campaign_or_cause: recurringData.campaign_or_cause || 'الدعم العام للاجتماعية',
        is_active: recurringData.is_active !== undefined ? recurringData.is_active : true,
        start_date: recurringData.start_date || now.split('T')[0],
        next_billing_date: recurringData.next_billing_date || '',
        receipts: recurringData.receipts || [`RCPT-REC-${Date.now()}`],
        notes: recurringData.notes || '',
        created_at: now,
        updated_at: now,
      };
      list.unshift(saved);
      dbService.logAction('create', 'page', saved.id, `إضافة مشترك دوري جديد (${saved.donor_name})`, {
        frequency: saved.frequency,
        amount: saved.amount,
      });
    }

    setP2Local('recurring_donations', list);

    const client = getSupabaseClient();
    const token = getStoredAuthToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        await client.from('recurring_donations').upsert(saved);
      } catch (err) {
        console.warn('تنبيه حفظ الاشتراك الدوري في Supabase:', err);
      }
    }

    try {
      fetch('/api/content/recurring_donations', {
        method: 'POST',
        headers,
        body: JSON.stringify(saved),
      }).catch(() => {});
    } catch {}

    offlineSync.queueOfflineAction('recurring_donations', isUpdate ? 'update' : 'insert', saved);
    return saved;
  }

  public async deleteRecurringDonation(id: string): Promise<boolean> {
    const list = this.getRecurringDonations();
    const target = list.find((r) => r.id === id);
    if (!target) return false;

    const updated = list.filter((r) => r.id !== id);
    setP2Local('recurring_donations', updated);
    dbService.logAction('delete', 'page', id, `حذف اشتراك دوري (${target.donor_name})`, {});

    const client = getSupabaseClient();
    const token = getStoredAuthToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        await client.from('recurring_donations').delete().eq('id', id);
      } catch (err) {
        console.warn('تنبيه حذف الاشتراك من Supabase:', err);
      }
    }

    try {
      fetch(`/api/content/recurring_donations/${id}`, { method: 'DELETE', headers }).catch(() => {});
    } catch {}

    offlineSync.queueOfflineAction('recurring_donations', 'delete', { id });
    return true;
  }

  public async cleanMockDonations(): Promise<{ removedCount: number }> {
    // تنبيه هندسي صارم: عدم حذف أي بيانات اختبار حقيقية تحتوي على "تجريبي" المخزنة في Supabase
    // الوظيفة الآن تقتصر حصرياً على تطهير أي معرّفات وهمية غير حقيقية بدأت بـ 'mock-' إن وُجدت محلياً فقط
    const currentDonations = this.getDonations();
    const filteredDonations = currentDonations.filter(
      (d) => !String(d.id || '').startsWith('mock-') && !String(d.receipt_number || '').includes('MOCK-HARDCODED')
    );

    const removedDonationsCount = currentDonations.length - filteredDonations.length;
    if (removedDonationsCount > 0) {
      setP2Local('donations', filteredDonations);
    }

    const currentRecurring = this.getRecurringDonations();
    const filteredRecurring = currentRecurring.filter(
      (r) => !String(r.id || '').startsWith('mock-')
    );
    const removedRecCount = currentRecurring.length - filteredRecurring.length;
    if (removedRecCount > 0) {
      setP2Local('recurring_donations', filteredRecurring);
    }

    // مزامنة أحدث السجلات الحقيقية من Supabase
    await this.syncAllFromSupabase();

    return { removedCount: removedDonationsCount + removedRecCount };
  }

  public getDonationNotifications(): SystemNotification[] {
    return this.getNotifications().filter(
      (n) => n.type === 'donation' || (n.target_url && n.target_url.includes('donations'))
    );
  }

  // ==============================================================================
  // 5. التطوع (Volunteering)
  // ==============================================================================
  public getVolunteerShowcaseConfig(): VolunteerShowcaseConfig {
    const stored = getP2Local<Partial<VolunteerShowcaseConfig> | null>('volunteer_showcase_config', null);
    return resolveVolunteerShowcaseConfig(stored || DEFAULT_VOLUNTEER_SHOWCASE_CONFIG);
  }

  public async saveVolunteerShowcaseConfigAsync(
    nextConfig: Partial<VolunteerShowcaseConfig>
  ): Promise<{ config: VolunteerShowcaseConfig; syncedToCloud: boolean; error?: string }> {
    const current = this.getVolunteerShowcaseConfig();
    const now = new Date().toISOString();
    const merged = resolveVolunteerShowcaseConfig({
      slide_interval_seconds:
        nextConfig.slide_interval_seconds !== undefined
          ? nextConfig.slide_interval_seconds
          : current.slide_interval_seconds,
      max_home_cards:
        nextConfig.max_home_cards !== undefined
          ? nextConfig.max_home_cards
          : current.max_home_cards,
      visibility: {
        ...current.visibility,
        ...(nextConfig.visibility || {}),
      },
      opportunity_types:
        nextConfig.opportunity_types !== undefined
          ? nextConfig.opportunity_types
          : current.opportunity_types,
      custom_nationalities:
        nextConfig.custom_nationalities !== undefined
          ? nextConfig.custom_nationalities
          : current.custom_nationalities,
      config_version: VOLUNTEER_SHOWCASE_CONFIG_VERSION,
      updated_at: now,
    });
    setP2Local('volunteer_showcase_config', merged);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('al_ijtimaiah_p2_updated', { detail: { table: 'volunteer_showcase_config' } })
      );
    }

    const payload = {
      key: 'volunteer_showcase_config',
      value: merged,
      category: 'volunteering',
      description: 'إعدادات عرض بطاقات الفرص التطوعية ومدة التقليب التلقائي',
      updated_at: now,
    };

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    let lastError: string | undefined;

    if (isOnline) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client.from('site_settings').upsert(payload, { onConflict: 'key' });
          if (!error) {
            syncedToCloud = true;
          } else {
            const { error: updErr } = await client
              .from('site_settings')
              .update({ value: merged, updated_at: now })
              .eq('key', 'volunteer_showcase_config');
            if (!updErr) syncedToCloud = true;
            else lastError = updErr.message || error.message;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }

      if (!syncedToCloud && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/site_settings', {
            method: 'POST',
            headers,
            credentials: 'include',
            body: JSON.stringify(payload),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success) {
            syncedToCloud = true;
          } else {
            lastError = json?.error || lastError || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً؛ تم الحفظ محلياً فقط.';
    }

    return { config: merged, syncedToCloud, error: syncedToCloud ? undefined : lastError };
  }

  public getVolunteerCertificateTemplate(): VolunteerCertificateTemplateConfig {
    const stored = getP2Local<Partial<VolunteerCertificateTemplateConfig> | null>(
      'volunteer_certificate_template',
      null
    );
    return resolveVolunteerCertificateTemplate(stored || DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE);
  }

  public async saveVolunteerCertificateTemplateAsync(
    nextTemplate: Partial<VolunteerCertificateTemplateConfig>
  ): Promise<{
    template: VolunteerCertificateTemplateConfig;
    syncedToCloud: boolean;
    error?: string;
  }> {
    const current = this.getVolunteerCertificateTemplate();
    const now = new Date().toISOString();
    const merged = resolveVolunteerCertificateTemplate({
      ...current,
      ...nextTemplate,
      updated_at: now,
    });
    setP2Local('volunteer_certificate_template', merged);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('al_ijtimaiah_p2_updated', {
          detail: { table: 'volunteer_certificate_template' },
        })
      );
    }

    const payload = {
      key: 'volunteer_certificate_template',
      value: merged,
      category: 'volunteering',
      description: 'إعدادات ونصوص وتوقيع شهادة الشكر والتقدير التطوعية',
      updated_at: now,
    };

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    let lastError: string | undefined;

    if (isOnline) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client.from('site_settings').upsert(payload, { onConflict: 'key' });
          if (!error) {
            syncedToCloud = true;
          } else {
            const { error: updErr } = await client
              .from('site_settings')
              .update({ value: merged, updated_at: now })
              .eq('key', 'volunteer_certificate_template');
            if (!updErr) syncedToCloud = true;
            else lastError = updErr.message || error.message;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }

      if (!syncedToCloud && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/site_settings', {
            method: 'POST',
            headers,
            credentials: 'include',
            body: JSON.stringify(payload),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success) {
            syncedToCloud = true;
          } else {
            lastError = json?.error || lastError || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً؛ تم الحفظ محلياً فقط.';
    }

    return { template: merged, syncedToCloud, error: syncedToCloud ? undefined : lastError };
  }

  private normalizeVolunteerOppFromDb(raw: any, localMatch?: VolunteerOpportunity): VolunteerOpportunity {
    const rawHours = raw.hours_allocated ?? raw.credit_hours ?? localMatch?.hours_allocated;
    const hoursAllocated =
      rawHours !== undefined && rawHours !== null && Number.isFinite(Number(rawHours))
        ? Math.max(0, Number(rawHours))
        : 0;
    const rawPoints = raw.points_reward ?? localMatch?.points_reward;
    const pointsReward =
      rawPoints !== undefined && rawPoints !== null && Number.isFinite(Number(rawPoints))
        ? Math.max(0, Math.round(Number(rawPoints)))
        : 0;
    const isOpen =
      raw.is_open !== undefined
        ? Boolean(raw.is_open)
        : raw.status !== undefined
        ? raw.status === 'open'
        : localMatch?.is_open !== false;
    const isVirtualByLocation = /عن\s*ب[\u064b-\u065f]*ع[\u064b-\u065f]*د|افتراض|أونلاين/i.test(String(raw.location || ''));
    const rawType =
      raw.type === 'specialized' && (localMatch?.type === 'virtual' || isVirtualByLocation)
        ? 'virtual'
        : (raw.type || localMatch?.type || 'field');
    const normalizedType: OpportunityType = String(rawType || 'field').trim().slice(0, 50) || 'field';

    const rawEventType = raw.event_type ?? localMatch?.event_type;
    const normalizedEventType: OpportunityEventType | undefined =
      rawEventType === 'training' ? 'training' : rawEventType === 'opportunity' ? 'opportunity' : undefined;

    const rawGender = raw.required_gender ?? localMatch?.required_gender;
    const normalizedGender: RequiredGender | undefined =
      rawGender === 'male' || rawGender === 'female' || rawGender === 'both' ? rawGender : undefined;

    const rawNationality = raw.nationality_requirement ?? localMatch?.nationality_requirement;
    const normalizedNationality: NationalityRequirement | undefined =
      rawNationality === 'yemeni' || rawNationality === 'any' || rawNationality === 'custom'
        ? rawNationality
        : undefined;

    const rawMaleCount = raw.male_count ?? localMatch?.male_count;
    const maleCount =
      rawMaleCount !== undefined && rawMaleCount !== null && rawMaleCount !== '' && Number.isFinite(Number(rawMaleCount))
        ? Math.max(0, Math.round(Number(rawMaleCount)))
        : null;

    const rawFemaleCount = raw.female_count ?? localMatch?.female_count;
    const femaleCount =
      rawFemaleCount !== undefined && rawFemaleCount !== null && rawFemaleCount !== '' && Number.isFinite(Number(rawFemaleCount))
        ? Math.max(0, Math.round(Number(rawFemaleCount)))
        : null;

    const todayStr = new Date().toISOString().split('T')[0];

    return {
      id: String(raw.id || localMatch?.id || generatePhase2Uuid()),
      title: String(raw.title || localMatch?.title || 'فرصة تطوعية'),
      description: String(raw.description ?? localMatch?.description ?? ''),
      type: normalizedType,
      event_type: normalizedEventType,
      organizer_name: String(raw.organizer_name ?? localMatch?.organizer_name ?? '').trim() || undefined,
      image_url: sanitizeVolunteerImageUrl(raw.image_url ?? localMatch?.image_url) || undefined,
      conditions: String(raw.conditions ?? localMatch?.conditions ?? '').trim() || undefined,
      required_gender: normalizedGender,
      male_count: maleCount,
      female_count: femaleCount,
      nationality_requirement: normalizedNationality,
      custom_nationality: String(raw.custom_nationality ?? localMatch?.custom_nationality ?? '').trim() || undefined,
      location: sanitizeVolunteerLocation(raw.location ?? localMatch?.location),
      required_volunteers: Math.max(1, Number(raw.required_volunteers ?? localMatch?.required_volunteers ?? 1) || 1),
      registered_volunteers: Math.max(0, Number(raw.registered_volunteers ?? raw.approved_volunteers ?? localMatch?.registered_volunteers ?? 0) || 0),
      hours_allocated: hoursAllocated,
      points_reward: pointsReward,
      start_date: String(raw.start_date || localMatch?.start_date || todayStr).slice(0, 10),
      end_date:
        raw.end_date !== undefined && raw.end_date !== null && String(raw.end_date).trim() !== ''
          ? String(raw.end_date).slice(0, 10)
          : (localMatch?.end_date ? String(localMatch.end_date).slice(0, 10) : ''),
      is_open: isOpen,
      skills_required: Array.isArray(raw.skills_required)
        ? raw.skills_required
        : localMatch?.skills_required || [],
      created_at: raw.created_at || localMatch?.created_at || new Date().toISOString(),
    };
  }

  private buildVolunteerOppDbPayload(
    opp: VolunteerOpportunity,
    timestamp: string,
    baseColumnsOnly = false
  ): Record<string, any> {
    const validId = isValidPhase2Uuid(opp.id) ? opp.id : generatePhase2Uuid();
    const cleanLoc = sanitizeVolunteerLocation(opp.location);
    const preservedLoc = cleanLoc || 'غير محدد';

    const cleanType = String(opp.type || 'field').trim().slice(0, 50) || 'field';
    const baseAllowedDbTypes = new Set(['field', 'specialized', 'administrative', 'media', 'initiative']);

    const resolvedDbType = baseColumnsOnly
      ? baseAllowedDbTypes.has(cleanType)
        ? cleanType
        : cleanType
      : cleanType;

    const basePayload: Record<string, any> = {
      id: validId,
      title: String(opp.title || 'فرصة تطوعية').trim() || 'فرصة تطوعية',
      description: String(opp.description ?? ''),
      type: resolvedDbType,
      location: preservedLoc,
      required_volunteers: Math.max(1, Math.round(Number(opp.required_volunteers) || 1)),
      approved_volunteers: Math.max(0, Math.round(Number(opp.registered_volunteers) || 0)),
      credit_hours: Math.max(0, Number(opp.hours_allocated) || 0),
      start_date: (opp.start_date || timestamp).slice(0, 10),
      end_date: opp.end_date ? opp.end_date.slice(0, 10) : null,
      status: opp.is_open !== false ? 'open' : 'cancelled',
      created_at: opp.created_at || timestamp,
      updated_at: timestamp,
    };

    if (baseColumnsOnly) {
      return basePayload;
    }

    return {
      ...basePayload,
      event_type: opp.event_type || 'opportunity',
      organizer_name: opp.organizer_name ? String(opp.organizer_name).trim() : null,
      image_url: sanitizeVolunteerImageUrl(opp.image_url) || null,
      conditions: opp.conditions ? String(opp.conditions).trim() : null,
      required_gender: opp.required_gender || null,
      male_count: opp.male_count !== undefined && opp.male_count !== null ? Math.max(0, Math.round(Number(opp.male_count))) : null,
      female_count: opp.female_count !== undefined && opp.female_count !== null ? Math.max(0, Math.round(Number(opp.female_count))) : null,
      nationality_requirement: opp.nationality_requirement || null,
      custom_nationality: opp.custom_nationality ? String(opp.custom_nationality).trim() : null,
      points_reward: Math.max(0, Math.round(Number(opp.points_reward) || 0)),
      is_open: opp.is_open !== false,
    };
  }

  private async persistVolunteerOppToCloud(
    opp: VolunteerOpportunity,
    isUpdate: boolean,
    timestamp: string
  ): Promise<{ syncedToCloud: boolean; error?: string; schemaWarning?: string }> {
    const fullPayload = this.buildVolunteerOppDbPayload(opp, timestamp, false);
    const basePayload = this.buildVolunteerOppDbPayload(opp, timestamp, true);
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let lastError: string | undefined;

    if (isOnline) {
      if (client) {
        try {
          let { error } = await client.from('volunteer_opportunities').upsert(fullPayload);
          if (!error) {
            return { syncedToCloud: true };
          }
          if (/(PGRST204|column .* does not exist|Could not find the .* column)/i.test(error.message || '')) {
            const retry = await client.from('volunteer_opportunities').upsert(basePayload);
            if (!retry.error) {
              return {
                syncedToCloud: true,
                schemaWarning:
                  'تم حفظ البيانات الأساسية في Supabase بنجاح، ولكن الحقول الإضافية (نوع الحدث، الجهة المنظمة، الصورة، الشروط، الجنس، الجنسية، النقاط) تتطلب تنفيذ أوامر ترقية SQL في Supabase SQL Editor لتخزينها سحابياً بالكامل.',
              };
            }
            error = retry.error;
          }
          if (/volunteer_opportunities_type_check|violates check constraint/i.test(error?.message || '')) {
            lastError =
              'قاعدة البيانات ما زالت تفرض قيداً قديماً على عمود type (volunteer_opportunities_type_check). تم الحفظ محلياً، ويُرجى تنفيذ أمر SQL لترقية الجدول وقبول التصنيفات الديناميكية.';
            return { syncedToCloud: false, error: lastError };
          }
          lastError = error?.message;
        } catch (err: any) {
          lastError = err?.message;
        }
      }

      if (typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const url = isUpdate
            ? `/api/content/volunteer_opportunities/${fullPayload.id}`
            : '/api/content/volunteer_opportunities';
          const res = await fetch(url, {
            method: isUpdate ? 'PUT' : 'POST',
            headers,
            credentials: 'include',
            body: JSON.stringify(fullPayload),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success !== false) {
            return {
              syncedToCloud: true,
              schemaWarning: json?.schemaWarning,
            };
          }
          lastError = json?.error || `HTTP ${res.status}`;
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    offlineSync.queueOfflineAction('volunteer_opportunities', isUpdate ? 'update' : 'insert', fullPayload);
    return { syncedToCloud: false, error: lastError };
  }

  public getVolunteerOpportunities(): VolunteerOpportunity[] {
    return getP2Local<VolunteerOpportunity[]>('volunteer_opportunities', []).map((o) =>
      this.normalizeVolunteerOppFromDb(o)
    );
  }

  private prepareAndStoreVolunteerOppLocal(
    opp: Partial<VolunteerOpportunity> & { title: string }
  ): { saved: VolunteerOpportunity; isUpdate: boolean; now: string } {
    const list = this.getVolunteerOpportunities();
    const idx = list.findIndex((o) => o.id === opp.id);
    const now = new Date().toISOString();
    const todayDate = now.split('T')[0];
    let saved: VolunteerOpportunity;

    if (idx >= 0) {
      const existing = list[idx];
      const validId = isValidPhase2Uuid(existing.id) ? existing.id : generatePhase2Uuid();
      const nextHours =
        opp.hours_allocated !== undefined
          ? Math.max(0, Number(opp.hours_allocated) || 0)
          : existing.hours_allocated;
      const nextPoints =
        opp.points_reward !== undefined
          ? Math.max(0, Number(opp.points_reward) || 0)
          : existing.points_reward;
      const nextReqVols =
        opp.required_volunteers !== undefined
          ? Math.max(1, Number(opp.required_volunteers) || 1)
          : existing.required_volunteers;

      saved = {
        ...existing,
        ...opp,
        id: validId,
        image_url: sanitizeVolunteerImageUrl(opp.image_url !== undefined ? opp.image_url : existing.image_url) || undefined,
        required_volunteers: nextReqVols,
        hours_allocated: nextHours,
        points_reward: nextPoints,
        is_open: opp.is_open !== undefined ? opp.is_open : existing.is_open,
      };
      list[idx] = saved;
      dbService.logAction('update', 'page', saved.id, `تعديل فرصة تطوعية: ${saved.title}`, {
        hours: saved.hours_allocated,
        points: saved.points_reward,
        is_open: saved.is_open,
      });
    } else {
      const newId = opp.id && isValidPhase2Uuid(opp.id) ? opp.id : generatePhase2Uuid();
      saved = {
        id: newId,
        title: opp.title.trim(),
        description: opp.description || '',
        type: opp.type || 'field',
        event_type: opp.event_type || 'opportunity',
        organizer_name: opp.organizer_name ? String(opp.organizer_name).trim() : undefined,
        image_url: sanitizeVolunteerImageUrl(opp.image_url) || undefined,
        conditions: opp.conditions ? String(opp.conditions).trim() : undefined,
        required_gender: opp.required_gender,
        male_count: opp.male_count ?? null,
        female_count: opp.female_count ?? null,
        nationality_requirement: opp.nationality_requirement,
        custom_nationality: opp.custom_nationality ? String(opp.custom_nationality).trim() : undefined,
        location: String(opp.location || '').trim(),
        required_volunteers: Math.max(1, Number(opp.required_volunteers) || 1),
        registered_volunteers: Math.max(0, Number(opp.registered_volunteers) || 0),
        hours_allocated: Math.max(0, Number(opp.hours_allocated) || 0),
        points_reward: Math.max(0, Number(opp.points_reward) || 0),
        start_date: opp.start_date || todayDate,
        end_date: opp.end_date || opp.start_date || todayDate,
        is_open: opp.is_open !== undefined ? opp.is_open : true,
        skills_required: opp.skills_required || [],
        created_at: now,
      };
      list.unshift(saved);
      dbService.logAction('create', 'page', saved.id, `طرح فرصة تطوعية: ${saved.title}`, {
        location: saved.location,
        hours: saved.hours_allocated,
      });
    }
    setP2Local('volunteer_opportunities', list);
    return { saved, isUpdate: idx >= 0, now };
  }

  public saveVolunteerOpportunity(opp: Partial<VolunteerOpportunity> & { title: string }): VolunteerOpportunity {
    const { saved, isUpdate, now } = this.prepareAndStoreVolunteerOppLocal(opp);
    void this.persistVolunteerOppToCloud(saved, isUpdate, now);
    return saved;
  }

  public async saveVolunteerOpportunityAsync(
    opp: Partial<VolunteerOpportunity> & { title: string }
  ): Promise<{ opportunity: VolunteerOpportunity; syncedToCloud: boolean; error?: string; schemaWarning?: string }> {
    const { saved, isUpdate, now } = this.prepareAndStoreVolunteerOppLocal(opp);
    const cloud = await this.persistVolunteerOppToCloud(saved, isUpdate, now);
    return { opportunity: saved, ...cloud };
  }

  public async toggleVolunteerOpportunityVisibilityAsync(
    id: string,
    nextOpen?: boolean
  ): Promise<{ found: boolean; isOpen: boolean; syncedToCloud: boolean; error?: string }> {
    const list = this.getVolunteerOpportunities();
    const target = list.find((o) => o.id === id);
    if (!target) {
      return { found: false, isOpen: false, syncedToCloud: false, error: 'الفرصة غير موجودة' };
    }

    const resolvedOpen = nextOpen !== undefined ? nextOpen : !target.is_open;
    const now = new Date().toISOString();
    target.is_open = resolvedOpen;
    setP2Local('volunteer_opportunities', list);

    dbService.logAction(
      'update',
      'page',
      id,
      `تبديل ظهور الفرصة التطوعية (${target.title}): ${resolvedOpen ? 'إظهار / متاحة' : 'إخفاء / مغلقة'}`,
      { is_open: resolvedOpen }
    );

    const cloud = await this.persistVolunteerOppToCloud(target, true, now);
    return { found: true, isOpen: resolvedOpen, syncedToCloud: cloud.syncedToCloud, error: cloud.error };
  }

  public async deleteVolunteerOpportunityAsync(
    id: string
  ): Promise<{ deleted: boolean; syncedToCloud: boolean; error?: string }> {
    const list = this.getVolunteerOpportunities();
    const target = list.find((o) => o.id === id);
    if (!target) {
      return { deleted: false, syncedToCloud: false, error: 'الفرصة غير موجودة' };
    }

    setP2Local(
      'volunteer_opportunities',
      list.filter((o) => o.id !== id)
    );
    dbService.logAction('delete', 'page', id, `حذف فرصة تطوعية: ${target.title}`);

    if (!isValidPhase2Uuid(id)) {
      return { deleted: true, syncedToCloud: true };
    }

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let lastError: string | undefined;

    if (isOnline) {
      if (client) {
        try {
          const { error } = await client.from('volunteer_opportunities').delete().eq('id', id);
          if (!error) {
            return { deleted: true, syncedToCloud: true };
          }
          lastError = error.message;
        } catch (err: any) {
          lastError = err?.message;
        }
      }

      if (typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch(`/api/content/volunteer_opportunities/${id}`, {
            method: 'DELETE',
            headers,
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success !== false) {
            return { deleted: true, syncedToCloud: true };
          }
          lastError = json?.error || `HTTP ${res.status}`;
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    offlineSync.queueOfflineAction('volunteer_opportunities', 'delete', { id });
    return { deleted: true, syncedToCloud: false, error: lastError };
  }

  public getVolunteerApplications(): VolunteerApplication[] {
    return getP2Local<VolunteerApplication[]>('volunteer_applications', []);
  }

  public getVolunteerHours(): any[] {
    return getP2Local<any[]>('volunteer_hours', []).map((h) => ({
      ...h,
      verified_by_name:
        h?.verified_by_name ||
        (!isValidPhase2Uuid(h?.verified_by) && h?.verified_by
          ? String(h.verified_by)
          : 'إدارة التطوع'),
    }));
  }

  public getVolunteerPoints(): any[] {
    return getP2Local<any[]>('volunteer_points', []);
  }

  public getVolunteerCertificates(): any[] {
    return getP2Local<any[]>('volunteer_certificates', []);
  }

  private prepareVolunteerApplicationLocal(app: {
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
  }): VolunteerApplication {
    const cleanName = String(app.volunteer_name || '').trim();
    const cleanPhone = String(app.volunteer_phone || '').trim();
    const cleanEmail = String(app.volunteer_email || '').trim().toLowerCase();
    const cleanUserId = isValidPhase2Uuid(app.user_id) ? app.user_id! : null;
    const cleanGender: 'male' | 'female' | null =
      app.applicant_gender === 'male' || app.applicant_gender === 'female' ? app.applicant_gender : null;
    const cleanNationality = String(app.applicant_nationality || '').trim() || null;
    const cleanCity = String(app.applicant_city || '').trim() || null;

    if (!cleanName || !cleanPhone) {
      throw new Error('يرجى إدخال الاسم الكامل ورقم الجوال للتقديم على الفرصة التطوعية.');
    }

    const list = this.getVolunteerApplications();
    const opps = this.getVolunteerOpportunities();
    const opp = opps.find((o) => o.id === app.opportunity_id);
    if (opp) {
      if (opp.is_open === false) {
        throw new Error('عذراً، التسجيل في هذه الفرصة التطوعية مغلق حالياً.');
      }
      const remainingInfo = computeRemainingRegistrationDays(opp);
      if (remainingInfo?.state === 'expired') {
        throw new Error('عذراً، انتهى موعد التسجيل في هذه الفرصة التطوعية.');
      }
      if ((Number(opp.registered_volunteers) || 0) >= (Number(opp.required_volunteers) || 1)) {
        throw new Error('عذراً، اكتمل العدد المطلوب من المتطوعين لهذه الفرصة.');
      }
      if (cleanGender) {
        if (opp.required_gender === 'male' && cleanGender !== 'male') {
          throw new Error('عذراً، هذه الفرصة مخصصة للذكور فقط حسب شروط التسجيل.');
        }
        if (opp.required_gender === 'female' && cleanGender !== 'female') {
          throw new Error('عذراً، هذه الفرصة مخصصة للإناث فقط حسب شروط التسجيل.');
        }
        const genderCap =
          cleanGender === 'male'
            ? opp.male_count
            : opp.female_count;
        if (genderCap !== undefined && genderCap !== null && Number.isFinite(Number(genderCap))) {
          const approvedSameGender = list.filter(
            (existing) =>
              existing.opportunity_id === app.opportunity_id &&
              existing.applicant_gender === cleanGender &&
              (existing.status === 'accepted' || existing.status === 'completed')
          ).length;
          if (approvedSameGender >= Math.max(0, Number(genderCap))) {
            throw new Error(
              cleanGender === 'male'
                ? 'عذراً، اكتمل العدد المطلوب من المتطوعين الذكور لهذه الفرصة.'
                : 'عذراً، اكتمل العدد المطلوب من المتطوعات الإناث لهذه الفرصة.'
            );
          }
        }
      }
      if (cleanNationality) {
        const natCheck = isNationalityCompatible(cleanNationality, opp);
        if (!natCheck.compatible) {
          throw new Error(natCheck.reason || 'الجنسية لا تطابق شروط هذه الفرصة.');
        }
      }
    }

    const normalizePhoneDigits = (raw: string) =>
      String(raw || '')
        .replace(/[^\d]/g, '')
        .replace(/^(00967|967|0)/, '');
    const normalizedPhone = normalizePhoneDigits(cleanPhone);
    const duplicate = list.find(
      (existing) =>
        existing.opportunity_id === app.opportunity_id &&
        existing.status !== 'rejected' &&
        ((cleanUserId && existing.user_id && existing.user_id === cleanUserId) ||
          (normalizedPhone && normalizePhoneDigits(existing.volunteer_phone) === normalizedPhone) ||
          (cleanEmail && String(existing.volunteer_email || '').trim().toLowerCase() === cleanEmail))
    );
    if (duplicate) {
      throw new Error('سبق تسجيل طلب تطوع بهذه البيانات لهذه الفرصة التطوعية.');
    }

    const now = new Date().toISOString();
    const newApp: VolunteerApplication = {
      id: generatePhase2Uuid(),
      opportunity_id: app.opportunity_id,
      opportunity_title: app.opportunity_title || opp?.title || 'فرصة تطوعية',
      user_id: cleanUserId,
      volunteer_name: cleanName,
      volunteer_email: cleanEmail,
      volunteer_phone: cleanPhone,
      applicant_gender: cleanGender,
      applicant_nationality: cleanNationality,
      applicant_city: cleanCity,
      skills: String(app.skills || '').trim(),
      status: 'pending',
      logged_hours: 0,
      earned_points: 0,
      certificate_issued: false,
      created_at: now,
    };
    list.unshift(newApp);
    setP2Local('volunteer_applications', list);

    dbService.logAction('create', 'page', newApp.id, `طلب تطوع: ${cleanName}`, { opp: newApp.opportunity_title });
    this.addNotification('طلب تطوع جديد', `تقدم ${cleanName} للفرصة: ${newApp.opportunity_title}`, 'task', '/admin/volunteers');
    return newApp;
  }

  public applyForVolunteering(app: {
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
  }): VolunteerApplication {
    const newApp = this.prepareVolunteerApplicationLocal(app);
    void this.persistVolunteerApplicationToCloud(newApp);
    return newApp;
  }

  private async persistVolunteerApplicationToCloud(newApp: VolunteerApplication): Promise<{ synced: boolean }> {
    const dbPayload = {
      id: isValidPhase2Uuid(newApp.id) ? newApp.id : generatePhase2Uuid(),
      opportunity_id: isValidPhase2Uuid(newApp.opportunity_id) ? newApp.opportunity_id : null,
      user_id: isValidPhase2Uuid(newApp.user_id) ? newApp.user_id : null,
      volunteer_name: newApp.volunteer_name,
      volunteer_email: newApp.volunteer_email || null,
      volunteer_phone: newApp.volunteer_phone || '',
      applicant_gender: newApp.applicant_gender || null,
      applicant_nationality: newApp.applicant_nationality || null,
      applicant_city: newApp.applicant_city || null,
      motivation: newApp.skills || null,
      status:
        newApp.status === 'accepted'
          ? 'approved'
          : newApp.status === 'completed'
            ? 'attended'
            : newApp.status,
      created_at: newApp.created_at,
    };

    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline && dbPayload.opportunity_id && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/public/volunteer-applications', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            opportunity_id: dbPayload.opportunity_id,
            user_id: dbPayload.user_id,
            volunteer_name: dbPayload.volunteer_name,
            volunteer_email: dbPayload.volunteer_email,
            volunteer_phone: dbPayload.volunteer_phone,
            applicant_gender: dbPayload.applicant_gender,
            applicant_nationality: dbPayload.applicant_nationality,
            applicant_city: dbPayload.applicant_city,
            motivation: dbPayload.motivation,
          }),
        });
        if (res.ok) return { synced: true };
      } catch {}
    }

    if (dbPayload.opportunity_id) {
      offlineSync.queueOfflineAction('volunteer_applications', 'insert', dbPayload);
    }
    return { synced: false };
  }

  public async applyForVolunteeringAsync(app: {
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
  }): Promise<{ application: VolunteerApplication; syncedToCloud: boolean }> {
    const cleanName = String(app.volunteer_name || '').trim();
    const cleanPhone = String(app.volunteer_phone || '').trim();
    const cleanEmail = String(app.volunteer_email || '').trim().toLowerCase();
    const cleanSkills = String(app.skills || '').trim();
    const cleanUserId = isValidPhase2Uuid(app.user_id) ? app.user_id! : null;
    const cleanGender: 'male' | 'female' | null =
      app.applicant_gender === 'male' || app.applicant_gender === 'female' ? app.applicant_gender : null;
    const cleanNationality = String(app.applicant_nationality || '').trim() || null;
    const cleanCity = String(app.applicant_city || '').trim() || null;

    if (!cleanName || !cleanPhone) {
      throw new Error('يرجى إدخال الاسم الكامل ورقم الجوال للتقديم على الفرصة التطوعية.');
    }

    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline && typeof fetch !== 'undefined') {
      let res: Response | null = null;
      try {
        const headers = await this.getApiAuthHeaders();
        res = await fetch('/api/public/volunteer-applications', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            opportunity_id: app.opportunity_id,
            user_id: cleanUserId,
            volunteer_name: cleanName,
            volunteer_phone: cleanPhone,
            volunteer_email: cleanEmail || null,
            applicant_gender: cleanGender,
            applicant_nationality: cleanNationality,
            applicant_city: cleanCity,
            motivation: cleanSkills || null,
          }),
        });
      } catch {
        res = null;
      }

      if (res !== null) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = await res.json().catch(() => ({}));
          if (!res.ok || json?.success === false) {
            throw new Error(
              json?.error || `تعذر إرسال طلب التطوع إلى قاعدة البيانات (HTTP ${res.status}).`
            );
          }

          const now = json?.data?.created_at || new Date().toISOString();
          const confirmedId = json?.data?.id || generatePhase2Uuid();
          const savedApp: VolunteerApplication = {
            id: confirmedId,
            opportunity_id: app.opportunity_id,
            opportunity_title: app.opportunity_title || 'فرصة تطوعية',
            user_id: cleanUserId,
            volunteer_name: cleanName,
            volunteer_email: cleanEmail,
            volunteer_phone: cleanPhone,
            applicant_gender: cleanGender,
            applicant_nationality: cleanNationality,
            applicant_city: cleanCity,
            skills: cleanSkills,
            status: 'pending',
            logged_hours: 0,
            earned_points: 0,
            certificate_issued: false,
            created_at: now,
          };
          const list = this.getVolunteerApplications().filter((a) => a.id !== savedApp.id);
          list.unshift(savedApp);
          setP2Local('volunteer_applications', list);
          dbService.logAction('create', 'page', savedApp.id, `طلب تطوع سحابي: ${cleanName}`, {
            opp: savedApp.opportunity_title,
          });
          this.addNotification(
            'طلب تطوع جديد',
            `تقدم ${cleanName} للفرصة: ${savedApp.opportunity_title}`,
            'task',
            '/admin/volunteers'
          );
          return { application: savedApp, syncedToCloud: true };
        }
      }
    }

    // في وضع عدم الاتصال أو عدم توفر المسار السحابي، حفظ محلي ومؤجل مع كافة الضوابط
    const newApp = this.prepareVolunteerApplicationLocal(app);
    offlineSync.queueOfflineAction('volunteer_applications', 'insert', {
      id: isValidPhase2Uuid(newApp.id) ? newApp.id : generatePhase2Uuid(),
      opportunity_id: isValidPhase2Uuid(newApp.opportunity_id) ? newApp.opportunity_id : null,
      user_id: cleanUserId,
      volunteer_name: newApp.volunteer_name,
      volunteer_email: newApp.volunteer_email || null,
      volunteer_phone: newApp.volunteer_phone || '',
      applicant_gender: cleanGender,
      applicant_nationality: cleanNationality,
      applicant_city: cleanCity,
      motivation: newApp.skills || null,
      status: 'pending',
      created_at: newApp.created_at,
    });
    return { application: newApp, syncedToCloud: false };
  }

  public getVolunteerProfiles(): any[] {
    return getP2Local<any[]>('volunteer_profiles', []);
  }

  public async fetchVolunteerProfilesAsync(): Promise<any[]> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let raw: any[] | null = null;
    if (isOnline && client) {
      try {
        const { data, error } = await client
          .from('volunteer_profiles')
          .select('*')
          .order('accumulated_hours', { ascending: false });
        if (!error && Array.isArray(data)) raw = data;
      } catch {}
    }
    if (raw === null && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/volunteer_profiles', { headers });
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.data)) raw = json.data;
        }
      } catch {}
    }
    if (raw !== null) {
      setP2Local('volunteer_profiles', raw);
      return raw;
    }
    return this.getVolunteerProfiles();
  }

  public async upsertVolunteerProfileAsync(input: {
    id?: string;
    name: string;
    phone: string;
    email?: string | null;
    national_id?: string | null;
    skills?: string[] | string;
    specialization?: string | null;
    city?: string | null;
    status?: 'active' | 'inactive' | 'suspended';
    addHours?: number;
    addPoints?: number;
    setAccumulatedHours?: number;
    setAccumulatedPoints?: number;
  }): Promise<{ profile: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const normPhone = String(input.phone || '').replace(/\s+/g, '');
    const normEmail = String(input.email || '').trim().toLowerCase();
    const list = this.getVolunteerProfiles();

    const idx = list.findIndex((p) => {
      if (input.id && p.id === input.id) return true;
      const pEmail = String(p.email || '').trim().toLowerCase();
      const pPhone = String(p.phone || '').replace(/\s+/g, '');
      if (normEmail && pEmail && normEmail === pEmail) return true;
      if (normPhone && pPhone && normPhone === pPhone) return true;
      return false;
    });

    const existing = idx >= 0 ? list[idx] : null;
    const skillsArr = Array.isArray(input.skills)
      ? input.skills
      : typeof input.skills === 'string' && input.skills.trim()
        ? input.skills.split(/[،,]/).map((s) => s.trim()).filter(Boolean)
        : (Array.isArray(existing?.skills) ? existing.skills : []);

    const prevHours = Number(existing?.accumulated_hours ?? 0) || 0;
    const prevPoints = Number(existing?.accumulated_points ?? 0) || 0;
    const nextHours =
      input.setAccumulatedHours !== undefined
        ? Math.max(0, Number(input.setAccumulatedHours) || 0)
        : prevHours + Math.max(0, Number(input.addHours ?? 0) || 0);
    const nextPoints =
      input.setAccumulatedPoints !== undefined
        ? Math.max(0, Math.round(Number(input.setAccumulatedPoints) || 0))
        : prevPoints + Math.max(0, Math.round(Number(input.addPoints ?? 0) || 0));

    const profile = {
      id: existing?.id && isValidPhase2Uuid(existing.id)
        ? existing.id
        : (input.id && isValidPhase2Uuid(input.id)
            ? input.id
            : deterministicPhase2Uuid(`vol_profile:${normEmail || normPhone || input.name}`)),
      name: (input.name || existing?.name || 'متطوع').trim().slice(0, 200),
      national_id: input.national_id !== undefined ? (input.national_id || null) : (existing?.national_id || null),
      phone: (input.phone || existing?.phone || '0000000000').trim().slice(0, 50),
      email: (input.email !== undefined ? input.email : existing?.email) || null,
      skills: skillsArr,
      specialization: input.specialization !== undefined ? input.specialization : (existing?.specialization || null),
      city: input.city !== undefined ? input.city : (existing?.city || null),
      status: input.status || existing?.status || 'active',
      accumulated_hours: nextHours,
      accumulated_points: nextPoints,
      created_at: existing?.created_at || now,
      updated_at: now,
    };

    if (idx >= 0) list[idx] = profile;
    else list.unshift(profile);
    setP2Local('volunteer_profiles', list);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline) {
      if (client) {
        try {
          const { error } = await client.from('volunteer_profiles').upsert(profile);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/volunteer_profiles', {
            method: 'POST',
            headers,
            body: JSON.stringify(profile),
          });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud) {
      offlineSync.queueOfflineAction('volunteer_profiles', idx >= 0 ? 'update' : 'insert', profile);
    }
    return { profile, syncedToCloud };
  }

  private async persistApplicationStatusToCloud(target: VolunteerApplication, loggedHours?: number): Promise<{ synced: boolean }> {
    const now = new Date().toISOString();
    const dbStatus =
      target.status === 'accepted' ? 'approved' : target.status === 'completed' ? 'attended' : target.status;
    const patch = {
      status: dbStatus,
    };

    let synced = false;
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;

    if (isOnline && client && isValidPhase2Uuid(target.id)) {
      try {
        const { error } = await client.from('volunteer_applications').update(patch).eq('id', target.id);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && isOnline && isValidPhase2Uuid(target.id)) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/volunteer_applications/${encodeURIComponent(target.id)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(patch),
        });
        if (res.ok) synced = true;
      } catch {}
    }

    let linkedProfileId: string | null = null;
    if (target.status === 'accepted' || target.status === 'completed' || (loggedHours !== undefined && loggedHours > 0)) {
      const addHours = loggedHours !== undefined && loggedHours > 0 ? loggedHours : 0;
      const profileRes = await this.upsertVolunteerProfileAsync({
        name: target.volunteer_name,
        phone: target.volunteer_phone || 'غير محدد',
        email: target.volunteer_email || null,
        skills: target.skills,
        city: target.applicant_city || null,
        status: 'active',
        addHours,
        addPoints: addHours * 10,
      }).catch(() => null);
      linkedProfileId = profileRes?.profile?.id || null;
    }

    const shouldLogHours = loggedHours !== undefined && loggedHours > 0;
    const shouldIssueCert = target.status === 'completed' || target.certificate_issued;

    let hourRow: any = null;
    let pointRow: any = null;
    let certRow: any = null;

    // توثيق الساعات والنقاط وفق الأعمدة الفعلية (CHECK hours_logged > 0)
    if (shouldLogHours) {
      const storedAuth = getStoredAuthContext();
      let verifierUuid: string | null = isValidPhase2Uuid(storedAuth.userId)
        ? storedAuth.userId
        : null;

      if (!verifierUuid && isOnline && client) {
        try {
          const { data: authData } = await client.auth.getUser();
          const candidateId = authData?.user?.id;
          if (isValidPhase2Uuid(candidateId)) {
            verifierUuid = candidateId!;
          }
        } catch {}
      }

      hourRow = {
        id: generatePhase2Uuid(),
        volunteer_id: linkedProfileId,
        opportunity_id: isValidPhase2Uuid(target.opportunity_id) ? target.opportunity_id : null,
        hours_logged: loggedHours,
        verified_by: verifierUuid,
        verified_at: now,
        created_at: now,
      };
      const localHours = getP2Local<any[]>('volunteer_hours', []);
      localHours.unshift({
        ...hourRow,
        verified_by_name: storedAuth.fullName || storedAuth.userLabel || 'إدارة التطوع',
        volunteer_name: target.volunteer_name,
        opportunity_title: target.opportunity_title,
      });
      setP2Local('volunteer_hours', localHours);

      pointRow = {
        id: generatePhase2Uuid(),
        volunteer_id: linkedProfileId,
        points: loggedHours * 10,
        reason: `اعتماد ${loggedHours} ساعة تطوعية (${target.volunteer_name} - ${target.opportunity_title})`,
        created_at: now,
      };
      const localPoints = getP2Local<any[]>('volunteer_points', []);
      localPoints.unshift({ ...pointRow, volunteer_name: target.volunteer_name });
      setP2Local('volunteer_points', localPoints);
    }

    // إصدار شهادة شكر وتقدير برمز تحقق فريد عند اعتماد الإنجاز (حتى لو كانت الساعات 0) مع منع التكرار
    if (shouldIssueCert) {
      const localCerts = getP2Local<any[]>('volunteer_certificates', []);
      const existingCert = localCerts.find(
        (c) =>
          (c?.opportunity_id && target.opportunity_id && c.opportunity_id === target.opportunity_id &&
            String(c?.volunteer_name || '').trim() === String(target.volunteer_name || '').trim()) ||
          (String(c?.volunteer_name || '').trim() === String(target.volunteer_name || '').trim() &&
            String(c?.opportunity_title || '').trim() === String(target.opportunity_title || '').trim())
      );

      if (!existingCert) {
        const certHours = Math.max(0, Number(loggedHours ?? target.logged_hours ?? 0) || 0);
        certRow = {
          id: generatePhase2Uuid(),
          certificate_code: generateCertificateVerificationCode(`${target.id}-${target.opportunity_id || ''}`),
          volunteer_id: linkedProfileId,
          opportunity_id: isValidPhase2Uuid(target.opportunity_id) ? target.opportunity_id : null,
          volunteer_name: target.volunteer_name,
          opportunity_title: target.opportunity_title,
          total_hours: certHours,
          issue_date: now.slice(0, 10),
          certificate_url: null,
        };
        localCerts.unshift(certRow);
        setP2Local('volunteer_certificates', localCerts);
      }
    }

    if (hourRow || pointRow || certRow) {
      if (isOnline) {
        const persistSecondary = async (table: string, row: Record<string, any>) => {
          let ok = false;
          if (client) {
            try {
              const { error } = await client.from(table).insert(row);
              if (!error) ok = true;
            } catch {}
          }
          if (!ok) {
            try {
              const headers = await this.getApiAuthHeaders();
              const res = await fetch(`/api/content/${table}`, {
                method: 'POST',
                headers,
                body: JSON.stringify(row),
              });
              if (res.ok) ok = true;
            } catch {}
          }
          if (!ok) {
            offlineSync.queueOfflineAction(table, 'insert', row);
          }
        };
        await Promise.allSettled([
          ...(hourRow ? [persistSecondary('volunteer_hours', hourRow)] : []),
          ...(pointRow ? [persistSecondary('volunteer_points', pointRow)] : []),
          ...(certRow ? [persistSecondary('volunteer_certificates', certRow)] : []),
        ]);
      } else {
        if (hourRow) offlineSync.queueOfflineAction('volunteer_hours', 'insert', hourRow);
        if (pointRow) offlineSync.queueOfflineAction('volunteer_points', 'insert', pointRow);
        if (certRow) offlineSync.queueOfflineAction('volunteer_certificates', 'insert', certRow);
      }
    }

    if (!synced) {
      offlineSync.queueOfflineAction('volunteer_applications', 'update', { id: target.id, ...patch });
    }
    return { synced };
  }

  public updateApplicationStatus(id: string, status: VolunteerApplication['status'], loggedHours?: number): boolean {
    const list = this.getVolunteerApplications();
    const target = list.find((a) => a.id === id);
    if (!target) return false;
    target.status = status;
    if (loggedHours !== undefined) {
      target.logged_hours = Math.max(0, Number(loggedHours) || 0);
      target.earned_points = Math.round(target.logged_hours * 10);
    }
    if (status === 'completed') {
      target.certificate_issued = true;
    }
    setP2Local('volunteer_applications', list);
    this.recalculateOpportunitySeatsLocal(target.opportunity_id, list);
    void this.persistApplicationStatusToCloud(target, loggedHours);
    return true;
  }

  private recalculateOpportunitySeatsLocal(opportunityId: string, apps: VolunteerApplication[]): void {
    const opps = this.getVolunteerOpportunities();
    const opp = opps.find((o) => o.id === opportunityId);
    if (!opp) return;
    const approvedCount = apps.filter(
      (a) => a.opportunity_id === opportunityId && (a.status === 'accepted' || a.status === 'completed')
    ).length;
    opp.registered_volunteers = approvedCount;
    setP2Local('volunteer_opportunities', opps);
  }

  public async updateApplicationStatusAsync(
    id: string,
    status: VolunteerApplication['status'],
    loggedHours?: number
  ): Promise<{ success: boolean; syncedToCloud: boolean }> {
    const list = this.getVolunteerApplications();
    const target = list.find((a) => a.id === id);
    if (!target) return { success: false, syncedToCloud: false };
    target.status = status;
    if (loggedHours !== undefined) {
      target.logged_hours = Math.max(0, Number(loggedHours) || 0);
      target.earned_points = Math.round(target.logged_hours * 10);
    }
    if (status === 'completed') {
      target.certificate_issued = true;
    }
    setP2Local('volunteer_applications', list);
    this.recalculateOpportunitySeatsLocal(target.opportunity_id, list);
    const { synced } = await this.persistApplicationStatusToCloud(target, loggedHours);
    return { success: true, syncedToCloud: synced };
  }

  // ==============================================================================
  // 6. الأسر المنتجة وسوق الاجتماعية (Productive Families)
  // ==============================================================================
  private pruneOrphanedMarketConfig(cfg: ProductiveMarketConfig): ProductiveMarketConfig {
    const rawFamilyMeta = cfg.family_meta && typeof cfg.family_meta === 'object' ? cfg.family_meta : {};
    const rawProductMeta = cfg.product_meta && typeof cfg.product_meta === 'object' ? cfg.product_meta : {};

    let validFamilyIds: Set<string> | null = null;
    let validProductIds: Set<string> | null = null;
    if (typeof window !== 'undefined' && window.localStorage) {
      const fRaw = window.localStorage.getItem('al_ijtimaiah_p2_productive_families');
      if (fRaw !== null) {
        try {
          const parsedF = JSON.parse(fRaw);
          if (Array.isArray(parsedF)) {
            validFamilyIds = new Set(parsedF.map((f: any) => String(f?.id || '')).filter(Boolean));
          }
        } catch {}
      }
      const pRaw = window.localStorage.getItem('al_ijtimaiah_p2_products');
      if (pRaw !== null) {
        try {
          const parsedP = JSON.parse(pRaw);
          if (Array.isArray(parsedP)) {
            validProductIds = new Set(parsedP.map((p: any) => String(p?.id || '')).filter(Boolean));
          }
        } catch {}
      }
    }

    const prunedFamilyMeta: NonNullable<ProductiveMarketConfig['family_meta']> = {};
    Object.entries(rawFamilyMeta).forEach(([fid, meta]) => {
      if (validFamilyIds && !validFamilyIds.has(fid)) return;
      if (!meta || typeof meta !== 'object') return;
      const cleanMeta = { ...meta };
      if (typeof cleanMeta.avatar_url === 'string' && cleanMeta.avatar_url.startsWith('data:') && cleanMeta.avatar_url.length > 2048) {
        delete cleanMeta.avatar_url;
      }
      if (Object.keys(cleanMeta).length > 0) {
        prunedFamilyMeta[fid] = cleanMeta;
      }
    });

    const prunedProductMeta: NonNullable<ProductiveMarketConfig['product_meta']> = {};
    Object.entries(rawProductMeta).forEach(([pid, meta]) => {
      if (validProductIds && !validProductIds.has(pid)) return;
      if (!meta || typeof meta !== 'object') return;
      const nextMeta = meta.category
        ? { ...meta, category: normalizeProductCategoryName(meta.category) }
        : { ...meta };
      if (Object.keys(nextMeta).length > 0) {
        prunedProductMeta[pid] = nextMeta;
      }
    });

    return {
      ...cfg,
      family_meta: prunedFamilyMeta,
      product_meta: prunedProductMeta,
    };
  }

  public getProductiveMarketConfig(): ProductiveMarketConfig {
    const stored = getP2Local<Partial<ProductiveMarketConfig>>('productive_market_config', {});
    const specialties = deduplicateNamedOptions(
      Array.isArray(stored.specialties) && stored.specialties.length > 0
        ? stored.specialties
        : DEFAULT_PRODUCTIVE_MARKET_CONFIG.specialties
    );
    const productCategories = deduplicateNamedOptions(
      Array.isArray(stored.product_categories) && stored.product_categories.length > 0
        ? stored.product_categories
        : DEFAULT_PRODUCTIVE_MARKET_CONFIG.product_categories
    );
    const normalizedProductMeta = { ...(stored.product_meta || {}) };
    Object.keys(normalizedProductMeta).forEach((pid) => {
      if (normalizedProductMeta[pid]?.category) {
        normalizedProductMeta[pid] = {
          ...normalizedProductMeta[pid],
          category: normalizeProductCategoryName(normalizedProductMeta[pid].category),
        };
      }
    });

    return this.pruneOrphanedMarketConfig({
      specialties,
      governorates: Array.isArray(stored.governorates) && stored.governorates.length > 0
        ? stored.governorates
        : DEFAULT_PRODUCTIVE_MARKET_CONFIG.governorates,
      product_categories: productCategories,
      family_meta: stored.family_meta || {},
      product_meta: normalizedProductMeta,
      updated_at: stored.updated_at,
    });
  }

  public getProductCategories(): Array<{ id: string; name: string; slug: string; created_at?: string }> {
    const stored = getP2Local<any[]>('product_categories', []);
    if (Array.isArray(stored) && stored.length > 0) return stored;
    const cfg = this.getProductiveMarketConfig();
    return cfg.product_categories.map((cat) => ({
      id: deterministicPhase2Uuid(`product_category:${cat.id || cat.name}`),
      name: cat.name,
      slug: String(cat.id || cat.name)
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF]+/gi, '-')
        .replace(/^-|-$/g, '') || deterministicPhase2Uuid(cat.name).slice(0, 8),
      created_at: new Date().toISOString(),
    }));
  }

  private resolveProductCategoryId(categoryName: string): string | null {
    const normalized = normalizeProductCategoryName(categoryName);
    const syncedCats = getP2Local<any[]>('product_categories', []);
    const matchedSynced = syncedCats.find(
      (c) => normalizeProductCategoryName(c?.name) === normalized && isValidPhase2Uuid(c?.id)
    );
    return matchedSynced?.id || null;
  }

  public async syncProductCategoriesToCloud(
    categories: Array<{ id: string; name: string }>
  ): Promise<void> {
    const now = new Date().toISOString();
    const rows = (categories || [])
      .map((cat) => {
        const cleanName = normalizeProductCategoryName(cat.name);
        if (!cleanName) return null;
        const uuid = isValidPhase2Uuid(cat.id)
          ? cat.id
          : deterministicPhase2Uuid(`product_category:${cleanName}`);
        const slug = String(cat.id || cleanName)
          .toLowerCase()
          .replace(/[^a-z0-9-]+/gi, '-')
          .replace(/^-|-$/g, '') || `cat-${uuid.slice(0, 8)}`;
        return {
          id: uuid,
          name: cleanName.slice(0, 120),
          slug: slug.slice(0, 120),
          created_at: now,
        };
      })
      .filter(Boolean) as Array<{ id: string; name: string; slug: string; created_at: string }>;

    setP2Local('product_categories', rows);
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (!isOnline) {
      for (const r of rows) {
        offlineSync.queueOfflineAction('product_categories', 'insert', r);
      }
      return;
    }
    let synced = false;
    if (client) {
      try {
        await this.ensureFreshSupabaseSession();
        const { error } = await client.from('product_categories').upsert(rows, { onConflict: 'slug' });
        if (!error) synced = true;
      } catch {}
    }
    if (!synced) {
      try {
        const headers = await this.getApiAuthHeaders();
        await Promise.allSettled(
          rows.map((r) =>
            fetch('/api/content/product_categories', {
              method: 'POST',
              headers,
              body: JSON.stringify(r),
            })
          )
        );
      } catch {}
    }
  }

  public saveProductiveMarketConfig(nextConfig: Partial<ProductiveMarketConfig>): ProductiveMarketConfig {
    const current = this.getProductiveMarketConfig();
    const updated: ProductiveMarketConfig = this.pruneOrphanedMarketConfig({
      ...current,
      ...nextConfig,
      specialties: deduplicateNamedOptions(nextConfig.specialties || current.specialties),
      product_categories: deduplicateNamedOptions(nextConfig.product_categories || current.product_categories),
      updated_at: new Date().toISOString(),
    });
    setP2Local('productive_market_config', updated);

    if (nextConfig.product_categories) {
      void this.syncProductCategoriesToCloud(updated.product_categories);
    }

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          await this.ensureFreshSupabaseSession();
          const settingPayload = {
            key: 'productive_market_config',
            value: updated,
            category: 'marketplace',
            description: 'إعدادات سوق الاجتماعية (المجالات، المحافظات اليمنية، تصنيفات المنتجات)',
            updated_at: updated.updated_at,
          };
          const { error } = await client.from('site_settings').upsert(settingPayload, { onConflict: 'key' });
          if (error) {
            const { error: updErr } = await client
              .from('site_settings')
              .update({ value: updated, updated_at: updated.updated_at })
              .eq('key', 'productive_market_config');
            if (updErr) {
              const headers = await this.getApiAuthHeaders();
              await fetch('/api/content/site_settings', {
                method: 'POST',
                headers,
                credentials: 'include',
                body: JSON.stringify(settingPayload),
              });
            }
          }
        } catch {}
      })();
    }

    return updated;
  }

  public getProductiveFamilies(): ProductiveFamily[] {
    return getP2Local<ProductiveFamily[]>('productive_families', []).map((f) => ({
      ...f,
      specialty: normalizeProductCategoryName(f.specialty || 'حرف يدوية وخياطة'),
    }));
  }

  private async clearPendingQueueForTableId(table: string, id: string): Promise<void> {
    try {
      const existing = await localDb.sync_queue
        .filter((q) => q.table === table && (q.record_id === id || q.data?.id === id))
        .toArray();
      if (existing.length > 0) {
        await localDb.sync_queue.bulkDelete(existing.map((q) => q.id!));
      }
    } catch {}
  }

  private prepareAndStoreProductiveFamilyLocal(
    data: Partial<ProductiveFamily> & { representative_name: string }
  ): { saved: ProductiveFamily; isUpdate: boolean; full: Record<string, any>; core: Record<string, any> } {
    const list = this.getProductiveFamilies();
    const idx = list.findIndex((f) => f.id === data.id);
    const isUpdate = idx >= 0;
    let saved: ProductiveFamily;
    const now = new Date().toISOString();

    if (idx >= 0) {
      saved = {
        ...list[idx],
        ...data,
        specialty: normalizeProductCategoryName(data.specialty ?? list[idx].specialty),
        avatar_url: data.avatar_url !== undefined ? data.avatar_url : list[idx].avatar_url,
      };
      list[idx] = saved;
    } else {
      const validId = data.id && isValidPhase2Uuid(data.id) ? data.id : generatePhase2Uuid();
      const code = data.family_code ? data.family_code.trim().slice(0, 50) : generateNextFamilyCode(list);
      saved = {
        id: validId,
        family_code: code,
        representative_name: data.representative_name,
        specialty: normalizeProductCategoryName(data.specialty || 'حرف يدوية وخياطة'),
        phone: data.phone || '',
        location: data.location || 'أمانة العاصمة (صنعاء)',
        avatar_url: data.avatar_url || '',
        training_status: data.training_status || 'enrolled',
        is_active: data.is_active !== undefined ? data.is_active : true,
        products_count: data.products_count || 0,
        sales_total: data.sales_total || 0,
        created_at: now,
      };
      list.unshift(saved);
    }
    setP2Local('productive_families', list);

    // تحديث اسم الأسرة في المنتجات المرتبطة بها تلقائياً
    const currentProducts = this.getProducts();
    let productsUpdated = false;
    const syncedProducts = currentProducts.map((p) => {
      if (p.family_id === saved.id && p.family_name !== saved.representative_name) {
        productsUpdated = true;
        return { ...p, family_name: saved.representative_name };
      }
      return p;
    });
    if (productsUpdated) {
      setP2Local('products', syncedProducts);
    }

    // حفظ الصورة الشخصية وحالة التأهيل الكاملة في إعدادات السوق لضمان التزامن حتى قبل تحديث أعمدة الجدول
    const cfg = this.getProductiveMarketConfig();
    const nextFamilyMeta = { ...(cfg.family_meta || {}) };
    nextFamilyMeta[saved.id] = {
      avatar_url: saved.avatar_url || '',
      training_status: saved.training_status,
    };
    this.saveProductiveMarketConfig({ family_meta: nextFamilyMeta });

    const { full, core } = buildProductiveFamilyDbPayloads(saved);
    return { saved, isUpdate, full, core };
  }

  private async persistProductiveFamilyToCloud(
    saved: ProductiveFamily,
    isUpdate: boolean,
    full: Record<string, any>,
    core: Record<string, any>
  ): Promise<{ syncedToCloud: boolean; error?: string }> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let lastError: string | undefined;
    let activeFull = { ...full };
    let activeCore = { ...core };

    if (isOnline) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          let { data, error } = await client.from('productive_families').upsert(activeFull).select('id, family_code');

          // معالجة تعارض family_code الفريد في قاعدة البيانات بتوليد كود جديد فريد تلقائياً
          if (error && /productive_families_family_code_key|duplicate key/i.test(error.message || '')) {
            const uniqueCode = `FAM-${Date.now().toString().slice(-6)}`.slice(0, 50);
            saved.family_code = uniqueCode;
            const localList = this.getProductiveFamilies().map((f) =>
              f.id === saved.id ? { ...f, family_code: uniqueCode } : f
            );
            setP2Local('productive_families', localList);
            activeFull = { ...activeFull, family_code: uniqueCode };
            activeCore = { ...activeCore, family_code: uniqueCode };
            const retryUnique = await client.from('productive_families').upsert(activeFull).select('id, family_code');
            data = retryUnique.data;
            error = retryUnique.error;
          }

          if (error && /(avatar_url|training_status|PGRST204|column|check constraint)/i.test(error.message || '')) {
            const retryCore = await client.from('productive_families').upsert(activeCore).select('id, family_code');
            data = retryCore.data;
            error = retryCore.error;
          }

          if (!error && Array.isArray(data) && data.length > 0) {
            await this.clearPendingQueueForTableId('productive_families', saved.id);
            return { syncedToCloud: true };
          }
          if (error) lastError = error.message;
        } catch (err: any) {
          lastError = err?.message || 'تعذر الاتصال المباشر بقاعدة البيانات';
        }
      }

      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/productive_families', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify(activeFull),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json?.success) {
          if (json.data?.family_code && json.data.family_code !== saved.family_code) {
            saved.family_code = json.data.family_code;
            const localList = this.getProductiveFamilies().map((f) =>
              f.id === saved.id ? { ...f, family_code: json.data.family_code } : f
            );
            setP2Local('productive_families', localList);
          }
          await this.clearPendingQueueForTableId('productive_families', saved.id);
          return { syncedToCloud: true };
        }
        lastError = json?.error || lastError || `HTTP ${res.status}`;
      } catch (err: any) {
        lastError = err?.message || lastError || 'تعذر المزامنة مع الخادم';
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    offlineSync.queueOfflineAction('productive_families', isUpdate ? 'update' : 'insert', activeFull);
    return { syncedToCloud: false, error: lastError };
  }

  public saveProductiveFamily(data: Partial<ProductiveFamily> & { representative_name: string }): ProductiveFamily {
    const { saved, isUpdate, full, core } = this.prepareAndStoreProductiveFamilyLocal(data);
    void this.persistProductiveFamilyToCloud(saved, isUpdate, full, core);
    return saved;
  }

  public async saveProductiveFamilyAsync(
    data: Partial<ProductiveFamily> & { representative_name: string }
  ): Promise<{ family: ProductiveFamily; syncedToCloud: boolean; error?: string }> {
    const { saved, isUpdate, full, core } = this.prepareAndStoreProductiveFamilyLocal(data);
    const cloudResult = await this.persistProductiveFamilyToCloud(saved, isUpdate, full, core);
    return { family: saved, ...cloudResult };
  }

  public getProducts(): Product[] {
    const list = getP2Local<Product[]>('products', []);
    return assignSequentialShareIds(list).map((p) => ({
      ...p,
      category: normalizeProductCategoryName(p.category),
      show_social_share: p.show_social_share !== false,
    }));
  }

  private prepareAndStoreProductLocal(
    prod: Partial<Product> & { name: string; price: number; family_id: string }
  ): { saved: Product; isUpdate: boolean; full: Record<string, any>; core: Record<string, any> } {
    const list = this.getProducts();
    const idx = list.findIndex((p) => p.id === prod.id);
    const isUpdate = idx >= 0;
    let saved: Product;
    const now = new Date().toISOString();
    const nextShareId = list.reduce((max, p) => Math.max(max, Number(p.share_id) || 0), 0) + 1;

    if (idx >= 0) {
      saved = {
        ...list[idx],
        ...prod,
        category: normalizeProductCategoryName(prod.category ?? list[idx].category),
        share_id: prod.share_id || list[idx].share_id || nextShareId,
        currency: prod.currency || list[idx].currency || 'SAR',
        show_price: prod.show_price !== undefined ? prod.show_price : (list[idx].show_price !== undefined ? list[idx].show_price : true),
        show_stock: prod.show_stock !== undefined ? prod.show_stock : (list[idx].show_stock !== undefined ? list[idx].show_stock : true),
        show_social_share: prod.show_social_share !== undefined ? prod.show_social_share : (list[idx].show_social_share !== undefined ? list[idx].show_social_share : true),
        likes_count: prod.likes_count !== undefined ? prod.likes_count : (list[idx].likes_count ?? 0),
        rating_average: prod.rating_average !== undefined ? prod.rating_average : (list[idx].rating_average ?? 0),
        rating_count: prod.rating_count !== undefined ? prod.rating_count : (list[idx].rating_count ?? 0),
        image_url: prod.image_url !== undefined ? prod.image_url : list[idx].image_url,
      };
      list[idx] = saved;
    } else {
      const validId = prod.id && isValidPhase2Uuid(prod.id) ? prod.id : generatePhase2Uuid();
      saved = {
        id: validId,
        share_id: prod.share_id || nextShareId,
        family_id: prod.family_id,
        family_name: prod.family_name || 'أسرة منتجة',
        name: prod.name,
        description: prod.description || '',
        category: normalizeProductCategoryName(prod.category || 'أغذية وحلويات'),
        price: Number(prod.price) || 0,
        currency: prod.currency || 'SAR',
        show_price: prod.show_price !== undefined ? prod.show_price : true,
        show_stock: prod.show_stock !== undefined ? prod.show_stock : true,
        show_social_share: prod.show_social_share !== undefined ? prod.show_social_share : true,
        likes_count: Number(prod.likes_count ?? 0),
        rating_average: Number(prod.rating_average ?? 0),
        rating_count: Number(prod.rating_count ?? 0),
        image_url: prod.image_url || '',
        stock: Number(prod.stock ?? 0),
        is_available: prod.is_available !== false,
        created_at: now,
      };
      list.unshift(saved);
    }
    setP2Local('products', assignSequentialShareIds(list));

    // حفظ البيانات الإضافية للمنتج في إعدادات السوق لضمان التزامن حتى قبل تحديث أعمدة الجدول
    const cfg = this.getProductiveMarketConfig();
    const nextProductMeta = { ...(cfg.product_meta || {}) };
    nextProductMeta[saved.id] = {
      category: saved.category,
      currency: saved.currency || 'SAR',
      show_price: saved.show_price !== false,
      show_stock: saved.show_stock !== false,
      show_social_share: saved.show_social_share !== false,
    };
    this.saveProductiveMarketConfig({ product_meta: nextProductMeta });

    const resolvedCatId = this.resolveProductCategoryId(saved.category);
    const { full, core } = buildProductDbPayloads(saved, resolvedCatId);
    return { saved, isUpdate, full, core };
  }

  private async persistProductToCloud(
    saved: Product,
    isUpdate: boolean,
    full: Record<string, any>,
    core: Record<string, any>
  ): Promise<{ syncedToCloud: boolean; error?: string }> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let lastError: string | undefined;

    if (isOnline) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();

          // التأكد أولاً من أن الأسرة المرتبطة موجودة في السحابة لتجنب خطأ المفتاح الأجنبي products_family_id_fkey
          const fam = this.getProductiveFamilies().find((f) => f.id === saved.family_id);
          if (fam) {
            const famPayloads = buildProductiveFamilyDbPayloads(fam);
            const { data: existingFam } = await client
              .from('productive_families')
              .select('id')
              .eq('id', fam.id)
              .maybeSingle();
            if (!existingFam) {
              await this.persistProductiveFamilyToCloud(fam, false, famPayloads.full, famPayloads.core);
            }
          }

          let { data, error } = await client.from('products').upsert(full).select('id');
          if (
            error &&
            /(share_id|show_social_share|currency|show_price|show_stock|category_id|category|products_category_id_fkey|PGRST204|column)/i.test(
              error.message || ''
            )
          ) {
            const retry = await client.from('products').upsert(core).select('id');
            data = retry.data;
            error = retry.error;
          }
          if (!error && Array.isArray(data) && data.length > 0) {
            await this.clearPendingQueueForTableId('products', saved.id);
            return { syncedToCloud: true };
          }
          if (error) lastError = error.message;
        } catch (err: any) {
          lastError = err?.message || 'تعذر الاتصال المباشر بقاعدة البيانات';
        }
      }

      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/products', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify(full),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json?.success) {
          await this.clearPendingQueueForTableId('products', saved.id);
          return { syncedToCloud: true };
        }
        lastError = json?.error || lastError || `HTTP ${res.status}`;
      } catch (err: any) {
        lastError = err?.message || lastError || 'تعذر المزامنة مع الخادم';
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    offlineSync.queueOfflineAction('products', isUpdate ? 'update' : 'insert', full);
    return { syncedToCloud: false, error: lastError };
  }

  public saveProduct(prod: Partial<Product> & { name: string; price: number; family_id: string }): Product {
    const { saved, isUpdate, full, core } = this.prepareAndStoreProductLocal(prod);
    void this.persistProductToCloud(saved, isUpdate, full, core);
    return saved;
  }

  public async saveProductAsync(
    prod: Partial<Product> & { name: string; price: number; family_id: string }
  ): Promise<{ product: Product; syncedToCloud: boolean; error?: string }> {
    const { saved, isUpdate, full, core } = this.prepareAndStoreProductLocal(prod);
    const cloudResult = await this.persistProductToCloud(saved, isUpdate, full, core);
    return { product: saved, ...cloudResult };
  }

  public getProductOrders(): ProductOrder[] {
    return getP2Local<ProductOrder[]>('orders', []);
  }

  private async persistProductOrderToCloud(newOrder: ProductOrder): Promise<boolean> {
    const payload = {
      id: newOrder.id,
      order_number: newOrder.order_number,
      user_id: newOrder.user_id || null,
      customer_name: newOrder.customer_name,
      customer_phone: newOrder.customer_phone,
      delivery_address: newOrder.customer_address,
      total_amount: newOrder.total_amount,
      currency: newOrder.currency || 'SAR',
      items: newOrder.items,
      status: 'new',
    };
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;

    if (isOnline && client) {
      try {
        const { error } = await client.from('orders').upsert(payload);
        if (!error) {
          synced = true;
        } else {
          const fallbackPayload = { ...payload };
          delete (fallbackPayload as any).user_id;
          const retry = await client.from('orders').upsert(fallbackPayload);
          if (!retry.error) synced = true;
        }
      } catch {}
    }

    if (!synced && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/orders', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        if (res.ok) synced = true;
      } catch {}
    }

    if (!synced) {
      offlineSync.queueOfflineAction('orders', 'insert', payload);
    }

    return synced;
  }

  private prepareProductOrderLocal(order: {
    user_id?: string;
    customer_name: string;
    customer_phone: string;
    customer_address: string;
    items: ProductOrder['items'];
    currency?: ProductCurrency;
  }): ProductOrder {
    const list = this.getProductOrders();
    const num = `ORD-${Date.now().toString().slice(-6)}`;
    const total = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const resolvedCurrency: ProductCurrency = order.currency || order.items[0]?.currency || 'SAR';

    const newOrder: ProductOrder = {
      id: generatePhase2Uuid(),
      order_number: num,
      user_id: order.user_id || undefined,
      customer_name: order.customer_name,
      customer_phone: order.customer_phone,
      customer_address: order.customer_address,
      items: order.items,
      total_amount: total,
      currency: resolvedCurrency,
      status: 'pending',
      created_at: new Date().toISOString(),
    };

    list.unshift(newOrder);
    setP2Local('orders', list);
    const currLabel = getCurrencyShortLabel(resolvedCurrency);
    this.addNotification('طلب منتجات جديد', `طلب جديد رقم ${num} بمبلغ ${total.toLocaleString('ar-SA')} ${currLabel}`, 'request', '/admin/marketplace');
    return newOrder;
  }

  public createProductOrder(order: {
    user_id?: string;
    customer_name: string;
    customer_phone: string;
    customer_address: string;
    items: ProductOrder['items'];
    currency?: ProductCurrency;
  }): ProductOrder {
    const newOrder = this.prepareProductOrderLocal(order);
    void this.persistProductOrderToCloud(newOrder);
    return newOrder;
  }

  public async createProductOrderAsync(order: {
    user_id?: string;
    customer_name: string;
    customer_phone: string;
    customer_address: string;
    items: ProductOrder['items'];
    currency?: ProductCurrency;
  }): Promise<{ order: ProductOrder; syncedToCloud: boolean }> {
    const newOrder = this.prepareProductOrderLocal(order);
    const syncedToCloud = await this.persistProductOrderToCloud(newOrder);
    return { order: newOrder, syncedToCloud };
  }

  // ==============================================================================
  // 6B. تفاعل سوق الاجتماعية (الإعجابات، المفضلة، التقييم الذهبي، صور الشراء)
  // ==============================================================================
  public getProductLikes(productId?: string): ProductLike[] {
    const all = getP2Local<ProductLike[]>('product_likes', []);
    return productId ? all.filter((l) => l.product_id === productId) : all;
  }

  public isProductLikedByUser(productId: string, userId?: string): boolean {
    if (!userId) return false;
    return this.getProductLikes(productId).some((l) => l.user_id === userId);
  }

  public getProductLikesCount(productId: string): number {
    const prod = this.getProducts().find((p) => p.id === productId);
    const likesForProduct = this.getProductLikes(productId);
    if (this.hasSyncedLikesFromRemote) {
      return likesForProduct.length;
    }
    return Math.max(Number(prod?.likes_count ?? 0), likesForProduct.length);
  }

  public toggleProductLike(
    productId: string,
    userId?: string
  ): { liked: boolean; count: number; error?: string } {
    const { liked, count, error } = this.applyOptimisticProductLike(productId, userId);
    if (!error && userId) {
      void this.persistProductLikeToCloud(productId, userId, liked);
    }
    return { liked, count, error };
  }

  public async toggleProductLikeAsync(
    productId: string,
    userId?: string
  ): Promise<{ liked: boolean; count: number; synced: boolean; error?: string }> {
    const previousLikesSnapshot = this.getProductLikes();
    const previousProductsSnapshot = this.getProducts();
    const { liked, count, record, error: localErr } = this.applyOptimisticProductLike(productId, userId);

    if (localErr || !userId) {
      return { liked, count, synced: false, error: localErr || 'AUTH_REQUIRED' };
    }

    const syncRes = await this.persistProductLikeToCloud(productId, userId, liked, record, count);
    if (!syncRes.synced) {
      // استعادة الحالة السابقة إذا فشل الحفظ في السحابة لتجنب تضليل المستخدم
      setP2Local('product_likes', previousLikesSnapshot);
      setP2Local('products', previousProductsSnapshot);
      const rolledBackLiked = previousLikesSnapshot.some(
        (l) => l.product_id === productId && l.user_id === userId
      );
      return {
        liked: rolledBackLiked,
        count: this.getProductLikesCount(productId),
        synced: false,
        error: syncRes.error || 'تعذر مزامنة الإعجاب مع قاعدة البيانات، يرجى المحاولة مرة أخرى.',
      };
    }

    if (typeof syncRes.count === 'number') {
      const prods = this.getProducts();
      setP2Local(
        'products',
        prods.map((p) => (p.id === productId ? { ...p, likes_count: syncRes.count! } : p))
      );
    }

    return {
      liked,
      count: typeof syncRes.count === 'number' ? syncRes.count : this.getProductLikesCount(productId),
      synced: true,
    };
  }

  private applyOptimisticProductLike(
    productId: string,
    userId?: string
  ): { liked: boolean; count: number; record?: ProductLike; error?: string } {
    if (!userId) {
      return { liked: false, count: this.getProductLikesCount(productId), error: 'AUTH_REQUIRED' };
    }

    const allLikes = [...this.getProductLikes()];
    const existingIdx = allLikes.findIndex((l) => l.product_id === productId && l.user_id === userId);
    const currentCount = this.getProductLikesCount(productId);
    let liked = false;
    let nextCount = currentCount;
    let createdRecord: ProductLike | undefined;

    if (existingIdx >= 0) {
      allLikes.splice(existingIdx, 1);
      liked = false;
      nextCount = Math.max(0, currentCount - 1);
    } else {
      createdRecord = {
        id: generatePhase2Uuid(),
        product_id: productId,
        user_id: userId,
        created_at: new Date().toISOString(),
      };
      allLikes.unshift(createdRecord);
      liked = true;
      nextCount = currentCount + 1;
    }

    setP2Local('product_likes', allLikes);

    const prods = this.getProducts();
    setP2Local(
      'products',
      prods.map((p) => (p.id === productId ? { ...p, likes_count: nextCount } : p))
    );

    return { liked, count: nextCount, record: createdRecord };
  }

  private async persistProductLikeToCloud(
    productId: string,
    userId: string,
    liked: boolean,
    record?: ProductLike,
    optimisticCount?: number
  ): Promise<{ synced: boolean; count?: number; error?: string }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { synced: false, error: 'لا يوجد اتصال بالإنترنت لحفظ الإعجاب في قاعدة البيانات.' };
    }

    let lastError = '';
    const client = getSupabaseClient();
    const targetCount =
      typeof optimisticCount === 'number' ? optimisticCount : this.getProductLikesCount(productId);

    if (client) {
      try {
        await this.ensureFreshSupabaseSession();
        if (liked) {
          const rec = record || {
            id: generatePhase2Uuid(),
            product_id: productId,
            user_id: userId,
            created_at: new Date().toISOString(),
          };
          const { error: upsertErr } = await client.from('product_likes').upsert(
            {
              id: rec.id,
              product_id: productId,
              user_id: userId,
              created_at: rec.created_at,
            },
            { onConflict: 'product_id,user_id' }
          );
          if (!upsertErr) {
            await client.from('products').update({ likes_count: targetCount }).eq('id', productId);
            return { synced: true, count: targetCount };
          }
          lastError = upsertErr.message || '';
        } else {
          const { error: delErr } = await client
            .from('product_likes')
            .delete()
            .eq('product_id', productId)
            .eq('user_id', userId);
          if (!delErr) {
            await client.from('products').update({ likes_count: targetCount }).eq('id', productId);
            return { synced: true, count: targetCount };
          }
          lastError = delErr.message || '';
        }
      } catch (err: any) {
        lastError = err?.message || '';
      }
    }

    // مسار الخادم الاحتياطي الموثق (/api/marketplace/like) لضمان الحفظ 100% حتى مع اختلاف جلسات RLS
    try {
      const headers = await this.getApiAuthHeaders();
      const resp = await fetch('/api/marketplace/like', {
        method: 'POST',
        headers,
        body: JSON.stringify({ product_id: productId, liked }),
      });
      const json = await resp.json().catch(() => null);
      if (resp.ok && json?.success) {
        return {
          synced: true,
          count: typeof json.count === 'number' ? json.count : targetCount,
        };
      }
      if (json?.error) {
        lastError = json.error;
      }
    } catch (err: any) {
      lastError = err?.message || lastError;
    }

    return {
      synced: false,
      error: lastError || 'تعذر حفظ الإعجاب في قاعدة البيانات السحابية.',
    };
  }

  public getWishlistItems(userId?: string): ProductWishlistItem[] {
    const all = getP2Local<ProductWishlistItem[]>('product_wishlists', []);
    if (userId) {
      return all.filter((w) => w.user_id === userId || !w.user_id || w.user_id === 'local_visitor');
    }
    return all.filter((w) => !w.user_id || w.user_id === 'local_visitor');
  }

  public getWishlistProductIds(userId?: string): string[] {
    const items = this.getWishlistItems(userId);
    return Array.from(new Set(items.map((w) => w.product_id)));
  }

  public isProductWishlisted(productId: string, userId?: string): boolean {
    return this.getWishlistProductIds(userId).includes(productId);
  }

  public toggleProductWishlist(
    productId: string,
    userId?: string
  ): { wishlisted: boolean; count: number } {
    const { wishlisted, count, record } = this.applyOptimisticWishlistToggle(productId, userId);
    if (userId) {
      void this.persistWishlistToCloud(productId, userId, wishlisted, record);
    }
    return { wishlisted, count };
  }

  public async toggleProductWishlistAsync(
    productId: string,
    userId?: string
  ): Promise<{ wishlisted: boolean; count: number; synced: boolean; error?: string }> {
    const previousSnapshot = getP2Local<ProductWishlistItem[]>('product_wishlists', []);
    const { wishlisted, count, record } = this.applyOptimisticWishlistToggle(productId, userId);

    if (!userId) {
      return { wishlisted, count, synced: true };
    }

    const syncRes = await this.persistWishlistToCloud(productId, userId, wishlisted, record);
    if (!syncRes.synced) {
      setP2Local('product_wishlists', previousSnapshot);
      const rolledBackWishlisted = this.isProductWishlisted(productId, userId);
      return {
        wishlisted: rolledBackWishlisted,
        count: this.getWishlistProductIds(userId).length,
        synced: false,
        error: syncRes.error || 'تعذر مزامنة المفضلة مع قاعدة البيانات السحابية.',
      };
    }

    return {
      wishlisted,
      count: this.getWishlistProductIds(userId).length,
      synced: true,
    };
  }

  private applyOptimisticWishlistToggle(
    productId: string,
    userId?: string
  ): { wishlisted: boolean; count: number; record?: ProductWishlistItem } {
    const ownerKey = userId || 'local_visitor';
    const all = [...getP2Local<ProductWishlistItem[]>('product_wishlists', [])];

    const isMatching = (w: ProductWishlistItem) =>
      w.product_id === productId &&
      (w.user_id === ownerKey ||
        (!userId && !w.user_id) ||
        (userId && (!w.user_id || w.user_id === 'local_visitor')));

    const alreadyWishlisted = all.some(isMatching);
    let wishlisted = false;
    let createdRecord: ProductWishlistItem | undefined;

    if (alreadyWishlisted) {
      const cleaned = all.filter((w) => !isMatching(w));
      setP2Local('product_wishlists', cleaned);
      wishlisted = false;
    } else {
      createdRecord = {
        id: generatePhase2Uuid(),
        product_id: productId,
        user_id: ownerKey,
        created_at: new Date().toISOString(),
      };
      all.unshift(createdRecord);
      setP2Local('product_wishlists', all);
      wishlisted = true;
    }

    return {
      wishlisted,
      count: this.getWishlistProductIds(userId).length,
      record: createdRecord,
    };
  }

  private async persistWishlistToCloud(
    productId: string,
    userId: string,
    wishlisted: boolean,
    record?: ProductWishlistItem
  ): Promise<{ synced: boolean; error?: string }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { synced: false, error: 'لا يوجد اتصال بالإنترنت لحفظ المفضلة في السحابة.' };
    }

    let lastError = '';
    const client = getSupabaseClient();
    if (client) {
      try {
        await this.ensureFreshSupabaseSession();
        if (wishlisted) {
          const rec = record || {
            id: generatePhase2Uuid(),
            product_id: productId,
            user_id: userId,
            created_at: new Date().toISOString(),
          };
          const { error: upsertErr } = await client.from('product_wishlists').upsert(
            {
              id: rec.id,
              product_id: productId,
              user_id: userId,
              created_at: rec.created_at,
            },
            { onConflict: 'product_id,user_id' }
          );
          if (!upsertErr) {
            return { synced: true };
          }
          lastError = upsertErr.message || '';
        } else {
          const { error: delErr } = await client
            .from('product_wishlists')
            .delete()
            .eq('product_id', productId)
            .eq('user_id', userId);
          if (!delErr) {
            return { synced: true };
          }
          lastError = delErr.message || '';
        }
      } catch (err: any) {
        lastError = err?.message || '';
      }
    }

    try {
      const headers = await this.getApiAuthHeaders();
      const resp = await fetch('/api/marketplace/wishlist', {
        method: 'POST',
        headers,
        body: JSON.stringify({ product_id: productId, wishlisted }),
      });
      const json = await resp.json().catch(() => null);
      if (resp.ok && json?.success) {
        return { synced: true };
      }
      if (json?.error) {
        lastError = json.error;
      }
    } catch (err: any) {
      lastError = err?.message || lastError;
    }

    return {
      synced: false,
      error: lastError || 'تعذر مزامنة المفضلة مع قاعدة البيانات.',
    };
  }

  public getProductReviews(productId?: string): ProductReview[] {
    const all = getP2Local<ProductReview[]>('product_reviews', []);
    return productId ? all.filter((r) => r.product_id === productId) : all;
  }

  public getProductRatingSummary(
    productId: string,
    userId?: string
  ): { average: number; count: number; userReview?: ProductReview } {
    const reviews = this.getProductReviews(productId);
    const prod = this.getProducts().find((p) => p.id === productId);
    const userReview = userId ? reviews.find((r) => r.user_id === userId) : undefined;

    if (reviews.length > 0) {
      const sum = reviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
      const average = Math.round((sum / reviews.length) * 10) / 10;
      return { average, count: reviews.length, userReview };
    }

    return {
      average: Number(prod?.rating_average ?? 0),
      count: Number(prod?.rating_count ?? 0),
      userReview,
    };
  }

  public async saveProductReviewAsync(input: {
    product_id: string;
    user_id?: string;
    user_name?: string;
    rating: number;
    comment?: string;
  }): Promise<{ review?: ProductReview; average: number; count: number; synced: boolean; error?: string }> {
    if (!input.user_id) {
      const summary = this.getProductRatingSummary(input.product_id);
      return { average: summary.average, count: summary.count, synced: false, error: 'AUTH_REQUIRED' };
    }

    const previousReviews = this.getProductReviews();
    const previousProducts = this.getProducts();
    const cleanRating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));
    const now = new Date().toISOString();
    const allReviews = [...previousReviews];
    const existingIdx = allReviews.findIndex(
      (r) => r.product_id === input.product_id && r.user_id === input.user_id
    );

    let saved: ProductReview;
    if (existingIdx >= 0) {
      saved = {
        ...allReviews[existingIdx],
        user_name: input.user_name?.trim() || allReviews[existingIdx].user_name || 'عضو مسجل',
        rating: cleanRating,
        comment: input.comment !== undefined ? input.comment.trim() : allReviews[existingIdx].comment,
        updated_at: now,
      };
      allReviews[existingIdx] = saved;
    } else {
      saved = {
        id: generatePhase2Uuid(),
        product_id: input.product_id,
        user_id: input.user_id,
        user_name: input.user_name?.trim() || 'عضو مسجل',
        rating: cleanRating,
        comment: input.comment?.trim() || '',
        created_at: now,
        updated_at: now,
      };
      allReviews.unshift(saved);
    }

    setP2Local('product_reviews', allReviews);

    const productReviews = allReviews.filter((r) => r.product_id === input.product_id);
    const sum = productReviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
    const average = productReviews.length > 0 ? Math.round((sum / productReviews.length) * 10) / 10 : cleanRating;
    const count = productReviews.length;

    setP2Local(
      'products',
      previousProducts.map((p) =>
        p.id === input.product_id ? { ...p, rating_average: average, rating_count: count } : p
      )
    );

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;
    let lastError = '';

    if (isOnline) {
      const reviewPayload = {
        id: isValidPhase2Uuid(saved.id) ? saved.id : generatePhase2Uuid(),
        product_id: saved.product_id,
        user_id: saved.user_id,
        user_name: saved.user_name,
        rating: saved.rating,
        comment: saved.comment || '',
        created_at: saved.created_at,
        updated_at: saved.updated_at || now,
      };
      if (client) {
        try {
          const { error } = await client.from('product_reviews').upsert(reviewPayload, { onConflict: 'product_id,user_id' });
          if (!error) {
            synced = true;
            await client.from('products').update({ rating_average: average, rating_count: count }).eq('id', input.product_id);
          } else {
            lastError = error.message;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
      if (!synced) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/product_reviews', {
            method: 'POST',
            headers,
            credentials: 'include',
            body: JSON.stringify(reviewPayload),
          });
          if (res.ok) {
            synced = true;
          } else {
            const json = await res.json().catch(() => ({}));
            lastError = json?.error || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    if (!synced) {
      setP2Local('product_reviews', previousReviews);
      setP2Local('products', previousProducts);
      const prevSummary = this.getProductRatingSummary(input.product_id);
      return {
        average: prevSummary.average,
        count: prevSummary.count,
        synced: false,
        error: lastError || 'تعذر حفظ التقييم في قاعدة البيانات، يرجى المحاولة لاحقاً.',
      };
    }

    return { review: saved, average, count, synced: true };
  }

  public getProductCustomerPhotos(productId?: string): ProductCustomerPhoto[] {
    const all = getP2Local<ProductCustomerPhoto[]>('product_customer_photos', []);
    return productId ? all.filter((ph) => ph.product_id === productId) : all;
  }

  public hasUserPurchasedProduct(
    productId: string,
    userId?: string,
    userPhone?: string
  ): { purchased: boolean; matchingOrder?: ProductOrder } {
    if (!userId && !userPhone) return { purchased: false };
    const normalizePhone = (v?: string) => (v || '').replace(/\D+/g, '').slice(-9);
    const targetPhone = normalizePhone(userPhone);
    const orders = this.getProductOrders();

    const matchingOrder = orders.find((ord) => {
      if (ord.status === 'cancelled') return false;
      const containsProduct =
        Array.isArray(ord.items) && ord.items.some((item) => item.product_id === productId);
      if (!containsProduct) return false;
      const matchByUser = Boolean(userId && ord.user_id && ord.user_id === userId);
      const matchByPhone = Boolean(targetPhone && normalizePhone(ord.customer_phone) === targetPhone);
      return matchByUser || matchByPhone;
    });

    return { purchased: Boolean(matchingOrder), matchingOrder };
  }

  public async addProductCustomerPhotoAsync(input: {
    product_id: string;
    user_id?: string;
    user_name?: string;
    order_id?: string;
    image_url: string;
    caption?: string;
  }): Promise<{ photo?: ProductCustomerPhoto; synced: boolean; error?: string }> {
    if (!input.user_id) {
      return { synced: false, error: 'AUTH_REQUIRED' };
    }
    if (!input.image_url?.trim()) {
      return { synced: false, error: 'IMAGE_REQUIRED' };
    }

    const previousPhotos = this.getProductCustomerPhotos();
    const now = new Date().toISOString();
    const photo: ProductCustomerPhoto = {
      id: generatePhase2Uuid(),
      product_id: input.product_id,
      user_id: input.user_id,
      user_name: input.user_name?.trim() || 'مشتري موثق',
      order_id: input.order_id,
      image_url: input.image_url.trim(),
      caption: input.caption?.trim() || '',
      created_at: now,
    };

    const all = [photo, ...previousPhotos];
    setP2Local('product_customer_photos', all);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;
    let lastError = '';

    if (isOnline) {
      const payload = {
        id: photo.id,
        product_id: photo.product_id,
        user_id: photo.user_id,
        user_name: photo.user_name,
        order_id: photo.order_id || null,
        image_url: photo.image_url,
        caption: photo.caption || '',
        created_at: photo.created_at,
      };
      if (client) {
        try {
          const { error } = await client.from('product_customer_photos').insert(payload);
          if (!error) synced = true;
          else lastError = error.message;
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
      if (!synced) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/product_customer_photos', {
            method: 'POST',
            headers,
            credentials: 'include',
            body: JSON.stringify(payload),
          });
          if (res.ok) synced = true;
          else {
            const json = await res.json().catch(() => ({}));
            lastError = json?.error || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    if (!synced) {
      setP2Local('product_customer_photos', previousPhotos);
      return {
        synced: false,
        error: lastError || 'تعذر حفظ صورة العميل في قاعدة البيانات.',
      };
    }

    return { photo, synced: true };
  }

  public async deleteProductCustomerPhotoAsync(
    photoId: string,
    userId?: string
  ): Promise<{ deleted: boolean; synced: boolean; error?: string }> {
    if (!userId) return { deleted: false, synced: false, error: 'AUTH_REQUIRED' };
    const previousPhotos = this.getProductCustomerPhotos();
    const target = previousPhotos.find((ph) => ph.id === photoId);
    if (!target || target.user_id !== userId) {
      return { deleted: false, synced: false, error: 'NOT_FOUND_OR_FORBIDDEN' };
    }

    setP2Local(
      'product_customer_photos',
      previousPhotos.filter((ph) => ph.id !== photoId)
    );

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;
    let lastError = '';

    if (isOnline) {
      if (client) {
        try {
          const { error } = await client
            .from('product_customer_photos')
            .delete()
            .eq('id', photoId)
            .eq('user_id', userId);
          if (!error) synced = true;
          else lastError = error.message;
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
      if (!synced) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch(`/api/content/product_customer_photos/${encodeURIComponent(photoId)}`, {
            method: 'DELETE',
            headers,
            credentials: 'include',
          });
          if (res.ok) synced = true;
          else {
            const json = await res.json().catch(() => ({}));
            lastError = json?.error || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    if (!synced) {
      setP2Local('product_customer_photos', previousPhotos);
      return { deleted: false, synced: false, error: lastError || 'تعذر حذف الصورة من قاعدة البيانات.' };
    }

    return { deleted: true, synced: true };
  }

  public async deleteProductAsync(id: string): Promise<{ deleted: boolean; syncedToCloud: boolean; error?: string }> {
    const list = this.getProducts();
    const target = list.find((p) => p.id === id);
    if (!target) return { deleted: false, syncedToCloud: false, error: 'المنتج غير موجود' };
    const candidateAssets = collectEntityAssetUrls(target);

    setP2Local('products', list.filter((p) => p.id !== id));
    setP2Local('product_likes', getP2Local<ProductLike[]>('product_likes', []).filter((l) => l.product_id !== id));
    setP2Local('product_wishlists', getP2Local<ProductWishlistItem[]>('product_wishlists', []).filter((w) => w.product_id !== id));
    setP2Local('product_reviews', getP2Local<ProductReview[]>('product_reviews', []).filter((r) => r.product_id !== id));
    setP2Local('product_customer_photos', getP2Local<ProductCustomerPhoto[]>('product_customer_photos', []).filter((ph) => ph.product_id !== id));

    const currentCfg = this.getProductiveMarketConfig();
    if (currentCfg.product_meta?.[id]) {
      const nextPM = { ...currentCfg.product_meta };
      delete nextPM[id];
      const nextCfg = this.saveProductiveMarketConfig({ product_meta: nextPM });
      await this.persistProductiveMarketConfigAsync(nextCfg);
    }
    dbService.logAction('delete', 'page', id, target.name, { module: 'products' });
    await this.clearPendingQueueForTableId('products', id);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = !isValidPhase2Uuid(id);
    let lastError: string | undefined;

    if (isOnline && isValidPhase2Uuid(id)) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          await Promise.allSettled([
            client.from('product_likes').delete().eq('product_id', id),
            client.from('product_wishlists').delete().eq('product_id', id),
            client.from('product_reviews').delete().eq('product_id', id),
            client.from('product_customer_photos').delete().eq('product_id', id),
          ]);
          const { error } = await client.from('products').delete().eq('id', id);
          if (!error) {
            syncedToCloud = true;
          } else {
            lastError = error.message;
          }
        } catch (err: any) {
          lastError = err?.message;
        }
      }
      if (!syncedToCloud && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch(`/api/content/products/${id}`, {
            method: 'DELETE',
            headers,
            credentials: 'include',
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success) {
            syncedToCloud = true;
          } else {
            lastError = json?.error || lastError || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else if (!isOnline) {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    if (!syncedToCloud && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('products', 'delete', { id });
    }

    await this.cleanupLinkedNewsTickerItemsAsync(id, {
      entityPrefix: 'product',
      shareId: target.share_id,
    });
    await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);

    return { deleted: true, syncedToCloud, error: lastError };
  }

  public deleteProduct(id: string): boolean {
    const list = this.getProducts();
    if (!list.some((p) => p.id === id)) return false;
    void this.deleteProductAsync(id);
    return true;
  }

  public async toggleProductAvailabilityAsync(id: string): Promise<{ found: boolean; is_available: boolean; syncedToCloud: boolean; error?: string }> {
    const list = this.getProducts();
    const prod = list.find((p) => p.id === id);
    if (!prod) return { found: false, is_available: false, syncedToCloud: false, error: 'المنتج غير موجود' };
    prod.is_available = !prod.is_available;
    setP2Local('products', list);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let lastError: string | undefined;

    if (isOnline && isValidPhase2Uuid(id)) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client.from('products').update({ is_available: prod.is_available }).eq('id', id);
          if (!error) {
            await this.clearPendingQueueForTableId('products', id);
            return { found: true, is_available: prod.is_available, syncedToCloud: true };
          }
          lastError = error.message;
        } catch (err: any) {
          lastError = err?.message;
        }
      }
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/products/${id}`, {
          method: 'PUT',
          headers,
          credentials: 'include',
          body: JSON.stringify({ is_available: prod.is_available }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json?.success) {
          await this.clearPendingQueueForTableId('products', id);
          return { found: true, is_available: prod.is_available, syncedToCloud: true };
        }
        lastError = json?.error || lastError || `HTTP ${res.status}`;
      } catch (err: any) {
        lastError = err?.message || lastError;
      }
    } else if (!isOnline) {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    offlineSync.queueOfflineAction('products', 'update', buildProductDbPayloads(prod).full);
    return { found: true, is_available: prod.is_available, syncedToCloud: false, error: lastError };
  }

  public toggleProductAvailability(id: string): boolean {
    const list = this.getProducts();
    if (!list.some((p) => p.id === id)) return false;
    void this.toggleProductAvailabilityAsync(id);
    return true;
  }

  public async toggleFamilyActiveAsync(id: string): Promise<{ found: boolean; is_active: boolean; syncedToCloud: boolean; error?: string }> {
    const list = this.getProductiveFamilies();
    const fam = list.find((f) => f.id === id);
    if (!fam) return { found: false, is_active: false, syncedToCloud: false, error: 'الأسرة غير موجودة' };
    fam.is_active = !fam.is_active;
    setP2Local('productive_families', list);

    const nextStatus = fam.is_active ? 'active' : 'suspended';
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let lastError: string | undefined;

    if (isOnline && isValidPhase2Uuid(id)) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client.from('productive_families').update({ status: nextStatus }).eq('id', id);
          if (!error) {
            await this.clearPendingQueueForTableId('productive_families', id);
            return { found: true, is_active: fam.is_active, syncedToCloud: true };
          }
          lastError = error.message;
        } catch (err: any) {
          lastError = err?.message;
        }
      }
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/productive_families/${id}`, {
          method: 'PUT',
          headers,
          credentials: 'include',
          body: JSON.stringify({ status: nextStatus }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json?.success) {
          await this.clearPendingQueueForTableId('productive_families', id);
          return { found: true, is_active: fam.is_active, syncedToCloud: true };
        }
        lastError = json?.error || lastError || `HTTP ${res.status}`;
      } catch (err: any) {
        lastError = err?.message || lastError;
      }
    } else if (!isOnline) {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    offlineSync.queueOfflineAction('productive_families', 'update', buildProductiveFamilyDbPayloads(fam).full);
    return { found: true, is_active: fam.is_active, syncedToCloud: false, error: lastError };
  }

  public toggleFamilyActive(id: string): boolean {
    const list = this.getProductiveFamilies();
    if (!list.some((f) => f.id === id)) return false;
    void this.toggleFamilyActiveAsync(id);
    return true;
  }

  public async deleteProductiveFamilyAsync(id: string): Promise<{ deleted: boolean; syncedToCloud: boolean; error?: string }> {
    const list = this.getProductiveFamilies();
    const target = list.find((f) => f.id === id);
    if (!target) return { deleted: false, syncedToCloud: false, error: 'الأسرة غير موجودة' };
    const removedProducts = this.getProducts().filter((p) => p.family_id === id);
    const removedProductIds = removedProducts.map((p) => p.id);
    const removedProductIdSet = new Set(removedProductIds);
    const candidateAssets = [
      ...collectEntityAssetUrls(target),
      ...removedProducts.flatMap((p) => collectEntityAssetUrls(p)),
    ];

    setP2Local('productive_families', list.filter((f) => f.id !== id));
    setP2Local('products', this.getProducts().filter((p) => p.family_id !== id));
    if (removedProductIdSet.size > 0) {
      setP2Local('product_likes', getP2Local<ProductLike[]>('product_likes', []).filter((l) => !removedProductIdSet.has(l.product_id)));
      setP2Local('product_wishlists', getP2Local<ProductWishlistItem[]>('product_wishlists', []).filter((w) => !removedProductIdSet.has(w.product_id)));
      setP2Local('product_reviews', getP2Local<ProductReview[]>('product_reviews', []).filter((r) => !removedProductIdSet.has(r.product_id)));
      setP2Local('product_customer_photos', getP2Local<ProductCustomerPhoto[]>('product_customer_photos', []).filter((ph) => !removedProductIdSet.has(ph.product_id)));
    }

    const currentFamCfg = this.getProductiveMarketConfig();
    if (currentFamCfg.family_meta?.[id] || removedProductIds.some((pid) => currentFamCfg.product_meta?.[pid])) {
      const nextFM = { ...(currentFamCfg.family_meta || {}) };
      delete nextFM[id];
      const nextPM = { ...(currentFamCfg.product_meta || {}) };
      removedProductIds.forEach((pid) => delete nextPM[pid]);
      const nextCfg = this.saveProductiveMarketConfig({ family_meta: nextFM, product_meta: nextPM });
      await this.persistProductiveMarketConfigAsync(nextCfg);
    }
    dbService.logAction('delete', 'page', id, target.representative_name, { module: 'families' });
    await this.clearPendingQueueForTableId('productive_families', id);
    for (const pid of removedProductIds) {
      await this.clearPendingQueueForTableId('products', pid);
    }

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = !isValidPhase2Uuid(id);
    let lastError: string | undefined;

    if (isOnline && isValidPhase2Uuid(id)) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          // حذف منتجات الأسرة السحابية قبل حذف سجل الأسرة لضمان عدم بقاء منتجات يتيمة أو تعارض FK
          for (const pid of removedProductIds) {
            if (isValidPhase2Uuid(pid)) {
              await client.from('products').delete().eq('id', pid);
            }
          }
          await client.from('products').delete().eq('family_id', id);
          const { error } = await client.from('productive_families').delete().eq('id', id);
          if (!error) {
            syncedToCloud = true;
          } else {
            lastError = error.message;
          }
        } catch (err: any) {
          lastError = err?.message;
        }
      }
      if (!syncedToCloud && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          for (const pid of removedProductIds) {
            if (isValidPhase2Uuid(pid)) {
              await fetch(`/api/content/products/${pid}`, { method: 'DELETE', headers, credentials: 'include' }).catch(() => {});
            }
          }
          const res = await fetch(`/api/content/productive_families/${id}`, {
            method: 'DELETE',
            headers,
            credentials: 'include',
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success) {
            syncedToCloud = true;
          } else {
            lastError = json?.error || lastError || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else if (!isOnline) {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    if (!syncedToCloud && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('productive_families', 'delete', { id });
    }

    for (const p of removedProducts) {
      await this.cleanupLinkedNewsTickerItemsAsync(p.id, { entityPrefix: 'product', shareId: p.share_id });
    }
    await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);

    return { deleted: true, syncedToCloud, error: lastError };
  }

  public deleteProductiveFamily(id: string): boolean {
    const list = this.getProductiveFamilies();
    if (!list.some((f) => f.id === id)) return false;
    void this.deleteProductiveFamilyAsync(id);
    return true;
  }

  private async persistOrderStatusToCloud(id: string, status: ProductOrder['status']): Promise<boolean> {
    const dbStatus = status === 'pending' ? 'new' : status === 'preparing' ? 'in_preparation' : status;
    const patch = { status: dbStatus, updated_at: new Date().toISOString() };
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;

    if (isOnline && client && isValidPhase2Uuid(id)) {
      try {
        const { error } = await client.from('orders').update(patch).eq('id', id);
        if (!error) synced = true;
      } catch {}
    }

    if (!synced && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/orders/${encodeURIComponent(id)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(patch),
        });
        if (res.ok) synced = true;
      } catch {}
    }

    if (!synced) {
      offlineSync.queueOfflineAction('orders', 'update', { id, ...patch });
    }
    return synced;
  }

  public updateProductOrderStatus(id: string, status: ProductOrder["status"]): boolean {
    const list = this.getProductOrders();
    const ord = list.find((o) => o.id === id);
    if (!ord) return false;
    const wasDelivered = ord.status === "delivered";
    ord.status = status;
    setP2Local("orders", list);

    if (status === "delivered" && !wasDelivered) {
      const products = this.getProducts();
      const families = this.getProductiveFamilies();
      for (const item of ord.items) {
        const prod = products.find((p) => p.id === item.product_id);
        if (prod) {
          const fam = families.find((f) => f.id === prod.family_id);
          if (fam) {
            fam.sales_total = (fam.sales_total || 0) + (item.price * item.quantity);
          }
        }
      }
      setP2Local("productive_families", families);
    }

    void this.persistOrderStatusToCloud(id, status);
    return true;
  }

  public async updateProductOrderStatusAsync(
    id: string,
    status: ProductOrder['status']
  ): Promise<{ success: boolean; syncedToCloud: boolean }> {
    const ok = this.updateProductOrderStatus(id, status);
    if (!ok) return { success: false, syncedToCloud: false };
    const syncedToCloud = await this.persistOrderStatusToCloud(id, status);
    return { success: true, syncedToCloud };
  }

  // ==============================================================================
  // 7. الشركاء والاتفاقيات (Partners)
  // ==============================================================================
  public getPartnersShowcaseConfig(): PartnersShowcaseConfig {
    const stored = getP2Local<Partial<PartnersShowcaseConfig>>('partners_showcase_config', {});
    return {
      show_partner_roles:
        stored?.show_partner_roles !== undefined
          ? stored.show_partner_roles !== false
          : DEFAULT_PARTNERS_SHOWCASE_CONFIG.show_partner_roles,
      show_partner_texts:
        stored?.show_partner_texts !== undefined
          ? stored.show_partner_texts !== false
          : DEFAULT_PARTNERS_SHOWCASE_CONFIG.show_partner_texts,
      invite_card: {
        ...DEFAULT_PARTNERS_SHOWCASE_CONFIG.invite_card,
        ...(stored?.invite_card || {}),
      },
      updated_at: stored?.updated_at,
    };
  }

  public async savePartnersShowcaseConfigAsync(
    nextConfig: Partial<PartnersShowcaseConfig>
  ): Promise<{ config: PartnersShowcaseConfig; syncedToCloud: boolean; error?: string }> {
    const current = this.getPartnersShowcaseConfig();
    const now = new Date().toISOString();
    const updated: PartnersShowcaseConfig = {
      show_partner_roles:
        nextConfig.show_partner_roles !== undefined
          ? nextConfig.show_partner_roles !== false
          : current.show_partner_roles,
      show_partner_texts:
        nextConfig.show_partner_texts !== undefined
          ? nextConfig.show_partner_texts !== false
          : current.show_partner_texts !== false,
      invite_card: {
        ...current.invite_card,
        ...(nextConfig.invite_card || {}),
      },
      updated_at: now,
    };
    setP2Local('partners_showcase_config', updated);

    const payload = {
      key: 'partners_showcase_config',
      value: updated,
      category: 'partners',
      description: 'إعدادات عرض تصنيف الشركاء وبطاقة دعوة الشراكة في الصفحة الرئيسية',
      updated_at: now,
    };

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    let lastError: string | undefined;

    if (isOnline) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client.from('site_settings').upsert(payload, { onConflict: 'key' });
          if (!error) {
            syncedToCloud = true;
          } else {
            const { error: updErr } = await client
              .from('site_settings')
              .update({ value: updated, updated_at: now })
              .eq('key', 'partners_showcase_config');
            if (!updErr) syncedToCloud = true;
            else lastError = updErr.message || error.message;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }

      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/site_settings', {
            method: 'POST',
            headers,
            credentials: 'include',
            body: JSON.stringify(payload),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success) {
            syncedToCloud = true;
          } else {
            lastError = json?.error || lastError || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    return { config: updated, syncedToCloud, error: syncedToCloud ? undefined : lastError };
  }

  public getPartners(): Partner[] {
    const list = getP2Local<Partner[]>('partners', []);
    return (list || [])
      .map((p) => ({
        ...p,
        is_active: p.is_active !== false,
        is_visible: p.is_visible !== undefined ? p.is_visible !== false : p.is_active !== false,
        show_role: p.show_role !== false,
        show_text: p.show_text !== false,
        sort_order: Number.isFinite(Number(p.sort_order)) ? Number(p.sort_order) : 0,
      }))
      .sort((a, b) => {
        const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
        if (orderDiff !== 0) return orderDiff;
        return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      });
  }

  private prepareAndStorePartnerLocal(
    partnerData: Partial<Partner> & { name: string }
  ): { saved: Partner; isUpdate: boolean; core: Record<string, any> } {
    const list = this.getPartners();
    const idx = list.findIndex((p) => p.id === partnerData.id);
    const isUpdate = idx >= 0;
    const now = new Date().toISOString();
    const { userLabel } = getStoredAuthContext();
    let saved: Partner;

    const rawLogo =
      partnerData.logo_url !== undefined
        ? partnerData.logo_url
        : isUpdate
          ? list[idx].logo_url
          : undefined;
    const resolvedLogo =
      rawLogo && rawLogo.trim() !== '' && rawLogo.trim() !== '/logo-reform.svg'
        ? rawLogo.trim()
        : '/logo-alijtimaiah.png';

    const cleanName = String(partnerData.name || 'شريك استراتيجي').trim() || 'شريك استراتيجي';

    if (isUpdate) {
      const prev = list[idx];
      const validId = isValidPhase2Uuid(prev.id) ? prev.id : generatePhase2Uuid();
      const nextVisible =
        partnerData.is_visible !== undefined
          ? partnerData.is_visible
          : prev.is_visible !== undefined
            ? prev.is_visible
            : prev.is_active !== false;
      const nextActive = partnerData.is_active !== undefined ? partnerData.is_active : nextVisible;
      const prevLog: PartnerChangeLogEntry[] = Array.isArray(prev.change_log) ? prev.change_log : [];
      const nextLog: PartnerChangeLogEntry[] = [
        {
          at: now,
          by: userLabel || prev.updated_by || 'مشرف النظام',
          action: 'تحديث بيانات الشريك والاتفاقية',
        },
        ...prevLog,
      ].slice(0, 15);

      saved = {
        ...prev,
        ...partnerData,
        id: validId,
        name: cleanName,
        logo_url: resolvedLogo,
        is_visible: nextVisible,
        is_active: nextActive,
        show_role: partnerData.show_role !== undefined ? partnerData.show_role : prev.show_role !== false,
        show_text: partnerData.show_text !== undefined ? partnerData.show_text : prev.show_text !== false,
        sort_order:
          partnerData.sort_order !== undefined ? Number(partnerData.sort_order) : Number(prev.sort_order ?? 0),
        created_by: prev.created_by || userLabel || 'مشرف النظام',
        updated_by: userLabel || prev.updated_by || 'مشرف النظام',
        change_log: nextLog,
        updated_at: now,
      };
      list[idx] = saved;
      dbService.logAction('update', 'page', saved.id, saved.name, { module: 'partners' });
    } else {
      const partnerId = partnerData.id && isValidPhase2Uuid(partnerData.id) ? partnerData.id : generatePhase2Uuid();
      const nextVisible = partnerData.is_visible !== false;
      const nextActive = partnerData.is_active !== undefined ? partnerData.is_active : nextVisible;
      const actor = partnerData.created_by || userLabel || 'مشرف النظام';

      saved = {
        id: partnerId,
        name: cleanName,
        type: partnerData.type || 'institution',
        role_label: (partnerData.role_label || '').trim(),
        show_role: partnerData.show_role !== false,
        show_text: partnerData.show_text !== false,
        sort_order: Number.isFinite(Number(partnerData.sort_order)) ? Number(partnerData.sort_order) : 0,
        cooperation_field: (partnerData.cooperation_field || 'التنمية الاجتماعية والرعاية الأسرية').trim(),
        agreement_title: (partnerData.agreement_title || 'مذكرة تفاهم وتعاون استراتيجي').trim(),
        contract_number: (partnerData.contract_number || '').trim(),
        mou_text: (partnerData.mou_text || '').trim(),
        mou_pdf_url: (partnerData.mou_pdf_url || '').trim(),
        mou_pdf_name: (partnerData.mou_pdf_name || '').trim(),
        start_date: partnerData.start_date || now.slice(0, 10),
        end_date: partnerData.end_date || new Date(Date.now() + 31536000000).toISOString().slice(0, 10),
        responsible_person: (partnerData.responsible_person || '').trim(),
        contact_position: (partnerData.contact_position || '').trim(),
        contact_email: (partnerData.contact_email || '').trim(),
        contact_phone: (partnerData.contact_phone || '').trim(),
        support_type: partnerData.support_type || 'strategic',
        financial_value: Number(partnerData.financial_value || 0),
        financial_currency: partnerData.financial_currency || 'ر.س',
        bank_details: (partnerData.bank_details || '').trim(),
        in_kind_value: Number(partnerData.in_kind_value || 0),
        in_kind_description: (partnerData.in_kind_description || '').trim(),
        show_in_transparency: Boolean(partnerData.show_in_transparency),
        kpi_rating: partnerData.kpi_rating !== undefined ? Number(partnerData.kpi_rating) : 5,
        internal_notes: (partnerData.internal_notes || '').trim(),
        meetings_log: Array.isArray(partnerData.meetings_log) ? partnerData.meetings_log : [],
        joint_projects: partnerData.joint_projects || [],
        outcome_summary: (partnerData.outcome_summary || '').trim(),
        logo_url: resolvedLogo,
        is_active: nextActive,
        is_visible: nextVisible,
        created_by: actor,
        updated_by: actor,
        change_log: [{ at: now, by: actor, action: 'إنشاء سجل الشريك والاتفاقية' }],
        created_at: now,
        updated_at: now,
      };
      list.unshift(saved);
      dbService.logAction('create', 'page', saved.id, saved.name, { module: 'partners' });
    }

    setP2Local('partners', list);
    const { core } = buildPartnerDbPayloads(saved, now);
    return { saved, isUpdate, core };
  }

  private async clearPendingPartnerQueueForId(id: string): Promise<void> {
    try {
      const existing = await localDb.sync_queue
        .filter((q) => q.table === 'partners' && (q.record_id === id || q.data?.id === id))
        .toArray();
      if (existing.length > 0) {
        await localDb.sync_queue.bulkDelete(existing.map((q) => q.id!));
      }
    } catch {}
  }

  private async persistPartnerToCloud(
    saved: Partner,
    isUpdate: boolean,
    core: Record<string, any>
  ): Promise<{ syncedToCloud: boolean; error?: string }> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let lastError: string | undefined;

    if (isOnline) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          let { data, error } = await client.from('partners').upsert(core).select('id');
          if (error && /(is_visible|PGRST204|column)/i.test(error.message || '')) {
            const coreWithoutVisible = { ...core };
            delete coreWithoutVisible.is_visible;
            const retry = await client.from('partners').upsert(coreWithoutVisible).select('id');
            data = retry.data;
            error = retry.error;
          }
          if (!error && Array.isArray(data) && data.length > 0) {
            await this.clearPendingPartnerQueueForId(saved.id);
            return { syncedToCloud: true };
          }
          if (error) lastError = error.message;
        } catch (err: any) {
          lastError = err?.message || 'تعذر الاتصال المباشر بقاعدة البيانات';
        }
      }

      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/partners', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify(saved),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json?.success) {
          await this.clearPendingPartnerQueueForId(saved.id);
          return { syncedToCloud: true };
        }
        lastError = json?.error || lastError || `HTTP ${res.status}`;
      } catch (err: any) {
        lastError = err?.message || lastError || 'تعذر المزامنة مع الخادم';
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    if (lastError && /value too long for type character varying/i.test(lastError)) {
      lastError = 'عمود partnership_type في جدول الشركاء محدد بحد 100 حرف فقط في قاعدة البيانات؛ يرجى تنفيذ كود ترقية SQL المرفق لتوسيعه إلى TEXT.';
    }

    offlineSync.queueOfflineAction('partners', isUpdate ? 'update' : 'insert', core);
    return { syncedToCloud: false, error: lastError };
  }

  public savePartner(partnerData: Partial<Partner> & { name: string }): Partner {
    const { saved, isUpdate, core } = this.prepareAndStorePartnerLocal(partnerData);
    void this.persistPartnerToCloud(saved, isUpdate, core);
    return saved;
  }

  public async savePartnerAsync(
    partnerData: Partial<Partner> & { name: string }
  ): Promise<{ partner: Partner; syncedToCloud: boolean; error?: string }> {
    const { saved, isUpdate, core } = this.prepareAndStorePartnerLocal(partnerData);
    const cloudResult = await this.persistPartnerToCloud(saved, isUpdate, core);
    return { partner: saved, ...cloudResult };
  }

  public async togglePartnerVisibilityAsync(
    id: string,
    isVisible?: boolean
  ): Promise<{ found: boolean; nextVisible: boolean; syncedToCloud: boolean; error?: string }> {
    const list = this.getPartners();
    const target = list.find((p) => p.id === id);
    if (!target) return { found: false, nextVisible: false, syncedToCloud: false, error: 'السجل غير موجود' };

    const current = target.is_visible !== false && target.is_active !== false;
    const nextVis = isVisible !== undefined ? isVisible : !current;
    const now = new Date().toISOString();
    const { userLabel } = getStoredAuthContext();
    target.is_visible = nextVis;
    target.is_active = nextVis;
    target.updated_by = userLabel || target.updated_by || 'مشرف النظام';
    target.updated_at = now;
    setP2Local('partners', list);

    dbService.logAction('update', 'page', id, `تعديل ظهور الشريك (${target.name}): ${nextVis ? 'إظهار' : 'إخفاء'}`, {
      is_visible: nextVis,
      is_active: nextVis,
    });

    const { core } = buildPartnerDbPayloads(target, now);
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let lastError: string | undefined;

    if (isOnline) {
      if (client && isValidPhase2Uuid(id)) {
        try {
          await this.ensureFreshSupabaseSession();
          let { data, error } = await client
            .from('partners')
            .update({ is_active: nextVis, is_visible: nextVis, partnership_type: core.partnership_type, updated_at: now })
            .eq('id', id)
            .select('id');
          if (error && /(is_visible|PGRST204|column)/i.test(error.message || '')) {
            const retry = await client
              .from('partners')
              .update({ is_active: nextVis, partnership_type: core.partnership_type, updated_at: now })
              .eq('id', id)
              .select('id');
            data = retry.data;
            error = retry.error;
          }
          if (!error && Array.isArray(data) && data.length > 0) {
            await this.clearPendingPartnerQueueForId(id);
            return { found: true, nextVisible: nextVis, syncedToCloud: true };
          }
          if (error) lastError = error.message;
        } catch (err: any) {
          lastError = err?.message;
        }
      }

      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/partners/${id}`, {
          method: 'PUT',
          headers,
          credentials: 'include',
          body: JSON.stringify({
            is_active: nextVis,
            is_visible: nextVis,
            partnership_type: core.partnership_type,
            updated_at: now,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json?.success) {
          await this.clearPendingPartnerQueueForId(id);
          return { found: true, nextVisible: nextVis, syncedToCloud: true };
        }
        lastError = json?.error || lastError || `HTTP ${res.status}`;
      } catch (err: any) {
        lastError = err?.message || lastError;
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    offlineSync.queueOfflineAction('partners', 'update', core);
    return { found: true, nextVisible: nextVis, syncedToCloud: false, error: lastError };
  }

  public togglePartnerVisibility(id: string, isVisible?: boolean): boolean {
    const list = this.getPartners();
    const target = list.find((p) => p.id === id);
    if (!target) return false;
    const current = target.is_visible !== false && target.is_active !== false;
    const nextVis = isVisible !== undefined ? isVisible : !current;
    void this.togglePartnerVisibilityAsync(id, nextVis);
    return nextVis;
  }

  public async refreshPartnersFromCloud(): Promise<{ success: boolean; count: number; error?: string }> {
    const client = getSupabaseClient();
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { success: false, count: this.getPartners().length, error: 'أنت تعمل حالياً دون اتصال بالإنترنت' };
    }

    const authCtx = getStoredAuthContext();
    let remoteList: any[] | null = null;
    let lastError: string | undefined;

    if (client) {
      try {
        if (authCtx.isAdmin) {
          await this.ensureFreshSupabaseSession();
        }
        const { data, error } = authCtx.isAdmin
          ? await client.from('partners').select('*').order('created_at', { ascending: false })
          : await client.from('public_partners_showcase').select('*');
        if (!error && Array.isArray(data)) {
          remoteList = data;
        } else if (error) {
          lastError = error.message;
        }
      } catch (err: any) {
        lastError = err?.message;
      }
    }

    if (remoteList === null) {
      try {
        const headers = authCtx.isAdmin ? await this.getApiAuthHeaders() : { 'Content-Type': 'application/json' };
        const res = await fetch('/api/content/partners', { headers, credentials: 'include' });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json?.success && Array.isArray(json.data)) {
          remoteList = json.data;
        } else {
          lastError = json?.error || lastError || `HTTP ${res.status}`;
        }
      } catch (err: any) {
        lastError = err?.message || lastError || 'تعذر جلب الشركاء من الخادم';
      }
    }

    if (remoteList !== null) {
      if (!authCtx.isAdmin) {
        const publicMapped = remoteList.map((r: any) => mapPartnerFromDb(r));
        setP2Local('partners', publicMapped);
        return { success: true, count: publicMapped.length };
      }

      const currentLocal = this.getPartners();
      const localMap = new Map<string, Partner>();
      currentLocal.forEach((p) => localMap.set(p.id, p));

      const pendingWriteIds = new Set<string>();
      const pendingDeleteIds = new Set<string>();
      try {
        const pendingQueue = await localDb.sync_queue
          .filter((item) => item.table === 'partners' && item.syncStatus !== 'synced')
          .toArray();
        pendingQueue.forEach((q: any) => {
          const qId = q?.record_id || q?.data?.id;
          if (!qId) return;
          if (q.action === 'delete') pendingDeleteIds.add(qId);
          else pendingWriteIds.add(qId);
        });
      } catch {}

      const remoteIds = new Set<string>();
      const mapped = remoteList
        .filter((r: any) => !pendingDeleteIds.has(r.id))
        .map((r: any) => {
          remoteIds.add(r.id);
          return mapPartnerFromDb(r, localMap.get(r.id));
        });

      currentLocal.forEach((loc) => {
        if (!remoteIds.has(loc.id) && pendingWriteIds.has(loc.id) && !pendingDeleteIds.has(loc.id)) {
          mapped.unshift(loc);
        }
      });

      setP2Local('partners', mapped);
      return { success: true, count: mapped.length };
    }

    return { success: false, count: this.getPartners().length, error: lastError };
  }

  public async deletePartner(id: string): Promise<boolean> {
    const list = this.getPartners();
    const target = list.find((p) => p.id === id);
    if (!target) return false;

    setP2Local('partners', list.filter((p) => p.id !== id));
    dbService.logAction('delete', 'page', id, target.name, { module: 'partners' });

    const client = getSupabaseClient();
    const headers = await this.getApiAuthHeaders();
    let cloudDeleted = false;

    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        await this.ensureFreshSupabaseSession();
        if (isValidPhase2Uuid(id)) {
          const { data, error } = await client.from('partners').delete().eq('id', id).select('id');
          if (!error && Array.isArray(data) && data.length > 0) {
            cloudDeleted = true;
          }
        }
        if (!cloudDeleted) {
          const apiRes = await fetch(`/api/content/partners/${id}`, { method: 'DELETE', headers, credentials: 'include' });
          if (apiRes.ok) {
            cloudDeleted = true;
          }
        }
      } catch {
        try {
          const apiRes = await fetch(`/api/content/partners/${id}`, { method: 'DELETE', headers, credentials: 'include' });
          if (apiRes.ok) cloudDeleted = true;
        } catch {}
      }
    } else {
      try {
        const apiRes = await fetch(`/api/content/partners/${id}`, { method: 'DELETE', headers, credentials: 'include' });
        if (apiRes.ok) cloudDeleted = true;
      } catch {}
    }

    await this.clearPendingPartnerQueueForId(id);

    if (!cloudDeleted) {
      offlineSync.queueOfflineAction('partners', 'delete', { id });
    }

    return true;
  }

  // --- الشراكات الاستراتيجية ومستنداتها (partnerships & partnership_documents) ---
  public getPartnerships(partnerId?: string): any[] {
    const all = getP2Local<any[]>('partnerships', []);
    return partnerId ? all.filter((p) => p.partner_id === partnerId) : all;
  }

  public async savePartnershipAsync(input: {
    id?: string;
    partner_id: string;
    title: string;
    description?: string;
    start_date?: string;
    end_date?: string | null;
    status?: 'draft' | 'active' | 'renewed' | 'expired';
  }): Promise<{ partnership: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const list = this.getPartnerships();
    const idx = list.findIndex((p) => p.id === input.id);
    const validStatus = new Set(['draft', 'active', 'renewed', 'expired']);
    const saved = {
      id: input.id && isValidPhase2Uuid(input.id) ? input.id : generatePhase2Uuid(),
      partner_id: input.partner_id,
      title: String(input.title || 'اتفاقية شراكة').trim().slice(0, 255),
      description: input.description ?? (idx >= 0 ? list[idx].description : ''),
      start_date: input.start_date || (idx >= 0 ? list[idx].start_date : now.slice(0, 10)),
      end_date: input.end_date !== undefined ? input.end_date : (idx >= 0 ? list[idx].end_date : null),
      status: validStatus.has(String(input.status)) ? input.status : (idx >= 0 ? list[idx].status : 'active'),
      created_at: idx >= 0 ? list[idx].created_at : now,
    };
    if (idx >= 0) list[idx] = saved;
    else list.unshift(saved);
    setP2Local('partnerships', list);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline && isValidPhase2Uuid(saved.partner_id)) {
      if (client) {
        try {
          const { error } = await client.from('partnerships').upsert(saved);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/partnerships', { method: 'POST', headers, body: JSON.stringify(saved) });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud && isValidPhase2Uuid(saved.partner_id)) {
      offlineSync.queueOfflineAction('partnerships', idx >= 0 ? 'update' : 'insert', saved);
    }
    return { partnership: saved, syncedToCloud };
  }

  public async deletePartnershipAsync(id: string): Promise<boolean> {
    setP2Local('partnerships', this.getPartnerships().filter((p) => p.id !== id));
    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(id) && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { error } = await client.from('partnerships').delete().eq('id', id);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('partnerships', 'delete', { id });
    }
    return true;
  }

  public getPartnershipDocuments(partnershipId?: string): any[] {
    const all = getP2Local<any[]>('partnership_documents', []);
    return partnershipId ? all.filter((d) => d.partnership_id === partnershipId) : all;
  }

  public async savePartnershipDocumentAsync(input: {
    id?: string;
    partnership_id: string;
    title: string;
    file_url: string;
    document_type?: string;
  }): Promise<{ document: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const list = this.getPartnershipDocuments();
    const saved = {
      id: input.id && isValidPhase2Uuid(input.id) ? input.id : generatePhase2Uuid(),
      partnership_id: input.partnership_id,
      title: String(input.title || 'مستند شراكة').trim().slice(0, 255),
      file_url: String(input.file_url || '').trim(),
      document_type: String(input.document_type || 'mou').trim().slice(0, 100),
      created_at: now,
    };
    list.unshift(saved);
    setP2Local('partnership_documents', list);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline && isValidPhase2Uuid(saved.partnership_id)) {
      if (client) {
        try {
          const { error } = await client.from('partnership_documents').upsert(saved);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/partnership_documents', {
            method: 'POST',
            headers,
            body: JSON.stringify(saved),
          });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud && isValidPhase2Uuid(saved.partnership_id)) {
      offlineSync.queueOfflineAction('partnership_documents', 'insert', saved);
    }
    return { document: saved, syncedToCloud };
  }

  public async deletePartnershipDocumentAsync(id: string): Promise<boolean> {
    setP2Local('partnership_documents', this.getPartnershipDocuments().filter((d) => d.id !== id));
    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(id) && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { error } = await client.from('partnership_documents').delete().eq('id', id);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('partnership_documents', 'delete', { id });
    }
    return true;
  }

  // ==============================================================================
  // 8. الفعاليات (Events)
  // ==============================================================================
  public getEvents(): EventItem[] {
    return getP2Local<EventItem[]>('events', []);
  }

  private prepareEventLocal(
    eventData: Partial<EventItem> & { title: string; date: string }
  ): { saved: EventItem; isUpdate: boolean; nowIso: string } {
    const list = this.getEvents();
    const idx = list.findIndex((e) => e.id === eventData.id);
    const isUpdate = idx >= 0;
    const nowIso = new Date().toISOString();
    const rawImg = eventData.image_url !== undefined ? eventData.image_url : eventData.cover_image;
    const cleanImg = rawImg === '/logo-reform.svg' ? '' : (rawImg !== undefined ? rawImg.trim() : undefined);
    const normalizedDate = normalizeEventDateString(eventData.date);
    let saved: EventItem;

    if (isUpdate) {
      const prev = list[idx];
      const nextImg = cleanImg !== undefined ? cleanImg : (prev.image_url || prev.cover_image || '');
      const validId = isValidPhase2Uuid(prev.id) ? prev.id : generatePhase2Uuid();
      const nextObjective = eventData.objective !== undefined ? eventData.objective : (prev.objective || prev.description || '');
      saved = {
        ...prev,
        ...eventData,
        id: validId,
        date: eventData.date ? normalizedDate : normalizeEventDateString(prev.date),
        location: (eventData.location !== undefined ? eventData.location : prev.location || 'المقر الاجتماعي الرئيسي').trim() || 'المقر الاجتماعي الرئيسي',
        objective: nextObjective,
        description: eventData.description !== undefined ? eventData.description : nextObjective,
        type: eventData.type && VALID_EVENT_TYPES.has(eventData.type) ? eventData.type : (prev.type || 'symposium'),
        status: eventData.status && VALID_EVENT_STATUSES.has(eventData.status) ? eventData.status : (prev.status || 'upcoming'),
        seats_limit: Math.max(1, Number(eventData.seats_limit ?? prev.seats_limit ?? 100)),
        registered_seats: Math.max(0, Number(eventData.registered_seats ?? prev.registered_seats ?? 0)),
        image_url: nextImg,
        cover_image: nextImg,
        updated_at: nowIso,
      };
      list[idx] = saved;
    } else {
      const nextImg = cleanImg || '';
      const validId = eventData.id && isValidPhase2Uuid(eventData.id) ? eventData.id : generatePhase2Uuid();
      const nextObjective = eventData.objective || eventData.description || '';
      saved = {
        id: validId,
        title: eventData.title.trim(),
        description: eventData.description || nextObjective,
        date: normalizedDate,
        time: eventData.time || '4:00 عصراً',
        location: (eventData.location || 'المقر الاجتماعي الرئيسي').trim() || 'المقر الاجتماعي الرئيسي',
        type: eventData.type && VALID_EVENT_TYPES.has(eventData.type) ? eventData.type : 'symposium',
        seats_limit: Math.max(1, Number(eventData.seats_limit ?? 100)),
        registered_seats: Math.max(0, Number(eventData.registered_seats ?? 0)),
        status: eventData.status && VALID_EVENT_STATUSES.has(eventData.status) ? eventData.status : 'upcoming',
        objective: nextObjective,
        image_url: nextImg,
        cover_image: nextImg,
        organizers: eventData.organizers || ['فريق العمل الاجتماعي'],
        guests: eventData.guests || [],
        working_teams: eventData.working_teams || [],
        program_schedule: eventData.program_schedule || [{ time: '10:00', activity: 'الافتتاح' }],
        media_coverage: eventData.media_coverage || [],
        report_summary: eventData.report_summary || '',
        is_published: eventData.is_published !== undefined ? eventData.is_published : true,
        attendees_count: Number(eventData.attendees_count ?? 0),
        created_at: nowIso,
        updated_at: nowIso,
      };
      list.unshift(saved);
    }
    setP2Local('events', list);
    return { saved, isUpdate, nowIso };
  }

  private async persistEventToCloud(
    saved: EventItem,
    isUpdate: boolean,
    nowIso: string
  ): Promise<{ syncedToCloud: boolean; error?: string }> {
    const dbPayload = buildEventDbPayload(saved, nowIso);
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let lastError: string | undefined;

    if (isOnline) {
      if (client) {
        try {
          const { error } = await client.from('events').upsert(dbPayload);
          if (!error) return { syncedToCloud: true };
          lastError = error.message;
        } catch (err: any) {
          lastError = err?.message;
        }
      }
      if (typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const url = isUpdate ? `/api/content/events/${encodeURIComponent(dbPayload.id)}` : '/api/content/events';
          const res = await fetch(url, {
            method: isUpdate ? 'PUT' : 'POST',
            headers,
            body: JSON.stringify(dbPayload),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success !== false) {
            return { syncedToCloud: true };
          }
          lastError = json?.error || `HTTP ${res.status}`;
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    offlineSync.queueOfflineAction('events', isUpdate ? 'update' : 'insert', dbPayload);
    return { syncedToCloud: false, error: lastError };
  }

  public saveEvent(eventData: Partial<EventItem> & { title: string; date: string }): EventItem {
    const { saved, isUpdate, nowIso } = this.prepareEventLocal(eventData);
    void this.persistEventToCloud(saved, isUpdate, nowIso);
    return saved;
  }

  public async saveEventAsync(
    eventData: Partial<EventItem> & { title: string; date: string }
  ): Promise<{ event: EventItem; syncedToCloud: boolean; error?: string }> {
    const { saved, isUpdate, nowIso } = this.prepareEventLocal(eventData);
    const cloud = await this.persistEventToCloud(saved, isUpdate, nowIso);
    return { event: saved, ...cloud };
  }

  public toggleEventPublished(id: string): EventItem | null {
    const list = this.getEvents();
    const idx = list.findIndex((e) => e.id === id);
    if (idx < 0) return null;
    const nowIso = new Date().toISOString();
    const updated: EventItem = {
      ...list[idx],
      is_published: !list[idx].is_published,
      updated_at: nowIso,
    };
    list[idx] = updated;
    setP2Local('events', list);
    void this.persistEventToCloud(updated, true, nowIso);
    return updated;
  }

  public async toggleEventPublishedAsync(
    id: string
  ): Promise<{ event: EventItem | null; syncedToCloud: boolean; error?: string }> {
    const list = this.getEvents();
    const idx = list.findIndex((e) => e.id === id);
    if (idx < 0) {
      return { event: null, syncedToCloud: false, error: 'الفعالية غير موجودة' };
    }
    const nowIso = new Date().toISOString();
    const updated: EventItem = {
      ...list[idx],
      is_published: !list[idx].is_published,
      updated_at: nowIso,
    };
    list[idx] = updated;
    setP2Local('events', list);
    const cloud = await this.persistEventToCloud(updated, true, nowIso);
    return { event: updated, ...cloud };
  }

  public async deleteEventAsync(
    id: string
  ): Promise<{ deleted: boolean; syncedToCloud: boolean; error?: string }> {
    const list = this.getEvents();
    const target = list.find((e) => e.id === id);
    if (!target) {
      return { deleted: false, syncedToCloud: false, error: 'الفعالية غير موجودة' };
    }

    const childMedia = this.getEventMedia(id);
    const candidateAssets = [
      ...collectEntityAssetUrls(target),
      ...childMedia.flatMap((m) => collectEntityAssetUrls(m)),
    ];

    setP2Local('events', list.filter((e) => e.id !== id));
    setP2Local('event_media', this.getEventMedia().filter((m) => m.event_id !== id));
    setP2Local('event_tasks', this.getEventTasks().filter((t) => t.event_id !== id));
    setP2Local('event_registrations', getP2Local<any[]>('event_registrations', []).filter((r) => r.event_id !== id));
    await this.clearPendingQueueForTableId('events', id);

    let syncedToCloud = !isValidPhase2Uuid(id);
    let lastError: string | undefined;
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;

    if (isOnline && isValidPhase2Uuid(id)) {
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          await Promise.allSettled([
            client.from('event_media').delete().eq('event_id', id),
            client.from('event_tasks').delete().eq('event_id', id),
            client.from('event_registrations').delete().eq('event_id', id),
          ]);
          const { error } = await client.from('events').delete().eq('id', id);
          if (!error) syncedToCloud = true;
          else lastError = error.message;
        } catch (err: any) {
          lastError = err?.message;
        }
      }
      if (!syncedToCloud && typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch(`/api/content/events/${encodeURIComponent(id)}`, { method: 'DELETE', headers });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success !== false) {
            syncedToCloud = true;
          } else {
            lastError = json?.error || `HTTP ${res.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else if (!isOnline) {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    if (!syncedToCloud && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('events', 'delete', { id });
    }

    await this.cleanupLinkedNewsTickerItemsAsync(id);
    await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);

    return { deleted: true, syncedToCloud, error: lastError };
  }

  public deleteEvent(id: string): boolean {
    const list = this.getEvents();
    const target = list.find((e) => e.id === id);
    if (!target) return false;
    void this.deleteEventAsync(id);
    return true;
  }

  // --- وسائط ومهام الفعاليات (event_media & event_tasks) ---
  public getEventMedia(eventId?: string): any[] {
    const all = getP2Local<any[]>('event_media', []);
    return eventId ? all.filter((m) => m.event_id === eventId) : all;
  }

  public async saveEventMediaAsync(input: {
    id?: string;
    event_id: string;
    media_url: string;
    media_type?: 'image' | 'video' | 'document' | string;
    caption?: string;
  }): Promise<{ media: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const saved = {
      id: input.id && isValidPhase2Uuid(input.id) ? input.id : generatePhase2Uuid(),
      event_id: input.event_id,
      media_url: String(input.media_url || '').trim(),
      media_type: String(input.media_type || 'image').trim().slice(0, 50),
      caption: input.caption ? String(input.caption).trim() : null,
      created_at: now,
    };
    const all = this.getEventMedia();
    all.unshift(saved);
    setP2Local('event_media', all);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline && isValidPhase2Uuid(saved.event_id)) {
      if (client) {
        try {
          const { error } = await client.from('event_media').upsert(saved);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/event_media', { method: 'POST', headers, body: JSON.stringify(saved) });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud && isValidPhase2Uuid(saved.event_id)) {
      offlineSync.queueOfflineAction('event_media', 'insert', saved);
    }
    return { media: saved, syncedToCloud };
  }

  public async deleteEventMediaAsync(id: string): Promise<boolean> {
    const current = this.getEventMedia();
    const target = current.find((m) => m.id === id);
    const candidateAssets = target ? collectEntityAssetUrls(target) : [];
    setP2Local('event_media', current.filter((m) => m.id !== id));
    await this.clearPendingQueueForTableId('event_media', id);
    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(id) && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { error } = await client.from('event_media').delete().eq('id', id);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('event_media', 'delete', { id });
    }
    await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);
    return true;
  }

  public getEventTasks(eventId?: string): any[] {
    const all = getP2Local<any[]>('event_tasks', []);
    return eventId ? all.filter((t) => t.event_id === eventId) : all;
  }

  public async saveEventTaskAsync(input: {
    id?: string;
    event_id: string;
    task_title: string;
    assigned_to?: string;
    is_completed?: boolean;
  }): Promise<{ task: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const all = this.getEventTasks();
    const idx = all.findIndex((t) => t.id === input.id);
    const saved = {
      id: input.id && isValidPhase2Uuid(input.id) ? input.id : generatePhase2Uuid(),
      event_id: input.event_id,
      task_title: String(input.task_title || 'مهمة تنظيمية').trim().slice(0, 255),
      assigned_to: input.assigned_to !== undefined ? String(input.assigned_to).trim() : (idx >= 0 ? all[idx].assigned_to : null),
      is_completed: input.is_completed !== undefined ? Boolean(input.is_completed) : (idx >= 0 ? Boolean(all[idx].is_completed) : false),
      created_at: idx >= 0 ? all[idx].created_at : now,
    };
    if (idx >= 0) all[idx] = saved;
    else all.unshift(saved);
    setP2Local('event_tasks', all);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline && isValidPhase2Uuid(saved.event_id)) {
      if (client) {
        try {
          const { error } = await client.from('event_tasks').upsert(saved);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/event_tasks', { method: 'POST', headers, body: JSON.stringify(saved) });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud && isValidPhase2Uuid(saved.event_id)) {
      offlineSync.queueOfflineAction('event_tasks', idx >= 0 ? 'update' : 'insert', saved);
    }
    return { task: saved, syncedToCloud };
  }

  public async toggleEventTaskAsync(id: string): Promise<boolean> {
    const all = this.getEventTasks();
    const target = all.find((t) => t.id === id);
    if (!target) return false;
    await this.saveEventTaskAsync({
      ...target,
      is_completed: !target.is_completed,
    });
    return !target.is_completed;
  }

  public async deleteEventTaskAsync(id: string): Promise<boolean> {
    setP2Local('event_tasks', this.getEventTasks().filter((t) => t.id !== id));
    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(id) && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { error } = await client.from('event_tasks').delete().eq('id', id);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('event_tasks', 'delete', { id });
    }
    return true;
  }

  // ==============================================================================
  // 9. القضايا الاجتماعية وإصلاح ذات البين (Social Cases & Mediation)
  // ==============================================================================
  public getSocialCases(): SocialCase[] {
    return getP2Local<SocialCase[]>('social_cases', []);
  }

  private async persistSocialCaseToCloud(saved: SocialCase, isUpdate: boolean): Promise<boolean> {
    const dbStatus =
      saved.status === 'new'
        ? 'received'
        : saved.status === 'evaluation' || saved.status === 'processing'
          ? 'under_study'
          : saved.status === 'mediation'
            ? 'mediation_active'
            : saved.status === 'pending_action'
              ? 'referred'
              : saved.status;
    const payload = {
      id: isValidPhase2Uuid(saved.id) ? saved.id : generatePhase2Uuid(),
      file_number: saved.case_number,
      case_type: saved.type,
      general_location: saved.general_location,
      priority: saved.priority,
      status: dbStatus,
      case_summary: saved.notes || saved.type,
      mediation_details: saved.mediation?.agreements?.join('\n') || '',
      agreement_reached: Boolean(saved.mediation?.final_result),
      lead_mediator: saved.assigned_officer,
      sessions_count: saved.mediation?.sessions?.length || 0,
      created_at: saved.created_at,
      updated_at: saved.updated_at,
    };

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;

    if (isOnline && client) {
      try {
        const { error } = await client.from('social_cases').upsert(payload);
        if (!error) synced = true;
      } catch {}
    }

    if (!synced && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/social_cases', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        if (res.ok) synced = true;
      } catch {}
    }

    if (!synced) {
      offlineSync.queueOfflineAction('social_cases', isUpdate ? 'update' : 'insert', payload);
    }
    return synced;
  }

  public saveSocialCase(caseData: Partial<SocialCase> & { type: string }): SocialCase {
    const list = this.getSocialCases();
    const idx = list.findIndex((c) => c.id === caseData.id);
    const now = new Date().toISOString();
    const isUpdate = idx >= 0;
    let saved: SocialCase;

    if (idx >= 0) {
      saved = { ...list[idx], ...caseData, updated_at: now };
      list[idx] = saved;
      dbService.logAction('update', 'page', saved.id, `تحديث قضية ${saved.case_number}`, { status: saved.status });
    } else {
      const code = caseData.case_number || `CASE-${new Date().getFullYear()}-${String(list.length + 1).padStart(4, '0')}`;
      saved = {
        id: caseData.id && isValidPhase2Uuid(caseData.id) ? caseData.id : generatePhase2Uuid(),
        case_number: code,
        type: caseData.type,
        general_location: caseData.general_location || 'منطقة معتمدة',
        start_date: caseData.start_date || now.split('T')[0],
        priority: caseData.priority || 'medium',
        status: caseData.status || 'new',
        assigned_officer: caseData.assigned_officer || 'باحث اجتماعي معتمد',
        team: caseData.team || ['باحث مختص', 'مصلح اجتماعي'],
        actions_taken: caseData.actions_taken || [{ date: now.split('T')[0], action: 'استلام القضية وتسجيلها', by: 'النظام' }],
        notes: caseData.notes || '',
        follow_up_date: caseData.follow_up_date,
        mediation: caseData.mediation || { sessions: [], agreements: [] },
        created_at: now,
        updated_at: now,
      };
      list.unshift(saved);
      dbService.logAction('create', 'page', saved.id, `تسجيل قضية ${code}`, { priority: saved.priority });
      this.addNotification('قضية اجتماعية جديدة', `تم قيد القضية ${code} للمتابعة`, 'case', '/admin/social-cases');
    }

    setP2Local('social_cases', list);
    void this.persistSocialCaseToCloud(saved, isUpdate);
    return saved;
  }

  public async saveSocialCaseAsync(
    caseData: Partial<SocialCase> & { type: string }
  ): Promise<{ socialCase: SocialCase; syncedToCloud: boolean }> {
    const isUpdate = Boolean(caseData.id && this.getSocialCases().some((c) => c.id === caseData.id));
    const socialCase = this.saveSocialCase(caseData);
    const syncedToCloud = await this.persistSocialCaseToCloud(socialCase, isUpdate);
    return { socialCase, syncedToCloud };
  }

  public getCaseUpdates(caseId?: string): any[] {
    const all = getP2Local<any[]>('case_updates', []);
    return caseId ? all.filter((u) => u.case_id === caseId) : all;
  }

  public getCaseDocuments(caseId?: string): any[] {
    const all = getP2Local<any[]>('case_documents', []);
    return caseId ? all.filter((d) => d.case_id === caseId) : all;
  }

  public getMediationSessions(caseId?: string): any[] {
    const all = getP2Local<any[]>('mediation_sessions', []);
    return caseId ? all.filter((s) => s.case_id === caseId) : all;
  }

  public getMediationOutcomes(caseId?: string): any[] {
    const all = getP2Local<any[]>('mediation_outcomes', []);
    return caseId ? all.filter((o) => o.case_id === caseId) : all;
  }

  public getCaseReferrals(caseId?: string): any[] {
    const all = getP2Local<any[]>('referrals', []);
    return caseId ? all.filter((r) => r.case_id === caseId) : all;
  }

  public async addCaseUpdateAsync(caseId: string, updateText: string, authorName = 'الباحث المختص'): Promise<boolean> {
    const now = new Date().toISOString();
    const row = {
      id: generatePhase2Uuid(),
      case_id: caseId,
      action_taken: updateText,
      officer_name: authorName,
      created_at: now,
    };
    const all = getP2Local<any[]>('case_updates', []);
    all.push(row);
    setP2Local('case_updates', all);

    const list = this.getSocialCases();
    const target = list.find((c) => c.id === caseId);
    if (target) {
      target.actions_taken.push({ date: now.split('T')[0], action: updateText, by: authorName });
      target.updated_at = now;
      setP2Local('social_cases', list);
    }

    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(caseId)) {
      try {
        const { error } = await client.from('case_updates').insert(row);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/case_updates', { method: 'POST', headers, body: JSON.stringify(row) });
        if (res.ok) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(caseId)) {
      offlineSync.queueOfflineAction('case_updates', 'insert', row);
    }
    return synced;
  }

  public async addCaseDocumentAsync(caseId: string, title: string, fileUrl: string, docType = 'report'): Promise<boolean> {
    const now = new Date().toISOString();
    const row = {
      id: generatePhase2Uuid(),
      case_id: caseId,
      document_title: title,
      file_url: fileUrl,
      is_confidential: docType === 'confidential',
      created_at: now,
    };
    const all = getP2Local<any[]>('case_documents', []);
    all.unshift(row);
    setP2Local('case_documents', all);

    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(caseId)) {
      try {
        const { error } = await client.from('case_documents').insert(row);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/case_documents', { method: 'POST', headers, body: JSON.stringify(row) });
        if (res.ok) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(caseId)) {
      offlineSync.queueOfflineAction('case_documents', 'insert', row);
    }
    return synced;
  }

  public async addMediationSessionAsync(
    caseId: string,
    session: { date: string; mediator: string; minutes: string; outcome?: string }
  ): Promise<boolean> {
    const now = new Date().toISOString();
    const existing = this.getMediationSessions(caseId);
    const fullSummary = session.outcome?.trim()
      ? `${session.minutes.trim()}\nالمخرجات: ${session.outcome.trim()}`
      : session.minutes.trim();
    const row = {
      id: generatePhase2Uuid(),
      case_id: caseId,
      session_date: session.date || now.slice(0, 10),
      session_number: existing.length + 1,
      mediator_name: session.mediator || 'لجنة الصلح',
      summary: fullSummary,
      parties_present: true,
      created_at: now,
    };
    const all = getP2Local<any[]>('mediation_sessions', []);
    all.unshift(row);
    setP2Local('mediation_sessions', all);

    const list = this.getSocialCases();
    const target = list.find((c) => c.id === caseId);
    if (target) {
      const currentMed = target.mediation || { sessions: [], agreements: [] };
      currentMed.sessions.unshift({
        date: row.session_date,
        mediator: row.mediator_name,
        minutes: row.summary,
        outcome: session.outcome?.trim() || undefined,
      });
      target.mediation = currentMed;
      target.status = 'mediation';
      target.updated_at = now;
      setP2Local('social_cases', list);
      void this.persistSocialCaseToCloud(target, true);
    }

    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(caseId)) {
      try {
        const { error } = await client.from('mediation_sessions').insert(row);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/mediation_sessions', { method: 'POST', headers, body: JSON.stringify(row) });
        if (res.ok) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(caseId)) {
      offlineSync.queueOfflineAction('mediation_sessions', 'insert', row);
    }
    return synced;
  }

  public async saveMediationOutcomeAsync(
    caseId: string,
    agreementTerms: string,
    outcomeStatus: 'successful' | 'partial' | 'unresolved' | 'resolved' = 'successful'
  ): Promise<boolean> {
    const now = new Date().toISOString();
    const dbOutcomeStatus =
      outcomeStatus === 'resolved'
        ? 'successful'
        : outcomeStatus === 'partial' || outcomeStatus === 'unresolved'
          ? outcomeStatus
          : 'successful';
    const row = {
      id: generatePhase2Uuid(),
      case_id: caseId,
      reconciliation_terms: agreementTerms,
      signed_by_parties: true,
      outcome_status: dbOutcomeStatus,
      created_at: now,
    };
    const all = getP2Local<any[]>('mediation_outcomes', []);
    all.unshift(row);
    setP2Local('mediation_outcomes', all);

    const list = this.getSocialCases();
    const target = list.find((c) => c.id === caseId);
    if (target) {
      const currentMed = target.mediation || { sessions: [], agreements: [] };
      currentMed.agreements.push(agreementTerms);
      currentMed.final_result =
        dbOutcomeStatus === 'successful'
          ? 'تم الصلح وتوثيق الاتفاق'
          : dbOutcomeStatus === 'partial'
            ? 'اتفاق جزئي قيد المتابعة'
            : 'تعذر التوصل إلى صلح';
      target.mediation = currentMed;
      if (dbOutcomeStatus === 'successful') target.status = 'resolved';
      target.updated_at = now;
      setP2Local('social_cases', list);
      void this.persistSocialCaseToCloud(target, true);
    }

    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(caseId)) {
      try {
        const { error } = await client.from('mediation_outcomes').insert(row);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/mediation_outcomes', { method: 'POST', headers, body: JSON.stringify(row) });
        if (res.ok) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(caseId)) {
      offlineSync.queueOfflineAction('mediation_outcomes', 'insert', row);
    }
    return synced;
  }

  public async addCaseReferralAsync(
    caseId: string,
    entityName: string,
    entityId?: string,
    reason = ''
  ): Promise<boolean> {
    const now = new Date().toISOString();
    const row = {
      id: generatePhase2Uuid(),
      case_id: caseId,
      referred_to_entity_id: entityId && isValidPhase2Uuid(entityId) ? entityId : null,
      entity_name: entityName,
      referral_reason: reason,
      status: 'pending',
      created_at: now,
    };
    const all = getP2Local<any[]>('referrals', []);
    all.unshift(row);
    setP2Local('referrals', all);

    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(caseId)) {
      try {
        const { error } = await client.from('referrals').insert(row);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/referrals', { method: 'POST', headers, body: JSON.stringify(row) });
        if (res.ok) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(caseId)) {
      offlineSync.queueOfflineAction('referrals', 'insert', row);
    }
    return synced;
  }

  // ==============================================================================
  // 10. دليل المجتمع (Community Directory)
  // ==============================================================================
  private async persistShadowExtMeta(
    settingKey: 'knowledge_documents_ext_meta' | 'community_entities_ext_meta' | 'impact_stories_ext_meta',
    id: string,
    extra: Record<string, any>
  ): Promise<void> {
    const now = new Date().toISOString();
    const currentMap = getP2Local<Record<string, any>>(settingKey, {});
    const nextMap = {
      ...currentMap,
      [id]: {
        ...(currentMap[id] || {}),
        ...extra,
      },
    };
    setP2Local(settingKey, nextMap);

    const payload = {
      key: settingKey,
      value: nextMap,
      category: 'system_ext_meta',
      description: `بيانات موسعة مكملة لـ ${settingKey}`,
      updated_at: now,
    };
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (!isOnline) {
      offlineSync.queueOfflineAction('site_settings', 'update', { id: settingKey, ...payload });
      return;
    }
    let ok = false;
    if (client) {
      try {
        const { error } = await client.from('site_settings').upsert(payload, { onConflict: 'key' });
        if (!error) ok = true;
      } catch {}
    }
    if (!ok) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/site_settings', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        if (res.ok) ok = true;
      } catch {}
    }
    if (!ok) {
      offlineSync.queueOfflineAction('site_settings', 'update', { id: settingKey, ...payload });
    }
  }

  public getCommunityDirectory(): CommunityDirectoryEntry[] {
    const extMeta = getP2Local<Record<string, any>>('community_entities_ext_meta', {});
    return getP2Local<CommunityDirectoryEntry[]>('community_entities', []).map((item) => {
      const extra = item?.id ? extMeta[String(item.id)] : null;
      if (!extra || typeof extra !== 'object') return item;
      return {
        ...item,
        notes: item.notes || extra.notes || '',
        cooperation_areas:
          Array.isArray(item.cooperation_areas) && item.cooperation_areas.length > 0
            ? item.cooperation_areas
            : (extra.cooperation_areas || []),
        initiatives_involved:
          Array.isArray(item.initiatives_involved) && item.initiatives_involved.length > 0
            ? item.initiatives_involved
            : (extra.initiatives_involved || []),
        last_contact_date: item.last_contact_date || extra.last_contact_date,
      };
    });
  }

  private async persistCommunityEntryToCloud(saved: CommunityDirectoryEntry, isUpdate: boolean): Promise<boolean> {
    const resolvedId = isValidPhase2Uuid(saved.id) ? saved.id : generatePhase2Uuid();
    const corePayload = {
      id: resolvedId,
      name: saved.name,
      entity_type: saved.entity_type,
      field: saved.field,
      location: saved.general_location,
      contact_phone: saved.contact_phone?.trim() || null,
      contact_email: saved.contact_email?.trim() || null,
      is_verified: saved.is_verified !== false,
      created_at: saved.created_at,
    };
    const fullPayload = {
      ...corePayload,
      notes: saved.notes || '',
      cooperation_areas: Array.isArray(saved.cooperation_areas) ? saved.cooperation_areas : [],
      initiatives_involved: Array.isArray(saved.initiatives_involved) ? saved.initiatives_involved : [],
      last_contact_date: saved.last_contact_date || null,
    };

    await this.persistShadowExtMeta('community_entities_ext_meta', resolvedId, {
      notes: fullPayload.notes,
      cooperation_areas: fullPayload.cooperation_areas,
      initiatives_involved: fullPayload.initiatives_involved,
      last_contact_date: fullPayload.last_contact_date,
    });

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;

    if (isOnline && client) {
      try {
        let { error } = await client.from('community_entities').upsert(fullPayload);
        if (error && /(notes|cooperation_areas|initiatives_involved|last_contact_date|PGRST204|column)/i.test(error.message || '')) {
          const retry = await client.from('community_entities').upsert(corePayload);
          error = retry.error;
        }
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/community_entities', {
          method: 'POST',
          headers,
          body: JSON.stringify(fullPayload),
        });
        if (res.ok) synced = true;
      } catch {}
    }
    if (!synced) {
      offlineSync.queueOfflineAction('community_entities', isUpdate ? 'update' : 'insert', fullPayload);
    }
    return synced;
  }

  public saveCommunityEntry(entry: Partial<CommunityDirectoryEntry> & { name: string; entity_type: CommunityDirectoryEntry['entity_type'] }): CommunityDirectoryEntry {
    const list = this.getCommunityDirectory();
    const idx = list.findIndex((e) => e.id === entry.id);
    const isUpdate = idx >= 0;
    let saved: CommunityDirectoryEntry;

    if (idx >= 0) {
      saved = { ...list[idx], ...entry };
      list[idx] = saved;
    } else {
      saved = {
        id: entry.id && isValidPhase2Uuid(entry.id) ? entry.id : generatePhase2Uuid(),
        name: entry.name,
        entity_type: entry.entity_type,
        field: entry.field || 'العمل الاجتماعي والإصلاح',
        general_location: entry.general_location || 'غير محدد',
        contact_phone: entry.contact_phone || '',
        contact_email: entry.contact_email || '',
        cooperation_areas: entry.cooperation_areas || [],
        initiatives_involved: entry.initiatives_involved || [],
        last_contact_date: entry.last_contact_date || new Date().toISOString().split('T')[0],
        is_verified: entry.is_verified !== undefined ? entry.is_verified : true,
        notes: entry.notes || '',
        created_at: new Date().toISOString(),
      };
      list.unshift(saved);
    }
    setP2Local('community_entities', list);
    void this.persistCommunityEntryToCloud(saved, isUpdate);
    return saved;
  }

  public async saveCommunityEntryAsync(
    entry: Partial<CommunityDirectoryEntry> & { name: string; entity_type: CommunityDirectoryEntry['entity_type'] }
  ): Promise<{ entry: CommunityDirectoryEntry; syncedToCloud: boolean }> {
    const isUpdate = Boolean(entry.id && this.getCommunityDirectory().some((e) => e.id === entry.id));
    const saved = this.saveCommunityEntry(entry);
    const syncedToCloud = await this.persistCommunityEntryToCloud(saved, isUpdate);
    return { entry: saved, syncedToCloud };
  }

  public async toggleCommunityVerifyAsync(id: string): Promise<{ found: boolean; is_verified: boolean; syncedToCloud: boolean }> {
    const list = this.getCommunityDirectory();
    const target = list.find((e) => e.id === id);
    if (!target) return { found: false, is_verified: false, syncedToCloud: false };
    target.is_verified = !target.is_verified;
    setP2Local('community_entities', list);
    const syncedToCloud = await this.persistCommunityEntryToCloud(target, true);
    return { found: true, is_verified: target.is_verified, syncedToCloud };
  }

  public async deleteCommunityEntryAsync(id: string): Promise<{ deleted: boolean; syncedToCloud: boolean }> {
    const list = this.getCommunityDirectory();
    const filtered = list.filter((e) => e.id !== id);
    setP2Local('community_entities', filtered);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;

    if (isOnline && client && isValidPhase2Uuid(id)) {
      try {
        const { error } = await client.from('community_entities').delete().eq('id', id);
        if (!error) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/community_entities/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers,
        });
        if (res.ok) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('community_entities', 'delete', { id });
    }
    return { deleted: true, syncedToCloud };
  }

  // ==============================================================================
  // 11. العمل الميداني (Field Work)
  // ==============================================================================
  public getFieldTasks(): FieldTask[] {
    const list = getP2Local<FieldTask[]>('field_tasks', []);
    return (list || []).map((t) => ({
      ...t,
      is_visible: t.is_visible !== false,
    }));
  }

  public saveFieldTask(task: Partial<FieldTask> & { title: string; assigned_to: string }): FieldTask {
    const list = this.getFieldTasks();
    const idx = list.findIndex((t) => t.id === task.id);
    const isUpdate = idx >= 0;
    const now = new Date().toISOString();
    let saved: FieldTask;

    if (isUpdate) {
      saved = {
        ...list[idx],
        ...task,
        is_visible: task.is_visible !== undefined ? task.is_visible : list[idx].is_visible !== false,
        updated_at: now,
      };
      list[idx] = saved;
      dbService.logAction('update', 'page', saved.id, saved.title, { module: 'field_tasks' });
    } else {
      const code = task.task_code || `TSK-${Date.now().toString().slice(-5)}`;
      const taskId = task.id && isValidPhase2Uuid(task.id) ? task.id : generatePhase2Uuid();
      saved = {
        id: taskId,
        task_code: code,
        title: task.title,
        description: task.description || '',
        assigned_to: task.assigned_to,
        location: task.location || 'الموقع الميداني',
        scheduled_date: task.scheduled_date || now.slice(0, 10),
        status: task.status || 'pending',
        visit_notes: task.visit_notes || '',
        form_submissions: task.form_submissions || {},
        attachments: task.attachments || [],
        is_visible: task.is_visible !== false,
        created_at: now,
        updated_at: now,
      };
      list.unshift(saved);
      dbService.logAction('create', 'page', saved.id, saved.title, { module: 'field_tasks' });
    }

    setP2Local('field_tasks', list);

    const { full, core } = buildFieldTaskDbPayloads(saved, now);
    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          let { error } = await client.from('field_tasks').upsert(full);
          if (error && /(is_visible|PGRST204|column)/i.test(error.message || '')) {
            const retry = await client.from('field_tasks').upsert(core);
            error = retry.error;
          }
          if (error) {
            const headers = await this.getApiAuthHeaders();
            await fetch('/api/content/field_tasks', {
              method: 'POST',
              headers,
              body: JSON.stringify(saved),
            });
          }
        } catch (err) {
          console.warn('تنبيه أثناء حفظ المهمة الميدانية في Supabase:', err);
        }
      })();
    }
    offlineSync.queueOfflineAction('field_tasks', isUpdate ? 'update' : 'insert', full);

    return saved;
  }

  public toggleFieldTaskVisibility(id: string, isVisible?: boolean): boolean {
    const list = this.getFieldTasks();
    const target = list.find((t) => t.id === id);
    if (!target) return false;

    const current = target.is_visible !== false;
    const nextVis = isVisible !== undefined ? isVisible : !current;
    target.is_visible = nextVis;
    target.updated_at = new Date().toISOString();
    setP2Local('field_tasks', list);

    dbService.logAction('update', 'page', id, `تعديل ظهور المهمة الميدانية (${target.title}): ${nextVis ? 'إظهار' : 'إخفاء'}`, {
      is_visible: nextVis,
    });

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          const { error } = await client
            .from('field_tasks')
            .update({ is_visible: nextVis, updated_at: target.updated_at })
            .eq('id', id);
          if (error) {
            const headers = await this.getApiAuthHeaders();
            await fetch(`/api/content/field_tasks/${id}`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ is_visible: nextVis }),
            });
          }
        } catch {}
      })();
    }

    return nextVis;
  }

  public async deleteFieldTask(id: string): Promise<boolean> {
    const list = this.getFieldTasks();
    const target = list.find((t) => t.id === id);
    if (!target) return false;

    setP2Local('field_tasks', list.filter((t) => t.id !== id));
    dbService.logAction('delete', 'page', id, target.title, { module: 'field_tasks' });

    const client = getSupabaseClient();
    const headers = await this.getApiAuthHeaders();
    let cloudDeleted = false;

    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        if (isValidPhase2Uuid(id)) {
          const { data, error } = await client.from('field_tasks').delete().eq('id', id).select('id');
          if (!error && Array.isArray(data) && data.length > 0) {
            cloudDeleted = true;
          }
        }
        if (!cloudDeleted) {
          const apiRes = await fetch(`/api/content/field_tasks/${id}`, { method: 'DELETE', headers });
          if (apiRes.ok) cloudDeleted = true;
        }
      } catch {
        try {
          const apiRes = await fetch(`/api/content/field_tasks/${id}`, { method: 'DELETE', headers });
          if (apiRes.ok) cloudDeleted = true;
        } catch {}
      }
    } else {
      try {
        const apiRes = await fetch(`/api/content/field_tasks/${id}`, { method: 'DELETE', headers });
        if (apiRes.ok) cloudDeleted = true;
      } catch {}
    }

    try {
      const existing = await localDb.sync_queue.filter((q) => q.table === 'field_tasks' && q.data?.id === id).toArray();
      if (existing.length > 0) {
        await localDb.sync_queue.bulkDelete(existing.map((q) => q.id!));
      }
    } catch {}

    if (!cloudDeleted) {
      offlineSync.queueOfflineAction('field_tasks', 'delete', { id });
    }

    return true;
  }

  // --- النماذج الميدانية واستجاباتها وسجل الزيارات (field_forms, field_submissions, field_visits) ---
  public getFieldForms(): any[] {
    return getP2Local<any[]>('field_forms', []);
  }

  public async saveFieldFormAsync(input: {
    id?: string;
    form_title: string;
    form_schema: Record<string, any>;
    is_active?: boolean;
  }): Promise<{ form: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const list = this.getFieldForms();
    const idx = list.findIndex((f) => f.id === input.id);
    const saved = {
      id: input.id && isValidPhase2Uuid(input.id) ? input.id : generatePhase2Uuid(),
      form_title: String(input.form_title || 'نموذج تقييم ميداني').trim().slice(0, 255),
      form_schema: input.form_schema && typeof input.form_schema === 'object' ? input.form_schema : { fields: [] },
      is_active: input.is_active !== false,
      created_at: idx >= 0 ? list[idx].created_at : now,
    };
    if (idx >= 0) list[idx] = saved;
    else list.unshift(saved);
    setP2Local('field_forms', list);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline) {
      if (client) {
        try {
          const { error } = await client.from('field_forms').upsert(saved);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/field_forms', { method: 'POST', headers, body: JSON.stringify(saved) });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud) {
      offlineSync.queueOfflineAction('field_forms', idx >= 0 ? 'update' : 'insert', saved);
    }
    return { form: saved, syncedToCloud };
  }

  public async deleteFieldFormAsync(id: string): Promise<boolean> {
    setP2Local('field_forms', this.getFieldForms().filter((f) => f.id !== id));
    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(id) && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { error } = await client.from('field_forms').delete().eq('id', id);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('field_forms', 'delete', { id });
    }
    return true;
  }

  public getFieldSubmissions(taskId?: string, formId?: string): any[] {
    let list = getP2Local<any[]>('field_submissions', []);
    if (taskId) list = list.filter((s) => s.task_id === taskId);
    if (formId) list = list.filter((s) => s.form_id === formId);
    return list;
  }

  public async saveFieldSubmissionAsync(input: {
    id?: string;
    form_id?: string | null;
    task_id?: string | null;
    submitted_by?: string;
    data: Record<string, any>;
  }): Promise<{ submission: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const saved = {
      id: input.id && isValidPhase2Uuid(input.id) ? input.id : generatePhase2Uuid(),
      form_id: input.form_id && isValidPhase2Uuid(input.form_id) ? input.form_id : null,
      task_id: input.task_id && isValidPhase2Uuid(input.task_id) ? input.task_id : null,
      submitted_by: String(input.submitted_by || getStoredAuthContext().userLabel || 'الباحث الميداني').trim().slice(0, 150),
      data: input.data && typeof input.data === 'object' ? input.data : {},
      created_at: now,
    };
    const all = getP2Local<any[]>('field_submissions', []);
    all.unshift(saved);
    setP2Local('field_submissions', all);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline) {
      if (client) {
        try {
          const { error } = await client.from('field_submissions').upsert(saved);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/field_submissions', {
            method: 'POST',
            headers,
            body: JSON.stringify(saved),
          });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud) {
      offlineSync.queueOfflineAction('field_submissions', 'insert', saved);
    }
    return { submission: saved, syncedToCloud };
  }

  public getFieldVisits(taskId?: string): any[] {
    const all = getP2Local<any[]>('field_visits', []);
    return taskId ? all.filter((v) => v.task_id === taskId) : all;
  }

  public async saveFieldVisitAsync(input: {
    id?: string;
    task_id: string;
    visit_timestamp?: string;
    visitors_count?: number;
    findings?: string;
    recommendations?: string;
  }): Promise<{ visit: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const saved = {
      id: input.id && isValidPhase2Uuid(input.id) ? input.id : generatePhase2Uuid(),
      task_id: input.task_id,
      visit_timestamp: input.visit_timestamp || now,
      visitors_count: Math.max(1, Math.round(Number(input.visitors_count ?? 1) || 1)),
      findings: input.findings ? String(input.findings).trim() : '',
      recommendations: input.recommendations ? String(input.recommendations).trim() : '',
    };
    const all = this.getFieldVisits();
    all.unshift(saved);
    setP2Local('field_visits', all);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline && isValidPhase2Uuid(saved.task_id)) {
      if (client) {
        try {
          const { error } = await client.from('field_visits').upsert(saved);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/field_visits', { method: 'POST', headers, body: JSON.stringify(saved) });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud && isValidPhase2Uuid(saved.task_id)) {
      offlineSync.queueOfflineAction('field_visits', 'insert', saved);
    }
    return { visit: saved, syncedToCloud };
  }

  // ==============================================================================
  // 12. مركز الاستجابة الاجتماعية والشكاوى (Response Center)
  // ==============================================================================
  public getServiceRequests(): ServiceRequest[] {
    return getP2Local<ServiceRequest[]>('service_requests', []);
  }

  // جلب وتزامن طلبات مركز الاستجابة الاجتماعية والشكاوى الحقيقية مع Supabase
  public async fetchServiceRequestsFromSupabase(): Promise<ServiceRequest[]> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let rawReqs: any[] | null = null;
    let updatesMap = new Map<string, any[]>();

    if (isOnline && client) {
      try {
        const [{ data, error }, { data: updatesData }] = await Promise.all([
          client.from('service_requests').select('*').order('created_at', { ascending: false }),
          client.from('request_updates').select('*').order('created_at', { ascending: true }),
        ]);

        if (!error && Array.isArray(data)) {
          rawReqs = data;
          if (Array.isArray(updatesData)) {
            updatesData.forEach((u: any) => {
              if (!u.request_id) return;
              const arr = updatesMap.get(u.request_id) || [];
              arr.push(u);
              updatesMap.set(u.request_id, arr);
            });
          }
        }
      } catch (err) {
        console.warn('تنبيه أثناء قراءة طلبات الاستجابة من Supabase:', err);
      }
    }

    if (rawReqs === null && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/service_requests', { headers });
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.data)) rawReqs = json.data;
        }
      } catch {}
    }

    if (rawReqs !== null) {
      const mapped = rawReqs.map((r: any) => mapServiceRequestFromDb(r, updatesMap));
      setP2Local('service_requests', mapped);
      return mapped;
    }

    // الاحتفاظ بالطلبات الحقيقية وتطهير أي سجلات وهمية سابقة فقط
    const cached = this.getServiceRequests();
    const cleanReal = (cached || []).filter((r) => r && !String(r.id || '').startsWith('mock-'));
    if (cleanReal.length !== (cached || []).length) {
      setP2Local('service_requests', cleanReal);
    }
    return cleanReal;
  }

  private createServiceRequestRecord(req: {
    request_type: ServiceRequest['request_type'];
    applicant_name: string;
    applicant_phone: string;
    applicant_email?: string;
    subject: string;
    details: string;
    general_location: string;
  }): { newReq: ServiceRequest; dbPayload: Record<string, any> } {
    const list = this.getServiceRequests();
    const year = new Date().getFullYear();
    const existingRefs = new Set(list.map((r) => String(r.reference_number || '').toUpperCase()));
    const randCode = () => String(Math.floor(100000 + Math.random() * 900000));
    let ref = `REQ-${year}-${randCode()}`;
    while (existingRefs.has(ref.toUpperCase())) {
      ref = `REQ-${year}-${randCode()}`;
    }
    const now = new Date().toISOString();
    const reqUuid = generatePhase2Uuid();

    const newReq: ServiceRequest = {
      id: reqUuid,
      reference_number: ref,
      request_type: req.request_type,
      applicant_name: req.applicant_name,
      applicant_phone: req.applicant_phone,
      applicant_email: req.applicant_email,
      subject: req.subject,
      details: req.details,
      general_location: req.general_location,
      status: 'received',
      action_history: [{ date: now.split('T')[0], action: 'استلام الطلب وإحالته للمراجعة الأولية' }],
      created_at: now,
      updated_at: now,
    };

    list.unshift(newReq);
    setP2Local('service_requests', list);

    const dbPayload = {
      id: reqUuid,
      reference_number: ref,
      request_type: req.request_type,
      applicant_name: req.applicant_name,
      applicant_phone: req.applicant_phone,
      applicant_email: req.applicant_email || null,
      subject: req.subject,
      details: req.details,
      general_location: req.general_location,
      status: 'new',
      created_at: now,
      updated_at: now,
    };

    dbService.logAction('create', 'page', newReq.id, `طلب وارد رقم ${ref}`, { type: req.request_type });
    this.addNotification('طلب وارد في مركز الاستجابة', `طلب جديد (${ref}): ${req.subject}`, 'request', '/admin/response-center');
    return { newReq, dbPayload };
  }

  private async persistServiceRequestToCloud(dbPayload: Record<string, any>): Promise<boolean> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;
    if (isOnline && client) {
      try {
        const { error } = await client.from('service_requests').insert(dbPayload);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && isOnline) {
      try {
        const res = await fetch('/api/content/service_requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dbPayload),
        });
        if (res.ok) synced = true;
      } catch {}
    }
    if (!synced) {
      offlineSync.queueOfflineAction('service_requests', 'insert', dbPayload);
    }
    return synced;
  }

  public submitServiceRequest(req: {
    request_type: ServiceRequest['request_type'];
    applicant_name: string;
    applicant_phone: string;
    applicant_email?: string;
    subject: string;
    details: string;
    general_location: string;
  }): ServiceRequest {
    const { newReq, dbPayload } = this.createServiceRequestRecord(req);
    void this.persistServiceRequestToCloud(dbPayload);
    return newReq;
  }

  public async submitServiceRequestAsync(req: {
    request_type: ServiceRequest['request_type'];
    applicant_name: string;
    applicant_phone: string;
    applicant_email?: string;
    subject: string;
    details: string;
    general_location: string;
  }): Promise<{ request: ServiceRequest; syncedToCloud: boolean }> {
    const { newReq, dbPayload } = this.createServiceRequestRecord(req);
    const syncedToCloud = await this.persistServiceRequestToCloud(dbPayload);
    return { request: newReq, syncedToCloud };
  }

  private async persistRequestStatusToCloud(
    target: ServiceRequest,
    status: ServiceRequest['status'],
    actionNote?: string,
    resolution?: string,
    assignedOfficer?: string
  ): Promise<boolean> {
    const now = new Date().toISOString();
    const dbStatus =
      status === 'received'
        ? 'new'
        : status === 'reviewing'
          ? 'under_review'
          : status === 'processing'
            ? 'in_action'
            : status === 'completed'
              ? 'resolved'
              : 'closed';
    const patch: Record<string, any> = {
      status: dbStatus,
      resolution_notes: resolution || target.resolution_summary || null,
      updated_at: now,
    };
    if (assignedOfficer !== undefined) {
      patch.assigned_to = assignedOfficer || null;
    }

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;

    if (isOnline && client) {
      try {
        const { error } = await client
          .from('service_requests')
          .update(patch)
          .or(`id.eq.${target.id},reference_number.eq.${target.reference_number}`);
        if (!error) synced = true;
      } catch {}
    }

    if (!synced && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/service_requests/${encodeURIComponent(target.id)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(patch),
        });
        if (res.ok) synced = true;
      } catch {}
    }

    if (actionNote && isOnline) {
      const updateRow = {
        id: generatePhase2Uuid(),
        request_id: isValidPhase2Uuid(target.id) ? target.id : null,
        status_change: actionNote,
        note: resolution || '',
        created_by: assignedOfficer || 'إدارة مركز الاستجابة',
        created_at: now,
      };
      let noteSaved = false;
      if (client && updateRow.request_id) {
        try {
          const { error } = await client.from('request_updates').insert(updateRow);
          if (!error) noteSaved = true;
        } catch {}
      }
      if (!noteSaved && updateRow.request_id) {
        try {
          const headers = await this.getApiAuthHeaders();
          await fetch('/api/content/request_updates', {
            method: 'POST',
            headers,
            body: JSON.stringify(updateRow),
          });
        } catch {}
      }
    }

    if (!synced) {
      offlineSync.queueOfflineAction('service_requests', 'update', { id: target.id, ...patch });
    }
    return synced;
  }

  public updateRequestStatus(
    id: string,
    status: ServiceRequest['status'],
    actionNote?: string,
    resolution?: string,
    assignedOfficer?: string
  ): boolean {
    const list = this.getServiceRequests();
    const target = list.find((r) => r.id === id || r.reference_number === id);
    if (!target) return false;

    target.status = status;
    target.updated_at = new Date().toISOString();
    if (resolution !== undefined) target.resolution_summary = resolution;
    if (assignedOfficer !== undefined) target.assigned_officer = assignedOfficer;
    if (actionNote) {
      target.action_history.push({
        date: new Date().toISOString().split('T')[0],
        action: actionNote,
        note: resolution,
      });
    }

    setP2Local('service_requests', list);
    void this.persistRequestStatusToCloud(target, status, actionNote, resolution, assignedOfficer);
    return true;
  }

  public async updateRequestStatusAsync(
    id: string,
    status: ServiceRequest['status'],
    actionNote?: string,
    resolution?: string,
    assignedOfficer?: string
  ): Promise<{ success: boolean; syncedToCloud: boolean }> {
    const list = this.getServiceRequests();
    const target = list.find((r) => r.id === id || r.reference_number === id);
    if (!target) return { success: false, syncedToCloud: false };

    target.status = status;
    target.updated_at = new Date().toISOString();
    if (resolution !== undefined) target.resolution_summary = resolution;
    if (assignedOfficer !== undefined) target.assigned_officer = assignedOfficer;
    if (actionNote) {
      target.action_history.push({
        date: new Date().toISOString().split('T')[0],
        action: actionNote,
        note: resolution,
      });
    }
    setP2Local('service_requests', list);

    const syncedToCloud = await this.persistRequestStatusToCloud(target, status, actionNote, resolution, assignedOfficer);
    return { success: true, syncedToCloud };
  }

  // --- الشكاوى والتظلمات (Complaints & Updates) ---
  public getComplaints(): any[] {
    return getP2Local<any[]>('complaints', []);
  }

  public async fetchComplaintsAsync(): Promise<any[]> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline && client) {
      try {
        const { data, error } = await client.from('complaints').select('*').order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) {
          setP2Local('complaints', data);
          return data;
        }
      } catch {}
    }
    if (isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/complaints', { headers });
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.data)) {
            setP2Local('complaints', json.data);
            return json.data;
          }
        }
      } catch {}
    }
    return this.getComplaints();
  }

  public async saveComplaintAsync(complaint: Record<string, any>): Promise<{ complaint: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const rawStatus = String(complaint.status || 'open');
    const dbStatus =
      rawStatus === 'new'
        ? 'open'
        : rawStatus === 'in_progress' || rawStatus === 'reviewing'
          ? 'investigating'
          : rawStatus === 'closed'
            ? 'resolved'
            : ['open', 'investigating', 'resolved', 'dismissed'].includes(rawStatus)
              ? rawStatus
              : 'open';

    const saved = {
      id: complaint.id && isValidPhase2Uuid(complaint.id) ? complaint.id : generatePhase2Uuid(),
      complaint_ref: complaint.complaint_ref || complaint.tracking_code || `CMP-${Date.now().toString().slice(-6)}`,
      service_request_id:
        complaint.service_request_id && isValidPhase2Uuid(complaint.service_request_id)
          ? complaint.service_request_id
          : null,
      complainant_name: String(complaint.complainant_name || 'مشتكي').trim(),
      complainant_phone: String(complaint.complainant_phone || '').trim(),
      target_department: complaint.target_department ? String(complaint.target_department).trim() : null,
      subject: String(complaint.subject || 'شكوى مجتمعية').trim(),
      description: String(complaint.description ?? complaint.details ?? '').trim(),
      status: dbStatus,
      action_taken: complaint.action_taken ?? complaint.resolution_notes ?? null,
      created_at: complaint.created_at || now,
      updated_at: now,
    };
    const list = this.getComplaints();
    const idx = list.findIndex((c) => c.id === saved.id);
    if (idx >= 0) list[idx] = { ...list[idx], ...saved };
    else list.unshift(saved);
    setP2Local('complaints', list);

    const client = getSupabaseClient();
    let syncedToCloud = false;
    if (typeof navigator === 'undefined' || navigator.onLine) {
      if (client) {
        try {
          const { error } = await client.from('complaints').upsert(saved);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/complaints', { method: 'POST', headers, body: JSON.stringify(saved) });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud) {
      offlineSync.queueOfflineAction('complaints', idx >= 0 ? 'update' : 'insert', saved);
    }
    return { complaint: saved, syncedToCloud };
  }

  // ==============================================================================
  // 13. الشفافية والتقارير (Transparency & Reports)
  // ==============================================================================
  public getTransparencyItems(): TransparencyItem[] {
    return getP2Local<TransparencyItem[]>('transparency_items', []);
  }

  private async persistTransparencyToCloud(saved: TransparencyItem, isUpdate: boolean): Promise<boolean> {
    const now = new Date().toISOString();
    const dbRow = transparencyItemToDbReportRow(saved, now, false);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;
    if (isOnline && client) {
      try {
        const { error } = await client.from('reports').upsert(dbRow);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/transparency_items', { method: 'POST', headers, body: JSON.stringify(saved) });
        if (res.ok) synced = true;
      } catch {}
    }
    if (!synced) {
      offlineSync.queueOfflineAction('transparency_items', isUpdate ? 'update' : 'insert', saved);
    }
    return synced;
  }

  private prepareTransparencyItemLocal(
    item: Partial<TransparencyItem> & { title: string; type: TransparencyItem['type'] }
  ): { saved: TransparencyItem; isUpdate: boolean } {
    const list = this.getTransparencyItems();
    const idx = list.findIndex((t) => t.id === item.id);
    const isUpdate = idx >= 0;
    const rawFileUrl = item.file_url !== undefined ? String(item.file_url || '').trim() : undefined;
    const cleanFileUrl = rawFileUrl === '/logo-reform.svg' ? '' : rawFileUrl;
    let saved: TransparencyItem;

    if (idx >= 0) {
      const prev = list[idx];
      saved = {
        ...prev,
        ...item,
        file_url: cleanFileUrl !== undefined ? cleanFileUrl : (prev.file_url === '/logo-reform.svg' ? '' : prev.file_url || ''),
        verified_by: item.verified_by !== undefined ? (item.verified_by.trim() || 'إدارة الحوكمة والتدقيق') : (prev.verified_by || 'إدارة الحوكمة والتدقيق'),
        is_public: item.is_public !== undefined ? item.is_public : prev.is_public !== false,
      };
      list[idx] = saved;
    } else {
      saved = {
        id: item.id && isValidPhase2Uuid(item.id) ? item.id : generatePhase2Uuid(),
        title: item.title,
        type: item.type,
        year: item.year || new Date().getFullYear(),
        period: item.period || 'التقرير المعتمد',
        summary: item.summary || '',
        file_url: cleanFileUrl || '',
        verified_by: item.verified_by?.trim() || 'إدارة الحوكمة والتدقيق',
        is_public: item.is_public !== undefined ? item.is_public : true,
        created_at: new Date().toISOString(),
      };
      list.unshift(saved);
    }
    setP2Local('transparency_items', list);
    return { saved, isUpdate };
  }

  public saveTransparencyItem(item: Partial<TransparencyItem> & { title: string; type: TransparencyItem['type'] }): TransparencyItem {
    const { saved, isUpdate } = this.prepareTransparencyItemLocal(item);
    void this.persistTransparencyToCloud(saved, isUpdate);
    return saved;
  }

  public async saveTransparencyItemAsync(
    item: Partial<TransparencyItem> & { title: string; type: TransparencyItem['type'] }
  ): Promise<{ item: TransparencyItem; syncedToCloud: boolean }> {
    const { saved, isUpdate } = this.prepareTransparencyItemLocal(item);
    const syncedToCloud = await this.persistTransparencyToCloud(saved, isUpdate);
    return { item: saved, syncedToCloud };
  }

  public async deleteTransparencyItemAsync(id: string): Promise<{ deleted: boolean; syncedToCloud: boolean }> {
    const list = this.getTransparencyItems();
    setP2Local('transparency_items', list.filter((t) => t.id !== id));

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline && client && isValidPhase2Uuid(id)) {
      try {
        const { error } = await client.from('reports').delete().eq('id', id);
        if (!error) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/transparency_items/${encodeURIComponent(id)}`, { method: 'DELETE', headers });
        if (res.ok) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('reports', 'delete', { id });
    }
    return { deleted: true, syncedToCloud };
  }

  public getSystemReports(): SystemReport[] {
    return getP2Local<SystemReport[]>('reports', []);
  }

  private async persistSystemReportToCloud(report: SystemReport): Promise<boolean> {
    const payload = {
      id: isValidPhase2Uuid(report.id) ? report.id : generatePhase2Uuid(),
      title: report.title,
      category: report.category,
      period: report.frequency,
      author_name: report.generated_by,
      status: 'published',
      content: report.summary,
      data_snapshot: {
        ...(report.key_metrics || {}),
        __kind: 'system_report',
        is_public: false,
      },
      created_at: report.created_at,
      updated_at: report.created_at,
    };

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let synced = false;
    if (isOnline && client) {
      try {
        const { error } = await client.from('reports').upsert(payload);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/reports', { method: 'POST', headers, body: JSON.stringify(payload) });
        if (res.ok) synced = true;
      } catch {}
    }
    if (!synced) {
      offlineSync.queueOfflineAction('reports', 'insert', payload);
    }
    return synced;
  }

  private prepareSystemReportLocal(category: SystemReport['category'], frequency: SystemReport['frequency']): SystemReport {
    const list = this.getSystemReports();
    const code = `REP-${category.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-4)}`;

    let metrics: Record<string, string | number> = {};
    let summaryText = '';

    if (category === 'projects') {
      const projs = this.getProjects();
      metrics = {
        'إجمالي المشاريع': projs.length,
        'المشاريع الجارية': projs.filter((p) => p.status === 'ongoing').length,
        'المشاريع المكتملة': projs.filter((p) => p.status === 'completed').length,
      };
      summaryText = `تقرير أداء المشاريع المؤسسية المعتمدة للمنصة.`;
    } else if (category === 'donations') {
      const confirmedDons = this.getDonations().filter((d) => isConfirmedDonation(d));
      const total = confirmedDons.reduce((sum, d) => sum + d.amount, 0);
      metrics = {
        'عدد التبرعات المؤكدة والمعتمدة': confirmedDons.length,
        'إجمالي المبالغ المعتمدة': `${total.toLocaleString('ar-SA')} ر.س`,
      };
      summaryText = `التقرير المالي لحصيلة التبرعات المحققة والمتحقق منها حصرياً من قِبل الإدارة.`;
    } else if (category === 'volunteering') {
      const apps = this.getVolunteerApplications();
      const totalHours = apps.reduce((sum, a) => sum + (a.logged_hours || 0), 0);
      metrics = {
        'إجمالي المتطوعين المسجلين': apps.length,
        'ساعات التطوع الموثقة': totalHours,
      };
      summaryText = `تقرير إنجازات منظومة التطوع وساعات العطاء الميدانية والافتراضية.`;
    } else {
      metrics = { الحالة: 'بيانات موثقة' };
      summaryText = `تقرير متابعة دوري معتمد.`;
    }

    const report: SystemReport = {
      id: generatePhase2Uuid(),
      report_code: code,
      title: `تقرير ${category} (${frequency})`,
      category,
      frequency,
      generated_by: 'مدير النظام',
      summary: summaryText,
      key_metrics: metrics,
      created_at: new Date().toISOString(),
    };

    list.unshift(report);
    setP2Local('reports', list);
    return report;
  }

  public generateReport(category: SystemReport['category'], frequency: SystemReport['frequency']): SystemReport {
    const report = this.prepareSystemReportLocal(category, frequency);
    void this.persistSystemReportToCloud(report);
    return report;
  }

  public async generateReportAsync(
    category: SystemReport['category'],
    frequency: SystemReport['frequency']
  ): Promise<{ report: SystemReport; syncedToCloud: boolean }> {
    const report = this.prepareSystemReportLocal(category, frequency);
    const syncedToCloud = await this.persistSystemReportToCloud(report);
    return { report, syncedToCloud };
  }

  public getFinancialReports(): any[] {
    return getP2Local<any[]>('financial_reports', []);
  }

  public async fetchFinancialReportsAsync(): Promise<any[]> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline && client) {
      try {
        const { data, error } = await client
          .from('financial_reports')
          .select('*')
          .order('fiscal_year', { ascending: false });
        if (!error && Array.isArray(data)) {
          setP2Local('financial_reports', data);
          return data;
        }
      } catch {}
    }
    if (isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/financial_reports', { headers });
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.data)) {
            setP2Local('financial_reports', json.data);
            return json.data;
          }
        }
      } catch {}
    }
    return this.getFinancialReports();
  }

  public async saveFinancialReportAsync(report: Record<string, any>): Promise<{ report: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const saved = {
      id: report.id && isValidPhase2Uuid(report.id) ? report.id : generatePhase2Uuid(),
      fiscal_year: Number(report.fiscal_year) || new Date().getFullYear(),
      quarter: String(report.quarter ?? report.period ?? 'سنوي').trim().slice(0, 20),
      total_revenues: Math.max(0, Number(report.total_revenues ?? report.total_revenue ?? 0) || 0),
      total_expenses: Math.max(0, Number(report.total_expenses ?? 0) || 0),
      program_expenses: Math.max(0, Number(report.program_expenses ?? 0) || 0),
      admin_expenses: Math.max(0, Number(report.admin_expenses ?? 0) || 0),
      auditor_name: report.auditor_name ? String(report.auditor_name).trim().slice(0, 200) : null,
      audit_opinion: report.audit_opinion ? String(report.audit_opinion).trim().slice(0, 100) : null,
      report_file_url: report.report_file_url ? String(report.report_file_url).trim() : null,
      is_approved: report.is_approved !== false,
      created_at: report.created_at || now,
    };
    const list = this.getFinancialReports();
    const idx = list.findIndex((r) => r.id === saved.id);
    if (idx >= 0) list[idx] = saved;
    else list.unshift(saved);
    setP2Local('financial_reports', list);

    const client = getSupabaseClient();
    let syncedToCloud = false;
    if (typeof navigator === 'undefined' || navigator.onLine) {
      if (client) {
        try {
          const { error } = await client.from('financial_reports').upsert(saved);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/financial_reports', { method: 'POST', headers, body: JSON.stringify(saved) });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud) {
      offlineSync.queueOfflineAction('financial_reports', idx >= 0 ? 'update' : 'insert', saved);
    }
    return { report: saved, syncedToCloud };
  }

  public async deleteFinancialReportAsync(id: string): Promise<{ deleted: boolean; syncedToCloud: boolean }> {
    setP2Local('financial_reports', this.getFinancialReports().filter((r) => r.id !== id));
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline && client && isValidPhase2Uuid(id)) {
      try {
        const { error } = await client.from('financial_reports').delete().eq('id', id);
        if (!error) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/financial_reports/${encodeURIComponent(id)}`, { method: 'DELETE', headers });
        if (res.ok) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('financial_reports', 'delete', { id });
    }
    return { deleted: true, syncedToCloud };
  }

  // --- تقارير وقصص الأثر وقوالب التقارير (impact_reports & report_templates) ---
  public getImpactReports(projectId?: string, initiativeId?: string): any[] {
    const extMeta = getP2Local<Record<string, any>>('impact_stories_ext_meta', {});
    let all = getP2Local<any[]>('impact_reports', []).map((r) => {
      const extra = r?.id ? extMeta[String(r.id)] : null;
      const merged = extra && typeof extra === 'object' ? { ...extra, ...r } : { ...r };
      const isVerified = Boolean(merged.is_verified);
      const consentApproved = Boolean(merged.consent_approved);
      const isPublished = Boolean(merged.is_published && isVerified && consentApproved);
      return {
        ...merged,
        story_type: merged.story_type === 'report' ? 'report' : 'story',
        beneficiary_name: merged.beneficiary_name || '',
        location: merged.location || '',
        image_url: merged.image_url || '',
        impact_maker_id: merged.impact_maker_id || null,
        story_text: merged.story_text || '',
        is_verified: isVerified,
        consent_approved: consentApproved,
        is_published: isPublished,
        verified_by: merged.verified_by || '',
        verified_at: merged.verified_at || null,
        published_at: merged.published_at || null,
      };
    });
    if (projectId) all = all.filter((r) => r.project_id === projectId);
    if (initiativeId) all = all.filter((r) => r.initiative_id === initiativeId);
    return all;
  }

  public getPublishedImpactStories(): any[] {
    return this.getImpactReports().filter(
      (r) => Boolean(r.is_verified) && Boolean(r.consent_approved) && Boolean(r.is_published)
    );
  }

  public async saveImpactReportAsync(input: {
    id?: string;
    initiative_id?: string | null;
    project_id?: string | null;
    impact_maker_id?: string | null;
    title: string;
    story_type?: 'story' | 'report';
    beneficiary_name?: string;
    location?: string;
    image_url?: string;
    beneficiaries_count?: number;
    actual_cost?: number;
    satisfaction_rate?: number | null;
    summary?: string;
    story_text?: string;
    is_verified?: boolean;
    consent_approved?: boolean;
    is_published?: boolean;
    verified_by?: string;
    verified_at?: string | null;
    published_at?: string | null;
  }): Promise<{ report: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const list = this.getImpactReports();
    const idx = list.findIndex((r) => r.id === input.id);
    const existing = idx >= 0 ? list[idx] : null;
    const resolvedId =
      input.id && isValidPhase2Uuid(input.id)
        ? input.id
        : existing?.id && isValidPhase2Uuid(existing.id)
          ? existing.id
          : generatePhase2Uuid();

    const isVerified =
      input.is_verified !== undefined ? Boolean(input.is_verified) : Boolean(existing?.is_verified);
    const consentApproved =
      input.consent_approved !== undefined
        ? Boolean(input.consent_approved)
        : Boolean(existing?.consent_approved);
    const requestedPublished =
      input.is_published !== undefined ? Boolean(input.is_published) : Boolean(existing?.is_published);
    const isPublished = Boolean(requestedPublished && isVerified && consentApproved);

    const saved = {
      id: resolvedId,
      initiative_id:
        input.initiative_id !== undefined
          ? input.initiative_id && isValidPhase2Uuid(input.initiative_id)
            ? input.initiative_id
            : null
          : existing?.initiative_id || null,
      project_id:
        input.project_id !== undefined
          ? input.project_id && isValidPhase2Uuid(input.project_id)
            ? input.project_id
            : null
          : existing?.project_id || null,
      impact_maker_id:
        input.impact_maker_id !== undefined
          ? input.impact_maker_id && isValidPhase2Uuid(input.impact_maker_id)
            ? input.impact_maker_id
            : null
          : existing?.impact_maker_id || null,
      title: String(input.title || existing?.title || 'قصة أثر تنموي').trim().slice(0, 255),
      story_type: input.story_type ?? existing?.story_type ?? 'story',
      beneficiary_name:
        input.beneficiary_name !== undefined
          ? String(input.beneficiary_name).trim().slice(0, 160)
          : existing?.beneficiary_name || '',
      location:
        input.location !== undefined ? String(input.location).trim().slice(0, 160) : existing?.location || '',
      image_url:
        input.image_url !== undefined ? String(input.image_url).trim() : existing?.image_url || '',
      beneficiaries_count: Math.max(
        0,
        Math.round(Number(input.beneficiaries_count ?? existing?.beneficiaries_count ?? 0) || 0)
      ),
      actual_cost: Math.max(0, Number(input.actual_cost ?? existing?.actual_cost ?? 0) || 0),
      satisfaction_rate:
        input.satisfaction_rate !== undefined
          ? input.satisfaction_rate !== null
            ? Number(input.satisfaction_rate)
            : null
          : existing?.satisfaction_rate ?? null,
      summary:
        input.summary !== undefined ? String(input.summary).trim() : existing?.summary || '',
      story_text:
        input.story_text !== undefined ? String(input.story_text).trim() : existing?.story_text || '',
      is_verified: isVerified,
      consent_approved: consentApproved,
      is_published: isPublished,
      verified_by:
        input.verified_by !== undefined
          ? String(input.verified_by).trim()
          : existing?.verified_by || (isVerified ? 'فريق التوثيق والحوكمة' : ''),
      verified_at:
        input.verified_at !== undefined
          ? input.verified_at
          : isVerified
            ? existing?.verified_at || now
            : null,
      published_at:
        input.published_at !== undefined
          ? input.published_at
          : isPublished
            ? existing?.published_at || now
            : null,
      created_at: existing?.created_at || now,
      updated_at: now,
    };

    if (idx >= 0) list[idx] = saved;
    else list.unshift(saved);
    setP2Local('impact_reports', list);

    const extPayload = {
      story_type: saved.story_type,
      beneficiary_name: saved.beneficiary_name,
      location: saved.location,
      image_url: saved.image_url,
      impact_maker_id: saved.impact_maker_id,
      story_text: saved.story_text,
      is_verified: saved.is_verified,
      consent_approved: saved.consent_approved,
      is_published: saved.is_published,
      verified_by: saved.verified_by,
      verified_at: saved.verified_at,
      published_at: saved.published_at,
      updated_at: saved.updated_at,
    };
    await this.persistShadowExtMeta('impact_stories_ext_meta', resolvedId, extPayload);

    const corePayload = {
      id: saved.id,
      initiative_id: saved.initiative_id,
      project_id: saved.project_id,
      title: saved.title,
      beneficiaries_count: saved.beneficiaries_count,
      actual_cost: saved.actual_cost,
      satisfaction_rate: saved.satisfaction_rate,
      summary: saved.summary || saved.story_text || '',
      created_at: saved.created_at,
    };

    const fullPayload = {
      ...corePayload,
      ...extPayload,
    };

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline) {
      if (client) {
        try {
          let { error } = await client.from('impact_reports').upsert(fullPayload);
          if (error && /(story_|beneficiary_|location|image_url|impact_maker_id|is_verified|consent_approved|is_published|verified_|published_|updated_at|PGRST204|column)/i.test(error.message || '')) {
            const retry = await client.from('impact_reports').upsert(corePayload);
            error = retry.error;
          }
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/impact_reports', {
            method: 'POST',
            headers,
            body: JSON.stringify(corePayload),
          });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud) {
      offlineSync.queueOfflineAction('impact_reports', idx >= 0 ? 'update' : 'insert', corePayload);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_p2_updated', { detail: { table: 'impact_reports' } }));
    }
    return { report: saved, syncedToCloud };
  }

  public async deleteImpactReportAsync(id: string): Promise<boolean> {
    setP2Local('impact_reports', this.getImpactReports().filter((r) => r.id !== id));
    const extMap = { ...getP2Local<Record<string, any>>('impact_stories_ext_meta', {}) };
    if (extMap[id]) {
      delete extMap[id];
      setP2Local('impact_stories_ext_meta', extMap);
    }
    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(id) && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { error } = await client.from('impact_reports').delete().eq('id', id);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(id) && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/impact_reports/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers,
        });
        if (res.ok) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('impact_reports', 'delete', { id });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('al_ijtimaiah_p2_updated', { detail: { table: 'impact_reports' } }));
    }
    return true;
  }

  public getReportTemplates(): any[] {
    return getP2Local<any[]>('report_templates', []);
  }

  public async saveReportTemplateAsync(input: {
    id?: string;
    template_name: string;
    template_type: string;
    structure: Record<string, any>;
  }): Promise<{ template: any; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const list = this.getReportTemplates();
    const idx = list.findIndex((t) => t.id === input.id);
    const saved = {
      id: input.id && isValidPhase2Uuid(input.id) ? input.id : generatePhase2Uuid(),
      template_name: String(input.template_name || 'قالب تقرير معتمد').trim().slice(0, 255),
      template_type: String(input.template_type || 'impact').trim().slice(0, 100),
      structure: input.structure && typeof input.structure === 'object' ? input.structure : {},
      created_at: idx >= 0 ? list[idx].created_at : now,
    };
    if (idx >= 0) list[idx] = saved;
    else list.unshift(saved);
    setP2Local('report_templates', list);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline) {
      if (client) {
        try {
          const { error } = await client.from('report_templates').upsert(saved);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/report_templates', { method: 'POST', headers, body: JSON.stringify(saved) });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud) {
      offlineSync.queueOfflineAction('report_templates', idx >= 0 ? 'update' : 'insert', saved);
    }
    return { template: saved, syncedToCloud };
  }

  // ==============================================================================
  // 13B. المرحلة الثالثة: مركز المعرفة، التقارير الذكية، التنبيهات الاستباقية، وسجلات البرامج
  // ==============================================================================
  public getKnowledgeDocuments(): KnowledgeDocument[] {
    const extMeta = getP2Local<Record<string, any>>('knowledge_documents_ext_meta', {});
    return getP2Local<KnowledgeDocument[]>('knowledge_documents', []).map((doc) => {
      const extra = doc?.id ? extMeta[String(doc.id)] : null;
      if (!extra || typeof extra !== 'object') return doc;
      return {
        ...doc,
        file_name: doc.file_name || extra.file_name,
        page_count: doc.page_count ?? extra.page_count,
        uploaded_by: doc.uploaded_by || extra.uploaded_by,
        access_level: doc.access_level || extra.access_level,
      };
    });
  }

  public async fetchKnowledgeDocumentsAsync(): Promise<KnowledgeDocument[]> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let raw: any[] | null = null;

    if (isOnline && client) {
      try {
        const { data, error } = await client.from('knowledge_documents').select('*').order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) raw = data;
      } catch {}
    }
    if (raw === null && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/knowledge_documents', { headers });
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.data)) raw = json.data;
        }
      } catch {}
    }
    if (raw !== null) {
      const extMeta = { ...getP2Local<Record<string, any>>('knowledge_documents_ext_meta', {}) };
      if (isOnline && client) {
        try {
          const { data: extRow } = await client
            .from('site_settings')
            .select('value')
            .eq('key', 'knowledge_documents_ext_meta')
            .maybeSingle();
          if (extRow?.value && typeof extRow.value === 'object') {
            Object.assign(extMeta, extRow.value);
            setP2Local('knowledge_documents_ext_meta', extMeta);
          }
        } catch {}
      }
      const localMap = new Map(this.getKnowledgeDocuments().map((d) => [d.id, d]));
      const mapped = raw.map((r) => {
        const extra = r?.id ? extMeta[String(r.id)] : null;
        return mapKnowledgeDocFromDb(extra ? { ...extra, ...r } : r, localMap.get(r.id));
      });
      setP2Local('knowledge_documents', mapped);
      return mapped;
    }
    return this.getKnowledgeDocuments();
  }

  public async saveKnowledgeDocAsync(
    doc: Partial<KnowledgeDocument> & { title: string }
  ): Promise<{ document: KnowledgeDocument; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const list = this.getKnowledgeDocuments();
    const idx = list.findIndex((d) => d.id === doc.id);
    const resolvedId = idx >= 0
      ? (isValidPhase2Uuid(list[idx].id) ? list[idx].id : generatePhase2Uuid())
      : (doc.id && isValidPhase2Uuid(doc.id) ? doc.id : generatePhase2Uuid());
    const saved: KnowledgeDocument = idx >= 0
      ? {
          ...list[idx],
          ...doc,
          id: resolvedId,
          file_size_kb: Number(doc.file_size_kb ?? list[idx].file_size_kb ?? 0) || 0,
        }
      : {
          id: resolvedId,
          title: doc.title,
          category: doc.category || 'guide',
          file_name: doc.file_name || `${doc.title}.pdf`,
          file_url: doc.file_url || '',
          file_type: doc.file_type || 'pdf',
          page_count: doc.page_count !== undefined ? Number(doc.page_count) : undefined,
          file_size_kb: Number(doc.file_size_kb ?? 0) || 0,
          is_verified: doc.is_verified !== undefined ? doc.is_verified : true,
          content_summary: doc.content_summary || '',
          full_text: doc.full_text || doc.content_summary || '',
          uploaded_by: doc.uploaded_by || 'إدارة المنصة',
          access_level: doc.access_level || 'staff',
          created_at: doc.created_at || now,
        };

    if (idx >= 0) list[idx] = saved;
    else list.unshift(saved);
    setP2Local('knowledge_documents', list);

    const corePayload = {
      id: resolvedId,
      title: saved.title,
      category: saved.category,
      summary: saved.content_summary,
      content_text: saved.full_text || saved.content_summary,
      file_url: saved.file_url || null,
      file_type: saved.file_type,
      file_size_kb: Math.max(0, Math.round(Number(saved.file_size_kb ?? 0) || 0)),
      is_verified: saved.is_verified !== false,
      created_at: saved.created_at,
      updated_at: now,
    };
    const fullPayload = {
      ...corePayload,
      file_name: saved.file_name || `${saved.title}.${saved.file_type}`,
      page_count: saved.page_count !== undefined && saved.page_count !== null ? Number(saved.page_count) : null,
      uploaded_by: saved.uploaded_by || 'إدارة المنصة',
      access_level: saved.access_level || 'staff',
    };

    await this.persistShadowExtMeta('knowledge_documents_ext_meta', resolvedId, {
      file_name: fullPayload.file_name,
      page_count: fullPayload.page_count,
      uploaded_by: fullPayload.uploaded_by,
      access_level: fullPayload.access_level,
    });

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline && client) {
      try {
        let { error } = await client.from('knowledge_documents').upsert(fullPayload);
        if (error && /(file_name|page_count|uploaded_by|access_level|PGRST204|column)/i.test(error.message || '')) {
          const retry = await client.from('knowledge_documents').upsert(corePayload);
          error = retry.error;
        }
        if (!error) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/knowledge_documents', {
          method: 'POST',
          headers,
          body: JSON.stringify(fullPayload),
        });
        if (res.ok) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud) {
      offlineSync.queueOfflineAction('knowledge_documents', idx >= 0 ? 'update' : 'insert', fullPayload);
    }
    return { document: saved, syncedToCloud };
  }

  public async deleteKnowledgeDocAsync(id: string): Promise<{ deleted: boolean; syncedToCloud: boolean }> {
    setP2Local('knowledge_documents', this.getKnowledgeDocuments().filter((d) => d.id !== id));
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;

    if (isOnline && client && isValidPhase2Uuid(id)) {
      try {
        const { error } = await client.from('knowledge_documents').delete().eq('id', id);
        if (!error) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/knowledge_documents/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers,
        });
        if (res.ok) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('knowledge_documents', 'delete', { id });
    }
    return { deleted: true, syncedToCloud };
  }

  public getSmartReports(): SmartReportDraft[] {
    return getP2Local<SmartReportDraft[]>('smart_reports', []);
  }

  public async fetchSmartReportsAsync(): Promise<SmartReportDraft[]> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let raw: any[] | null = null;

    if (isOnline && client) {
      try {
        const { data, error } = await client.from('reports').select('*').order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) {
          raw = data
            .filter((r: any) => r?.data_snapshot?.__kind === 'smart_report' || String(r?.category || '').startsWith('smart_report:'))
            .map((r: any) => dbReportRowToSmartReport(r));
        }
      } catch {}
    }
    if (raw === null && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/smart_reports', { headers });
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.data)) raw = json.data;
        }
      } catch {}
    }
    if (raw !== null) {
      const localMap = new Map(this.getSmartReports().map((r) => [r.id, r]));
      const mapped = raw.map((r) => mapSmartReportFromDb(r, localMap.get(r.id)));
      setP2Local('smart_reports', mapped);
      return mapped;
    }
    return this.getSmartReports();
  }

  public async saveSmartReportAsync(
    report: Partial<SmartReportDraft> & { title: string }
  ): Promise<{ report: SmartReportDraft; syncedToCloud: boolean }> {
    const now = new Date().toISOString();
    const list = this.getSmartReports();
    const idx = list.findIndex((r) => r.id === report.id);
    const saved: SmartReportDraft = idx >= 0
      ? { ...list[idx], ...report, updated_at: now }
      : {
          id: report.id && isValidPhase2Uuid(report.id) ? report.id : generatePhase2Uuid(),
          title: report.title,
          period: report.period || 'الفترة الحالية',
          scope: report.scope || 'عام',
          field: report.field || report.scope || 'العمل الاجتماعي',
          reportType: report.reportType || 'تقرير الأداء المؤسسي',
          status: report.status || 'draft',
          contentMarkdown: report.contentMarkdown || '',
          statsSnapshot: report.statsSnapshot || {},
          certifiedBy: report.certifiedBy,
          certifiedAt: report.certifiedAt,
          created_at: report.created_at || now,
          updated_at: now,
        };

    if (idx >= 0) list[idx] = saved;
    else list.unshift(saved);
    setP2Local('smart_reports', list);

    const dbRow = smartReportToDbReportRow(saved, now, false);

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline && client) {
      try {
        const { error } = await client.from('reports').upsert(dbRow);
        if (!error) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/smart_reports', { method: 'POST', headers, body: JSON.stringify(saved) });
        if (res.ok) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud) {
      offlineSync.queueOfflineAction('smart_reports', idx >= 0 ? 'update' : 'insert', saved);
    }
    return { report: saved, syncedToCloud };
  }

  public async deleteSmartReportAsync(id: string): Promise<{ deleted: boolean; syncedToCloud: boolean }> {
    setP2Local('smart_reports', this.getSmartReports().filter((r) => r.id !== id));
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline && client && isValidPhase2Uuid(id)) {
      try {
        const { error } = await client.from('reports').delete().eq('id', id);
        if (!error) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/smart_reports/${encodeURIComponent(id)}`, { method: 'DELETE', headers });
        if (res.ok) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isValidPhase2Uuid(id)) {
      offlineSync.queueOfflineAction('reports', 'delete', { id });
    }
    return { deleted: true, syncedToCloud };
  }

  public getProactiveAlerts(): ProactiveAlert[] {
    return getP2Local<ProactiveAlert[]>('proactive_alerts', []);
  }

  public async fetchProactiveAlertsAsync(): Promise<ProactiveAlert[]> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let raw: any[] | null = null;

    if (isOnline && client) {
      try {
        const { data, error } = await client.from('proactive_alerts').select('*').order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) raw = data;
      } catch {}
    }
    if (raw === null && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/proactive_alerts', { headers });
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.data)) raw = json.data;
        }
      } catch {}
    }
    if (raw !== null) {
      const mapped = raw.map((r) => mapProactiveAlertFromDb(r));
      setP2Local('proactive_alerts', mapped);
      return mapped;
    }
    return this.getProactiveAlerts();
  }

  public async saveProactiveAlertAsync(alert: ProactiveAlert): Promise<{ alert: ProactiveAlert; syncedToCloud: boolean }> {
    const list = this.getProactiveAlerts();
    const resolvedId = isValidPhase2Uuid(alert.id) ? alert.id : generatePhase2Uuid();
    const saved: ProactiveAlert = { ...alert, id: resolvedId };
    const idx = list.findIndex((a) => a.id === resolvedId || a.title === alert.title);
    if (idx >= 0) list[idx] = saved;
    else list.unshift(saved);
    setP2Local('proactive_alerts', list);

    const dbPayload = {
      id: resolvedId,
      title: saved.title,
      message: saved.description,
      severity: saved.severity,
      category: saved.category,
      related_entity_type: saved.entity_type,
      related_entity_id: isValidPhase2Uuid(saved.entity_id) ? saved.entity_id : null,
      is_resolved: Boolean(saved.is_dismissed),
      resolved_at: saved.is_dismissed ? new Date().toISOString() : null,
      created_at: saved.detected_at || new Date().toISOString(),
    };

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    if (isOnline && client) {
      try {
        const { error } = await client.from('proactive_alerts').upsert(dbPayload);
        if (!error) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud && isOnline) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/proactive_alerts', { method: 'POST', headers, body: JSON.stringify(dbPayload) });
        if (res.ok) syncedToCloud = true;
      } catch {}
    }
    if (!syncedToCloud) {
      offlineSync.queueOfflineAction('proactive_alerts', idx >= 0 ? 'update' : 'insert', dbPayload);
    }
    return { alert: saved, syncedToCloud };
  }

  public async dismissProactiveAlertAsync(alert: ProactiveAlert): Promise<{ alert: ProactiveAlert; syncedToCloud: boolean }> {
    return this.saveProactiveAlertAsync({ ...alert, is_dismissed: true });
  }

  public async reopenProactiveAlertAsync(alert: ProactiveAlert): Promise<{ alert: ProactiveAlert; syncedToCloud: boolean }> {
    return this.saveProactiveAlertAsync({ ...alert, is_dismissed: false });
  }

  // سجلات البرامج الفرعية وتفاعلات الفعاليات
  public getProjectUpdates(projectId?: string): any[] {
    const all = getP2Local<any[]>('project_updates', []);
    return projectId ? all.filter((u) => u.project_id === projectId) : all;
  }

  public async saveProjectUpdateAsync(projectId: string, title: string, content: string): Promise<boolean> {
    const row = {
      id: generatePhase2Uuid(),
      project_id: projectId,
      title,
      content,
      created_at: new Date().toISOString(),
    };
    const all = getP2Local<any[]>('project_updates', []);
    all.unshift(row);
    setP2Local('project_updates', all);

    const client = getSupabaseClient();
    let synced = false;
    if (client && isValidPhase2Uuid(projectId)) {
      try {
        const { error } = await client.from('project_updates').insert(row);
        if (!error) synced = true;
      } catch {}
    }
    if (!synced && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch('/api/content/project_updates', { method: 'POST', headers, body: JSON.stringify(row) });
        if (res.ok) synced = true;
      } catch {}
    }
    if (!synced && isValidPhase2Uuid(projectId)) {
      offlineSync.queueOfflineAction('project_updates', 'insert', row);
    }
    return synced;
  }

  public getEventRegistrations(eventId?: string): any[] {
    const all = getP2Local<any[]>('event_registrations', []).map((r) => ({
      ...r,
      status:
        r?.status === 'registered' || r?.status === 'approved'
          ? 'confirmed'
          : r?.status || 'confirmed',
    }));
    return eventId ? all.filter((r) => r.event_id === eventId) : all;
  }

  public async registerForEventAsync(input: {
    event_id: string;
    attendee_name: string;
    attendee_phone?: string;
    attendee_email?: string;
    phone?: string;
    email?: string;
  }): Promise<{ registration: any; syncedToCloud: boolean }> {
    const cleanName = String(input.attendee_name || '').trim();
    const resolvedPhone = String(input.phone ?? input.attendee_phone ?? '').trim();
    const resolvedEmail = String(input.email ?? input.attendee_email ?? '').trim() || null;
    if (!cleanName || !resolvedPhone) {
      throw new Error('يرجى إدخال اسم المشارك ورقم الجوال لإتمام التسجيل.');
    }

    const all = getP2Local<any[]>('event_registrations', []);
    const normPhone = resolvedPhone.replace(/\s+/g, '');
    const duplicate = all.find(
      (r) =>
        r.event_id === input.event_id &&
        r.status !== 'cancelled' &&
        (String(r.phone || '').replace(/\s+/g, '') === normPhone ||
          (resolvedEmail && String(r.email || '').trim().toLowerCase() === resolvedEmail.toLowerCase()))
    );
    if (duplicate) {
      throw new Error('هذا المشارك مسجل مسبقاً في هذه الفعالية.');
    }

    const events = this.getEvents();
    const targetEv = events.find((e) => e.id === input.event_id);
    if (targetEv) {
      const limit = Number(targetEv.seats_limit) || 0;
      const currentRegistered = all.filter((r) => r.event_id === input.event_id && r.status !== 'cancelled').length;
      const effectiveRegistered = Math.max(Number(targetEv.registered_seats) || 0, currentRegistered);
      if (limit > 0 && effectiveRegistered >= limit) {
        throw new Error('عذراً، اكتملت المقاعد المتاحة لهذه الفعالية.');
      }
    }

    const now = new Date().toISOString();
    const row = {
      id: generatePhase2Uuid(),
      event_id: input.event_id,
      attendee_name: cleanName,
      phone: resolvedPhone,
      email: resolvedEmail,
      status: 'confirmed',
      created_at: now,
    };
    all.unshift(row);
    setP2Local('event_registrations', all);

    if (targetEv) {
      targetEv.registered_seats = (Number(targetEv.registered_seats) || 0) + 1;
      targetEv.attendees_count = (Number(targetEv.attendees_count) || 0) + 1;
      setP2Local('events', events);
    }

    const client = getSupabaseClient();
    let syncedToCloud = false;
    if (typeof navigator === 'undefined' || navigator.onLine) {
      if (client && isValidPhase2Uuid(input.event_id)) {
        try {
          const { error } = await client.from('event_registrations').insert(row);
          if (!error) syncedToCloud = true;
        } catch {}
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/event_registrations', {
            method: 'POST',
            headers,
            body: JSON.stringify(row),
          });
          if (res.ok) syncedToCloud = true;
        } catch {}
      }
    }
    if (!syncedToCloud && isValidPhase2Uuid(input.event_id)) {
      offlineSync.queueOfflineAction('event_registrations', 'insert', row);
    }
    return { registration: row, syncedToCloud };
  }

  public async updateEventRegistrationStatusAsync(
    registrationId: string,
    nextStatus: 'confirmed' | 'attended' | 'cancelled'
  ): Promise<{ success: boolean; syncedToCloud: boolean; error?: string }> {
    const all = getP2Local<any[]>('event_registrations', []);
    const idx = all.findIndex((r) => r.id === registrationId);
    if (idx < 0) {
      return { success: false, syncedToCloud: false, error: 'سجل التسجيل غير موجود' };
    }
    const prev = all[idx];
    all[idx] = { ...prev, status: nextStatus };
    setP2Local('event_registrations', all);

    // تحديث عداد المسجلين والحضور للفعالية المرتبطة بدقة
    const events = this.getEvents();
    const ev = events.find((e) => e.id === prev.event_id);
    if (ev) {
      const eventRegs = all.filter((r) => r.event_id === prev.event_id);
      ev.registered_seats = eventRegs.filter((r) => r.status !== 'cancelled').length;
      ev.attendees_count = eventRegs.filter((r) => r.status === 'attended').length;
      setP2Local('events', events);
    }

    const client = getSupabaseClient();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    let syncedToCloud = false;
    let lastError: string | undefined;

    if (isOnline && isValidPhase2Uuid(registrationId)) {
      if (client) {
        try {
          const { error } = await client
            .from('event_registrations')
            .update({ status: nextStatus })
            .eq('id', registrationId);
          if (!error) syncedToCloud = true;
          else lastError = error.message;
        } catch (err: any) {
          lastError = err?.message;
        }
      }
      if (!syncedToCloud) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch(`/api/content/event_registrations/${encodeURIComponent(registrationId)}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ status: nextStatus }),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success !== false) syncedToCloud = true;
          else lastError = json?.error || `HTTP ${res.status}`;
        } catch (err: any) {
          lastError = err?.message || lastError;
        }
      }
    } else {
      lastError = 'لا يوجد اتصال بالإنترنت حالياً';
    }

    if (!syncedToCloud && isValidPhase2Uuid(registrationId)) {
      offlineSync.queueOfflineAction('event_registrations', 'update', { id: registrationId, status: nextStatus });
    }
    return { success: true, syncedToCloud, error: syncedToCloud ? undefined : lastError };
  }

  // ==============================================================================
  // 14. أنواع المحتوى والإعلام والتوعية (Media & Content Types Management)
  // ==============================================================================

  /**
   * إدارة أنواع المحتوى المعتمدة (كتابات، فيديو، بودكاست، إنفوجرافيك، وأنواع مخصصة)
   */
  public getContentTypes(): ContentTypeItem[] {
    const cached = getP2Local<ContentTypeItem[]>('content_types', []);
    if (!cached || cached.length === 0) {
      setP2Local('content_types', DEFAULT_CONTENT_TYPES);
      return DEFAULT_CONTENT_TYPES;
    }

    const deletedTypeKeys = getP2Local<string[]>('deleted_content_type_keys', []);
    let updated = [...cached];
    let changed = false;

    for (const defType of DEFAULT_CONTENT_TYPES) {
      const exists = updated.some((c) => c.key === defType.key || c.id === defType.id);
      if (!exists && !deletedTypeKeys.includes(defType.key)) {
        updated.push(defType);
        changed = true;
      }
    }

    if (changed) {
      setP2Local('content_types', updated);
    }

    return updated.sort((a, b) => a.orderIndex - b.orderIndex);
  }

  private async persistContentTypesToCloud(): Promise<{ syncedToCloud: boolean; error?: string }> {
    this.mediaContentTypesWriteCount += 1;
    try {
      const now = new Date().toISOString();
      const items = getP2Local<ContentTypeItem[]>('content_types', DEFAULT_CONTENT_TYPES);
      const deletedKeys = getP2Local<string[]>('deleted_content_type_keys', []);
      const valuePayload = {
        items,
        updated_at: now,
        deleted_keys: deletedKeys,
      };
      const payload = {
        key: 'media_content_types',
        value: valuePayload,
        category: 'general',
        description: 'أنواع المحتوى الإعلامي والتوعوي المعتمدة في المنصة',
        updated_at: now,
      };

      const client = getSupabaseClient();
      const isOnline = typeof navigator === 'undefined' || navigator.onLine;
      let syncedToCloud = false;
      let lastError: string | undefined;

      if (isOnline) {
        if (client) {
          try {
            await this.ensureFreshSupabaseSession();
            const { error } = await client.from('site_settings').upsert(payload, { onConflict: 'key' });
            if (!error) {
              syncedToCloud = true;
            } else {
              const { error: updErr } = await client
                .from('site_settings')
                .update({ value: valuePayload, updated_at: now })
                .eq('key', 'media_content_types');
              if (!updErr) syncedToCloud = true;
              else lastError = updErr.message || error.message;
            }
          } catch (err: any) {
            lastError = err?.message || lastError;
          }
        }

        if (!syncedToCloud) {
          try {
            const headers = await this.getApiAuthHeaders();
            const res = await fetch('/api/content/site_settings', {
              method: 'POST',
              headers,
              credentials: 'include',
              body: JSON.stringify(payload),
            });
            const json = await res.json().catch(() => ({}));
            if (res.ok && json?.success) {
              syncedToCloud = true;
            } else {
              lastError = json?.error || lastError || `HTTP ${res.status}`;
            }
          } catch (err: any) {
            lastError = err?.message || lastError;
          }
        }
      } else {
        lastError = 'لا يوجد اتصال بالإنترنت حالياً';
      }

      if (!syncedToCloud) {
        offlineSync.queueOfflineAction('site_settings', 'update', {
          id: 'media_content_types',
          ...payload,
        });
      }

      return { syncedToCloud, error: syncedToCloud ? undefined : lastError };
    } finally {
      this.mediaContentTypesWriteCount = Math.max(0, this.mediaContentTypesWriteCount - 1);
    }
  }

  public saveContentType(item: Partial<ContentTypeItem> & { name: string; key: string }): ContentTypeItem {
    this.lastLocalContentTypesMutationAt = Date.now();
    const list = this.getContentTypes();
    const normalizedKey = item.key.trim().toLowerCase().replace(/\s+/g, '-');
    const existingIndex = list.findIndex((c) => (item.id && c.id === item.id) || c.key === normalizedKey);
    let saved: ContentTypeItem;

    if (existingIndex >= 0) {
      saved = {
        ...list[existingIndex],
        ...item,
        name: item.name.trim(),
        key: list[existingIndex].key,
      };
      list[existingIndex] = saved;
    } else {
      saved = {
        id: item.id || `ct-${Date.now()}`,
        key: normalizedKey,
        name: item.name.trim(),
        icon: item.icon || 'BookOpen',
        color: item.color || 'from-blue-600 to-indigo-700',
        badgeBg: item.badgeBg || 'bg-blue-500/15 text-blue-300 border-blue-500/40',
        isVisible: item.isVisible !== undefined ? item.isVisible : true,
        orderIndex: item.orderIndex || list.length + 1,
      };
      list.push(saved);
    }

    const deletedTypeKeys = getP2Local<string[]>('deleted_content_type_keys', []);
    if (deletedTypeKeys.includes(saved.key)) {
      setP2Local(
        'deleted_content_type_keys',
        deletedTypeKeys.filter((k) => k !== saved.key)
      );
    }

    setP2Local('content_types', list);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('content_types_changed', { detail: { saved } }));
    }
    void this.persistContentTypesToCloud();
    return saved;
  }

  public deleteContentType(id: string): boolean {
    this.lastLocalContentTypesMutationAt = Date.now();
    const list = this.getContentTypes();
    const target = list.find((c) => c.id === id || c.key === id);
    if (target) {
      const deletedTypeKeys = getP2Local<string[]>('deleted_content_type_keys', []);
      if (!deletedTypeKeys.includes(target.key)) {
        deletedTypeKeys.push(target.key);
        setP2Local('deleted_content_type_keys', deletedTypeKeys);
      }
    }
    const remaining = list.filter((c) => c.id !== id && c.key !== id);
    setP2Local('content_types', remaining);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('content_types_changed', { detail: { deletedId: id } }));
    }
    void this.persistContentTypesToCloud();
    return true;
  }

  public toggleContentTypeVisibility(id: string, isVisible: boolean): boolean {
    this.lastLocalContentTypesMutationAt = Date.now();
    const list = this.getContentTypes();
    const target = list.find((c) => c.id === id || c.key === id);
    if (target) {
      target.isVisible = isVisible;
      setP2Local('content_types', list);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('content_types_changed', { detail: { updatedId: id, isVisible } }));
      }
      void this.persistContentTypesToCloud();
      return true;
    }
    return false;
  }

  public getAwarenessArticles(): AwarenessArticle[] {
    const deletedIds = getP2Local<string[]>('deleted_awareness_article_ids', []);
    const trashedArtIds = new Set(
      (getLocal<TrashItemRecord[]>('trash_bin', []) || [])
        .filter((t) => t.entity_type === 'awareness_article')
        .map((t) => t.id)
    );
    const cached = getP2Local<AwarenessArticle[]>('awareness_articles', []);
    const editorialCfg = getP2Local<Record<string, any>>('editorial_articles_config', {});
    const metaMap: Record<string, any> =
      editorialCfg?.articles_meta && typeof editorialCfg.articles_meta === 'object'
        ? editorialCfg.articles_meta
        : {};

    const normalized = (cached || [])
      .filter(
        (item) =>
          item &&
          !item.deleted_at &&
          !deletedIds.includes(item.id) &&
          !trashedArtIds.has(item.id)
      )
      .map((item) => {
        const meta = metaMap[item.id] || {};
        const authorVal = item.author || item.author_name || '';
        const isPub = item.is_published !== false && item.is_visible !== false;
        const hashtags = normalizeEditorialHashtags(
          item.hashtags !== undefined ? item.hashtags : meta.hashtags ?? meta.tags
        );
        const resolvedIsReel =
          item.is_reel !== undefined
            ? Boolean(item.is_reel)
            : meta.is_reel !== undefined
              ? Boolean(meta.is_reel)
              : undefined;
        const resolvedReelDuration = String(
          item.reel_duration ?? meta.reel_duration ?? meta.duration ?? ''
        ).trim();
        return {
          ...item,
          author: authorVal,
          author_name: authorVal,
          author_avatar: item.author_avatar || meta.author_avatar || '',
          author_role: item.author_role || meta.author_role || '',
          source_name: item.source_name || meta.source_name || meta.source || '',
          photo_credit: item.photo_credit || meta.photo_credit || '',
          hashtags,
          show_in_ticker:
            item.show_in_ticker !== undefined
              ? Boolean(item.show_in_ticker)
              : Boolean(meta.show_in_ticker),
          show_in_featured:
            item.show_in_featured !== undefined
              ? item.show_in_featured !== false
              : meta.show_in_featured !== undefined
                ? meta.show_in_featured !== false
                : true,
          ...(resolvedIsReel !== undefined ? { is_reel: resolvedIsReel } : {}),
          ...(resolvedReelDuration ? { reel_duration: resolvedReelDuration } : {}),
          is_published: isPub,
          is_visible: item.is_visible !== undefined ? item.is_visible !== false : isPub,
          is_featured: Boolean(item.is_featured),
          show_social_share: item.show_social_share !== false,
        };
      });

    const withShareIds = assignSequentialShareIds(normalized);

    return withShareIds.sort((a, b) => {
      const featDiff = (b.is_featured ? 1 : 0) - (a.is_featured ? 1 : 0);
      if (featDiff !== 0) return featDiff;
      const timeA = new Date(a.published_at || 0).getTime() || 0;
      const timeB = new Date(b.published_at || 0).getTime() || 0;
      return timeB - timeA;
    });
  }

  public getPublicAwarenessArticles(): AwarenessArticle[] {
    return this.getAwarenessArticles().filter(
      (item) => item.is_published !== false && item.is_visible !== false
    );
  }

  private buildAwarenessDbPayload(saved: AwarenessArticle): Record<string, any> {
    return {
      id: saved.id,
      share_id: saved.share_id,
      title: saved.title,
      slug: saved.slug,
      type: saved.type,
      category: saved.category,
      excerpt: saved.excerpt,
      content: saved.content,
      media_url: saved.media_url || null,
      image_url: saved.image_url || null,
      thumbnail_url: saved.thumbnail_url || null,
      author: saved.author || saved.author_name || '',
      author_avatar: saved.author_avatar || null,
      author_role: saved.author_role || null,
      source_name: saved.source_name || null,
      photo_credit: saved.photo_credit || null,
      hashtags: normalizeEditorialHashtags(saved.hashtags),
      show_in_ticker: Boolean(saved.show_in_ticker),
      show_in_featured: saved.show_in_featured !== false,
      published_at: saved.published_at,
      is_published: saved.is_published !== false,
      is_visible: saved.is_visible !== undefined ? saved.is_visible !== false : saved.is_published !== false,
      is_featured: Boolean(saved.is_featured),
      show_social_share: saved.show_social_share !== false,
      views_count: Number(saved.views_count || 0),
      updated_at: new Date().toISOString(),
    };
  }

  private async syncEditorialArticleMetaShadow(saved: AwarenessArticle): Promise<void> {
    const now = new Date().toISOString();
    const existingCfg = getP2Local<Record<string, any>>('editorial_articles_config', {});
    const existingMeta =
      existingCfg?.articles_meta && typeof existingCfg.articles_meta === 'object'
        ? existingCfg.articles_meta
        : {};
    const prevEntry =
      existingMeta[saved.id] && typeof existingMeta[saved.id] === 'object'
        ? existingMeta[saved.id]
        : {};
    const cleanTags = normalizeEditorialHashtags(saved.hashtags);
    const nextCfg = {
      ...existingCfg,
      updated_at: now,
      articles_meta: {
        ...existingMeta,
        [saved.id]: {
          ...prevEntry,
          show_in_ticker: Boolean(saved.show_in_ticker),
          show_in_featured: saved.show_in_featured !== false,
          ...(saved.is_reel !== undefined ? { is_reel: Boolean(saved.is_reel) } : {}),
          ...(saved.reel_duration !== undefined
            ? { reel_duration: String(saved.reel_duration || '').trim() }
            : prevEntry.reel_duration !== undefined
              ? { reel_duration: prevEntry.reel_duration }
              : {}),
          author_avatar: saved.author_avatar || '',
          author_role: saved.author_role || '',
          source_name: saved.source_name || '',
          source: saved.source_name || '',
          photo_credit: saved.photo_credit || '',
          hashtags: cleanTags,
          tags: cleanTags,
          updated_at: now,
        },
      },
    };
    setP2Local('editorial_articles_config', nextCfg);

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { data: remoteRow } = await client
          .from('site_settings')
          .select('value')
          .eq('key', 'editorial_articles_config')
          .maybeSingle();
        const remoteVal =
          remoteRow?.value && typeof remoteRow.value === 'object'
            ? (remoteRow.value as Record<string, any>)
            : {};
        const mergedValue = {
          ...remoteVal,
          updated_at: now,
          articles_meta: {
            ...(remoteVal.articles_meta || {}),
            ...(nextCfg.articles_meta || {}),
          },
        };
        await client.from('site_settings').upsert(
          {
            key: 'editorial_articles_config',
            value: mergedValue,
            category: 'editorial',
            description: 'بيانات التحرير والسيو وحالات النشر لمقالات المنصة',
            updated_at: now,
          },
          { onConflict: 'key' }
        );
      } catch {
        // ignore shadow persistence warning
      }
    }
  }

  private async persistAwarenessArticleToRemote(
    saved: AwarenessArticle,
    isUpdate: boolean
  ): Promise<{ success: boolean; error?: string }> {
    const dbPayload = this.buildAwarenessDbPayload(saved);
    await this.syncEditorialArticleMetaShadow(saved);
    let apiSucceeded = false;
    let apiErrorMsg: string | undefined;

    if (typeof fetch !== 'undefined' && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const headers = await this.getApiAuthHeaders();
        const endpoint = isUpdate
          ? `/api/content/awareness_articles/${encodeURIComponent(saved.id)}`
          : '/api/content/awareness_articles';
        const res = await fetch(endpoint, {
          method: isUpdate ? 'PUT' : 'POST',
          headers,
          body: JSON.stringify(dbPayload),
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success !== false) {
          apiSucceeded = true;
        } else if (json?.error) {
          apiErrorMsg = json.error;
        }
      } catch (err: any) {
        apiErrorMsg = err?.message;
      }
    }

    if (apiSucceeded) {
      return { success: true };
    }

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        let { error } = isUpdate
          ? await client.from('awareness_articles').update(dbPayload).eq('id', saved.id)
          : await client.from('awareness_articles').upsert(dbPayload);

        if (
          error &&
          /(share_id|show_social_share|is_visible|is_featured|show_in_ticker|show_in_featured|author_avatar|author_role|source_name|photo_credit|hashtags|PGRST204|column)/i.test(error.message || '')
        ) {
          const {
            share_id: _s,
            show_social_share: _sh,
            is_visible: _iv,
            is_featured: _if,
            show_in_ticker: _st,
            show_in_featured: _sf,
            author_avatar: _aa,
            author_role: _ar,
            source_name: _sn,
            photo_credit: _pc,
            hashtags: _ht,
            ...safeArticle
          } = dbPayload;
          const retry = isUpdate
            ? await client.from('awareness_articles').update(safeArticle).eq('id', saved.id)
            : await client.from('awareness_articles').upsert(safeArticle);
          error = retry.error;
        }

        if (!error) {
          return { success: true };
        }
        return { success: false, error: error.message || apiErrorMsg || 'تعذر الحفظ في قاعدة البيانات' };
      } catch (err: any) {
        return { success: false, error: err?.message || apiErrorMsg || 'تعذر الاتصال بقاعدة البيانات' };
      }
    }

    if (apiErrorMsg) {
      return { success: false, error: apiErrorMsg };
    }
    return { success: true };
  }

  public saveAwarenessArticle(
    article: Partial<AwarenessArticle> & { title: string; type: AwarenessArticle['type']; idempotencyKey?: string }
  ): AwarenessArticle {
    const fp = normalizePublishFingerprint({
      scope: 'awareness',
      type: String(article.type || 'article'),
      title: article.title,
      recordId: article.id,
    });
    const guardCheck = globalPublishGuard.tryAcquire(article.idempotencyKey, fp);
    if (!guardCheck.allowed) {
      const existing = this.getAwarenessArticles().find(
        (a) =>
          (article.id && a.id === article.id) ||
          a.title.trim().toLowerCase() === article.title.trim().toLowerCase()
      );
      if (existing) return existing;
    }

    const { idempotencyKey, ...cleanArticle } = article;
    const { saved, isUpdate } = this.prepareAndStoreAwarenessArticle(cleanArticle);
    globalPublishGuard.markSucceeded(idempotencyKey, fp);
    this.persistAwarenessArticleToRemote(saved, isUpdate).catch((err) => {
      console.warn('تنبيه أثناء حفظ المادة الإعلامية:', err);
    });
    return saved;
  }

  public async saveAwarenessArticleAsync(
    article: Partial<AwarenessArticle> & { title: string; type: AwarenessArticle['type']; idempotencyKey?: string }
  ): Promise<{ article: AwarenessArticle; success: boolean; error?: string; duplicatePrevented?: boolean }> {
    const fp = normalizePublishFingerprint({
      scope: 'awareness',
      type: String(article.type || 'article'),
      title: article.title,
      recordId: article.id,
    });
    const guardCheck = globalPublishGuard.tryAcquire(article.idempotencyKey, fp);
    if (!guardCheck.allowed) {
      const existing = this.getAwarenessArticles().find(
        (a) =>
          (article.id && a.id === article.id) ||
          a.title.trim().toLowerCase() === article.title.trim().toLowerCase()
      );
      if (existing) {
        return {
          article: existing,
          success: true,
          duplicatePrevented: true,
        };
      }
      throw new Error(guardCheck.message || 'تم منع تكرار عملية النشر تلقائياً.');
    }

    const { idempotencyKey, ...cleanArticle } = article;
    try {
      const { saved, isUpdate } = this.prepareAndStoreAwarenessArticle(cleanArticle);
      globalPublishGuard.markSucceeded(idempotencyKey, fp);
      const remoteRes = await this.persistAwarenessArticleToRemote(saved, isUpdate);
      return {
        article: saved,
        success: remoteRes.success,
        error: remoteRes.error,
      };
    } catch (err) {
      globalPublishGuard.releaseFailed(idempotencyKey);
      throw err;
    }
  }

  private prepareAndStoreAwarenessArticle(
    article: Partial<AwarenessArticle> & { title: string; type: AwarenessArticle['type'] }
  ): { saved: AwarenessArticle; isUpdate: boolean } {
    const list = this.getAwarenessArticles();
    const idx = article.id ? list.findIndex((a) => a.id === article.id) : -1;
    const isUpdate = idx >= 0;

    // توحيد النوع المخزن في قاعدة البيانات: 'reel' يُحفظ في الجدول كـ 'video' مع is_reel=true في site_settings
    const normalizedDbType: AwarenessArticle['type'] =
      String(article.type || '').trim() === 'reel' ? 'video' : article.type;
    const resolvedIsReelOnSave =
      String(article.type || '').trim() === 'reel'
        ? true
        : article.is_reel !== undefined
          ? article.is_reel
          : isUpdate
            ? list[idx].is_reel
            : undefined;
    const resolvedReelDurationOnSave =
      article.reel_duration !== undefined
        ? String(article.reel_duration || '').trim()
        : isUpdate
          ? (list[idx].reel_duration || '').trim()
          : '';

    // استخراج صورة يوتيوب عالية الدقة تلقائياً في حال وجود رابط يوتيوب وعدم تحديد صورة غلاف
    const ytId = extractYouTubeId(article.media_url);
    const autoThumbnail = ytId ? `https://img.youtube.com/vi/${ytId}/maxresdefault.jpg` : undefined;
    const rawImg = article.image_url !== undefined ? article.image_url.trim() : undefined;
    const finalImageUrl =
      rawImg && rawImg !== ''
        ? upgradeYouTubeThumbnailUrl(rawImg)
        : autoThumbnail || (isUpdate ? list[idx].image_url : undefined);

    const showSocialShare =
      article.show_social_share !== undefined
        ? article.show_social_share
        : (isUpdate && list[idx].show_social_share !== undefined ? list[idx].show_social_share : true);
    const nextShareId = list.reduce((max, a) => Math.max(max, Number(a.share_id) || 0), 0) + 1;

    const isPublished =
      article.is_published !== undefined
        ? article.is_published
        : isUpdate
          ? list[idx].is_published !== false
          : true;
    const isVisible =
      article.is_visible !== undefined
        ? article.is_visible
        : isPublished;
    const isFeatured =
      article.is_featured !== undefined
        ? Boolean(article.is_featured)
        : isUpdate
          ? Boolean(list[idx].is_featured)
          : false;
    const showInTicker =
      article.show_in_ticker !== undefined
        ? Boolean(article.show_in_ticker)
        : isUpdate
          ? Boolean(list[idx].show_in_ticker)
          : false;
    const showInFeatured =
      article.show_in_featured !== undefined
        ? article.show_in_featured !== false
        : isUpdate
          ? list[idx].show_in_featured !== false
          : true;
    const cleanHashtags =
      article.hashtags !== undefined
        ? normalizeEditorialHashtags(article.hashtags)
        : isUpdate
          ? normalizeEditorialHashtags(list[idx].hashtags)
          : [];

    let saved: AwarenessArticle;

    if (isUpdate) {
      const authorVal =
        article.author !== undefined
          ? article.author.trim()
          : (article.author_name !== undefined ? article.author_name.trim() : (list[idx].author || ''));
      saved = {
        ...list[idx],
        ...article,
        type: normalizedDbType,
        id: list[idx].id,
        share_id: list[idx].share_id || article.share_id || nextShareId,
        show_social_share: showSocialShare,
        show_in_ticker: showInTicker,
        show_in_featured: showInFeatured,
        ...(resolvedIsReelOnSave !== undefined ? { is_reel: resolvedIsReelOnSave } : {}),
        ...(resolvedReelDurationOnSave ? { reel_duration: resolvedReelDurationOnSave } : { reel_duration: '' }),
        is_published: isPublished,
        is_visible: isVisible,
        is_featured: isFeatured,
        author: authorVal,
        author_name: authorVal,
        author_avatar:
          article.author_avatar !== undefined ? article.author_avatar.trim() : (list[idx].author_avatar || ''),
        author_role:
          article.author_role !== undefined ? article.author_role.trim() : (list[idx].author_role || ''),
        source_name:
          article.source_name !== undefined ? article.source_name.trim() : (list[idx].source_name || ''),
        photo_credit:
          article.photo_credit !== undefined ? article.photo_credit.trim() : (list[idx].photo_credit || ''),
        hashtags: cleanHashtags,
        image_url: rawImg === '' ? '' : finalImageUrl,
        thumbnail_url: article.thumbnail_url || (rawImg === '' ? '' : finalImageUrl),
      };
      list[idx] = saved;
    } else {
      const authorVal = (article.author || article.author_name || '').trim();
      saved = {
        id: article.id || generatePhase2Uuid(),
        share_id: article.share_id || nextShareId,
        title: article.title,
        slug: article.slug || `post-${Date.now()}`,
        type: normalizedDbType,
        category: article.category || 'توعية وإصلاح',
        excerpt: article.excerpt || '',
        content: article.content || '',
        media_url: article.media_url,
        image_url: finalImageUrl,
        thumbnail_url: article.thumbnail_url || finalImageUrl,
        author: authorVal,
        author_name: authorVal,
        author_avatar: (article.author_avatar || '').trim(),
        author_role: (article.author_role || '').trim(),
        source_name: (article.source_name || '').trim(),
        photo_credit: (article.photo_credit || '').trim(),
        hashtags: cleanHashtags,
        show_social_share: showSocialShare,
        show_in_ticker: showInTicker,
        show_in_featured: showInFeatured,
        ...(resolvedIsReelOnSave !== undefined ? { is_reel: resolvedIsReelOnSave } : {}),
        ...(resolvedReelDurationOnSave ? { reel_duration: resolvedReelDurationOnSave } : {}),
        published_at: article.published_at || new Date().toISOString(),
        is_published: isPublished,
        is_visible: isVisible,
        is_featured: isFeatured,
        views_count: article.views_count || 0,
      };
      list.unshift(saved);
    }

    setP2Local('awareness_articles', list);
    offlineSync.queueOfflineAction('awareness_articles', isUpdate ? 'update' : 'insert', saved);

    dbService.logAction(
      isUpdate ? 'update' : 'create',
      'page',
      saved.id,
      isUpdate ? `تعديل مادة إعلامية: ${saved.title}` : `نشر مادة إعلامية جديدة: ${saved.title}`,
      {
        type: saved.type,
        is_published: saved.is_published,
        is_featured: saved.is_featured,
        show_in_ticker: saved.show_in_ticker,
        show_in_featured: saved.show_in_featured,
      }
    );

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('awareness_articles_changed', { detail: { saved } }));
    }

    return { saved, isUpdate };
  }

  public getVisitorTrackingId(): string {
    if (typeof window === 'undefined') return 'server-visitor';
    try {
      const authRaw = window.localStorage.getItem('al_ijtimaiah_auth_user');
      if (authRaw) {
        const parsed = JSON.parse(authRaw);
        if (parsed?.id) return `user:${parsed.id}`;
      }
      const key = 'al_ijtimaiah_visitor_id';
      let existing = window.localStorage.getItem(key);
      if (!existing) {
        existing = `vis-${generatePhase2Uuid()}`;
        window.localStorage.setItem(key, existing);
      }
      return existing;
    } catch {
      return 'visitor-local';
    }
  }

  public getAuthorFollowState(): { counts: Record<string, number>; followingKeys: string[] } {
    return {
      counts: getP2Local<Record<string, number>>('author_follows_counts', {}),
      followingKeys: getP2Local<string[]>('author_following_keys', []),
    };
  }

  public isFollowingAuthor(authorName?: string | null): boolean {
    const key = normalizeAuthorKey(authorName);
    if (!key) return false;
    return getP2Local<string[]>('author_following_keys', []).includes(key);
  }

  public getAuthorFollowersCount(authorName?: string | null): number {
    const key = normalizeAuthorKey(authorName);
    if (!key) return 0;
    const counts = getP2Local<Record<string, number>>('author_follows_counts', {});
    return Math.max(0, Math.round(Number(counts[key] || 0)));
  }

  public async toggleAuthorFollow(
    authorName: string
  ): Promise<{ isFollowing: boolean; followersCount: number }> {
    const cleanName = String(authorName || '').trim();
    const authorKey = normalizeAuthorKey(cleanName);
    if (!authorKey) return { isFollowing: false, followersCount: 0 };

    const currentCounts = getP2Local<Record<string, number>>('author_follows_counts', {});
    const currentKeys = getP2Local<string[]>('author_following_keys', []);
    const isCurrentlyFollowing = currentKeys.includes(authorKey);
    const currentCount = Math.max(0, Math.round(Number(currentCounts[authorKey] || 0)));
    const toggled = applyAuthorFollowToggle(currentCount, isCurrentlyFollowing);

    const nextCounts: Record<string, number> = {
      ...currentCounts,
      [authorKey]: toggled.followersCount,
    };
    const nextFollowingSet = new Set(currentKeys);
    if (toggled.isFollowing) {
      nextFollowingSet.add(authorKey);
    } else {
      nextFollowingSet.delete(authorKey);
    }
    const nextFollowingKeys = Array.from(nextFollowingSet);

    setP2Local('author_follows_counts', nextCounts);
    setP2Local('author_following_keys', nextFollowingKeys);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('author_follows_changed', {
          detail: {
            authorName: cleanName,
            authorKey,
            isFollowing: toggled.isFollowing,
            followersCount: toggled.followersCount,
          },
        })
      );
    }

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      const visitorId = this.getVisitorTrackingId();
      try {
        const now = new Date().toISOString();
        const { data: remoteRow } = await client
          .from('site_settings')
          .select('value')
          .eq('key', 'editorial_author_metrics')
          .maybeSingle();
        const remoteVal =
          remoteRow?.value && typeof remoteRow.value === 'object'
            ? (remoteRow.value as Record<string, any>)
            : {};
        const remoteCounts =
          remoteVal.counts && typeof remoteVal.counts === 'object'
            ? (remoteVal.counts as Record<string, number>)
            : {};
        const remoteVisitorFollows =
          remoteVal.visitor_follows && typeof remoteVal.visitor_follows === 'object'
            ? (remoteVal.visitor_follows as Record<string, string[]>)
            : {};
        const nextRemoteCounts = {
          ...remoteCounts,
          [authorKey]: toggled.followersCount,
        };
        const nextVisitorFollows = {
          ...remoteVisitorFollows,
          [visitorId]: nextFollowingKeys,
        };
        await client.from('site_settings').upsert(
          {
            key: 'editorial_author_metrics',
            value: {
              ...remoteVal,
              counts: nextRemoteCounts,
              visitor_follows: nextVisitorFollows,
              updated_at: now,
            },
            category: 'editorial',
            description: 'إحصائيات متابعي الكتاب وصناع المحتوى',
            updated_at: now,
          },
          { onConflict: 'key' }
        );

        if (remoteVal.author_follows_ready === true) {
          if (toggled.isFollowing) {
            await client.from('author_follows').upsert(
              {
                author_key: authorKey,
                author_name: cleanName,
                visitor_id: visitorId,
              },
              { onConflict: 'author_key,visitor_id' }
            );
          } else {
            await client
              .from('author_follows')
              .delete()
              .eq('author_key', authorKey)
              .eq('visitor_id', visitorId);
          }
        }
      } catch {
        // ignore network error
      }
    }

    return {
      isFollowing: toggled.isFollowing,
      followersCount: toggled.followersCount,
    };
  }

  public async toggleArticleDisplayZones(
    id: string,
    patch: { show_in_ticker?: boolean; show_in_featured?: boolean }
  ): Promise<{ success: boolean; error?: string }> {
    const list = this.getAwarenessArticles();
    const target = list.find((a) => a.id === id);
    if (!target) return { success: false, error: 'السجل غير موجود' };
    const updated = await this.saveAwarenessArticleAsync({
      ...target,
      ...patch,
    });
    return { success: updated.success, error: updated.error };
  }

  /**
   * حذف مادة إعلامية فورياً من Supabase والخادم والتخزين المحلي مع إعادة نتيجة دقيقة
   */
  public async deleteAwarenessArticleWithResult(
    id: string
  ): Promise<{ success: boolean; error?: string }> {
    const previousList = this.getAwarenessArticles();
    const target = previousList.find((a) => a.id === id);
    const candidateAssets = target ? collectEntityAssetUrls(target, { includeAuthorAvatar: true }) : [];
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;

    let apiSucceeded = false;
    let apiError: string | undefined;

    if (isOnline && typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/awareness_articles/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers,
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success !== false) {
          apiSucceeded = true;
        } else {
          apiError = json?.error || `فشل الحذف عبر الخادم (${res.status})`;
        }
      } catch (err: any) {
        apiError = err?.message;
      }
    }

    let supaSucceeded = false;
    let supaError: string | undefined;

    if (!apiSucceeded && isOnline) {
      const client = getSupabaseClient();
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client.from('awareness_articles').delete().eq('id', id);
          if (!error) {
            supaSucceeded = true;
          } else {
            supaError = error.message;
          }
        } catch (err: any) {
          supaError = err?.message;
        }
      }
    }

    const hasRemoteFailure =
      isOnline && !apiSucceeded && !supaSucceeded && Boolean(apiError || supaError);

    if (hasRemoteFailure) {
      const combinedError = supaError || apiError || 'تعذر حذف المادة بسبب قيود الصلاحيات';
      return { success: false, error: combinedError };
    }

    const remaining = previousList.filter((a) => a.id !== id);
    setP2Local('awareness_articles', remaining);
    await this.clearPendingQueueForTableId('awareness_articles', id);

    const deletedIds = getP2Local<string[]>('deleted_awareness_article_ids', []);
    if (!deletedIds.includes(id)) {
      deletedIds.push(id);
      setP2Local('deleted_awareness_article_ids', deletedIds);
    }

    if (!isOnline) {
      offlineSync.queueOfflineAction('awareness_articles', 'delete', { id });
    }

    // تنظيف الميتاداتا التحريرية من site_settings محلياً وسحابياً + الأخبار المرتبطة + المرفقات غير المستخدمة
    await this.removeEditorialArticleMetaRemoteAsync(id);
    await this.cleanupLinkedNewsTickerItemsAsync(id, {
      entityPrefix: 'article',
      shareId: target?.share_id,
    });
    await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);

    dbService.logAction(
      'delete',
      'page',
      id,
      `حذف المادة الإعلامية: ${target?.title || id}`,
      { id }
    );

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('awareness_articles_changed', { detail: { deletedId: id } }));
    }

    return { success: true };
  }

  public async deleteAwarenessArticle(id: string): Promise<boolean> {
    const res = await this.deleteAwarenessArticleWithResult(id);
    return res.success;
  }

  public async toggleArticlePublishStatus(
    id: string,
    isPublished?: boolean
  ): Promise<{ success: boolean; isPublished: boolean; error?: string }> {
    const list = this.getAwarenessArticles();
    const target = list.find((a) => a.id === id);
    if (!target) return { success: false, isPublished: false, error: 'السجل غير موجود' };

    const nextPublished = isPublished !== undefined ? isPublished : target.is_published === false;
    target.is_published = nextPublished;
    target.is_visible = nextPublished;
    setP2Local('awareness_articles', list);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('awareness_articles_changed', { detail: { saved: target } }));
    }

    let remoteOk = false;
    let remoteErr: string | undefined;

    if (typeof fetch !== 'undefined' && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/awareness_articles/${encodeURIComponent(id)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ is_published: nextPublished, is_visible: nextPublished }),
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success !== false) {
          remoteOk = true;
        } else {
          remoteErr = json?.error;
        }
      } catch (err: any) {
        remoteErr = err?.message;
      }
    }

    const client = getSupabaseClient();
    if (!remoteOk && client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        let { error } = await client
          .from('awareness_articles')
          .update({ is_published: nextPublished, is_visible: nextPublished })
          .eq('id', id);
        if (error && /(is_visible|PGRST204|column)/i.test(error.message || '')) {
          const retry = await client
            .from('awareness_articles')
            .update({ is_published: nextPublished })
            .eq('id', id);
          error = retry.error;
        }
        if (!error) remoteOk = true;
        else remoteErr = error.message;
      } catch (err: any) {
        remoteErr = err?.message;
      }
    }

    dbService.logAction(
      'update',
      'page',
      id,
      `تعديل ظهور المادة الإعلامية (${target.title}): ${nextPublished ? 'منشور' : 'مخفي'}`,
      { is_published: nextPublished }
    );

    return {
      success: remoteOk || (typeof navigator !== 'undefined' && !navigator.onLine),
      isPublished: nextPublished,
      error: remoteOk ? undefined : remoteErr,
    };
  }

  public async toggleArticleFeatured(
    id: string,
    isFeatured?: boolean
  ): Promise<{ success: boolean; isFeatured: boolean; error?: string }> {
    const list = this.getAwarenessArticles();
    const target = list.find((a) => a.id === id);
    if (!target) return { success: false, isFeatured: false, error: 'السجل غير موجود' };

    const nextFeatured = isFeatured !== undefined ? isFeatured : !Boolean(target.is_featured);
    target.is_featured = nextFeatured;
    setP2Local('awareness_articles', list);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('awareness_articles_changed', { detail: { saved: target } }));
    }

    let remoteOk = false;
    let remoteErr: string | undefined;

    if (typeof fetch !== 'undefined' && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/awareness_articles/${encodeURIComponent(id)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ is_featured: nextFeatured }),
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success !== false) {
          remoteOk = true;
        } else {
          remoteErr = json?.error;
        }
      } catch (err: any) {
        remoteErr = err?.message;
      }
    }

    const client = getSupabaseClient();
    if (!remoteOk && client && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { error } = await client
          .from('awareness_articles')
          .update({ is_featured: nextFeatured })
          .eq('id', id);
        if (!error) remoteOk = true;
        else remoteErr = error.message;
      } catch (err: any) {
        remoteErr = err?.message;
      }
    }

    dbService.logAction(
      'update',
      'page',
      id,
      `${nextFeatured ? 'تمييز وتثبيت' : 'إلغاء تمييز'} المادة الإعلامية (${target.title})`,
      { is_featured: nextFeatured }
    );

    return {
      success: remoteOk || (typeof navigator !== 'undefined' && !navigator.onLine),
      isFeatured: nextFeatured,
      error: remoteOk ? undefined : remoteErr,
    };
  }

  public toggleArticleSocialShare(id: string, showSocialShare?: boolean): boolean {
    const list = this.getAwarenessArticles();
    const target = list.find((a) => a.id === id);
    if (!target) return false;
    const current = target.show_social_share !== false;
    target.show_social_share = showSocialShare !== undefined ? showSocialShare : !current;
    setP2Local('awareness_articles', list);

    (async () => {
      try {
        if (typeof fetch !== 'undefined' && (typeof navigator === 'undefined' || navigator.onLine)) {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch(`/api/content/awareness_articles/${encodeURIComponent(id)}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ show_social_share: target.show_social_share }),
          });
          if (res.ok) return;
        }
        const client = getSupabaseClient();
        if (client) {
          await client
            .from('awareness_articles')
            .update({
              show_social_share: target.show_social_share,
            })
            .eq('id', id);
        }
      } catch {}
    })();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('awareness_articles_changed', { detail: { saved: target } }));
    }
    return target.show_social_share;
  }

  /**
   * زيادة عدد مشاهدات وقراءات المادة التوعوية في الذاكرة و Supabase
   */
  public async incrementArticleViews(id: string): Promise<void> {
    const list = this.getAwarenessArticles();
    const item = list.find((a) => a.id === id);
    if (!item) return;

    item.views_count = (item.views_count || 0) + 1;
    setP2Local('awareness_articles', list);

    const client = getSupabaseClient();
    if (client) {
      try {
        await client
          .from('awareness_articles')
          .update({ views_count: item.views_count })
          .eq('id', id);
      } catch {
        // non-blocking
      }
    }
  }

  // ==============================================================================
  // 15. مركز الإشعارات والتنبيهات المركزية (Centralized Notifications)
  // ==============================================================================
  public getNotifications(): SystemNotification[] {
    return getP2Local<SystemNotification[]>('system_notifications', []);
  }

  public addNotification(
    title: string,
    message: string,
    type: SystemNotification['type'],
    targetUrl?: string,
    roleTarget: string = 'all_staff',
    metadata?: Record<string, any>
  ): SystemNotification {
    const list = this.getNotifications();
    const item: SystemNotification = {
      id: generatePhase2Uuid(),
      title,
      message,
      type,
      target_url: targetUrl,
      role_target: roleTarget,
      metadata: metadata || {},
      is_read: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    list.unshift(item);
    setP2Local('system_notifications', list.slice(0, 100));

    // مزامنة مركزية مع Supabase والـ API مع تمرير ترويسات المصادقة لضمان وصول الإشعار لكافة أجهزة المسؤولين
    void (async () => {
      const client = getSupabaseClient();
      let synced = false;
      if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const { error } = await client.from('system_notifications').upsert(item);
          if (!error) synced = true;
        } catch {}
      }
      if (!synced && typeof fetch !== 'undefined' && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/system_notifications', {
            method: 'POST',
            headers,
            body: JSON.stringify(item),
          });
          if (res.ok) synced = true;
        } catch {}
      }
      if (!synced) {
        offlineSync.queueOfflineAction('system_notifications', 'insert', item);
      }
    })();

    return item;
  }

  public markNotificationRead(id: string): void {
    const list = this.getNotifications();
    const item = list.find((n) => n.id === id);
    if (item) {
      item.is_read = true;
      item.updated_at = new Date().toISOString();
      setP2Local('system_notifications', list);

      void (async () => {
        const client = getSupabaseClient();
        let synced = false;
        if (client && isValidPhase2Uuid(id)) {
          try {
            const { error } = await client
              .from('system_notifications')
              .update({ is_read: true, updated_at: item.updated_at })
              .eq('id', id);
            if (!error) synced = true;
          } catch {}
        }
        if (!synced && typeof fetch !== 'undefined' && isValidPhase2Uuid(id)) {
          try {
            const headers = await this.getApiAuthHeaders();
            const res = await fetch(`/api/content/system_notifications/${encodeURIComponent(id)}`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ is_read: true, updated_at: item.updated_at }),
            });
            if (res.ok) synced = true;
          } catch {}
        }
        if (!synced && isValidPhase2Uuid(id)) {
          offlineSync.queueOfflineAction('system_notifications', 'update', {
            id,
            is_read: true,
            updated_at: item.updated_at,
          });
        }
      })();
    }
  }

  public markAllNotificationsRead(): void {
    const list = this.getNotifications();
    const unreadIds = list.filter((n) => !n.is_read && isValidPhase2Uuid(n.id)).map((n) => n.id);
    const now = new Date().toISOString();
    list.forEach((n) => {
      n.is_read = true;
      n.updated_at = now;
    });
    setP2Local('system_notifications', list);

    void (async () => {
      const client = getSupabaseClient();
      let synced = false;
      if (client) {
        try {
          const { error } = await client
            .from('system_notifications')
            .update({ is_read: true, updated_at: now })
            .eq('is_read', false);
          if (!error) synced = true;
        } catch {}
      }
      if (!synced && typeof fetch !== 'undefined' && unreadIds.length > 0) {
        try {
          const headers = await this.getApiAuthHeaders();
          await Promise.allSettled(
            unreadIds.slice(0, 30).map((nid) =>
              fetch(`/api/content/system_notifications/${encodeURIComponent(nid)}`, {
                method: 'PUT',
                headers,
                body: JSON.stringify({ is_read: true, updated_at: now }),
              })
            )
          );
        } catch {}
      }
    })();
  }

  // ==============================================================================
  // 16. إدارة لجان إصلاح ذات البين والمصلحين (Reconciliation Committees)
  // ==============================================================================
  public getReconciliationCommittees(): ReconciliationCommittee[] {
    return getP2Local<ReconciliationCommittee[]>('reconciliation_committees', []);
  }

  public saveReconciliationCommittee(item: Partial<ReconciliationCommittee>): ReconciliationCommittee {
    const list = this.getReconciliationCommittees();
    const now = new Date().toISOString();
    let updated: ReconciliationCommittee;
    let isUpdate = false;

    if (item.id) {
      const idx = list.findIndex((c) => c.id === item.id);
      if (idx !== -1) {
        isUpdate = true;
        updated = { ...list[idx], ...item, updated_at: now } as ReconciliationCommittee;
        list[idx] = updated;
      } else {
        updated = {
          id: item.id,
          name: item.name || 'لجنة إصلاح ذات البين',
          type: item.type || 'general',
          case_id: item.case_id,
          case_title: item.case_title,
          description: item.description || '',
          members: item.members || [],
          is_visible: item.is_visible !== undefined ? item.is_visible : true,
          order_index: item.order_index || list.length + 1,
          created_at: now,
          updated_at: now,
        };
        list.push(updated);
      }
    } else {
      updated = {
        id: `comm-${Date.now()}`,
        name: item.name || 'لجنة إصلاح ذات البين',
        type: item.type || 'general',
        case_id: item.case_id,
        case_title: item.case_title,
        description: item.description || '',
        members: item.members || [],
        is_visible: item.is_visible !== undefined ? item.is_visible : true,
        order_index: item.order_index || list.length + 1,
        created_at: now,
        updated_at: now,
      };
      list.push(updated);
    }

    setP2Local('reconciliation_committees', list);

    // مزامنة مركزية مع Supabase والـ API مع ترويسات المصادقة
    void (async () => {
      const client = getSupabaseClient();
      let synced = false;
      if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const { error } = await client.from('reconciliation_committees').upsert(updated);
          if (!error) synced = true;
        } catch {}
      }
      if (!synced && typeof fetch !== 'undefined' && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const headers = await this.getApiAuthHeaders();
          const res = await fetch('/api/content/reconciliation_committees', {
            method: 'POST',
            headers,
            body: JSON.stringify(updated),
          });
          if (res.ok) synced = true;
        } catch {}
      }
      if (!synced) {
        offlineSync.queueOfflineAction('reconciliation_committees', isUpdate ? 'update' : 'insert', updated);
      }
    })();

    return updated;
  }

  public deleteReconciliationCommittee(id: string): boolean {
    const list = this.getReconciliationCommittees();
    const filtered = list.filter((c) => c.id !== id);
    if (filtered.length !== list.length) {
      setP2Local('reconciliation_committees', filtered);
      void (async () => {
        const client = getSupabaseClient();
        let synced = false;
        if (client) {
          try {
            const { error } = await client.from('reconciliation_committees').delete().eq('id', id);
            if (!error) synced = true;
          } catch {}
        }
        if (!synced && typeof fetch !== 'undefined') {
          try {
            const headers = await this.getApiAuthHeaders();
            const res = await fetch(`/api/content/reconciliation_committees/${encodeURIComponent(id)}`, {
              method: 'DELETE',
              headers,
            });
            if (res.ok) synced = true;
          } catch {}
        }
        if (!synced) {
          offlineSync.queueOfflineAction('reconciliation_committees', 'delete', { id });
        }
      })();
      return true;
    }
    return false;
  }

  public toggleReconciliationCommitteeVisibility(id: string): boolean {
    const list = this.getReconciliationCommittees();
    const item = list.find((c) => c.id === id);
    if (item) {
      item.is_visible = !item.is_visible;
      item.updated_at = new Date().toISOString();
      this.saveReconciliationCommittee(item);
      return item.is_visible;
    }
    return false;
  }

  // ==============================================================================
  // ملخص إحصائيات المنصة الحقيقية (Real Live Platform Metrics)
  // ==============================================================================
  public getPlatformLiveCounters() {
    const donations = this.getDonations();
    const donors = this.getDonors();
    const projects = this.getProjects();
    const campaigns = this.getCampaigns();
    const volunteerApps = this.getVolunteerApplications();
    const families = this.getProductiveFamilies();
    const cases = this.getSocialCases();
    const partners = this.getPartners();
    const initiatives = this.getInitiatives();

    const confirmedDonations = donations.filter((d) => isConfirmedDonation(d));
    const totalDonationAmount = confirmedDonations.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
    const derivedDonorsCount = new Set(
      confirmedDonations.map((d) => {
        if (d.donor_id) return `id:${d.donor_id}`;
        if (d.donor_phone) return `ph:${d.donor_phone.trim()}`;
        if (d.donor_email) return `em:${d.donor_email.trim().toLowerCase()}`;
        const name = (d.donor_name || '').trim();
        if (name && name !== 'فاعل خير') return `nm:${name}`;
        return `don:${d.id}`;
      })
    ).size;
    const totalVolunteerHours = volunteerApps.reduce((sum, a) => sum + (a.logged_hours || 0), 0);

    return {
      totalDonors: donors.length > 0 ? donors.length : derivedDonorsCount,
      totalDonationAmount,
      totalProjects: projects.length,
      totalInitiatives: initiatives.length,
      activeCampaigns: campaigns.filter((c) => c.status === 'active').length,
      totalVolunteerHours,
      activeVolunteers: volunteerApps.filter((v) =>
        ['accepted', 'completed', 'approved', 'attended'].includes(String(v.status))
      ).length,
      totalFamilies: families.length,
      resolvedCases: cases.filter((c) => c.status === 'resolved' || c.status === 'closed').length,
      activePartners: partners.filter((p) => p.is_active).length,
    };
  }

  private async uploadFileToSupabaseStorageWithProgress(params: {
    bucket: string;
    objectPath: string;
    file: File | Blob;
    contentType: string;
    supabaseUrl: string;
    anonKey: string;
    accessToken?: string;
    onProgress?: (info: UploadProgressInfo) => void;
  }): Promise<{ ok: boolean; error?: string }> {
    const { bucket, objectPath, file, contentType, supabaseUrl, anonKey, accessToken, onProgress } = params;
    const totalBytes = Math.max(1, file.size || 0);

    if (typeof XMLHttpRequest === 'undefined') {
      const client = getSupabaseClient();
      const { error } = await client.storage.from(bucket).upload(objectPath, file, {
        upsert: true,
        contentType,
        cacheControl: '3600',
      });
      if (!error) {
        onProgress?.({
          percent: 100,
          loadedBytes: totalBytes,
          totalBytes,
          stage: 'completed',
          label: 'اكتمل الرفع بنجاح',
        });
        return { ok: true };
      }
      return { ok: false, error: error.message };
    }

    const encodedPath = objectPath
      .split('/')
      .filter(Boolean)
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const endpoint = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`;

    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', endpoint, true);
        xhr.setRequestHeader('apikey', anonKey);
        xhr.setRequestHeader('Authorization', `Bearer ${accessToken || anonKey}`);
        xhr.setRequestHeader('x-upsert', 'true');
        xhr.setRequestHeader('cache-control', '3600');
        xhr.setRequestHeader('Content-Type', contentType || 'application/octet-stream');

        xhr.upload.onprogress = (ev) => {
          const loaded = ev.loaded || 0;
          const total = ev.lengthComputable && ev.total > 0 ? ev.total : totalBytes;
          const percent = Math.min(99, Math.max(1, Math.round((loaded / total) * 100)));
          onProgress?.({
            percent,
            loadedBytes: loaded,
            totalBytes: total,
            stage: 'uploading',
            label: 'جاري الرفع إلى التخزين السحابي...',
          });
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            onProgress?.({
              percent: 100,
              loadedBytes: totalBytes,
              totalBytes,
              stage: 'completed',
              label: 'اكتمل الرفع بنجاح',
            });
            resolve({ ok: true });
            return;
          }
          let msg = `HTTP ${xhr.status}`;
          try {
            const parsed = JSON.parse(xhr.responseText || '{}');
            msg = parsed?.message || parsed?.error || msg;
          } catch {}
          resolve({ ok: false, error: msg });
        };

        xhr.onerror = () => {
          resolve({ ok: false, error: 'تعذر الاتصال بخدمة التخزين السحابي أثناء الرفع.' });
        };

        xhr.ontimeout = () => {
          resolve({ ok: false, error: 'انتهت مهلة رفع الملف إلى التخزين السحابي.' });
        };

        xhr.send(file);
      } catch (err: any) {
        resolve({ ok: false, error: err?.message || 'خطأ غير متوقع أثناء الرفع.' });
      }
    });
  }

  /**
   * رفع ملفات الوسائط (صور، PDF، بودكاست، مرئيات) مباشرة إلى Supabase Storage
   * مع دعم شريط التقدم الفعلي XHR Progress، منع التكرار ببصمة SHA-256، والحفاظ على شفافية PNG/SVG/GIF
   */
  public async uploadMediaFile(
    file: File,
    options?: {
      requireCloud?: boolean;
      skipWebpConversion?: boolean;
      preservePngTransparency?: boolean;
      deduplicate?: boolean;
      onProgress?: (info: UploadProgressInfo) => void;
      offlineContext?: { linkedTable: string; linkedEntityId: string };
    }
  ): Promise<{
    success: boolean;
    url: string;
    isCloud?: boolean;
    deduplicated?: boolean;
    sha256?: string;
    attachmentId?: string;
    message: string;
  }> {
    const requireCloud = Boolean(options?.requireCloud);
    const onProgress = options?.onProgress;

    onProgress?.({
      percent: 2,
      loadedBytes: 0,
      totalBytes: file.size || 0,
      stage: 'preparing',
      label: 'جاري فحص الملف وتجهيزه للرفع...',
    });

    let processedFile = file;
    if (!options?.skipWebpConversion) {
      try {
        processedFile = await optimizeImageToWebp(file, {
          preservePngTransparency: options?.preservePngTransparency ?? true,
        });
      } catch {
        processedFile = file;
      }
    }

    const sha256 = await computeBlobSha256(processedFile);

    // منع الرفع المكرر إذا كان الملف نفسه مرفوعاً مسبقاً وموثقاً ببصمة SHA-256
    if (sha256 && options?.deduplicate !== false) {
      try {
        const existingMedia = dbService.getMedia();
        const existingMatch = existingMedia.find(
          (m) =>
            !m.is_archived &&
            /^https?:\/\//i.test(String(m.file_path || '')) &&
            extractSha256FromTags(m.tags) === sha256
        );
        if (existingMatch) {
          onProgress?.({
            percent: 100,
            loadedBytes: processedFile.size,
            totalBytes: processedFile.size,
            stage: 'completed',
            label: 'تم الربط مع النسخة السحابية الموجودة (منع التكرار)',
          });
          return {
            success: true,
            url: existingMatch.file_path,
            isCloud: true,
            deduplicated: true,
            sha256,
            message: 'الملف موجود مسبقاً في مكتبة الوسائط — تم ربط النسخة السحابية مباشرة دون تكرار!',
          };
        }
      } catch {
        // ignore dedupe check error
      }
    }

    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const client = getSupabaseClient();
    let lastCloudError = '';

    if (client && isOnline) {
      try {
        await this.ensureFreshSupabaseSession();
        const { data: sessionRes } = await client.auth.getSession().catch(() => ({ data: { session: null } }));
        const accessToken = sessionRes?.session?.access_token;
        const sbConfig = getStoredSupabaseConfig();
        const supabaseUrl = sbConfig.url || DEFAULT_SUPABASE_URL;
        const anonKey = sbConfig.anonKey || DEFAULT_SUPABASE_ANON_KEY;

        const ext = processedFile.name.split('.').pop() || 'dat';
        const cleanName = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`;
        const fileName = `uploads/${cleanName}`;
        const contentType = processedFile.type || 'application/octet-stream';

        let bucket = 'media';
        let uploadRes = await this.uploadFileToSupabaseStorageWithProgress({
          bucket,
          objectPath: fileName,
          file: processedFile,
          contentType,
          supabaseUrl,
          anonKey,
          accessToken,
          onProgress,
        });

        if (!uploadRes.ok) {
          lastCloudError = uploadRes.error || lastCloudError;
          bucket = 'avatars';
          uploadRes = await this.uploadFileToSupabaseStorageWithProgress({
            bucket,
            objectPath: fileName,
            file: processedFile,
            contentType,
            supabaseUrl,
            anonKey,
            accessToken,
            onProgress,
          });
          if (!uploadRes.ok) {
            lastCloudError = uploadRes.error || lastCloudError;
          }
        }

        if (uploadRes.ok) {
          const { data: publicUrlData } = client.storage.from(bucket).getPublicUrl(fileName);
          const pubUrl = String(publicUrlData?.publicUrl || '').trim();
          if (pubUrl && !pubUrl.startsWith('blob:')) {
            return {
              success: true,
              url: pubUrl,
              isCloud: true,
              sha256,
              message:
                processedFile.type === 'image/webp' && file.type !== 'image/webp'
                  ? 'تم تحسين الصورة تلقائياً بصيغة WebP ورفعها إلى التخزين السحابي بنجاح!'
                  : 'تم رفع الملف بنجاح إلى خدمة التخزين السحابي (Supabase Storage)!',
            };
          }
        }
      } catch (err: any) {
        lastCloudError = err?.message || 'تعذر الوصول إلى خدمة التخزين السحابي.';
        console.warn('تنبيه أثناء الرفع إلى Supabase Storage:', err);
      }
    } else if (!isOnline) {
      lastCloudError = 'لا يوجد اتصال بالإنترنت حالياً لرفع الملف إلى التخزين السحابي.';
    } else {
      lastCloudError = 'عميل Supabase غير مهيأ لرفع الملفات.';
    }

    if (requireCloud) {
      onProgress?.({
        percent: 0,
        loadedBytes: 0,
        totalBytes: processedFile.size || 0,
        stage: 'error',
        label: lastCloudError || 'فشل الرفع السحابي',
      });
      return {
        success: false,
        url: '',
        isCloud: false,
        sha256,
        message: lastCloudError
          ? `فشل الرفع السحابي للملف: ${lastCloudError}`
          : 'تعذر رفع الملف إلى التخزين السحابي؛ يرجى التحقق من الاتصال والصلاحيات والمحاولة مرة أخرى.',
      };
    }

    let attachmentId: string | undefined;
    if (options?.offlineContext?.linkedTable && options?.offlineContext?.linkedEntityId) {
      try {
        const savedAtt = await offlineSync.saveOfflineAttachment(
          processedFile,
          options.offlineContext.linkedTable,
          options.offlineContext.linkedEntityId
        );
        attachmentId = savedAtt?.id;
      } catch {}
    }

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        onProgress?.({
          percent: 100,
          loadedBytes: processedFile.size,
          totalBytes: processedFile.size,
          stage: 'completed',
          label: 'تمت المعالجة والحفظ محلياً',
        });
        resolve({
          success: true,
          url: reader.result as string,
          isCloud: false,
          sha256,
          attachmentId,
          message: 'تمت معالجة الملف وحفظه محلياً بنجاح للتطبيق!',
        });
      };
      reader.onerror = () => {
        onProgress?.({
          percent: 0,
          loadedBytes: 0,
          totalBytes: processedFile.size,
          stage: 'error',
          label: 'فشلت معالجة الملف',
        });
        resolve({
          success: false,
          url: '',
          isCloud: false,
          sha256,
          attachmentId,
          message: 'فشلت معالجة الملف، يرجى المحاولة مجدداً.',
        });
      };
      reader.readAsDataURL(processedFile);
    });
  }

  // ==============================================================================
  // 17. شريط أخبار الاجتماعية (News & Updates Ticker)
  // ==============================================================================
  public getNewsTickerItems(): NewsTickerItem[] {
    const items = getP2Local<NewsTickerItem[]>('news_ticker', []);
    if (!Array.isArray(items)) return [];
    const trashedNewsIds = new Set(
      (getLocal<TrashItemRecord[]>('trash_bin', []) || [])
        .filter((t) => t.entity_type === 'news_ticker')
        .map((t) => t.id)
    );
    const settings = this.getNewsTickerSettings();
    const hydrated = items
      .filter((item) => item && !item.deleted_at && !trashedNewsIds.has(item.id))
      .map((item) => {
      if (!item) return item;
      const overrideCat = settings.item_category_overrides?.[item.id];
      const overrideShow = settings.item_show_category?.[item.id];
      const overrideShowFeatured = settings.item_show_featured?.[item.id];
      const mappedExpiry = settings.breaking_ticker?.item_expires_at?.[item.id];
      return {
        ...item,
        category: overrideCat || item.category || 'news',
        expires_at: item.expires_at || mappedExpiry || undefined,
        show_category:
          typeof item.show_category === 'boolean'
            ? item.show_category
            : typeof overrideShow === 'boolean'
              ? overrideShow
              : true,
        show_in_featured:
          typeof item.show_in_featured === 'boolean'
            ? item.show_in_featured === true
            : typeof overrideShowFeatured === 'boolean'
              ? overrideShowFeatured === true
              : false,
      };
    });
    return sortNewsTickerNewestFirst(hydrated);
  }

  private async persistNewsTickerItemToCloud(item: NewsTickerItem): Promise<void> {
    const client = getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine) || !isValidPhase2Uuid(item.id)) {
      return;
    }

    const basePayload: Record<string, any> = {
      id: item.id,
      title: item.title,
      summary: item.summary,
      category: item.category,
      badge_text: item.badge_text,
      show_category: item.show_category !== false,
      show_in_featured: Boolean(item.show_in_featured),
      image_url: item.image_url || '',
      action_url: item.action_url || '',
      target_id: item.target_id || null,
      is_active: item.is_active !== false,
      is_visible: item.is_visible !== false,
      is_auto_generated: Boolean(item.is_auto_generated),
      priority: Number(item.priority) || 0,
      start_date: item.start_date || null,
      end_date: item.end_date || null,
      expires_at: item.expires_at || null,
      created_at: item.created_at,
      updated_at: item.updated_at,
    };

    try {
      await this.ensureFreshSupabaseSession();
      let { error } = await client.from('news_ticker').upsert(basePayload);

      if (error) {
        const msg = error.message || '';
        const needsSchemaStrip = /(show_category|show_in_featured|expires_at|PGRST204|column)/i.test(msg);
        const needsCategoryFallback =
          /(news_ticker_category_check|violates check constraint|23514)/i.test(msg) &&
          !isBuiltinTickerCategoryForDb(String(item.category));

        if (needsSchemaStrip || needsCategoryFallback) {
          const compatPayload = { ...basePayload };
          if (needsSchemaStrip) {
            if (/\bexpires_at\b/i.test(msg)) delete compatPayload.expires_at;
            if (/\bshow_category\b/i.test(msg)) delete compatPayload.show_category;
            if (/\bshow_in_featured\b/i.test(msg)) delete compatPayload.show_in_featured;
          }
          if (needsCategoryFallback) {
            compatPayload.category = 'general';
          }
          const retry = await client.from('news_ticker').upsert(compatPayload);
          const retryMsg = retry.error?.message || '';
          if (retry.error && /(show_category|show_in_featured|expires_at|PGRST204|column)/i.test(retryMsg)) {
            if (/\bexpires_at\b/i.test(retryMsg)) delete compatPayload.expires_at;
            if (/\bshow_category\b/i.test(retryMsg)) delete compatPayload.show_category;
            if (/\bshow_in_featured\b/i.test(retryMsg)) delete compatPayload.show_in_featured;
            if (!/\b(expires_at|show_category|show_in_featured)\b/i.test(retryMsg)) {
              delete compatPayload.show_category;
              delete compatPayload.expires_at;
            }
            const retry2 = await client.from('news_ticker').upsert(compatPayload);
            error = retry2.error;
          } else {
            error = retry.error;
          }
        }
      }

      if (error) {
        console.warn('تنبيه حفظ خبر الشريط في Supabase، جاري الحفظ عبر المسار الخادمي:', error.message);
        const headers = await this.getApiAuthHeaders();
        const apiRes = await fetch('/api/content/news_ticker', {
          method: 'POST',
          headers,
          body: JSON.stringify(basePayload),
        });
        if (!apiRes.ok) {
          console.warn('تعذر حفظ خبر الشريط عبر المسار الخادمي:', apiRes.status);
        }
      }
    } catch (err) {
      console.warn('خطأ حفظ خبر الشريط:', err);
    }
  }

  public enforceNewsTickerMaxItems(maxItemsOverride?: number): string[] {
    const settings = this.getNewsTickerSettings();
    const limit = maxItemsOverride !== undefined ? Number(maxItemsOverride) : Number(settings.max_items || 0);
    if (!limit || limit <= 0) return [];

    const currentItems = this.getNewsTickerItems();
    const overflowIds = selectNewsTickerOverflowIdsToHide(currentItems, limit);
    if (overflowIds.length === 0) return [];

    const overflowSet = new Set(overflowIds);
    const now = new Date().toISOString();
    const updatedList = currentItems.map((item) =>
      overflowSet.has(item.id) ? { ...item, is_visible: false, updated_at: now } : item
    );

    setP2Local('news_ticker', sortNewsTickerNewestFirst(updatedList));

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      const validIds = overflowIds.filter((id) => isValidPhase2Uuid(id));
      if (validIds.length > 0) {
        (async () => {
          try {
            await this.ensureFreshSupabaseSession();
            const { data, error } = await client
              .from('news_ticker')
              .update({ is_visible: false, updated_at: now })
              .in('id', validIds)
              .select('id');

            const updatedIdSet = new Set((data || []).map((r: any) => r.id));
            const remainingIds = error ? validIds : validIds.filter((id) => !updatedIdSet.has(id));
            if (remainingIds.length > 0) {
              const headers = await this.getApiAuthHeaders();
              await Promise.allSettled(
                remainingIds.map((id) =>
                  fetch(`/api/content/news_ticker/${id}`, {
                    method: 'PUT',
                    headers,
                    body: JSON.stringify({ is_visible: false, updated_at: now }),
                  })
                )
              );
            }
          } catch {}
        })();
      }
    }

    return overflowIds;
  }

  public saveNewsTickerItem(
    itemData: Partial<NewsTickerItem> & { title: string; idempotencyKey?: string }
  ): NewsTickerItem {
    const list = this.getNewsTickerItems();
    const fp = normalizePublishFingerprint({
      scope: 'news_ticker',
      type: String(itemData.category || 'news'),
      title: itemData.title,
      recordId: itemData.id,
    });
    const guardRes = globalPublishGuard.tryAcquire(itemData.idempotencyKey, fp);
    if (!guardRes.allowed) {
      const existingDup = list.find(
        (i) =>
          (itemData.id && i.id === itemData.id) ||
          i.title.trim().toLowerCase() === itemData.title.trim().toLowerCase()
      );
      if (existingDup) return existingDup;
    }

    const { idempotencyKey, ...cleanItemData } = itemData;
    const idx = list.findIndex((i) => i.id === cleanItemData.id);
    const isUpdate = idx >= 0;
    const now = new Date().toISOString();

    let saved: NewsTickerItem;
    if (isUpdate) {
      saved = {
        ...list[idx],
        ...cleanItemData,
        category: cleanItemData.category || list[idx].category || 'news',
        show_category:
          cleanItemData.show_category !== undefined
            ? cleanItemData.show_category !== false
            : list[idx].show_category !== false,
        show_in_featured:
          cleanItemData.show_in_featured !== undefined
            ? Boolean(cleanItemData.show_in_featured)
            : Boolean(list[idx].show_in_featured),
        start_date: cleanItemData.start_date !== undefined ? cleanItemData.start_date : list[idx].start_date,
        end_date: cleanItemData.end_date !== undefined ? cleanItemData.end_date : list[idx].end_date,
        expires_at: cleanItemData.expires_at !== undefined ? cleanItemData.expires_at : list[idx].expires_at,
        updated_at: now,
      };
      list[idx] = saved;
      dbService.logAction('update', 'page', saved.id, saved.title, { module: 'news_ticker' });
    } else {
      const newId = cleanItemData.id && isValidPhase2Uuid(cleanItemData.id) ? cleanItemData.id : generatePhase2Uuid();
      saved = {
        id: newId,
        title: cleanItemData.title.trim(),
        summary: cleanItemData.summary?.trim() || '',
        category: cleanItemData.category || 'news',
        badge_text: cleanItemData.badge_text?.trim() || 'خبر رسمي',
        show_category: cleanItemData.show_category !== undefined ? cleanItemData.show_category !== false : true,
        show_in_featured: Boolean(cleanItemData.show_in_featured),
        image_url: cleanItemData.image_url && cleanItemData.image_url !== '/logo-reform.svg' ? cleanItemData.image_url : '',
        action_url: cleanItemData.action_url || '',
        target_id: cleanItemData.target_id,
        is_active: cleanItemData.is_active !== undefined ? cleanItemData.is_active : true,
        is_visible: cleanItemData.is_visible !== undefined ? cleanItemData.is_visible : true,
        is_auto_generated: Boolean(cleanItemData.is_auto_generated),
        priority: Number(cleanItemData.priority) || 0,
        start_date: cleanItemData.start_date ? cleanItemData.start_date : undefined,
        end_date: cleanItemData.end_date ? cleanItemData.end_date : undefined,
        expires_at: cleanItemData.expires_at ? cleanItemData.expires_at : undefined,
        created_at: now,
        updated_at: now,
      };
      list.unshift(saved);
      dbService.logAction('create', 'page', saved.id, saved.title, { module: 'news_ticker' });
    }

    globalPublishGuard.markSucceeded(idempotencyKey, fp);

    if (typeof window !== 'undefined') {
      window.localStorage.setItem('al_ijtimaiah_p2_news_ticker_seeded', 'true');
    }
    setP2Local('news_ticker', sortNewsTickerNewestFirst(list));

    // حفظ تفضيل إظهار التصنيف، وخيار الظهور في بطاقة الخبر الرئيسية، والتصنيف المخصص ووقت الانتهاء داخل إعدادات الشريط لضمان المزامنة حتى قبل ترقية أعمدة SQL
    const curSettings = this.getNewsTickerSettings();
    const nextItemShowMap = {
      ...(curSettings.item_show_category || {}),
      [saved.id]: saved.show_category !== false,
    };
    const nextItemShowFeaturedMap = {
      ...(curSettings.item_show_featured || {}),
      [saved.id]: Boolean(saved.show_in_featured),
    };
    const nextCategoryOverrides = { ...(curSettings.item_category_overrides || {}) };
    if (!isBuiltinTickerCategoryForDb(String(saved.category))) {
      nextCategoryOverrides[saved.id] = String(saved.category);
    } else {
      delete nextCategoryOverrides[saved.id];
    }
    const nextItemExpiresAt = { ...(curSettings.breaking_ticker?.item_expires_at || {}) };
    if (saved.expires_at && typeof saved.expires_at === 'string' && saved.expires_at.trim()) {
      nextItemExpiresAt[saved.id] = saved.expires_at.trim();
    } else if (cleanItemData.expires_at === null || cleanItemData.expires_at === '') {
      delete nextItemExpiresAt[saved.id];
    }

    this.saveNewsTickerSettings(
      {
        item_show_category: nextItemShowMap,
        item_show_featured: nextItemShowFeaturedMap,
        item_category_overrides: nextCategoryOverrides,
        breaking_ticker: {
          ...(curSettings.breaking_ticker || {}),
          item_expires_at: nextItemExpiresAt,
        },
      },
      { skipOverflowEnforcement: true }
    );

    if (saved.is_active !== false && saved.is_visible !== false) {
      this.enforceNewsTickerMaxItems();
    }

    const dbPayload = {
      ...saved,
      start_date: saved.start_date || null,
      end_date: saved.end_date || null,
      expires_at: saved.expires_at || null,
    };

    this.persistNewsTickerItemToCloud(saved).catch(() => {});
    offlineSync.queueOfflineAction('news_ticker', isUpdate ? 'update' : 'insert', {
      ...dbPayload,
      category: isBuiltinTickerCategoryForDb(String(saved.category)) ? saved.category : 'general',
    });

    return saved;
  }

  public toggleNewsTickerActive(id: string, isActive?: boolean): boolean {
    const list = this.getNewsTickerItems();
    const target = list.find((i) => i.id === id);
    if (!target) return false;
    target.is_active = isActive !== undefined ? isActive : !target.is_active;
    target.updated_at = new Date().toISOString();
    setP2Local('news_ticker', sortNewsTickerNewestFirst(list));
    dbService.logAction('update', 'page', id, `تعديل حالة خبر الشريط: ${target.is_active ? 'تفعيل' : 'توقيف مؤقت'}`, {
      is_active: target.is_active,
    });

    if (target.is_active !== false && target.is_visible !== false) {
      this.enforceNewsTickerMaxItems();
    }

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine) && isValidPhase2Uuid(id)) {
      (async () => {
        try {
          await this.ensureFreshSupabaseSession();
          const { data, error } = await client
            .from('news_ticker')
            .update({ is_active: target.is_active, updated_at: target.updated_at })
            .eq('id', id)
            .select('id');
          if (error || !data || data.length === 0) {
            const headers = await this.getApiAuthHeaders();
            await fetch(`/api/content/news_ticker/${id}`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ is_active: target.is_active, updated_at: target.updated_at }),
            });
          }
        } catch {}
      })();
    }
    return true;
  }

  public toggleNewsTickerVisibility(id: string, isVisible?: boolean): boolean {
    const list = this.getNewsTickerItems();
    const target = list.find((i) => i.id === id);
    if (!target) return false;
    target.is_visible = isVisible !== undefined ? isVisible : !target.is_visible;
    target.updated_at = new Date().toISOString();
    setP2Local('news_ticker', sortNewsTickerNewestFirst(list));
    dbService.logAction('update', 'page', id, `تعديل ظهور خبر الشريط: ${target.is_visible ? 'إظهار' : 'إخفاء'}`, {
      is_visible: target.is_visible,
    });

    if (target.is_active !== false && target.is_visible !== false) {
      this.enforceNewsTickerMaxItems();
    }

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine) && isValidPhase2Uuid(id)) {
      (async () => {
        try {
          await this.ensureFreshSupabaseSession();
          const { data, error } = await client
            .from('news_ticker')
            .update({ is_visible: target.is_visible, updated_at: target.updated_at })
            .eq('id', id)
            .select('id');
          if (error || !data || data.length === 0) {
            const headers = await this.getApiAuthHeaders();
            await fetch(`/api/content/news_ticker/${id}`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ is_visible: target.is_visible, updated_at: target.updated_at }),
            });
          }
        } catch {}
      })();
    }
    return true;
  }

  public toggleNewsTickerShowCategory(id: string, showCategory?: boolean): boolean {
    const list = this.getNewsTickerItems();
    const target = list.find((i) => i.id === id);
    if (!target) return false;
    const nextVal = showCategory !== undefined ? showCategory : target.show_category === false;
    target.show_category = nextVal;
    target.updated_at = new Date().toISOString();
    setP2Local('news_ticker', sortNewsTickerNewestFirst(list));

    const settings = this.getNewsTickerSettings();
    this.saveNewsTickerSettings(
      {
        item_show_category: {
          ...(settings.item_show_category || {}),
          [id]: nextVal,
        },
      },
      { skipOverflowEnforcement: true }
    );

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine) && isValidPhase2Uuid(id)) {
      (async () => {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client
            .from('news_ticker')
            .update({ show_category: nextVal, updated_at: target.updated_at })
            .eq('id', id)
            .select('id');
          if (error && !/(show_category|PGRST204|column)/i.test(error.message || '')) {
            const headers = await this.getApiAuthHeaders();
            await fetch(`/api/content/news_ticker/${id}`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ show_category: nextVal, updated_at: target.updated_at }),
            });
          }
        } catch {}
      })();
    }
    return true;
  }

  public async deleteNewsTickerItem(
    id: string
  ): Promise<{ success: boolean; cloudDeleted?: boolean; error?: string }> {
    const list = this.getNewsTickerItems();
    const target = list.find((i) => i.id === id);
    if (!target) {
      return { success: false, error: 'تعذر العثور على الخبر المطلوب حذفه.' };
    }
    const candidateAssets = collectEntityAssetUrls(target);

    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    const hasUuid = isValidPhase2Uuid(id);

    if (!hasUuid || !isOnline) {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('al_ijtimaiah_p2_news_ticker_seeded', 'true');
      }
      setP2Local('news_ticker', list.filter((i) => i.id !== id));
      await this.clearPendingQueueForTableId('news_ticker', id);
      dbService.logAction('delete', 'page', id, target.title, { module: 'news_ticker' });
      if (hasUuid && !isOnline) {
        offlineSync.queueOfflineAction('news_ticker', 'delete', { id });
      }
      await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);
      return { success: true, cloudDeleted: false };
    }

    let cloudDeleted = false;
    let lastErrorMessage = '';
    const client = getSupabaseClient();

    if (client) {
      try {
        await this.ensureFreshSupabaseSession();
        const { data: deletedRows, error } = await client
          .from('news_ticker')
          .delete()
          .eq('id', id)
          .select('id');

        if (!error && Array.isArray(deletedRows) && deletedRows.length > 0) {
          cloudDeleted = true;
        } else {
          if (error?.message) lastErrorMessage = error.message;
          const { data: stillExists, error: checkErr } = await client
            .from('news_ticker')
            .select('id')
            .eq('id', id)
            .maybeSingle();

          if (!checkErr && !stillExists) {
            cloudDeleted = true;
          }
        }
      } catch (err: any) {
        lastErrorMessage = err?.message || lastErrorMessage;
      }
    }

    if (!cloudDeleted) {
      try {
        const headers = await this.getApiAuthHeaders();
        const res = await fetch(`/api/content/news_ticker/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers,
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success !== false) {
          cloudDeleted = true;
        } else if (json?.error) {
          lastErrorMessage = json.error;
        } else if (!res.ok) {
          lastErrorMessage = `HTTP ${res.status}`;
        }
      } catch (err: any) {
        lastErrorMessage = err?.message || lastErrorMessage;
      }
    }

    if (!cloudDeleted) {
      return {
        success: false,
        cloudDeleted: false,
        error: lastErrorMessage
          ? `تعذر حذف الخبر من قاعدة البيانات: ${lastErrorMessage}`
          : 'تعذر حذف الخبر من قاعدة البيانات؛ يرجى التحقق من صلاحيات الحذف في Supabase (RLS).',
      };
    }

    if (typeof window !== 'undefined') {
      window.localStorage.setItem('al_ijtimaiah_p2_news_ticker_seeded', 'true');
    }
    setP2Local('news_ticker', list.filter((i) => i.id !== id));
    await this.clearPendingQueueForTableId('news_ticker', id);

    const settings = this.getNewsTickerSettings();
    if (
      settings.item_show_category?.[id] !== undefined ||
      settings.item_show_featured?.[id] !== undefined ||
      settings.item_category_overrides?.[id] !== undefined ||
      settings.breaking_ticker?.item_expires_at?.[id] !== undefined
    ) {
      const nextShow = { ...(settings.item_show_category || {}) };
      const nextShowFeat = { ...(settings.item_show_featured || {}) };
      const nextCat = { ...(settings.item_category_overrides || {}) };
      const nextExp = { ...(settings.breaking_ticker?.item_expires_at || {}) };
      delete nextShow[id];
      delete nextShowFeat[id];
      delete nextCat[id];
      delete nextExp[id];
      this.saveNewsTickerSettings(
        {
          item_show_category: nextShow,
          item_show_featured: nextShowFeat,
          item_category_overrides: nextCat,
          breaking_ticker: {
            ...(settings.breaking_ticker || {}),
            item_expires_at: nextExp,
          },
        },
        { skipOverflowEnforcement: true }
      );
    }

    await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);
    dbService.logAction('delete', 'page', id, target.title, { module: 'news_ticker' });
    return { success: true, cloudDeleted: true };
  }

  public autoPublishToTicker(
    category: NewsTickerCategory,
    entity: {
      id: string;
      title?: string;
      name?: string;
      goal?: string;
      goal_statement?: string;
      description?: string;
      cover_image?: string;
      image_url?: string;
      target_amount?: number;
      badge_text?: string;
    }
  ): NewsTickerItem | null {
    try {
      const title = entity.title || entity.name;
      if (!title) return null;

      const list = this.getNewsTickerItems();
      const existing = list.find((item) => item.target_id === entity.id);

      let defaultBadge = 'خبر رسمي';
      let defaultAction = '#showcase-section';
      if (category === 'campaign') {
        defaultBadge = 'حملة جارية';
        defaultAction = '#showcase-section';
      } else if (category === 'initiative') {
        defaultBadge = 'مبادرة مجتمعية';
        defaultAction = '#showcase-section';
      } else if (category === 'project') {
        defaultBadge = 'مشروع تنموي';
        defaultAction = '#showcase-section';
      } else if (category === 'impact_maker') {
        defaultBadge = 'وسام الاجتماعية';
        defaultAction = '/impact';
      }

      const summary =
        entity.goal_statement ||
        entity.goal ||
        entity.description?.slice(0, 120) ||
        `إطلاق ${title} الجديد ضمن برامج ومبادرات منصة الاجتماعية`;

      const rawImg = entity.cover_image || entity.image_url || '';
      const img = rawImg && rawImg !== '/logo-reform.svg' ? rawImg : '';

      if (existing) {
        return this.saveNewsTickerItem({
          ...existing,
          title: title.trim(),
          summary: summary.trim(),
          image_url: img,
          badge_text: entity.badge_text || existing.badge_text || defaultBadge,
          updated_at: new Date().toISOString(),
        });
      } else {
        return this.saveNewsTickerItem({
          title: `إطلاق ${defaultBadge}: ${title.trim()}`,
          summary: summary.trim(),
          category,
          badge_text: entity.badge_text || defaultBadge,
          image_url: img,
          action_url: defaultAction,
          target_id: entity.id,
          is_active: true,
          is_visible: true,
          is_auto_generated: true,
          priority: category === 'campaign' ? 8 : category === 'initiative' ? 7 : category === 'project' ? 6 : 5,
        });
      }
    } catch (e) {
      console.warn('تنبيه أثناء النشر التلقائي في شريط الأخبار:', e);
      return null;
    }
  }

  // --- إعدادات سرعة وعرض شريط أخبار الاجتماعية ---
  public getNewsTickerSettings(): NewsTickerSettings {
    const settings = getP2Local<NewsTickerSettings>('news_ticker_settings', DEFAULT_NEWS_TICKER_SETTINGS);
    return {
      ...DEFAULT_NEWS_TICKER_SETTINGS,
      ...settings,
      show_category_badge:
        settings?.show_category_badge !== undefined ? settings.show_category_badge !== false : true,
      ticker_categories:
        Array.isArray(settings?.ticker_categories) && settings.ticker_categories.length > 0
          ? settings.ticker_categories
          : DEFAULT_TICKER_CATEGORIES.map((c) => ({ ...c })),
      custom_categories: Array.isArray(settings?.custom_categories)
        ? settings.custom_categories
        : undefined,
      item_show_category: { ...(settings?.item_show_category || {}) },
      item_show_featured: { ...(settings?.item_show_featured || {}) },
      item_category_overrides: { ...(settings?.item_category_overrides || {}) },
      ticker_brand: {
        ...DEFAULT_SOCIAL_TICKER_BRAND,
        ...(settings?.ticker_brand || {}),
      },
      breaking_ticker: {
        ...DEFAULT_BREAKING_TICKER_CONFIG,
        ...(settings?.breaking_ticker || {}),
        item_expires_at: {
          ...(settings?.breaking_ticker?.item_expires_at || {}),
        },
      },
    };
  }

  public saveNewsTickerSettings(
    newSettings: Partial<NewsTickerSettings>,
    options?: { skipOverflowEnforcement?: boolean }
  ): NewsTickerSettings {
    const current = this.getNewsTickerSettings();
    const now = new Date().toISOString();
    const updated: NewsTickerSettings = {
      ...current,
      ...newSettings,
      custom_categories: Array.isArray(newSettings.custom_categories)
        ? newSettings.custom_categories
        : current.custom_categories,
      item_show_featured: {
        ...(current.item_show_featured || {}),
        ...(newSettings.item_show_featured || {}),
      },
      ticker_brand: {
        ...DEFAULT_SOCIAL_TICKER_BRAND,
        ...(current.ticker_brand || {}),
        ...(newSettings.ticker_brand || {}),
      },
      breaking_ticker: {
        ...DEFAULT_BREAKING_TICKER_CONFIG,
        ...(current.breaking_ticker || {}),
        ...(newSettings.breaking_ticker || {}),
        item_expires_at: {
          ...(current.breaking_ticker?.item_expires_at || {}),
          ...(newSettings.breaking_ticker?.item_expires_at || {}),
        },
      },
      updated_at: now,
    };
    this.lastLocalNewsTickerSettingsMutationAt = Date.now();
    setP2Local('news_ticker_settings', updated);
    dbService.logAction(
      'update',
      'page',
      'news_ticker_settings',
      'تحديث إعدادات سرعة وقواعد شريط الأخبار',
      updated as unknown as Record<string, unknown>
    );

    if (!options?.skipOverflowEnforcement && Number(updated.max_items || 0) > 0) {
      this.enforceNewsTickerMaxItems(updated.max_items);
    }

    const client = getSupabaseClient();
    if (client && (typeof navigator === 'undefined' || navigator.onLine)) {
      (async () => {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client.from('site_settings').upsert(
            {
              key: 'news_ticker_settings',
              value: updated,
              updated_at: now,
            },
            { onConflict: 'key' }
          );
          if (error) {
            const headers = await this.getApiAuthHeaders();
            await fetch('/api/content/site_settings', {
              method: 'POST',
              headers,
              body: JSON.stringify({
                key: 'news_ticker_settings',
                value: updated,
                updated_at: now,
              }),
            });
          }
        } catch {}
      })();
    }
    return updated;
  }

  public async fetchCurrentUserActivityAsync(user: UserIdentityScope) {
    const mergeById = (remoteRows: any[], localRows: any[]) => {
      const map = new Map<string, any>();
      for (const item of localRows || []) {
        if (item?.id) map.set(String(item.id), item);
      }
      for (const item of remoteRows || []) {
        if (item?.id) map.set(String(item.id), item);
      }
      return Array.from(map.values()).sort((a, b) => {
        const tA = new Date(a?.created_at || a?.issue_date || 0).getTime() || 0;
        const tB = new Date(b?.created_at || b?.issue_date || 0).getTime() || 0;
        return tB - tA;
      });
    };

    let serverData: Record<string, any[]> = {};
    if (typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders().catch(() => ({} as Record<string, string>));
        const res = await fetch('/api/me/activity', { headers, credentials: 'include' });
        if (res.ok) {
          const json = await res.json().catch(() => ({}));
          if (json?.success && json?.data && typeof json.data === 'object') {
            serverData = json.data;
          }
        }
      } catch {}
    }

    const client = getSupabaseClient();
    let directData: Record<string, any[]> = {};
    if (client && user?.id) {
      try {
        const safeSel = async (tbl: string) => {
          const { data, error } = await client.from(tbl).select('*').limit(300);
          return !error && Array.isArray(data) ? data : [];
        };
        const [sr, va, don, vp, vc, vh, vpt] = await Promise.all([
          safeSel('service_requests'),
          safeSel('volunteer_applications'),
          safeSel('donations'),
          safeSel('volunteer_profiles'),
          safeSel('volunteer_certificates'),
          safeSel('volunteer_hours'),
          safeSel('volunteer_points'),
        ]);
        directData = {
          serviceRequests: sr,
          volunteerApplications: va,
          donations: don,
          volunteerProfiles: vp,
          volunteerCertificates: vc,
          volunteerHours: vh,
          volunteerPoints: vpt,
        };
      } catch {}
    }

    const rawMerged = {
      serviceRequests: mergeById(
        [...(directData.serviceRequests || []), ...(serverData.serviceRequests || [])],
        this.getServiceRequests()
      ),
      volunteerApplications: mergeById(
        [...(directData.volunteerApplications || []), ...(serverData.volunteerApplications || [])],
        this.getVolunteerApplications()
      ),
      donations: mergeById(
        [...(directData.donations || []), ...(serverData.donations || [])],
        this.getDonations()
      ),
      volunteerProfiles: mergeById(
        [...(directData.volunteerProfiles || []), ...(serverData.volunteerProfiles || [])],
        this.getVolunteerProfiles()
      ),
      volunteerCertificates: mergeById(
        [...(directData.volunteerCertificates || []), ...(serverData.volunteerCertificates || [])],
        this.getVolunteerCertificates()
      ),
      volunteerHours: mergeById(
        [...(directData.volunteerHours || []), ...(serverData.volunteerHours || [])],
        this.getVolunteerHours()
      ),
      volunteerPoints: mergeById(
        [...(directData.volunteerPoints || []), ...(serverData.volunteerPoints || [])],
        this.getVolunteerPoints()
      ),
      volunteerOpportunities: this.getVolunteerOpportunities(),
    };

    return filterUserActivityPayload(rawMerged, user);
  }

  public getRawAwarenessArticlesIncludeDeleted(): AwarenessArticle[] {
    return getP2Local<AwarenessArticle[]>('awareness_articles', []);
  }

  public setRawAwarenessArticlesCache(list: AwarenessArticle[], deletedId?: string): void {
    setP2Local('awareness_articles', list);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('awareness_articles_changed', {
          detail: deletedId ? { deletedId } : {},
        })
      );
    }
  }

  public getRawNewsTickerIncludeDeleted(): NewsTickerItem[] {
    return getP2Local<NewsTickerItem[]>('news_ticker', []);
  }

  public setRawNewsTickerCache(list: NewsTickerItem[]): void {
    setP2Local('news_ticker', sortNewsTickerNewestFirst(list));
  }

  public async softDeleteAwarenessArticleCloudAsync(
    id: string,
    deletedAtIso: string
  ): Promise<'column' | 'archive'> {
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (!isOnline) return 'archive';

    const client = getSupabaseClient();
    if (client) {
      try {
        await this.ensureFreshSupabaseSession();
        const { error } = await client
          .from('awareness_articles')
          .update({ deleted_at: deletedAtIso })
          .eq('id', id);
        if (!error) return 'column';
        const msg = String(error.message || '');
        if (/deleted_at|column|schema cache/i.test(msg)) {
          await client.from('awareness_articles').delete().eq('id', id);
          return 'archive';
        }
      } catch {}
    }

    if (typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        await fetch(`/api/content/awareness_articles/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers,
        });
      } catch {}
    }
    return 'archive';
  }

  public async restoreAwarenessArticleFromTrashAsync(
    article: AwarenessArticle
  ): Promise<{ success: boolean; error?: string }> {
    const cleanArticle: AwarenessArticle = {
      ...article,
      deleted_at: null,
    };

    const deletedIds = getP2Local<string[]>('deleted_awareness_article_ids', []);
    if (deletedIds.includes(cleanArticle.id)) {
      setP2Local(
        'deleted_awareness_article_ids',
        deletedIds.filter((x) => x !== cleanArticle.id)
      );
    }

    const currentList = this.getRawAwarenessArticlesIncludeDeleted().filter(
      (a) => a.id !== cleanArticle.id
    );
    currentList.unshift(cleanArticle);
    this.setRawAwarenessArticlesCache(currentList);

    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline) {
      const client = getSupabaseClient();
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          const { error: updErr } = await client
            .from('awareness_articles')
            .update({ deleted_at: null })
            .eq('id', cleanArticle.id);
          if (!updErr) {
            await this.persistAwarenessArticleToRemote(cleanArticle, true);
            return { success: true };
          }
        } catch {}
      }
      await this.persistAwarenessArticleToRemote(cleanArticle, false);
    }

    return { success: true };
  }

  public async purgeAwarenessArticlePermanentAsync(
    article: AwarenessArticle
  ): Promise<{ success: boolean; error?: string }> {
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    const candidateAssets = collectEntityAssetUrls(article, { includeAuthorAvatar: true });

    if (isOnline) {
      const client = getSupabaseClient();
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          await client.from('awareness_articles').delete().eq('id', article.id);
        } catch {}
      }
      if (typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          await fetch(`/api/content/awareness_articles/${encodeURIComponent(article.id)}`, {
            method: 'DELETE',
            headers,
          });
        } catch {}
      }
    }

    const remaining = this.getRawAwarenessArticlesIncludeDeleted().filter((a) => a.id !== article.id);
    this.setRawAwarenessArticlesCache(remaining, article.id);
    await this.clearPendingQueueForTableId('awareness_articles', article.id);
    await this.removeEditorialArticleMetaRemoteAsync(article.id);
    await this.cleanupLinkedNewsTickerItemsAsync(article.id, {
      entityPrefix: 'article',
      shareId: article.share_id,
    });
    await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);
    return { success: true };
  }

  public async softDeleteNewsTickerCloudAsync(
    id: string,
    deletedAtIso: string
  ): Promise<'column' | 'archive'> {
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (!isOnline || !isValidPhase2Uuid(id)) return 'archive';

    const client = getSupabaseClient();
    if (client) {
      try {
        await this.ensureFreshSupabaseSession();
        const { error } = await client
          .from('news_ticker')
          .update({ deleted_at: deletedAtIso, updated_at: deletedAtIso })
          .eq('id', id);
        if (!error) return 'column';
        const msg = String(error.message || '');
        if (/deleted_at|column|schema cache/i.test(msg)) {
          await client.from('news_ticker').delete().eq('id', id);
          return 'archive';
        }
      } catch {}
    }

    if (typeof fetch !== 'undefined') {
      try {
        const headers = await this.getApiAuthHeaders();
        await fetch(`/api/content/news_ticker/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers,
        });
      } catch {}
    }
    return 'archive';
  }

  public async restoreNewsTickerFromTrashAsync(
    item: NewsTickerItem
  ): Promise<{ success: boolean; error?: string }> {
    const cleanItem: NewsTickerItem = {
      ...item,
      deleted_at: null,
      updated_at: new Date().toISOString(),
    };
    const current = this.getRawNewsTickerIncludeDeleted().filter((t) => t.id !== cleanItem.id);
    current.unshift(cleanItem);
    this.setRawNewsTickerCache(current);

    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (isOnline && isValidPhase2Uuid(cleanItem.id)) {
      const client = getSupabaseClient();
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          const { error } = await client
            .from('news_ticker')
            .update({ deleted_at: null, updated_at: cleanItem.updated_at })
            .eq('id', cleanItem.id);
          if (!error) {
            return { success: true };
          }
        } catch {}
      }
      await this.persistNewsTickerItemToCloud(cleanItem);
    }
    return { success: true };
  }

  public async purgeNewsTickerPermanentAsync(
    item: NewsTickerItem
  ): Promise<{ success: boolean; error?: string }> {
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    const candidateAssets = collectEntityAssetUrls(item);

    if (isOnline && isValidPhase2Uuid(item.id)) {
      const client = getSupabaseClient();
      if (client) {
        try {
          await this.ensureFreshSupabaseSession();
          await client.from('news_ticker').delete().eq('id', item.id);
        } catch {}
      }
      if (typeof fetch !== 'undefined') {
        try {
          const headers = await this.getApiAuthHeaders();
          await fetch(`/api/content/news_ticker/${encodeURIComponent(item.id)}`, {
            method: 'DELETE',
            headers,
          });
        } catch {}
      }
    }

    const remaining = this.getRawNewsTickerIncludeDeleted().filter((t) => t.id !== item.id);
    this.setRawNewsTickerCache(remaining);
    await this.clearPendingQueueForTableId('news_ticker', item.id);
    await this.cleanupOrphanedEntityAssetsAsync(candidateAssets);
    return { success: true };
  }
}

export const dbPhase2 = new Phase2DatabaseService();
