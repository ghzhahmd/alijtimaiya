/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * تعريفات نماذج المرحلة الثالثة - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

// ==============================================================================
// 1. الذكاء الاصطناعي وإدارة الأسرار (AI & Secrets)
// ==============================================================================
export type AiModelName = 
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-pro-preview'
  | 'gemini-3.1-flash-lite'
  | 'gemini-3.8-flash';

export interface AiProviderConfig {
  provider: 'gemini' | 'custom';
  model: AiModelName;
  isEnabled: boolean;
  maskedKey: string;
  hasKey: boolean;
  usageCount: number;
  lastTested: string | null;
  lastStatus: 'connected' | 'error' | 'not_configured';
  rateLimitPerMinute: number;
}

export interface AssistantMessage {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  taskType?: string;
  citations?: { title: string; reference: string }[];
  timestamp: string;
  isError?: boolean;
  failedPrompt?: string;
}

export interface SmartReportDraft {
  id: string;
  title: string;
  period: string;
  scope: string;
  field: string;
  reportType: string;
  status: 'draft' | 'reviewed' | 'under_review' | 'approved' | 'published' | 'exported';
  contentMarkdown: string;
  statsSnapshot: Record<string, any>;
  certifiedBy?: string;
  certifiedAt?: string;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  category: 'policy' | 'report' | 'guide' | 'study' | 'minutes';
  file_name: string;
  file_url: string;
  file_type: 'pdf' | 'doc' | 'xls' | 'txt';
  page_count?: number;
  file_size_kb?: number;
  is_verified?: boolean;
  content_summary: string;
  full_text?: string;
  uploaded_by: string;
  access_level: 'public' | 'staff' | 'admin';
  created_at: string;
}

// ==============================================================================
// 2. الذكاء الاستباقي والتنبيهات وصحة المنصة (Proactive Intel & Platform Health)
// ==============================================================================
export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertCategory = 
  | 'stalled_project' 
  | 'delayed_report' 
  | 'expiring_campaign' 
  | 'overdue_task' 
  | 'low_activity' 
  | 'expiring_partner';

export interface ProactiveAlert {
  id: string;
  title: string;
  description: string;
  severity: AlertSeverity;
  category: AlertCategory;
  entity_id: string;
  entity_type: string;
  action_url: string;
  action_label: string;
  detected_at: string;
  is_dismissed: boolean;
}

export interface ImpactIndexScore {
  overallScore: number; // 0 - 100
  isDataSufficient: boolean;
  statusMessage: string;
  breakdown: {
    activityVolume: number;
    completionRate: number;
    responseSpeed: number | null;
    sustainability: number;
  };
  metricsCount: {
    projects: number;
    completedProjects: number;
    totalBeneficiaries: number;
    donationsTotal: number;
    volunteersCount: number;
  };
  calculatedAt: string;
}

export interface ServiceHealthStatus {
  service: string;
  label: string;
  status: 'operational' | 'degraded' | 'offline' | 'unknown';
  latencyMs?: number;
  details: string;
}

export interface DataQualityIssue {
  id: string;
  table: string;
  record_id: string;
  record_title: string;
  issue_type: 'missing_fields' | 'duplicate' | 'broken_link' | 'incomplete_metric';
  severity: 'high' | 'medium' | 'low';
  description: string;
  suggested_action: string;
}

// ==============================================================================
// 3. الخريطة الاجتماعية (Social Map Aggregated Data)
// ==============================================================================
export interface SocialMapLocation {
  id: string;
  province: string; // المنطقة / المحافظة
  district: string; // المديرية / الحي
  domain: 'educational' | 'health' | 'relief' | 'developmental' | 'empowerment';
  title: string;
  entity_type: 'project' | 'initiative' | 'event' | 'partner' | 'need_zone';
  beneficiaries_estimate?: number;
  status: string;
  summary: string;
  period: string;
  coordinates?: { lat: number; lng: number } | null;
}

// ==============================================================================
// 4. العمل دون اتصال وإدارة التعارضات (Offline First & Sync)
// ==============================================================================
export type SyncStatus = 'saved_local' | 'syncing' | 'synced' | 'failed' | 'needs_review';

export interface OfflineRecord<T = any> {
  id: string;
  table: string;
  action: 'insert' | 'update' | 'delete';
  record_id?: string;
  data: T;
  clientTimestamp: number;
  baseUpdatedAt?: string;
  baseHash?: string;
  baseSnapshot?: any;
  syncStatus: SyncStatus;
  retryCount: number;
  lastAttemptAt?: number;
  lastSyncedAt?: string;
  conflictId?: string;
  errorCode?: string;
  error?: string;
}

export interface ConflictRecord {
  id: string;
  table: string;
  recordId: string;
  recordTitle: string;
  localVersion: any;
  remoteVersion: any;
  localTimestamp: string;
  remoteTimestamp: string;
  reason?: string;
  remoteRowId?: string;
  resolution?: 'use_local' | 'use_remote' | 'merged';
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface OfflineAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  linkedEntityId: string;
  linkedTable: string;
  syncStatus: SyncStatus;
  uploadedAt?: string;
  cloudUrl?: string;
  storagePath?: string;
  error?: string;
  retryCount?: number;
  lastAttemptAt?: number;
}

// ==============================================================================
// 5. محرك الإعلانات وتحليلاتها (Ad Engine)
// ==============================================================================
export type AdPlacement =
  | 'top_header'
  | 'ticker'
  | 'in_feed_projects'
  | 'between_sections'
  | 'sponsored_market'
  | 'floating_widget'
  | 'interstitial_video'
  | 'inline_content'
  | 'bottom_footer';
export type AdType = 'image' | 'video' | 'html_sandbox';

export interface Advertisement {
  id: string;
  title: string;
  type: AdType;
  placement: AdPlacement;
  image_url?: string;
  video_url?: string;
  target_url?: string;
  sandbox_html?: string;
  skip_seconds?: number; // for video ads
  priority: number; // 1 - 10
  is_active: boolean;
  frequency_cap_per_user: number; // max times per user session
  start_date: string;
  end_date: string;
  // بيانات المعلن الخاصة بالإدارة فقط (لا تظهر للزوار)
  advertiser_name?: string;
  advertiser_phone?: string;
  // تحليلات حقيقية
  impressions_count: number;
  clicks_count: number;
  total_view_duration_seconds: number;
  ad_type?: 'awareness' | 'partnership' | 'campaign_sponsor' | 'service';
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdAnalyticsReport {
  ad_id: string;
  title: string;
  impressions: number;
  clicks: number;
  ctr: number; // percentage
  period: string;
}

// ==============================================================================
// 6. صُنّاع الأثر ووسام الاجتماعية (Impact Makers & Medal)
// ==============================================================================
export interface ImpactMakerItem {
  id: string;
  name: string;
  entity_type: 'initiative' | 'project' | 'team' | 'institution';
  field: string;
  impact_summary: string;
  achievements: string[];
  beneficiaries_served: number;
  has_social_medal: boolean;
  medal_award_date?: string;
  medal_citation?: string;
  verification_status: 'verified' | 'nominated';
  year: number;
}

// ==============================================================================
// 7. الجاهزية للـ SaaS وتعدد المنظمات (SaaS & Multi-tenancy)
// ==============================================================================
export type TenantSyncStatus = 'local_only' | 'pending_sync' | 'synced' | 'sync_failed' | 'needs_review';

export interface TenantThemeConfig {
  logo_url?: string;
  primary_color?: string;
  accent_color?: string;
  [key: string]: any;
}

export interface OrganizationTenant {
  id: string;
  name: string;
  slug: string;
  domain?: string | null;
  custom_domain?: string;
  logo_url: string;
  primary_color: string;
  accent_color: string;
  theme_config?: TenantThemeConfig;
  contact_email: string;
  contact_phone?: string | null;
  plan: 'foundation' | 'institutional' | 'federation';
  is_active: boolean;
  created_at: string;
  updated_at?: string;
  sync_status?: TenantSyncStatus;
  sync_error?: string;
}
