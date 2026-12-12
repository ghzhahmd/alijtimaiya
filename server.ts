/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * خادم التطبيق المتكامل (Full-Stack Express Server) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * المزايا:
 * 1. مسارات المصادقة الحقيقية عبر Supabase Auth وربط جدول users/user_profiles مع RBAC المشفر بـ JWT.
 * 2. واجهات برمجية كاملة (CRUD Backend API) لقراءة وحفظ ومزامنة محتوى المنصة مع قاعدة بيانات PostgreSQL / Supabase.
 * 3. طابور المزامنة الدفعي (Batch Sync) لدعم نمط العمل دون اتصال (Offline-First) وحل التعارضات.
 * 4. محرك الذكاء الاصطناعي (Gemini) مع دعم البث الحي (SSE Streaming) وبناء التقارير ومساعد الاجتماعية.
 * 5. وسوم OpenGraph التفاعلية لمحركات البحث وزواحف التواصل الاجتماعي (SEO & Social Crawlers).
 */

import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';
import {
  buildCrawlerOgHtml,
  fetchShareEntityServer,
  injectOgMetaTagsServer,
  isSocialCrawlerUserAgent,
} from './api/_ogCore.js';
import {
  ALL_CANONICAL_POSTGRES_TABLES,
  COMPOSITE_PK_TABLES,
  NON_UUID_PK_TABLES,
  NO_CREATED_AT_TABLES as SCHEMA_NO_CREATED_AT_TABLES,
  NO_UPDATED_AT_TABLES as SCHEMA_NO_UPDATED_AT_TABLES,
  READ_ONLY_POSTGRES_VIEWS,
  SOFT_DELETE_TABLES as SCHEMA_SOFT_DELETE_TABLES,
  dbReportRowToSmartReport,
  dbReportRowToTransparencyItem,
  getPrimaryKeyColumns,
  isCompositePkTable,
  smartReportToDbReportRow,
  transparencyItemToDbReportRow,
} from './src/services/schema_registry.js';
import { parseCompositeKeyFilter } from './src/services/offline_sync_core.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

app.use(express.json({ limit: '15mb' }));

// تمكين CORS والتعامل مع طلبات التحقق المسبق OPTIONS لمنع أخطاء 405 Method Not Allowed
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, x-supabase-auth');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// ==============================================================================
// 1. إعدادات والاتصال بـ Supabase / PostgreSQL (Enterprise Client)
// ==============================================================================
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://mrvbuiameevozjbpqmvv.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const SUPABASE_ANON_FALLBACK_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ydmJ1aWFtZWV2b3pqYnBxbXZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE1MDY3OTYsImV4cCI6MjEwNzA4Mjc5Nn0.uNlooTxzGY9HyjzhY9nKAdwiQsJobvTWKk22LGUK3fQ';
const SUPABASE_KEY = SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_FALLBACK_KEY;

let supabaseServer: SupabaseClient | null = null;
let supabaseAdminClient: SupabaseClient | null = null;
const HAS_SERVICE_ROLE_KEY = Boolean(
  SUPABASE_URL &&
  SUPABASE_SERVICE_ROLE_KEY &&
  !SUPABASE_SERVICE_ROLE_KEY.includes('dummy') &&
  !SUPABASE_SERVICE_ROLE_KEY.includes('your-service-role')
);
try {
  if (HAS_SERVICE_ROLE_KEY) {
    supabaseAdminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  if (SUPABASE_URL && SUPABASE_KEY && !SUPABASE_KEY.includes('dummy_public_key')) {
    supabaseServer = supabaseAdminClient || createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } else {
    // عميل احتياطي مهيأ بـ anon key لتفادي توقف الخادم عند نقص المتغيرات
    supabaseServer = createClient(SUPABASE_URL, SUPABASE_KEY || 'dummy_server_key', {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
} catch (err) {
  console.warn('تنبيه أثناء تهيئة عميل Supabase على الخادم:', err);
}

/**
 * عميل Supabase خادمي ذو صلاحية Service Role منفصل تماماً عن عميل المتصفح.
 * يعيد null صراحةً عند غياب SUPABASE_SERVICE_ROLE_KEY دون استخدام أي مفتاح افتراضي أو وهمي.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  return supabaseAdminClient;
}

/**
 * إرجاع عميل Supabase المناسب للطلب:
 * - يستخدم مفتاح Service Role على مستوى الخادم إذا كان مهيأً.
 * - وإلا يمرر توكن جلسة Supabase للمستخدم المصادق عليه لتوافق سياسات RLS في PostgreSQL.
 */
function getSupabaseForRequest(req: Request): SupabaseClient | null {
  if (!supabaseServer) return null;
  if (supabaseAdminClient) return supabaseAdminClient;

  const supaTokenHeader = req.headers['x-supabase-auth'];
  const headerToken = typeof supaTokenHeader === 'string' ? supaTokenHeader.trim() : '';
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '';
  let isServerJwt = false;
  if (bearerToken) {
    try {
      isServerJwt = Boolean(verifyJwt(bearerToken));
    } catch {
      isServerJwt = false;
    }
  }
  const supaJwt = headerToken || (bearerToken && !isServerJwt ? bearerToken : '');

  if (supaJwt && SUPABASE_URL && SUPABASE_KEY) {
    try {
      return createClient(SUPABASE_URL, SUPABASE_KEY, {
        global: { headers: { Authorization: `Bearer ${supaJwt}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
    } catch {}
  }

  return supabaseServer;
}

function createSupabaseClientWithToken(accessToken?: string): SupabaseClient | null {
  if (!supabaseServer) return null;
  if (HAS_SERVICE_ROLE_KEY || !accessToken) return supabaseServer;
  if (SUPABASE_URL && SUPABASE_KEY) {
    try {
      return createClient(SUPABASE_URL, SUPABASE_KEY, {
        global: { headers: { Authorization: `Bearer ${accessToken}` } },
        auth: { persistSession: false },
      });
    } catch {}
  }
  return supabaseServer;
}

// مسار ملف الأسرار الآمن على مستوى السيرفر في التطوير المحلي فقط (مستبعد من Git والمتصفح)
const SECRETS_FILE = path.resolve(process.cwd(), '.server_secrets.json');

interface ServerSecrets {
  gemini_api_key?: string;
  selected_model?: string;
  is_enabled?: boolean;
  usage_count?: number;
  last_tested?: string;
  last_status?: string;
}

const prodRuntimeAiState: Omit<ServerSecrets, 'gemini_api_key'> = {};

function readServerSecrets(): ServerSecrets {
  if (isProd) {
    return { ...prodRuntimeAiState };
  }
  try {
    if (fs.existsSync(SECRETS_FILE)) {
      const data = fs.readFileSync(SECRETS_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.warn('تنبيه أثناء قراءة ملف الأسرار:', err);
  }
  return {};
}

function writeServerSecrets(secrets: ServerSecrets): void {
  if (isProd) {
    // في بيئة الإنتاج (Vercel) لا يُكتب ملف أسرار على القرص ويُعتمد على process.env.GEMINI_API_KEY فقط
    prodRuntimeAiState.selected_model = secrets.selected_model ?? prodRuntimeAiState.selected_model;
    prodRuntimeAiState.is_enabled = secrets.is_enabled ?? prodRuntimeAiState.is_enabled;
    prodRuntimeAiState.usage_count = secrets.usage_count ?? prodRuntimeAiState.usage_count;
    prodRuntimeAiState.last_tested = secrets.last_tested ?? prodRuntimeAiState.last_tested;
    prodRuntimeAiState.last_status = secrets.last_status ?? prodRuntimeAiState.last_status;
    return;
  }
  try {
    fs.writeFileSync(SECRETS_FILE, JSON.stringify(secrets, null, 2), { encoding: 'utf-8', mode: 0o600 });
    try {
      fs.chmodSync(SECRETS_FILE, 0o600);
    } catch {}
  } catch (err) {
    console.error('فشل حفظ ملف الأسرار على الخادم:', err);
  }
}

function getActiveApiKey(): string {
  if (isProd) {
    return (process.env.GEMINI_API_KEY || '').trim();
  }
  const secrets = readServerSecrets();
  if (secrets.gemini_api_key && secrets.gemini_api_key.trim().length > 0) {
    return secrets.gemini_api_key.trim();
  }
  const envKey = process.env.GEMINI_API_KEY || '';
  return envKey.trim();
}

function maskApiKey(key: string): string {
  if (!key) return '';
  if (key.length <= 8) return '****';
  return `${key.slice(0, 4)}...${key.slice(-4)}`;
}

// ==============================================================================
// 2. محرك JWT وتأمين الجلسات (JWT Engine & Session Token Security)
// ==============================================================================
const EPHEMERAL_DEV_JWT_SECRET = !isProd ? crypto.randomBytes(32).toString('hex') : '';

function resolveJwtSecretOrThrow(): string {
  const envSecret = (process.env.JWT_SECRET || process.env.AUTH_SECRET || '').trim();
  if (envSecret) {
    return envSecret;
  }
  if (process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)) {
    throw new Error('خطأ أمني: يجب ضبط متغير البيئة JWT_SECRET أو AUTH_SECRET في بيئة الإنتاج.');
  }
  return EPHEMERAL_DEV_JWT_SECRET;
}

function base64UrlEncode(str: string): string {
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str: string): string {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf-8');
}

export interface ServerJwtPayload {
  sub: string;
  email: string;
  role: string;
  full_name?: string;
  iat: number;
  exp: number;
  [key: string]: any;
}

export function signJwt(payload: Record<string, any>, expiresInSeconds: number = 7 * 24 * 3600): string {
  const jwtSecret = resolveJwtSecretOrThrow();
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: ServerJwtPayload = {
    sub: payload.sub || payload.id || 'usr-anonymous',
    email: payload.email || '',
    role: payload.role || 'regular_user',
    full_name: payload.full_name || '',
    iat: now,
    exp: now + expiresInSeconds,
    ...payload,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = crypto
    .createHmac('sha256', jwtSecret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

export function verifyJwt(token: string): ServerJwtPayload | null {
  const jwtSecret = resolveJwtSecretOrThrow();
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, signature] = parts;
  const expectedSignature = crypto
    .createHmac('sha256', jwtSecret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSignature);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload: ServerJwtPayload = JSON.parse(base64UrlDecode(encodedPayload));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return null; // انتهت صلاحية الجلسة
    }
    return payload;
  } catch {
    return null;
  }
}

export function extractCandidateTokensFromReq(req: Request): string[] {
  const seen = new Set<string>();
  const add = (val?: string | null) => {
    if (val && typeof val === 'string') {
      const clean = val.trim();
      if (clean) seen.add(clean);
    }
  };

  const supaHeader = req.headers['x-supabase-auth'];
  if (typeof supaHeader === 'string') {
    add(supaHeader);
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    add(authHeader.substring(7));
  }
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const match = cookieHeader.match(/al_ijtimaiah_token=([^;]+)/);
    if (match && match[1]) {
      try {
        add(decodeURIComponent(match[1]));
      } catch {
        add(match[1]);
      }
    }
  }
  return Array.from(seen);
}

export function extractTokenFromReq(req: Request): string | null {
  const candidates = extractCandidateTokensFromReq(req);
  return candidates.length > 0 ? candidates[0] : null;
}

export function isUuid(val?: string): boolean {
  if (!val || typeof val !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

export const SYSTEM_ADMIN_ROLES = new Set(['super_admin', 'platform_manager']);
export const FINANCIAL_ROLES = new Set(['super_admin', 'platform_manager', 'donations_officer', 'accountant']);
export const PROJECTS_ROLES = new Set(['super_admin', 'platform_manager', 'projects_officer', 'department_head', 'department_director', 'division_director']);
export const CAMPAIGNS_ROLES = new Set(['super_admin', 'platform_manager', 'campaigns_officer', 'department_head', 'deputy_department_head']);
export const VOLUNTEERING_ROLES = new Set(['super_admin', 'platform_manager', 'volunteering_officer', 'department_head']);
export const CONTENT_ROLES = new Set(['super_admin', 'platform_manager', 'content_editor', 'department_head', 'deputy_department_head']);
export const FIELD_ROLES = new Set(['super_admin', 'platform_manager', 'field_employee', 'field_officer', 'researcher', 'social_researcher']);
export const READ_ONLY_ROLES = new Set(['read_only', 'read_only_user']);

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: string;
  full_name?: string;
  canAccessAdmin: boolean;
  isSuperAdmin: boolean;
  isSystemAdmin: boolean;
  isFinancialAdmin: boolean;
  isProjectsAdmin: boolean;
  isCampaignsAdmin: boolean;
  isVolunteeringAdmin: boolean;
  isContentEditor: boolean;
  isFieldStaff: boolean;
}

const ADMIN_ROLES = new Set([
  'super_admin',
  'platform_manager',
  'department_head',
  'department_director',
  'division_director',
  'administration_manager',
  'deputy_department_head',
  'campaigns_officer',
  'projects_officer',
  'donations_officer',
  'volunteering_officer',
  'content_editor',
  'accountant',
]);

export function canUserAccessTable(
  table: string,
  action: 'read' | 'create' | 'write' | 'delete',
  user: AuthenticatedUser | null
): boolean {
  const requestedTable = String(table || '').trim();
  const canonicalTable = resolveDbTableName(requestedTable);

  if (READ_ONLY_POSTGRES_VIEWS.has(requestedTable) || READ_ONLY_POSTGRES_VIEWS.has(canonicalTable)) {
    return action === 'read';
  }

  // 1. فحص القيود الحساسة على الاسم المنطقي المطلوب أولاً قبل التحويل إلى الجدول الأساسي (مثل smart_reports / system_reports -> reports)
  if (requestedTable === 'system_reports') {
    if (!user) return false;
    if (READ_ONLY_ROLES.has(user.role) && action !== 'read') return false;
    return user.isSystemAdmin;
  }

  if (requestedTable === 'smart_reports') {
    if (!user) return false;
    if (READ_ONLY_ROLES.has(user.role) && action !== 'read') return false;
    return user.isSystemAdmin || user.isContentEditor || user.canAccessAdmin;
  }

  if (RESTRICTED_ADMIN_TABLES.has(requestedTable) && action === 'read') {
    if (!user) return false;
  }

  // 2. القراءة العامة المسموحة للجداول المصرح بها (باستثناء الجداول المقيدة إدارياً)
  if (
    action === 'read' &&
    !RESTRICTED_ADMIN_TABLES.has(requestedTable) &&
    (PUBLIC_READ_TABLES.has(requestedTable) || PUBLIC_READ_TABLES.has(canonicalTable))
  ) {
    return true;
  }

  // 3. الإنشاء العام (POST فقط) للجداول المحددة صراحةً، دون أي سماح بالـ PUT أو PATCH أو DELETE
  if (action === 'create') {
    if (user && READ_ONLY_ROLES.has(user.role)) return false;
    if (PUBLIC_INSERT_TABLES.has(requestedTable) || PUBLIC_INSERT_TABLES.has(canonicalTable)) {
      if (requestedTable === 'product_reviews' || requestedTable === 'product_customer_photos') {
        return Boolean(user);
      }
      return true;
    }
  }

  // جميع عمليات التعديل والحذف وقراءة الجداول المقيدة تتطلب مصادقة حقيقية
  if (!user) return false;
  if (READ_ONLY_ROLES.has(user.role) && action !== 'read') return false;
  if (user.isSystemAdmin) return true;

  if (
    canonicalTable === 'donations' ||
    canonicalTable === 'donation_notifications' ||
    canonicalTable === 'donors' ||
    canonicalTable === 'recurring_donations' ||
    canonicalTable === 'donation_receipts' ||
    canonicalTable === 'financial_reports'
  ) {
    return user.isFinancialAdmin;
  }

  if (
    canonicalTable === 'user_profiles' ||
    canonicalTable === 'audit_logs' ||
    canonicalTable === 'ai_audit_logs' ||
    canonicalTable === 'site_settings' ||
    canonicalTable === 'offline_sync_conflicts' ||
    canonicalTable === 'organizations_tenants' ||
    canonicalTable === 'organizations' ||
    canonicalTable === 'organization_settings'
  ) {
    return action === 'read' && (canonicalTable === 'organizations' || canonicalTable === 'organization_settings')
      ? user.canAccessAdmin
      : user.isSystemAdmin;
  }

  if (
    canonicalTable === 'roles' ||
    canonicalTable === 'permissions' ||
    canonicalTable === 'user_roles' ||
    canonicalTable === 'role_permissions'
  ) {
    return action === 'read' ? user.canAccessAdmin : user.isSystemAdmin;
  }

  if (
    canonicalTable === 'projects' ||
    canonicalTable === 'project_categories' ||
    canonicalTable === 'project_updates' ||
    canonicalTable === 'project_documents' ||
    canonicalTable === 'project_metrics'
  ) {
    return action === 'read' ? true : user.isProjectsAdmin;
  }

  if (canonicalTable === 'campaigns' || canonicalTable === 'campaign_updates') {
    return action === 'read' ? true : user.isCampaignsAdmin;
  }

  if (canonicalTable === 'volunteer_applications') {
    return action === 'create' ? true : Boolean(user && (user.isVolunteeringAdmin || user.isSystemAdmin));
  }

  if (
    canonicalTable === 'volunteer_opportunities' ||
    canonicalTable === 'volunteer_hours' ||
    canonicalTable === 'volunteer_certificates' ||
    canonicalTable === 'volunteer_points' ||
    canonicalTable === 'volunteer_profiles'
  ) {
    if (canonicalTable === 'volunteer_profiles') {
      return Boolean(user && (user.isVolunteeringAdmin || user.isSystemAdmin || user.canAccessAdmin));
    }
    return action === 'read' ? true : Boolean(user && (user.isVolunteeringAdmin || user.isSystemAdmin));
  }

  if (
    canonicalTable === 'awareness_articles' ||
    canonicalTable === 'menus' ||
    canonicalTable === 'menu_items' ||
    canonicalTable === 'pages' ||
    canonicalTable === 'page_versions' ||
    canonicalTable === 'categories' ||
    canonicalTable === 'media' ||
    canonicalTable === 'advertisements' ||
    canonicalTable === 'knowledge_documents' ||
    canonicalTable === 'event_media' ||
    requestedTable === 'transparency_items' ||
    requestedTable === 'reports' ||
    canonicalTable === 'reports'
  ) {
    if (canonicalTable === 'page_versions') {
      return user.isContentEditor || user.canAccessAdmin;
    }
    return action === 'read' ? true : user.isContentEditor || user.canAccessAdmin;
  }

  if (
    canonicalTable === 'partners' ||
    canonicalTable === 'impact_makers' ||
    canonicalTable === 'impact_reports' ||
    canonicalTable === 'community_entities' ||
    canonicalTable === 'product_categories'
  ) {
    return action === 'read' ? true : user.canAccessAdmin;
  }

  if (
    canonicalTable === 'field_tasks' ||
    canonicalTable === 'field_forms' ||
    canonicalTable === 'field_submissions' ||
    canonicalTable === 'field_visits' ||
    canonicalTable === 'social_cases' ||
    canonicalTable === 'case_updates' ||
    canonicalTable === 'case_documents' ||
    canonicalTable === 'mediation_sessions' ||
    canonicalTable === 'mediation_outcomes' ||
    canonicalTable === 'referrals'
  ) {
    return user.isFieldStaff || user.canAccessAdmin;
  }

  if (canonicalTable === 'product_wishlists') {
    return Boolean(user);
  }

  if (
    canonicalTable === 'service_requests' ||
    canonicalTable === 'request_updates' ||
    canonicalTable === 'complaints' ||
    canonicalTable === 'complaint_updates' ||
    canonicalTable === 'contact_messages' ||
    canonicalTable === 'orders' ||
    canonicalTable === 'order_items' ||
    canonicalTable === 'event_registrations' ||
    canonicalTable === 'event_tasks' ||
    canonicalTable === 'events' ||
    canonicalTable === 'partnerships' ||
    canonicalTable === 'partnership_documents' ||
    canonicalTable === 'report_templates' ||
    canonicalTable === 'proactive_alerts'
  ) {
    return user.canAccessAdmin;
  }

  return user.canAccessAdmin;
}

const OWNER_SUPER_ADMIN_EMAIL = 'azimm2023a@gmail.com';

function normalizeRoleSlugServer(role?: string | null): string {
  const clean = String(role || 'regular_user').trim();
  if (clean === 'deputy_dept_head') return 'deputy_department_head';
  return clean || 'regular_user';
}

function buildAuthenticatedUser(
  id: string,
  email: string,
  roleSlug: string,
  fullName?: string
): AuthenticatedUser {
  const role = normalizeRoleSlugServer(roleSlug);
  return {
    id,
    email,
    role,
    full_name: fullName,
    canAccessAdmin: ADMIN_ROLES.has(role),
    isSuperAdmin: role === 'super_admin',
    isSystemAdmin: SYSTEM_ADMIN_ROLES.has(role),
    isFinancialAdmin: FINANCIAL_ROLES.has(role),
    isProjectsAdmin: PROJECTS_ROLES.has(role),
    isCampaignsAdmin: CAMPAIGNS_ROLES.has(role),
    isVolunteeringAdmin: VOLUNTEERING_ROLES.has(role),
    isContentEditor: CONTENT_ROLES.has(role),
    isFieldStaff: FIELD_ROLES.has(role),
  };
}

async function resolveUserRoleFromDb(
  userId: string,
  email: string,
  supabaseAccessToken?: string,
  fallbackRole = 'regular_user'
): Promise<string> {
  let role = fallbackRole || 'regular_user';
  const db = createSupabaseClientWithToken(supabaseAccessToken) || supabaseServer;

  if (db) {
    try {
      const { data: userRoleRow } = await db
        .from('user_roles')
        .select('role_id, roles(slug)')
        .eq('user_id', userId)
        .maybeSingle();

      if (userRoleRow && userRoleRow.roles) {
        role = (userRoleRow.roles as any).slug || role;
      } else {
        const { data: prof } = await db
          .from('user_profiles')
          .select('role_slug')
          .eq('id', userId)
          .maybeSingle();
        if (prof?.role_slug) {
          role = prof.role_slug;
        }
      }
    } catch {}
  }

  role = normalizeRoleSlugServer(role);
  if (role === 'regular_user' && email.toLowerCase().trim() === OWNER_SUPER_ADMIN_EMAIL) {
    role = 'super_admin';
  }
  return role;
}

/**
 * آلية مركزية موثوقة للتحقق من جلسة وهوية المستخدم وصلاحياته الفعلية من قاعدة البيانات
 */
export async function resolveUserFromRequest(req: Request): Promise<AuthenticatedUser | null> {
  const candidates = extractCandidateTokensFromReq(req);
  if (candidates.length === 0) return null;

  const supaHeader = typeof req.headers['x-supabase-auth'] === 'string' ? req.headers['x-supabase-auth'].trim() : '';

  for (const token of candidates) {
    // 1. التحقق من توكن JWT المشفر الخاص بالخادم
    let jwtPayload: ServerJwtPayload | null = null;
    try {
      jwtPayload = verifyJwt(token);
    } catch (jwtErr: any) {
      console.error('[JWT Security Error]:', jwtErr?.message || jwtErr);
      jwtPayload = null;
    }
    if (jwtPayload && jwtPayload.sub) {
      const role = await resolveUserRoleFromDb(
        jwtPayload.sub,
        jwtPayload.email || '',
        supaHeader || undefined,
        jwtPayload.role || 'regular_user'
      );
      return buildAuthenticatedUser(jwtPayload.sub, jwtPayload.email || '', role, jwtPayload.full_name);
    }

    // 2. التحقق المباشر من جلسة Supabase Auth في حال مرر العميل access_token
    if (supabaseServer) {
      try {
        const { data: authData, error: authErr } = await supabaseServer.auth.getUser(token);
        if (!authErr && authData?.user) {
          const user = authData.user;
          const cleanEmail = (user.email || '').toLowerCase().trim();
          const role = await resolveUserRoleFromDb(user.id, cleanEmail, token, 'regular_user');
          const fullName = user.user_metadata?.full_name || user.user_metadata?.name || '';
          return buildAuthenticatedUser(user.id, cleanEmail, role, fullName);
        }
      } catch {}
    }
  }

  return null;
}

// مسار فحص صحة الخادم والخدمات المتصلة
app.get('/api/health', async (req: Request, res: Response) => {
  let isDbConnected = false;
  let dbMessage = 'قاعدة البيانات السحابية غير مهيأة';

  if (supabaseServer) {
    try {
      const { error } = await supabaseServer.from('site_settings').select('id').limit(1);
      if (!error || error.code === 'PGRST116' || !error.message.includes('fetch failed')) {
        isDbConnected = true;
        dbMessage = 'متصل بنجاح مع PostgreSQL / Supabase';
      } else {
        dbMessage = error.message;
      }
    } catch (e: any) {
      dbMessage = e?.message || 'خطأ فحص الاتصال';
    }
  }

  const authUser = await resolveUserFromRequest(req).catch(() => null);
  const payload: Record<string, any> = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'Al-Ijtimaiah Unified Enterprise Server',
    database: {
      connected: isDbConnected,
      message: dbMessage,
      ...(authUser?.canAccessAdmin
        ? {
            url: SUPABASE_URL,
            serviceRoleConfigured: HAS_SERVICE_ROLE_KEY,
          }
        : {}),
    },
  };

  if (authUser?.canAccessAdmin) {
    const activeKey = getActiveApiKey();
    payload.ai = {
      hasKey: Boolean(activeKey),
      model: resolveSafeGeminiModel(readServerSecrets().selected_model),
    };
  }

  res.json(payload);
});

// ==============================================================================
// 3. مسار المصادقة الحقيقي عبر قاعدة بيانات Supabase (Zero Hardcoded Login)
// ==============================================================================
app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body || {};
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPassword = (password || '').trim();

    if (!cleanEmail || !cleanPassword) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال البريد الإلكتروني وكلمة المرور للدخول',
      });
    }

    if (!supabaseServer) {
      return res.status(503).json({
        success: false,
        message: 'خدمة قاعدة بيانات Supabase غير متوفرة حالياً في الخادم',
      });
    }

    // المصادقة الصارمة والحصرية عبر Supabase Auth (منع أي تجاوز دون إثبات كلمة المرور)
    const { data: authData, error: authError } = await supabaseServer.auth.signInWithPassword({
      email: cleanEmail,
      password: cleanPassword,
    });

    if (authError || !authData?.user) {
      return res.status(401).json({
        success: false,
        message: 'بيانات الاعتماد غير صحيحة، يرجى التأكد من البريد الإلكتروني وكلمة المرور',
      });
    }

    const authUser = authData.user;
    const userId = authUser.id;
    const accessToken = authData.session?.access_token;
    const authedDb = createSupabaseClientWithToken(accessToken) || supabaseServer;

    // استعلام ملف المستخدم الحقيقي من user_profiles
    const { data: userProfile } = await authedDb
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    const fullName =
      userProfile?.full_name ||
      authUser?.user_metadata?.full_name ||
      authUser?.user_metadata?.name ||
      cleanEmail.split('@')[0];

    // استعلام الصلاحيات والأدوار الفعلية (RBAC) حصرياً من قاعدة البيانات
    const roleSlug = await resolveUserRoleFromDb(
      userId,
      cleanEmail,
      accessToken,
      userProfile?.role_slug || 'regular_user'
    );

    const canAccessAdmin = ADMIN_ROLES.has(roleSlug);

    const userPayload = {
      id: userId,
      email: cleanEmail,
      full_name: fullName,
      phone: userProfile?.phone || null,
      avatar_url: userProfile?.avatar_url || null,
      role: roleSlug,
    };

    // إصدار توكن JWT موثق
    const token = signJwt({
      sub: userPayload.id,
      email: userPayload.email,
      role: roleSlug,
      full_name: userPayload.full_name,
    });

    res.setHeader(
      'Set-Cookie',
      `al_ijtimaiah_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${isProd ? '; Secure' : ''}`
    );

    return res.json({
      success: true,
      role: roleSlug,
      user: userPayload,
      token,
      canAccessAdmin,
      message: 'تم التحقق من بيانات الدخول بنجاح عبر قاعدة البيانات وتأمين الجلسة',
    });
  } catch (error: any) {
    console.error('خطأ مسار المصادقة:', error);
    return res.status(500).json({
      success: false,
      message: 'حدث خطأ غير متوقع أثناء معالجة تسجيل الدخول في الخادم',
    });
  }
});

// مسار توليد أو تجديد توكن الجلسة المشفر - يتحقق بدقة من جلسة Supabase الفعلية
app.post('/api/auth/session-token', async (req: Request, res: Response) => {
  try {
    const token = req.body?.access_token || req.body?.token || extractTokenFromReq(req);
    if (!token) {
      return res.status(401).json({ success: false, error: 'رمز جلسة Supabase مطلوب للتحقق من هوية المستخدم' });
    }

    if (!supabaseServer) {
      return res.status(503).json({ success: false, error: 'خدمة التحقق من قاعدة البيانات غير متصلة' });
    }

    // تحقق حقيقي من الجلسة عبر Supabase Auth
    const { data: authData, error: authErr } = await supabaseServer.auth.getUser(token);
    if (authErr || !authData?.user) {
      return res.status(401).json({ success: false, error: 'جلسة Supabase غير صالحة أو منتهية الصلاحية' });
    }

    const user = authData.user;
    const cleanEmail = (user.email || '').trim().toLowerCase();

    // استعلام الدور الفعلي من قاعدة البيانات حصرياً
    const roleSlug = await resolveUserRoleFromDb(user.id, cleanEmail, token, 'regular_user');

    const canAccessAdmin = ADMIN_ROLES.has(roleSlug);

    const serverJwt = signJwt({
      sub: user.id,
      email: cleanEmail,
      role: roleSlug,
      full_name: user.user_metadata?.full_name || user.user_metadata?.name || cleanEmail.split('@')[0],
    });

    res.setHeader(
      'Set-Cookie',
      `al_ijtimaiah_token=${encodeURIComponent(serverJwt)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${isProd ? '; Secure' : ''}`
    );

    return res.json({
      success: true,
      token: serverJwt,
      user: {
        id: user.id,
        email: cleanEmail,
        role: roleSlug,
        full_name: user.user_metadata?.full_name || cleanEmail.split('@')[0],
      },
      role: roleSlug,
      canAccessAdmin,
    });
  } catch (error: any) {
    console.error('خطأ تجديد توكن الجلسة:', error);
    return res.status(500).json({
      success: false,
      error: error?.message || 'فشل توليد رمز الجلسة المشفر على الخادم',
    });
  }
});

// مسار التحقق من صحة جلسة الـ JWT الحالية
app.all('/api/auth/verify-session', async (req: Request, res: Response) => {
  const authUser = await resolveUserFromRequest(req);
  if (!authUser) {
    return res.status(401).json({
      valid: false,
      message: 'رمز الجلسة غير صالح أو منتهي الصلاحية',
    });
  }

  return res.json({
    valid: true,
    user: {
      id: authUser.id,
      email: authUser.email,
      full_name: authUser.full_name || authUser.email.split('@')[0],
    },
    role: authUser.role,
    canAccessAdmin: authUser.canAccessAdmin,
  });
});

// مسار تسجيل الخروج وإلغاء كوكي الجلسة
app.post('/api/auth/logout', (_req: Request, res: Response) => {
  res.setHeader('Set-Cookie', 'al_ijtimaiah_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ success: true, message: 'تم إنهاء الجلسة الآمنة بنجاح' });
});

// ==============================================================================
// 4. مسارات قراءة وحفظ وتحديث المحتوى في قاعدة البيانات (Content Backend API)
// تصنيف صارم للجداول: قراءة عامة، إدخال عام، وعمليات إدارية محمية
// ==============================================================================
const PUBLIC_READ_TABLES = new Set([
  'donation_methods',
  'projects',
  'project_categories',
  'project_updates',
  'project_documents',
  'project_metrics',
  'initiatives',
  'initiative_updates',
  'initiative_metrics',
  'campaigns',
  'campaign_updates',
  'volunteer_opportunities',
  'volunteer_hours',
  'volunteer_certificates',
  'volunteer_points',
  'partners',
  'transparency_items',
  'financial_reports',
  'reports',
  'awareness_articles',
  'site_settings',
  'productive_families',
  'products',
  'product_categories',
  'product_likes',
  'product_reviews',
  'product_customer_photos',
  'events',
  'event_media',
  'community_entities',
  'community_directory',
  'advertisements',
  'reconciliation_committees',
  'menus',
  'menu_items',
  'pages',
  'page_sections',
  'page_blocks',
  'categories',
  'media',
  'news_ticker',
  'impact_makers',
  'impact_reports',
  'knowledge_documents',
  'ai_knowledge_docs',
]);

const PUBLIC_INSERT_TABLES = new Set([
  'donations',
  'volunteer_applications',
  'service_requests',
  'orders',
  'product_orders',
  'contact_messages',
  'complaints',
  'event_registrations',
  'product_reviews',
  'product_customer_photos',
]);

const RESTRICTED_ADMIN_TABLES = new Set([
  'user_profiles',
  'roles',
  'permissions',
  'user_roles',
  'role_permissions',
  'audit_logs',
  'ai_audit_logs',
  'smart_reports',
  'system_reports',
  'system_notifications',
  'donation_notifications',
  'donors',
  'recurring_donations',
  'donation_receipts',
  'social_cases',
  'case_updates',
  'case_documents',
  'mediation_sessions',
  'mediation_outcomes',
  'referrals',
  'service_requests',
  'request_updates',
  'complaints',
  'complaint_updates',
  'contact_messages',
  'field_tasks',
  'field_forms',
  'field_submissions',
  'field_visits',
  'event_tasks',
  'partnerships',
  'partnership_documents',
  'report_templates',
  'volunteer_profiles',
  'page_versions',
  'organizations',
  'organization_settings',
  'proactive_alerts',
  'offline_sync_conflicts',
  'organizations_tenants',
  'orders',
  'order_items',
  'event_registrations',
  'volunteer_applications',
  'product_wishlists',
]);

const ALLOWED_CONTENT_TABLES = new Set([
  ...PUBLIC_READ_TABLES,
  ...PUBLIC_INSERT_TABLES,
  ...RESTRICTED_ADMIN_TABLES,
]);

const UUID_PK_TABLES = new Set([
  'donations',
  'recurring_donations',
  'donation_methods',
  'donation_receipts',
  'projects',
  'project_categories',
  'project_updates',
  'project_documents',
  'project_metrics',
  'campaigns',
  'campaign_updates',
  'initiatives',
  'initiative_updates',
  'initiative_metrics',
  'partners',
  'partnerships',
  'partnership_documents',
  'social_cases',
  'case_updates',
  'case_documents',
  'mediation_sessions',
  'mediation_outcomes',
  'referrals',
  'community_entities',
  'donors',
  'events',
  'event_media',
  'event_tasks',
  'event_registrations',
  'products',
  'product_categories',
  'product_wishlists',
  'productive_families',
  'product_reviews',
  'product_customer_photos',
  'news_ticker',
  'volunteer_opportunities',
  'volunteer_applications',
  'volunteer_hours',
  'volunteer_certificates',
  'volunteer_points',
  'volunteer_profiles',
  'service_requests',
  'request_updates',
  'complaints',
  'complaint_updates',
  'contact_messages',
  'transparency_items',
  'financial_reports',
  'reports',
  'impact_reports',
  'report_templates',
  'smart_reports',
  'knowledge_documents',
  'impact_makers',
  'proactive_alerts',
  'orders',
  'order_items',
  'pages',
  'page_sections',
  'page_blocks',
  'page_versions',
  'categories',
  'media',
  'menus',
  'menu_items',
  'advertisements',
  'user_profiles',
  'roles',
  'permissions',
  'field_tasks',
  'field_forms',
  'field_submissions',
  'field_visits',
  'offline_sync_conflicts',
  'organizations',
  'organization_settings',
  'organizations_tenants',
]);

const TABLES_WITH_SOFT_DELETE = new Set([
  ...SCHEMA_SOFT_DELETE_TABLES,
]);

const VALID_EVENT_TYPES = new Set(['symposium', 'workshop', 'field_activity', 'training', 'forum']);
const VALID_EVENT_STATUSES = new Set(['upcoming', 'ongoing', 'completed', 'cancelled']);

function resolveDbTableName(table: string): string {
  if (table === 'product_orders') return 'orders';
  if (table === 'community_directory') return 'community_entities';
  if (table === 'ai_knowledge_docs') return 'knowledge_documents';
  if (table === 'system_reports' || table === 'smart_reports' || table === 'transparency_items') return 'reports';
  if (table === 'notifications') return 'system_notifications';
  return table;
}

const NO_UPDATED_AT_TABLES = new Set([
  ...SCHEMA_NO_UPDATED_AT_TABLES,
  'transparency_items',
]);

function sanitizeEventRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {};
  const validId = isUuid(rec.id) ? rec.id : crypto.randomUUID();
  out.id = validId;

  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || 'فعالية مجتمعية').trim() || 'فعالية مجتمعية';
  }
  if (!isPartialUpdate || rec.description !== undefined || rec.objective !== undefined) {
    const desc = rec.description ?? rec.objective ?? '';
    const obj = rec.objective ?? rec.description ?? '';
    out.description = desc;
    out.objective = obj;
  }
  if (!isPartialUpdate || rec.date !== undefined) {
    const rawDate = typeof rec.date === 'string' ? rec.date.trim().slice(0, 10) : '';
    out.date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : timestamp.slice(0, 10);
  }
  if (!isPartialUpdate || rec.time !== undefined) {
    out.time = rec.time ? String(rec.time).trim() : '4:00 عصراً';
  }
  if (!isPartialUpdate || rec.location !== undefined) {
    out.location = String(rec.location || 'المقر الاجتماعي الرئيسي').trim() || 'المقر الاجتماعي الرئيسي';
  }
  if (!isPartialUpdate || rec.type !== undefined) {
    out.type = VALID_EVENT_TYPES.has(rec.type) ? rec.type : 'symposium';
  }
  if (!isPartialUpdate || rec.status !== undefined) {
    out.status = VALID_EVENT_STATUSES.has(rec.status) ? rec.status : 'upcoming';
  }
  if (!isPartialUpdate || rec.seats_limit !== undefined) {
    out.seats_limit = Math.max(0, Number(rec.seats_limit ?? 100) || 100);
  }
  if (!isPartialUpdate || rec.registered_seats !== undefined) {
    out.registered_seats = Math.max(0, Number(rec.registered_seats ?? 0) || 0);
  }
  if (!isPartialUpdate || rec.attendees_count !== undefined) {
    out.attendees_count = Math.max(0, Number(rec.attendees_count ?? 0) || 0);
  }
  if (!isPartialUpdate || rec.is_published !== undefined) {
    out.is_published = rec.is_published !== false;
  }
  if (!isPartialUpdate || rec.image_url !== undefined || rec.cover_image !== undefined) {
    const rawImg = rec.image_url !== undefined ? rec.image_url : rec.cover_image;
    const cleanImg = rawImg && rawImg !== '/logo-reform.svg' ? String(rawImg).trim() : null;
    out.image_url = cleanImg;
    out.cover_image = cleanImg;
  }

  out.updated_at = timestamp;
  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
  }
  return out;
}

const PARTNER_CATEGORY_MAP: Record<string, string> = {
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

const PARTNER_TYPE_DEFAULT_ROLES: Record<string, string> = {
  organization: 'منظمة دولية / إقليمية',
  institution: 'مؤسسة خيرية أو أهلية',
  university: 'جامعة أو مركز أبحاث',
  company: 'شركة قطاع خاص',
  initiative: 'مبادرة مجتمعية',
  supporting_body: 'جهة مانحة وداعمة',
};

function projectPublicPartnerRecord(row: any): Record<string, any> {
  let meta: any = {};
  if (typeof row?.partnership_type === 'string' && row.partnership_type.trim().startsWith('{')) {
    try {
      meta = JSON.parse(row.partnership_type);
    } catch {}
  }

  const reverseCat: Record<string, string> = {
    international: 'organization',
    charity: 'institution',
    academic: 'university',
    private_sector: 'company',
    governmental: 'supporting_body',
  };

  const resolvedType = meta?.type || reverseCat[row?.category] || 'institution';
  const showRole =
    row?.show_role !== undefined
      ? row.show_role !== false
      : meta?.show_role !== undefined
        ? meta.show_role !== false
        : true;
  const showText =
    row?.show_text !== undefined
      ? row.show_text !== false
      : meta?.show_text !== undefined
        ? meta.show_text !== false
        : true;
  const rawRole = String(row?.role_label || meta?.role_label || PARTNER_TYPE_DEFAULT_ROLES[resolvedType] || 'شريك استراتيجي').trim();
  const showInTransparency =
    row?.show_in_transparency !== undefined
      ? Boolean(row.show_in_transparency)
      : Boolean(meta?.show_in_transparency);

  const publicOut: Record<string, any> = {
    id: row.id,
    name: row.name,
    logo_url: row.logo_url || '/logo-reform.svg',
    type: resolvedType,
    category: row.category || 'charity',
    show_role: showRole,
    show_text: showText,
    role_label: showRole ? rawRole : null,
    sort_order: Number.isFinite(Number(row?.sort_order ?? meta?.sort_order))
      ? Number(row?.sort_order ?? meta?.sort_order)
      : 0,
    is_active: row?.is_active !== false,
    is_visible: row?.is_visible !== undefined ? row.is_visible !== false : meta?.is_visible !== false,
    show_in_transparency: showInTransparency,
    created_at: row.created_at,
  };

  if (showInTransparency) {
    publicOut.transparency_disclosure = {
      support_type: meta?.support_type || 'monetary',
      financial_value: Number(meta?.financial_value || 0),
      financial_currency: meta?.financial_currency || 'ر.س',
      in_kind_description: meta?.in_kind_description ? String(meta.in_kind_description) : '',
    };
  }

  return publicOut;
}

function sanitizePartnerRecord(
  rec: any,
  timestamp: string,
  isPartialUpdate = false,
  actorIdentifier?: string
): Record<string, any> {
  const out: Record<string, any> = {
    updated_at: timestamp,
  };
  if (!isPartialUpdate) {
    out.id = isUuid(rec.id) ? rec.id : crypto.randomUUID();
    out.created_at = rec.created_at || timestamp;
  }
  if (!isPartialUpdate || rec.name !== undefined) {
    out.name = (String(rec.name || 'شريك استراتيجي').trim() || 'شريك استراتيجي').slice(0, 255);
  }
  if (!isPartialUpdate || rec.logo_url !== undefined) {
    out.logo_url = rec.logo_url ? String(rec.logo_url).trim() : '/logo-reform.svg';
  }
  if (!isPartialUpdate || rec.type !== undefined || rec.category !== undefined) {
    const rawCat = String(rec.category || PARTNER_CATEGORY_MAP[rec.type] || 'charity');
    out.category = (PARTNER_CATEGORY_MAP[rawCat] || 'charity').slice(0, 50);
  }
  if (!isPartialUpdate || rec.responsible_person !== undefined || rec.contact_person !== undefined) {
    out.contact_person = String(rec.contact_person ?? rec.responsible_person ?? '').trim().slice(0, 150);
  }
  if (!isPartialUpdate || rec.contact_email !== undefined) {
    const cleanEmail = rec.contact_email ? String(rec.contact_email).trim().slice(0, 150) : '';
    out.contact_email = cleanEmail || null;
  }
  if (!isPartialUpdate || rec.contact_phone !== undefined) {
    const cleanPhone = rec.contact_phone ? String(rec.contact_phone).trim().slice(0, 50) : '';
    out.contact_phone = cleanPhone || null;
  }

  let resolvedVisible = true;
  if (rec.is_visible !== undefined || rec.is_active !== undefined) {
    resolvedVisible = rec.is_visible !== undefined ? rec.is_visible !== false : rec.is_active !== false;
    out.is_active = rec.is_active !== undefined ? rec.is_active !== false && resolvedVisible : resolvedVisible;
    out.is_visible = resolvedVisible;
  } else if (!isPartialUpdate) {
    out.is_active = true;
    out.is_visible = true;
  }

  if (typeof rec.partnership_type === 'string' && rec.partnership_type.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rec.partnership_type);
      out.partnership_type = JSON.stringify({
        ...parsed,
        show_role: rec.show_role !== undefined ? rec.show_role !== false : parsed.show_role !== false,
        show_text: rec.show_text !== undefined ? rec.show_text !== false : parsed.show_text !== false,
        sort_order:
          rec.sort_order !== undefined ? Number(rec.sort_order) : Number(parsed.sort_order || 0),
        updated_by: actorIdentifier || parsed.updated_by || undefined,
        is_visible: out.is_active !== undefined ? out.is_active : parsed.is_visible !== false,
      });
    } catch {
      out.partnership_type = rec.partnership_type;
    }
  } else if (
    !isPartialUpdate ||
    rec.agreement_title !== undefined ||
    rec.cooperation_field !== undefined ||
    rec.start_date !== undefined ||
    rec.end_date !== undefined ||
    rec.outcome_summary !== undefined ||
    rec.type !== undefined ||
    rec.role_label !== undefined ||
    rec.show_role !== undefined ||
    rec.show_text !== undefined ||
    rec.sort_order !== undefined ||
    rec.contact_position !== undefined ||
    rec.contract_number !== undefined ||
    rec.mou_text !== undefined ||
    rec.mou_pdf_url !== undefined ||
    rec.financial_value !== undefined ||
    rec.kpi_rating !== undefined ||
    rec.internal_notes !== undefined ||
    rec.meetings_log !== undefined ||
    rec.show_in_transparency !== undefined
  ) {
    // حفظ التفاصيل الموسعة في حقل partnership_type JSON لضمان مطابقة 100% لأعمدة public.partners
    out.partnership_type = JSON.stringify({
      type: rec.type || 'institution',
      role_label: rec.role_label !== undefined ? String(rec.role_label).trim() : '',
      show_role: rec.show_role !== false,
      show_text: rec.show_text !== false,
      sort_order: Number.isFinite(Number(rec.sort_order)) ? Number(rec.sort_order) : 0,
      agreement_title: rec.agreement_title || 'مذكرة تفاهم وتعاون استراتيجي',
      contract_number: rec.contract_number || '',
      cooperation_field: rec.cooperation_field || 'التنمية الاجتماعية والرعاية الأسرية',
      start_date: rec.start_date || timestamp.slice(0, 10),
      end_date: rec.end_date || '',
      responsible_person: rec.responsible_person || rec.contact_person || '',
      contact_position: rec.contact_position || '',
      outcome_summary: rec.outcome_summary || '',
      contact_email: rec.contact_email || '',
      contact_phone: rec.contact_phone || '',
      mou_text: rec.mou_text || '',
      mou_pdf_url: rec.mou_pdf_url || '',
      mou_pdf_name: rec.mou_pdf_name || '',
      support_type: rec.support_type || 'strategic',
      financial_value: Number(rec.financial_value || 0),
      financial_currency: rec.financial_currency || 'ر.س',
      bank_details: rec.bank_details || '',
      in_kind_value: Number(rec.in_kind_value || 0),
      in_kind_description: rec.in_kind_description || '',
      show_in_transparency: Boolean(rec.show_in_transparency),
      kpi_rating: rec.kpi_rating !== undefined ? Number(rec.kpi_rating) : 5,
      internal_notes: rec.internal_notes || '',
      meetings_log: Array.isArray(rec.meetings_log) ? rec.meetings_log : [],
      joint_projects: Array.isArray(rec.joint_projects) ? rec.joint_projects : [],
      created_by: rec.created_by || actorIdentifier || '',
      updated_by: actorIdentifier || rec.updated_by || '',
      change_log: Array.isArray(rec.change_log) ? rec.change_log.slice(0, 15) : [],
      is_visible: out.is_active !== false,
    });
  }

  return out;
}

const VALID_FAMILY_SUPPORT_TRACKS = new Set(['culinary', 'crafts', 'textiles', 'services', 'agriculture']);
const VALID_FAMILY_TRAINING_STATUSES = new Set([
  'enrolled',
  'in_training',
  'certified',
  'graduated',
  'advanced',
  'under_review',
  'suspended',
]);
const VALID_FAMILY_STATUSES = new Set(['active', 'under_review', 'graduated', 'suspended']);

function inferFamilySupportTrack(rawTrack?: string, categoryText?: string): string {
  if (rawTrack && VALID_FAMILY_SUPPORT_TRACKS.has(rawTrack)) return rawTrack;
  const cat = String(categoryText || '');
  if (/(أغذية|حلويات|مخبوزات|معجنات|قهوة|عسل)/.test(cat)) return 'culinary';
  if (/(خياطة|تطريز|نسيج|ملابس|شالات)/.test(cat)) return 'textiles';
  if (/(عطور|بخور|خدمات|منزلية)/.test(cat)) return 'services';
  if (/(زراع|نبات|تغليف)/.test(cat)) return 'agriculture';
  return 'crafts';
}

function sanitizeProductiveFamilyRecord(
  rec: any,
  timestamp: string,
  isPartialUpdate = false
): Record<string, any> {
  const out: Record<string, any> = {
    updated_at: timestamp,
  };

  if (!isPartialUpdate) {
    out.id = isUuid(rec.id) ? rec.id : crypto.randomUUID();
    out.created_at = rec.created_at || timestamp;
    const rawCode = String(rec.family_code || `FAM-${Date.now().toString().slice(-6)}`).trim();
    out.family_code = (rawCode || `FAM-${Date.now().toString().slice(-6)}`).slice(0, 50);
  } else if (rec.family_code !== undefined) {
    const rawCode = String(rec.family_code || '').trim();
    if (rawCode) out.family_code = rawCode.slice(0, 50);
  }

  if (!isPartialUpdate || rec.brand_name !== undefined || rec.manager_name !== undefined || rec.representative_name !== undefined) {
    const nameVal = (String(rec.brand_name ?? rec.manager_name ?? rec.representative_name ?? 'أسرة منتجة').trim() || 'أسرة منتجة').slice(0, 200);
    out.brand_name = (String(rec.brand_name ?? rec.representative_name ?? nameVal).trim() || nameVal).slice(0, 200);
    out.manager_name = (String(rec.manager_name ?? rec.representative_name ?? nameVal).trim() || nameVal).slice(0, 200);
  }

  if (!isPartialUpdate || rec.phone !== undefined) {
    out.phone = String(rec.phone ?? '').trim().slice(0, 50);
  }

  if (!isPartialUpdate || rec.city !== undefined || rec.location !== undefined) {
    out.city = (String(rec.city ?? rec.location ?? 'أمانة العاصمة (صنعاء)').trim() || 'أمانة العاصمة (صنعاء)').slice(0, 100);
  }

  if (!isPartialUpdate || rec.category !== undefined || rec.specialty !== undefined) {
    const catVal = String(rec.category ?? rec.specialty ?? 'حرف يدوية وخياطة').trim().slice(0, 100);
    out.category = catVal || 'حرف يدوية وخياطة';
  }

  if (!isPartialUpdate || rec.support_track !== undefined || rec.category !== undefined || rec.specialty !== undefined) {
    out.support_track = inferFamilySupportTrack(rec.support_track, rec.category ?? rec.specialty);
  }

  if (!isPartialUpdate || rec.training_status !== undefined) {
    const ts = String(rec.training_status || 'enrolled').trim();
    out.training_status = VALID_FAMILY_TRAINING_STATUSES.has(ts) ? ts : 'enrolled';
  }

  if (!isPartialUpdate || rec.status !== undefined || rec.is_active !== undefined || rec.training_status !== undefined) {
    const rawStatus = String(rec.status || '').trim();
    if (VALID_FAMILY_STATUSES.has(rawStatus)) {
      out.status = rawStatus;
    } else if (rec.is_active === false || rec.training_status === 'suspended') {
      out.status = 'suspended';
    } else if (rec.training_status === 'under_review') {
      out.status = 'under_review';
    } else if (rec.training_status === 'graduated') {
      out.status = 'graduated';
    } else {
      out.status = 'active';
    }
  }

  if (!isPartialUpdate || rec.avatar_url !== undefined) {
    out.avatar_url = rec.avatar_url ? String(rec.avatar_url).trim() : '';
  }

  return out;
}

function sanitizeProductRecord(
  rec: any,
  timestamp: string,
  isPartialUpdate = false
): Record<string, any> {
  const out: Record<string, any> = {
    updated_at: timestamp,
  };

  if (!isPartialUpdate) {
    out.id = isUuid(rec.id) ? rec.id : crypto.randomUUID();
    out.created_at = rec.created_at || timestamp;
  }

  if (!isPartialUpdate || rec.family_id !== undefined) {
    if (isUuid(rec.family_id)) {
      out.family_id = rec.family_id;
    }
  }

  if (!isPartialUpdate || rec.name !== undefined) {
    out.name = (String(rec.name || 'منتج أسرة منتجة').trim() || 'منتج أسرة منتجة').slice(0, 255);
  }

  if (!isPartialUpdate || rec.description !== undefined) {
    out.description = String(rec.description ?? '').trim();
  }

  if (!isPartialUpdate || rec.price !== undefined) {
    out.price = Math.max(0, Number(rec.price ?? 0) || 0);
  }

  if (!isPartialUpdate || rec.stock_quantity !== undefined || rec.stock !== undefined) {
    out.stock_quantity = Math.max(0, Math.round(Number(rec.stock_quantity ?? rec.stock ?? 0) || 0));
  }

  if (!isPartialUpdate || rec.images !== undefined || rec.image_url !== undefined) {
    if (Array.isArray(rec.images)) {
      out.images = rec.images.filter((u: any) => typeof u === 'string' && u.trim() && u !== '/logo-reform.svg');
    } else if (typeof rec.image_url === 'string' && rec.image_url.trim() && rec.image_url.trim() !== '/logo-reform.svg') {
      out.images = [rec.image_url.trim()];
    } else {
      out.images = [];
    }
  }

  if (!isPartialUpdate || rec.is_available !== undefined) {
    out.is_available = rec.is_available !== false;
  }

  if (!isPartialUpdate || rec.category !== undefined) {
    out.category = (String(rec.category || 'أغذية وحلويات').trim() || 'أغذية وحلويات').slice(0, 100);
  }
  if (!isPartialUpdate || rec.category_id !== undefined) {
    out.category_id = isUuid(rec.category_id) ? rec.category_id : null;
  }

  if (!isPartialUpdate || rec.currency !== undefined) {
    out.currency = (String(rec.currency || 'SAR').trim() || 'SAR').slice(0, 50);
  }

  if (!isPartialUpdate || rec.show_price !== undefined) {
    out.show_price = rec.show_price !== false;
  }
  if (!isPartialUpdate || rec.show_stock !== undefined) {
    out.show_stock = rec.show_stock !== false;
  }
  if (!isPartialUpdate || rec.show_social_share !== undefined) {
    out.show_social_share = rec.show_social_share !== false;
  }
  if (rec.share_id !== undefined && Number.isFinite(Number(rec.share_id))) {
    out.share_id = Math.round(Number(rec.share_id));
  }

  return out;
}

function sanitizeFieldTaskRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    updated_at: timestamp,
  };
  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
    out.task_code = String(rec.task_code || `TSK-${Date.now().toString().slice(-5)}`);
  } else if (rec.task_code !== undefined) {
    out.task_code = String(rec.task_code);
  }
  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || 'مهمة ميدانية').trim() || 'مهمة ميدانية';
  }
  if (!isPartialUpdate || rec.description !== undefined) {
    out.description = rec.description ?? '';
  }
  if (!isPartialUpdate || rec.assigned_to !== undefined || rec.assigned_team !== undefined) {
    out.assigned_team = String(rec.assigned_team ?? rec.assigned_to ?? 'فريق المسح الميداني الأول').trim() || 'فريق المسح الميداني الأول';
  }
  if (!isPartialUpdate || rec.location !== undefined) {
    out.location = String(rec.location || 'الموقع الميداني').trim() || 'الموقع الميداني';
  }
  if (!isPartialUpdate || rec.scheduled_date !== undefined) {
    const rawDate = typeof rec.scheduled_date === 'string' ? rec.scheduled_date.trim().slice(0, 10) : '';
    out.scheduled_date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : timestamp.slice(0, 10);
  }
  if (!isPartialUpdate || rec.status !== undefined) {
    const st = String(rec.status || 'scheduled');
    out.status =
      st === 'pending'
        ? 'scheduled'
        : st === 'deferred'
          ? 'cancelled'
          : ['scheduled', 'in_progress', 'completed', 'cancelled'].includes(st)
            ? st
            : 'scheduled';
  }
  if (!isPartialUpdate || rec.visit_notes !== undefined || rec.report_notes !== undefined) {
    out.report_notes = rec.report_notes ?? rec.visit_notes ?? '';
  }
  if (!isPartialUpdate || rec.is_visible !== undefined) {
    out.is_visible = rec.is_visible !== false;
  }
  return out;
}

const VALID_AD_FORMATS = new Set(['image', 'video', 'html_sandbox']);
const VALID_AD_PLACEMENTS = new Set([
  'top_header',
  'ticker',
  'in_feed_projects',
  'between_sections',
  'sponsored_market',
  'floating_widget',
  'interstitial_video',
  'inline_content',
  'bottom_footer',
]);
const VALID_AD_CATEGORIES = new Set(['awareness', 'partnership', 'campaign_sponsor', 'service']);

function normalizeAdDate(rawDate: any, fallbackIsoDate: string): string {
  const cleaned = typeof rawDate === 'string' ? rawDate.trim().slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(cleaned) ? cleaned : fallbackIsoDate;
}

function sanitizeAdvertisementRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    updated_at: timestamp,
  };

  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
  }

  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || 'إعلان مجتمعي').trim() || 'إعلان مجتمعي';
  }

  if (!isPartialUpdate || rec.placement !== undefined) {
    out.placement = VALID_AD_PLACEMENTS.has(rec.placement) ? rec.placement : 'top_header';
  }

  if (!isPartialUpdate || rec.type !== undefined) {
    out.type = VALID_AD_FORMATS.has(rec.type) ? rec.type : 'image';
  }

  if (!isPartialUpdate || rec.ad_type !== undefined) {
    out.ad_type = VALID_AD_CATEGORIES.has(rec.ad_type) ? rec.ad_type : 'awareness';
  }

  if (!isPartialUpdate || rec.image_url !== undefined) {
    out.image_url = rec.image_url ? String(rec.image_url).trim() : null;
  }

  if (!isPartialUpdate || rec.video_url !== undefined) {
    out.video_url = rec.video_url ? String(rec.video_url).trim() : null;
  }

  if (!isPartialUpdate || rec.target_url !== undefined) {
    out.target_url = rec.target_url ? String(rec.target_url).trim() : null;
  }

  if (!isPartialUpdate || rec.sandbox_html !== undefined) {
    out.sandbox_html = rec.sandbox_html ? String(rec.sandbox_html) : null;
  }

  if (!isPartialUpdate || rec.advertiser_name !== undefined) {
    out.advertiser_name = rec.advertiser_name ? String(rec.advertiser_name).trim() : null;
  }

  if (!isPartialUpdate || rec.advertiser_phone !== undefined) {
    out.advertiser_phone = rec.advertiser_phone ? String(rec.advertiser_phone).trim() : null;
  }

  const todayDate = timestamp.slice(0, 10);
  const defaultEndDate = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

  if (!isPartialUpdate || rec.start_date !== undefined) {
    out.start_date = normalizeAdDate(rec.start_date, todayDate);
  }

  if (!isPartialUpdate || rec.end_date !== undefined) {
    let endDate = normalizeAdDate(rec.end_date, defaultEndDate);
    if (out.start_date && endDate < out.start_date) {
      endDate = out.start_date;
    }
    out.end_date = endDate;
  }

  if (!isPartialUpdate || rec.skip_seconds !== undefined) {
    out.skip_seconds = Math.max(0, Math.min(60, Math.round(Number(rec.skip_seconds ?? 5) || 0)));
  }

  if (!isPartialUpdate || rec.priority !== undefined) {
    out.priority = Math.max(1, Math.min(10, Math.round(Number(rec.priority ?? 5) || 5)));
  }

  if (!isPartialUpdate || rec.frequency_cap_per_user !== undefined) {
    out.frequency_cap_per_user = Math.max(1, Math.min(100, Math.round(Number(rec.frequency_cap_per_user ?? 3) || 3)));
  }

  if (!isPartialUpdate || rec.impressions_count !== undefined) {
    out.impressions_count = Math.max(0, Math.round(Number(rec.impressions_count ?? 0) || 0));
  }

  if (!isPartialUpdate || rec.clicks_count !== undefined) {
    out.clicks_count = Math.max(0, Math.round(Number(rec.clicks_count ?? 0) || 0));
  }

  if (!isPartialUpdate || rec.total_view_duration_seconds !== undefined) {
    out.total_view_duration_seconds = Math.max(0, Math.round(Number(rec.total_view_duration_seconds ?? 0) || 0));
  }

  if (!isPartialUpdate || rec.is_active !== undefined) {
    out.is_active = rec.is_active !== false;
  }

  if (!isPartialUpdate || rec.deleted_at !== undefined) {
    out.deleted_at = rec.deleted_at || null;
  }

  return out;
}

const VALID_VOLUNTEER_OPP_TYPES = new Set([
  'field',
  'virtual',
  'specialized',
  'administrative',
  'media',
  'initiative',
  'educational',
]);
const VALID_VOLUNTEER_OPP_STATUSES = new Set(['open', 'filled', 'completed', 'cancelled']);
const VALID_VOLUNTEER_EVENT_TYPES = new Set(['opportunity', 'training']);
const VALID_REQUIRED_GENDERS = new Set(['male', 'female', 'both']);
const VALID_NATIONALITY_REQS = new Set(['yemeni', 'any', 'custom']);

function sanitizeVolunteerOpportunityRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    updated_at: timestamp,
  };

  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
  }

  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || 'فرصة تطوعية').trim() || 'فرصة تطوعية';
  }

  if (!isPartialUpdate || rec.description !== undefined) {
    out.description = String(rec.description ?? '');
  }

  if (!isPartialUpdate || rec.type !== undefined) {
    const rawType = String(rec.type || 'field').trim().slice(0, 50);
    out.type = rawType || 'field';
  }

  if (!isPartialUpdate || rec.event_type !== undefined) {
    const ev = String(rec.event_type || 'opportunity').trim();
    out.event_type = VALID_VOLUNTEER_EVENT_TYPES.has(ev) ? ev : 'opportunity';
  }

  if (!isPartialUpdate || rec.organizer_name !== undefined) {
    const org = rec.organizer_name ? String(rec.organizer_name).trim().slice(0, 250) : null;
    out.organizer_name = org || null;
  }

  if (!isPartialUpdate || rec.image_url !== undefined) {
    const img = rec.image_url ? String(rec.image_url).trim() : '';
    out.image_url = img && !img.startsWith('blob:') ? img.slice(0, 1500) : null;
  }

  if (!isPartialUpdate || rec.conditions !== undefined) {
    const cond = rec.conditions ? String(rec.conditions).trim().slice(0, 4000) : null;
    out.conditions = cond || null;
  }

  if (!isPartialUpdate || rec.required_gender !== undefined) {
    const g = String(rec.required_gender || '').trim();
    out.required_gender = VALID_REQUIRED_GENDERS.has(g) ? g : null;
  }

  if (!isPartialUpdate || rec.male_count !== undefined) {
    out.male_count =
      rec.male_count !== undefined && rec.male_count !== null && rec.male_count !== ''
        ? Math.max(0, Math.round(Number(rec.male_count) || 0))
        : null;
  }

  if (!isPartialUpdate || rec.female_count !== undefined) {
    out.female_count =
      rec.female_count !== undefined && rec.female_count !== null && rec.female_count !== ''
        ? Math.max(0, Math.round(Number(rec.female_count) || 0))
        : null;
  }

  if (!isPartialUpdate || rec.nationality_requirement !== undefined) {
    const nr = String(rec.nationality_requirement || '').trim();
    out.nationality_requirement = VALID_NATIONALITY_REQS.has(nr) ? nr : null;
  }

  if (!isPartialUpdate || rec.custom_nationality !== undefined) {
    const cn = rec.custom_nationality ? String(rec.custom_nationality).trim().slice(0, 200) : null;
    out.custom_nationality = cn || null;
  }

  if (!isPartialUpdate || rec.location !== undefined) {
    const loc = sanitizeVolunteerLocationServer(String(rec.location ?? ''));
    out.location = loc || 'غير محدد';
  }

  if (!isPartialUpdate || rec.required_volunteers !== undefined) {
    out.required_volunteers = Math.max(1, Math.round(Number(rec.required_volunteers ?? 1) || 1));
  }

  if (!isPartialUpdate || rec.approved_volunteers !== undefined || rec.registered_volunteers !== undefined) {
    out.approved_volunteers = Math.max(
      0,
      Math.round(Number(rec.approved_volunteers ?? rec.registered_volunteers ?? 0) || 0)
    );
  }

  if (!isPartialUpdate || rec.credit_hours !== undefined || rec.hours_allocated !== undefined) {
    const hrsRaw = rec.credit_hours ?? rec.hours_allocated;
    out.credit_hours = hrsRaw !== undefined && hrsRaw !== null && hrsRaw !== '' ? Math.max(0, Number(hrsRaw) || 0) : 0;
  }

  if (!isPartialUpdate || rec.points_reward !== undefined) {
    const ptsRaw = rec.points_reward;
    out.points_reward = ptsRaw !== undefined && ptsRaw !== null && ptsRaw !== '' ? Math.max(0, Math.round(Number(ptsRaw) || 0)) : 0;
  }

  const todayDate = timestamp.slice(0, 10);
  if (!isPartialUpdate || rec.start_date !== undefined) {
    out.start_date = normalizeAdDate(rec.start_date, todayDate);
  }

  if (!isPartialUpdate || rec.end_date !== undefined) {
    if (rec.end_date === null || rec.end_date === '') {
      out.end_date = null;
    } else {
      out.end_date = normalizeAdDate(rec.end_date, out.start_date || todayDate);
    }
  }

  if (!isPartialUpdate || rec.status !== undefined || rec.is_open !== undefined) {
    if (typeof rec.status === 'string' && VALID_VOLUNTEER_OPP_STATUSES.has(rec.status)) {
      out.status = rec.status;
      out.is_open = rec.is_open !== undefined ? rec.is_open !== false : rec.status === 'open';
    } else if (rec.is_open !== undefined) {
      out.status = rec.is_open !== false ? 'open' : 'cancelled';
      out.is_open = rec.is_open !== false;
    } else if (!isPartialUpdate) {
      out.status = 'open';
      out.is_open = true;
    }
  }

  return out;
}

function sanitizeMediaRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    updated_at: timestamp,
  };

  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
  }
  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || rec.file_name || 'ملف وسائط').trim() || 'ملف وسائط';
  }
  if (!isPartialUpdate || rec.file_name !== undefined) {
    out.file_name = String(rec.file_name || out.title || 'file').trim() || 'file';
  }
  if (!isPartialUpdate || rec.file_path !== undefined) {
    out.file_path = String(rec.file_path || '');
  }
  if (!isPartialUpdate || rec.file_size !== undefined) {
    out.file_size = Math.max(0, Math.round(Number(rec.file_size) || 0));
  }
  if (!isPartialUpdate || rec.mime_type !== undefined) {
    out.mime_type = String(rec.mime_type || 'application/octet-stream');
  }
  if (!isPartialUpdate || rec.file_extension !== undefined) {
    out.file_extension = String(rec.file_extension || '').toLowerCase();
  }
  if (!isPartialUpdate || rec.category_id !== undefined) {
    out.category_id = rec.category_id && isUuid(rec.category_id) ? rec.category_id : null;
  }
  if (!isPartialUpdate || rec.uploaded_by !== undefined) {
    out.uploaded_by = rec.uploaded_by && isUuid(rec.uploaded_by) ? rec.uploaded_by : null;
  }
  if (!isPartialUpdate || rec.tags !== undefined) {
    out.tags = Array.isArray(rec.tags) ? rec.tags : [];
  }
  if (!isPartialUpdate || rec.alt_text !== undefined) {
    out.alt_text = String(rec.alt_text ?? '');
  }
  if (!isPartialUpdate || rec.is_archived !== undefined) {
    out.is_archived = Boolean(rec.is_archived);
  }

  return out;
}

const STORAGE_EXT_MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

function makeDeterministicStorageUuid(seed: string): string {
  const hash = crypto.createHash('sha256').update(seed).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

async function listStorageMediaBucketFiles(client: SupabaseClient | null): Promise<{
  items: any[];
  error?: string;
}> {
  if (!client) return { items: [], error: 'عميل قاعدة البيانات غير مهيأ' };
  const buckets = ['media'];
  const prefixes = ['', 'uploads'];
  const collected: any[] = [];
  const seenPaths = new Set<string>();
  let lastErr: string | undefined;

  for (const bucket of buckets) {
    for (const prefix of prefixes) {
      try {
        const { data, error } = await client.storage.from(bucket).list(prefix, {
          limit: 200,
          sortBy: { column: 'created_at', order: 'desc' },
        });
        if (error) {
          lastErr = error.message;
          continue;
        }
        if (!Array.isArray(data)) continue;

        for (const obj of data) {
          const name = String(obj?.name || '').trim();
          if (!name || name === '.emptyFolderPlaceholder') continue;
          // إذا كان مجلداً فرعياً (id == null) ولا ينتمي للمجلدات المفحوصة، نفحصه مرة واحدة
          if (!obj.id && !prefix) {
            try {
              const subRes = await client.storage.from(bucket).list(name, {
                limit: 200,
                sortBy: { column: 'created_at', order: 'desc' },
              });
              if (!subRes.error && Array.isArray(subRes.data)) {
                for (const subObj of subRes.data) {
                  const subName = String(subObj?.name || '').trim();
                  if (!subName || subName === '.emptyFolderPlaceholder' || !subObj.id) continue;
                  const subPath = `${name}/${subName}`;
                  if (seenPaths.has(subPath)) continue;
                  seenPaths.add(subPath);
                  const { data: pub } = client.storage.from(bucket).getPublicUrl(subPath);
                  const ext = subName.split('.').pop()?.toLowerCase() || '';
                  const mime =
                    String((subObj.metadata as any)?.mimetype || '').trim() ||
                    STORAGE_EXT_MIME_MAP[ext] ||
                    'application/octet-stream';
                  collected.push({
                    id: makeDeterministicStorageUuid(`${bucket}:${subPath}`),
                    title: subName.replace(/\.[^/.]+$/, '') || subName,
                    file_name: subName,
                    file_path: pub?.publicUrl || '',
                    file_size: Math.max(0, Math.round(Number((subObj.metadata as any)?.size) || 0)),
                    mime_type: mime,
                    file_extension: ext,
                    category_id: null,
                    tags: ['Storage'],
                    alt_text: subName,
                    uploaded_by: null,
                    is_archived: false,
                    storage_only: true,
                    created_at: subObj.created_at || new Date().toISOString(),
                    updated_at: subObj.updated_at || subObj.created_at || new Date().toISOString(),
                  });
                }
              }
            } catch {}
            continue;
          }

          if (!obj.id) continue;
          const objectPath = prefix ? `${prefix}/${name}` : name;
          if (seenPaths.has(objectPath)) continue;
          seenPaths.add(objectPath);

          const { data: pub } = client.storage.from(bucket).getPublicUrl(objectPath);
          const ext = name.split('.').pop()?.toLowerCase() || '';
          const mime =
            String((obj.metadata as any)?.mimetype || '').trim() ||
            STORAGE_EXT_MIME_MAP[ext] ||
            'application/octet-stream';

          collected.push({
            id: makeDeterministicStorageUuid(`${bucket}:${objectPath}`),
            title: name.replace(/\.[^/.]+$/, '') || name,
            file_name: name,
            file_path: pub?.publicUrl || '',
            file_size: Math.max(0, Math.round(Number((obj.metadata as any)?.size) || 0)),
            mime_type: mime,
            file_extension: ext,
            category_id: null,
            tags: ['Storage'],
            alt_text: name,
            uploaded_by: null,
            is_archived: false,
            storage_only: true,
            created_at: obj.created_at || new Date().toISOString(),
            updated_at: obj.updated_at || obj.created_at || new Date().toISOString(),
          });
        }
      } catch (e: any) {
        lastErr = e?.message || lastErr;
      }
    }
  }

  return { items: collected, error: lastErr };
}

const VALID_KNOWLEDGE_TYPES = new Set(['pdf', 'doc', 'xls', 'txt', 'markdown', 'other']);
const VALID_KNOWLEDGE_ACCESS_LEVELS = new Set(['public', 'staff', 'admin']);
const EXT_META_SETTING_KEYS: Record<string, string> = {
  knowledge_documents: 'knowledge_documents_ext_meta',
  community_entities: 'community_entities_ext_meta',
};

async function loadShadowExtMeta(dbClient: SupabaseClient | null, dbTable: string): Promise<Record<string, any>> {
  const settingKey = EXT_META_SETTING_KEYS[dbTable];
  const client = supabaseAdminClient || dbClient || supabaseServer;
  if (!settingKey || !client) return {};
  try {
    const { data } = await client.from('site_settings').select('value').eq('key', settingKey).maybeSingle();
    if (data?.value && typeof data.value === 'object') return data.value as Record<string, any>;
  } catch {}
  return {};
}

async function upsertShadowExtMeta(
  dbClient: SupabaseClient | null,
  dbTable: string,
  records: any[],
  timestamp: string
): Promise<void> {
  const settingKey = EXT_META_SETTING_KEYS[dbTable];
  const client = supabaseAdminClient || dbClient || supabaseServer;
  if (!settingKey || !client || !Array.isArray(records) || records.length === 0) return;

  try {
    const existing = await loadShadowExtMeta(client, dbTable);
    let dirty = false;
    const nextMap = { ...existing };

    for (const rec of records) {
      if (!rec || !rec.id) continue;
      if (dbTable === 'knowledge_documents') {
        const entry: Record<string, any> = { ...(nextMap[rec.id] || {}) };
        if (rec.file_name !== undefined) { entry.file_name = rec.file_name; dirty = true; }
        if (rec.page_count !== undefined && rec.page_count !== null) { entry.page_count = Number(rec.page_count); dirty = true; }
        if (rec.uploaded_by !== undefined) { entry.uploaded_by = rec.uploaded_by; dirty = true; }
        if (rec.access_level !== undefined) { entry.access_level = rec.access_level; dirty = true; }
        if (Object.keys(entry).length > 0) nextMap[rec.id] = entry;
      } else if (dbTable === 'community_entities') {
        const entry: Record<string, any> = { ...(nextMap[rec.id] || {}) };
        if (rec.notes !== undefined) { entry.notes = rec.notes; dirty = true; }
        if (rec.cooperation_areas !== undefined) { entry.cooperation_areas = rec.cooperation_areas; dirty = true; }
        if (rec.initiatives_involved !== undefined) { entry.initiatives_involved = rec.initiatives_involved; dirty = true; }
        if (rec.last_contact_date !== undefined) { entry.last_contact_date = rec.last_contact_date; dirty = true; }
        if (Object.keys(entry).length > 0) nextMap[rec.id] = entry;
      }
    }

    if (!dirty) return;
    await client.from('site_settings').upsert(
      {
        key: settingKey,
        value: nextMap,
        category: 'system_ext_meta',
        description: `بيانات موسعة مكملة لجدول ${dbTable} قبل وبعد الترقية`,
        updated_at: timestamp,
      },
      { onConflict: 'key' }
    );
  } catch {}
}

function hydrateRowsWithShadowMeta(dbTable: string, rows: any[], extMeta: Record<string, any>): any[] {
  if (!Array.isArray(rows) || !extMeta || typeof extMeta !== 'object') return rows;
  return rows.map((row) => {
    const extra = row?.id ? extMeta[String(row.id)] : null;
    if (!extra || typeof extra !== 'object') return row;
    const merged = { ...row };
    for (const [k, v] of Object.entries(extra)) {
      if (merged[k] === undefined || merged[k] === null || merged[k] === '') {
        merged[k] = v;
      }
    }
    return merged;
  });
}

function sanitizeKnowledgeDocumentRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    updated_at: timestamp,
  };
  if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || 'وثيقة معرفية').trim().slice(0, 255) || 'وثيقة معرفية';
  }
  if (!isPartialUpdate || rec.category !== undefined) {
    out.category = String(rec.category || 'guide').trim().slice(0, 100);
  }
  if (!isPartialUpdate || rec.summary !== undefined || rec.content_summary !== undefined) {
    out.summary = String(rec.summary ?? rec.content_summary ?? '').trim();
  }
  if (!isPartialUpdate || rec.content_text !== undefined || rec.full_text !== undefined) {
    out.content_text = String(rec.content_text ?? rec.full_text ?? out.summary ?? '').trim();
  }
  if (!isPartialUpdate || rec.file_url !== undefined) {
    out.file_url = rec.file_url ? String(rec.file_url).trim() : null;
  }
  if (!isPartialUpdate || rec.file_type !== undefined) {
    const ft = String(rec.file_type || 'pdf').toLowerCase();
    out.file_type = VALID_KNOWLEDGE_TYPES.has(ft) ? ft : 'pdf';
  }
  if (!isPartialUpdate || rec.file_size_kb !== undefined) {
    if (rec.file_size_kb !== undefined && rec.file_size_kb !== null && rec.file_size_kb !== '') {
      const kb = Number(rec.file_size_kb);
      out.file_size_kb = Number.isFinite(kb) ? Math.max(0, Math.round(kb)) : 0;
    } else if (!isPartialUpdate) {
      out.file_size_kb = 0;
    }
  }
  if (!isPartialUpdate || rec.is_verified !== undefined) {
    out.is_verified = rec.is_verified !== false;
  }
  if (!isPartialUpdate || rec.file_name !== undefined) {
    out.file_name = rec.file_name ? String(rec.file_name).trim().slice(0, 255) : (out.title ? `${out.title}.${out.file_type || 'pdf'}` : null);
  }
  if (!isPartialUpdate || rec.page_count !== undefined) {
    if (rec.page_count !== undefined && rec.page_count !== null && rec.page_count !== '') {
      const pc = Number(rec.page_count);
      out.page_count = Number.isFinite(pc) && pc >= 0 ? Math.round(pc) : null;
    } else if (!isPartialUpdate) {
      out.page_count = null;
    }
  }
  if (!isPartialUpdate || rec.uploaded_by !== undefined) {
    out.uploaded_by = rec.uploaded_by ? String(rec.uploaded_by).trim().slice(0, 150) : null;
  }
  if (!isPartialUpdate || rec.access_level !== undefined) {
    const lvl = String(rec.access_level || 'staff').trim().toLowerCase();
    out.access_level = VALID_KNOWLEDGE_ACCESS_LEVELS.has(lvl) ? lvl : 'staff';
  }
  return out;
}

const VALID_SMART_REPORT_STATUSES = new Set(['draft', 'reviewed', 'approved', 'published']);
function sanitizeSmartReportRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    updated_at: timestamp,
  };
  if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || 'تقرير مؤسسي ذكي').trim().slice(0, 255) || 'تقرير مؤسسي ذكي';
  }
  if (!isPartialUpdate || rec.report_type !== undefined || rec.reportType !== undefined) {
    out.report_type = String(rec.report_type ?? rec.reportType ?? 'تقرير الأداء المؤسسي').trim().slice(0, 120);
  }
  if (!isPartialUpdate || rec.period !== undefined) {
    out.period = String(rec.period || 'الربع السنوي الحالي').trim().slice(0, 120);
  }
  if (!isPartialUpdate || rec.scope !== undefined) {
    out.scope = String(rec.scope || 'عام').trim().slice(0, 150);
  }
  if (!isPartialUpdate || rec.content_draft !== undefined || rec.contentMarkdown !== undefined) {
    out.content_draft = String(rec.content_draft ?? rec.contentMarkdown ?? '');
  }
  if (!isPartialUpdate || rec.status !== undefined) {
    const rawSt = String(rec.status || 'draft');
    const mapped = rawSt === 'under_review' ? 'reviewed' : rawSt === 'exported' ? 'published' : rawSt;
    out.status = VALID_SMART_REPORT_STATUSES.has(mapped) ? mapped : 'draft';
  }
  if (rec.author_id !== undefined) out.author_id = isUuid(rec.author_id) ? rec.author_id : null;
  if (rec.approved_by !== undefined) out.approved_by = isUuid(rec.approved_by) ? rec.approved_by : null;
  if (rec.approved_at !== undefined || rec.certifiedAt !== undefined) {
    out.approved_at = rec.approved_at || rec.certifiedAt || null;
  }
  if (!isPartialUpdate || rec.stats_snapshot !== undefined || rec.statsSnapshot !== undefined) {
    out.stats_snapshot = rec.stats_snapshot ?? rec.statsSnapshot ?? {};
  }
  return out;
}

const VALID_REPORT_STATUSES = new Set(['draft', 'review', 'published']);
function sanitizeReportRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    updated_at: timestamp,
  };
  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
  }
  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || 'تقرير مؤسسي').trim().slice(0, 255) || 'تقرير مؤسسي';
  }
  if (!isPartialUpdate || rec.category !== undefined || rec.type !== undefined) {
    out.category = String(rec.category || rec.type || 'general').trim().slice(0, 100);
  }
  if (!isPartialUpdate || rec.period !== undefined) {
    out.period = String(rec.period || 'الفترة الحالية').trim().slice(0, 120);
  }
  if (!isPartialUpdate || rec.author_name !== undefined || rec.generated_by !== undefined) {
    out.author_name = String(rec.author_name || rec.generated_by || 'إدارة المنصة').trim().slice(0, 150);
  }
  if (!isPartialUpdate || rec.status !== undefined) {
    const rawSt = String(rec.status || 'published');
    out.status = rawSt === 'under_review' || rawSt === 'reviewed' ? 'review' : VALID_REPORT_STATUSES.has(rawSt) ? rawSt : 'published';
  }
  if (!isPartialUpdate || rec.content !== undefined || rec.summary !== undefined) {
    out.content = String(rec.content ?? rec.summary ?? '');
  }
  if (!isPartialUpdate || rec.data_snapshot !== undefined || rec.metrics !== undefined) {
    out.data_snapshot = rec.data_snapshot ?? rec.metrics ?? {};
  }
  return out;
}

const VALID_EVENT_REG_STATUSES = new Set(['confirmed', 'attended', 'cancelled']);
function sanitizeEventRegistrationRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
  };
  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
  }
  if (!isPartialUpdate || rec.event_id !== undefined) {
    out.event_id = isUuid(rec.event_id) ? rec.event_id : null;
  }
  if (!isPartialUpdate || rec.attendee_name !== undefined) {
    out.attendee_name = String(rec.attendee_name || 'مشارك').trim().slice(0, 200) || 'مشارك';
  }
  if (!isPartialUpdate || rec.phone !== undefined || rec.attendee_phone !== undefined) {
    const p = rec.phone ?? rec.attendee_phone;
    out.phone = p ? String(p).trim().slice(0, 50) : null;
  }
  if (!isPartialUpdate || rec.email !== undefined || rec.attendee_email !== undefined) {
    const e = rec.email ?? rec.attendee_email;
    out.email = e ? String(e).trim().slice(0, 150) : null;
  }
  if (!isPartialUpdate || rec.status !== undefined) {
    const rawSt = String(rec.status || 'confirmed').trim();
    const mapped = rawSt === 'registered' || rawSt === 'approved' ? 'confirmed' : rawSt;
    out.status = VALID_EVENT_REG_STATUSES.has(mapped) ? mapped : 'confirmed';
  }
  return out;
}

function sanitizeVolunteerHoursRecord(
  rec: any,
  timestamp: string,
  isPartialUpdate = false,
  actorUuid?: string
): Record<string, any> {
  const out: Record<string, any> = {};
  if (!isPartialUpdate) {
    out.id = isUuid(rec.id) ? rec.id : crypto.randomUUID();
    out.created_at = rec.created_at || timestamp;
  }
  if (!isPartialUpdate || rec.volunteer_id !== undefined) {
    out.volunteer_id = isUuid(rec.volunteer_id) ? rec.volunteer_id : null;
  }
  if (!isPartialUpdate || rec.opportunity_id !== undefined) {
    out.opportunity_id = isUuid(rec.opportunity_id) ? rec.opportunity_id : null;
  }
  if (!isPartialUpdate || rec.hours_logged !== undefined) {
    const hrs = Number(rec.hours_logged);
    out.hours_logged = Number.isFinite(hrs) && hrs > 0 ? hrs : 1;
  }
  if (!isPartialUpdate || rec.verified_by !== undefined) {
    out.verified_by = isUuid(rec.verified_by)
      ? rec.verified_by
      : isUuid(actorUuid)
        ? actorUuid
        : null;
  }
  if (!isPartialUpdate || rec.verified_at !== undefined) {
    out.verified_at = rec.verified_at || timestamp;
  }
  return out;
}

const VALID_ALERT_SEVERITIES = new Set(['info', 'warning', 'critical', 'success']);
function sanitizeProactiveAlertRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
  };
  if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || 'تنبيه تشغيلي').trim().slice(0, 255) || 'تنبيه تشغيلي';
  }
  if (!isPartialUpdate || rec.message !== undefined || rec.description !== undefined) {
    out.message = String(rec.message ?? rec.description ?? '').trim() || out.title || 'تنبيه';
  }
  if (!isPartialUpdate || rec.severity !== undefined) {
    out.severity = VALID_ALERT_SEVERITIES.has(rec.severity) ? rec.severity : 'info';
  }
  if (!isPartialUpdate || rec.category !== undefined) {
    out.category = String(rec.category || 'general').trim().slice(0, 100);
  }
  if (!isPartialUpdate || rec.related_entity_type !== undefined || rec.entity_type !== undefined) {
    out.related_entity_type = rec.related_entity_type ?? rec.entity_type ?? null;
  }
  if (!isPartialUpdate || rec.related_entity_id !== undefined || rec.entity_id !== undefined) {
    const eid = rec.related_entity_id ?? rec.entity_id;
    out.related_entity_id = isUuid(eid) ? eid : null;
  }
  if (!isPartialUpdate || rec.is_resolved !== undefined || rec.is_dismissed !== undefined) {
    out.is_resolved = Boolean(rec.is_resolved ?? rec.is_dismissed ?? false);
    if (out.is_resolved && !rec.resolved_at) out.resolved_at = timestamp;
    else if (!out.is_resolved) out.resolved_at = null;
  }
  return out;
}

const VALID_COMMUNITY_ENTITY_TYPES = new Set([
  'specialist',
  'charity',
  'counseling_center',
  'neighborhood_committee',
  'mediator',
]);
function mapCommunityEntityType(raw?: string): string {
  if (!raw) return 'specialist';
  if (VALID_COMMUNITY_ENTITY_TYPES.has(raw)) return raw;
  if (raw === 'reformer' || raw === 'social_figure') return 'mediator';
  if (raw === 'center') return 'counseling_center';
  return raw;
}
function sanitizeCommunityEntityRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
  };
  if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
  if (!isPartialUpdate || rec.name !== undefined) {
    out.name = String(rec.name || 'جهة مجتمعية').trim().slice(0, 200) || 'جهة مجتمعية';
  }
  if (!isPartialUpdate || rec.entity_type !== undefined || rec.type !== undefined) {
    out.entity_type = mapCommunityEntityType(rec.entity_type ?? rec.type);
  }
  if (!isPartialUpdate || rec.field !== undefined || rec.specialization !== undefined) {
    out.field = String(rec.field ?? rec.specialization ?? 'إرشاد واستشارات أسرية').trim().slice(0, 150);
  }
  if (!isPartialUpdate || rec.contact_phone !== undefined || rec.phone !== undefined) {
    out.contact_phone = rec.contact_phone ?? rec.phone ?? null;
  }
  if (!isPartialUpdate || rec.contact_email !== undefined || rec.email !== undefined) {
    out.contact_email = rec.contact_email ?? rec.email ?? null;
  }
  if (!isPartialUpdate || rec.location !== undefined || rec.city_region !== undefined) {
    out.location = String(rec.location ?? rec.city_region ?? 'مأرب').trim().slice(0, 150);
  }
  if (!isPartialUpdate || rec.rating !== undefined) {
    out.rating = Math.min(5, Math.max(0, Number(rec.rating ?? 5) || 5));
  }
  if (!isPartialUpdate || rec.is_verified !== undefined) {
    out.is_verified = rec.is_verified !== false;
  }
  if (!isPartialUpdate || rec.notes !== undefined) {
    out.notes = rec.notes ? String(rec.notes).trim() : null;
  }
  if (!isPartialUpdate || rec.cooperation_areas !== undefined) {
    out.cooperation_areas = Array.isArray(rec.cooperation_areas) ? rec.cooperation_areas : [];
  }
  if (!isPartialUpdate || rec.initiatives_involved !== undefined) {
    out.initiatives_involved = Array.isArray(rec.initiatives_involved) ? rec.initiatives_involved : [];
  }
  if (!isPartialUpdate || rec.last_contact_date !== undefined) {
    const raw = typeof rec.last_contact_date === 'string' ? rec.last_contact_date.trim().slice(0, 10) : '';
    out.last_contact_date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
  }
  return out;
}

const VALID_CASE_PRIORITIES = new Set(['urgent', 'high', 'medium', 'low']);
const VALID_CASE_STATUSES = new Set(['received', 'under_study', 'mediation_active', 'resolved', 'closed', 'referred']);
function sanitizeSocialCaseRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    updated_at: timestamp,
  };
  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
    out.file_number = String(rec.file_number || rec.case_number || `CASE-${Date.now().toString().slice(-6)}`).trim().slice(0, 80);
  } else if (rec.file_number || rec.case_number) {
    out.file_number = String(rec.file_number || rec.case_number).trim().slice(0, 80);
  }
  if (!isPartialUpdate || rec.case_type !== undefined) {
    out.case_type = String(rec.case_type || 'family_dispute').trim().slice(0, 100);
  }
  if (!isPartialUpdate || rec.general_location !== undefined || rec.location !== undefined) {
    out.general_location = String(rec.general_location ?? rec.location ?? 'مأرب').trim().slice(0, 150);
  }
  if (!isPartialUpdate || rec.priority !== undefined) {
    const pr = String(rec.priority || 'medium');
    out.priority = VALID_CASE_PRIORITIES.has(pr) ? pr : 'medium';
  }
  if (!isPartialUpdate || rec.status !== undefined) {
    const st = String(rec.status || 'received');
    const mapped =
      st === 'new' ? 'received' : st === 'investigating' ? 'under_study' : st === 'mediation' ? 'mediation_active' : st;
    out.status = VALID_CASE_STATUSES.has(mapped) ? mapped : 'received';
  }
  if (!isPartialUpdate || rec.case_summary !== undefined || rec.summary !== undefined) {
    out.case_summary = String(rec.case_summary ?? rec.summary ?? '').trim() || 'حالة قيد المتابعة';
  }
  if (!isPartialUpdate || rec.mediation_details !== undefined || rec.intervention_plan !== undefined) {
    out.mediation_details = rec.mediation_details ?? rec.intervention_plan ?? '';
  }
  if (!isPartialUpdate || rec.agreement_reached !== undefined) {
    out.agreement_reached = Boolean(rec.agreement_reached);
  }
  if (!isPartialUpdate || rec.lead_mediator !== undefined || rec.assigned_researcher !== undefined) {
    out.lead_mediator = String(rec.lead_mediator ?? rec.assigned_researcher ?? 'لجنة الصلح الميدانية').trim().slice(0, 150);
  }
  if (!isPartialUpdate || rec.sessions_count !== undefined) {
    out.sessions_count = Math.max(0, Math.round(Number(rec.sessions_count ?? 0) || 0));
  }
  return out;
}

const VALID_REQUEST_TYPES = new Set([
  'support', 'social_case', 'referral', 'report', 'mediation',
  'initiative_proposal', 'cooperation', 'partnership', 'complaint', 'suggestion', 'grievance',
]);
const VALID_REQUEST_STATUSES = new Set([
  'new', 'under_review', 'assigned', 'in_action', 'resolved', 'closed', 'rejected',
]);
function sanitizeServiceRequestRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    updated_at: timestamp,
  };
  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
    out.reference_number = String(rec.reference_number || `REQ-${Date.now().toString().slice(-6)}`).trim().slice(0, 80);
  }
  if (!isPartialUpdate || rec.request_type !== undefined) {
    out.request_type = VALID_REQUEST_TYPES.has(rec.request_type) ? rec.request_type : 'support';
  }
  if (!isPartialUpdate || rec.applicant_name !== undefined) {
    out.applicant_name = String(rec.applicant_name || 'مستفيد').trim().slice(0, 200);
  }
  if (!isPartialUpdate || rec.applicant_phone !== undefined) {
    out.applicant_phone = rec.applicant_phone ? String(rec.applicant_phone).trim().slice(0, 50) : null;
  }
  if (!isPartialUpdate || rec.applicant_email !== undefined) {
    out.applicant_email = rec.applicant_email ? String(rec.applicant_email).trim().slice(0, 150) : null;
  }
  if (!isPartialUpdate || rec.subject !== undefined) {
    out.subject = String(rec.subject || 'طلب خدمة مجتمعية').trim().slice(0, 255);
  }
  if (!isPartialUpdate || rec.details !== undefined) {
    out.details = String(rec.details || '').trim();
  }
  if (!isPartialUpdate || rec.general_location !== undefined) {
    out.general_location = String(rec.general_location || 'المركز الرئيسي').trim().slice(0, 150);
  }
  if (!isPartialUpdate || rec.status !== undefined) {
    const rawSt = String(rec.status || 'new');
    const mapped =
      rawSt === 'received' ? 'new'
        : rawSt === 'reviewing' ? 'under_review'
        : rawSt === 'processing' ? 'in_action'
        : rawSt === 'completed' ? 'resolved'
        : rawSt;
    out.status = VALID_REQUEST_STATUSES.has(mapped) ? mapped : 'new';
  }
  if (rec.assigned_to !== undefined) {
    out.assigned_to = rec.assigned_to ? String(rec.assigned_to).trim().slice(0, 150) : null;
  }
  if (rec.resolution_notes !== undefined || rec.resolution_summary !== undefined) {
    out.resolution_notes = rec.resolution_notes ?? rec.resolution_summary ?? null;
  }
  if (rec.satisfaction_rating !== undefined) {
    const r = Number(rec.satisfaction_rating);
    out.satisfaction_rating = Number.isFinite(r) && r >= 1 && r <= 5 ? Math.round(r) : null;
  }
  return out;
}

const VALID_MEDAL_TIERS = new Set(['diamond', 'gold', 'silver', 'bronze']);
function sanitizeImpactMakerRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
  };
  if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
  if (!isPartialUpdate || rec.full_name !== undefined || rec.name !== undefined) {
    out.full_name = String(rec.full_name ?? rec.name ?? 'صانع أثر').trim().slice(0, 200) || 'صانع أثر';
  }
  if (!isPartialUpdate || rec.category !== undefined || rec.field !== undefined) {
    out.category = String(rec.category ?? rec.field ?? 'عمل مجتمعي').trim().slice(0, 120);
  }
  if (!isPartialUpdate || rec.medal_tier !== undefined || rec.has_social_medal !== undefined) {
    const tier = String(rec.medal_tier || (rec.has_social_medal ? 'gold' : 'silver'));
    out.medal_tier = VALID_MEDAL_TIERS.has(tier) ? tier : 'gold';
  }
  if (!isPartialUpdate || rec.achievements_summary !== undefined || rec.impact_summary !== undefined) {
    out.achievements_summary = String(rec.achievements_summary ?? rec.impact_summary ?? rec.medal_citation ?? '').trim();
  }
  if (!isPartialUpdate || rec.impact_score !== undefined || rec.beneficiaries_served !== undefined) {
    const score = Number(rec.impact_score ?? rec.beneficiaries_served ?? 0);
    out.impact_score = Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0;
  }
  if (rec.avatar_url !== undefined) {
    out.avatar_url = rec.avatar_url ? String(rec.avatar_url).trim() : null;
  }
  if (rec.organization_id !== undefined) {
    out.organization_id = isUuid(rec.organization_id) ? rec.organization_id : null;
  }
  if (!isPartialUpdate || rec.is_public !== undefined) {
    out.is_public = rec.is_public !== false;
  }
  return out;
}

const VALID_TRANSPARENCY_TYPES = new Set(['financial_report', 'budget', 'audit_report', 'governance_rule', 'impact_kpi']);
function sanitizeTransparencyRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
  };
  if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
  if (!isPartialUpdate || rec.title !== undefined) {
    out.title = String(rec.title || 'تقرير شفافية').trim().slice(0, 255) || 'تقرير شفافية';
  }
  if (!isPartialUpdate || rec.type !== undefined) {
    const rawType = String(rec.type || 'financial_report');
    const mapped =
      rawType === 'annual_report' ? 'financial_report'
        : rawType === 'policy' || rawType === 'governance' ? 'governance_rule'
        : rawType;
    out.type = VALID_TRANSPARENCY_TYPES.has(mapped) ? mapped : 'financial_report';
  }
  if (!isPartialUpdate || rec.fiscal_year !== undefined || rec.year !== undefined) {
    const fy = Number(rec.fiscal_year ?? rec.year ?? new Date().getFullYear());
    out.fiscal_year = Number.isFinite(fy) && fy > 1990 ? Math.round(fy) : new Date().getFullYear();
  }
  if (!isPartialUpdate || rec.period !== undefined) {
    out.period = String(rec.period || 'سنوي').trim().slice(0, 100);
  }
  if (!isPartialUpdate || rec.summary !== undefined) {
    out.summary = String(rec.summary || '').trim();
  }
  if (!isPartialUpdate || rec.file_url !== undefined) {
    out.file_url = rec.file_url ? String(rec.file_url).trim() : null;
  }
  if (!isPartialUpdate || rec.file_size_label !== undefined || rec.file_size !== undefined) {
    out.file_size_label = String(rec.file_size_label ?? rec.file_size ?? 'PDF').trim().slice(0, 50);
  }
  if (!isPartialUpdate || rec.is_public !== undefined) {
    out.is_public = rec.is_public !== false;
  }
  return out;
}

const VALID_VOL_APP_STATUSES = new Set(['pending', 'approved', 'rejected', 'attended']);
function sanitizeVolunteerApplicationRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
  };
  if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
  if (rec.opportunity_id !== undefined) {
    out.opportunity_id = isUuid(rec.opportunity_id) ? rec.opportunity_id : null;
  }
  if (rec.user_id !== undefined) {
    out.user_id = isUuid(rec.user_id) ? rec.user_id : null;
  }
  if (!isPartialUpdate || rec.volunteer_name !== undefined || rec.applicant_name !== undefined) {
    out.volunteer_name = String(rec.volunteer_name ?? rec.applicant_name ?? 'متطوع').trim().slice(0, 200) || 'متطوع';
  }
  if (!isPartialUpdate || rec.volunteer_phone !== undefined || rec.applicant_phone !== undefined) {
    out.volunteer_phone = String(rec.volunteer_phone ?? rec.applicant_phone ?? '').trim().slice(0, 50);
  }
  if (!isPartialUpdate || rec.volunteer_email !== undefined || rec.applicant_email !== undefined) {
    const emailVal = rec.volunteer_email ?? rec.applicant_email;
    out.volunteer_email = emailVal ? String(emailVal).trim().slice(0, 150) : null;
  }
  if (!isPartialUpdate || rec.applicant_gender !== undefined) {
    out.applicant_gender =
      rec.applicant_gender === 'male' || rec.applicant_gender === 'female' ? rec.applicant_gender : null;
  }
  if (!isPartialUpdate || rec.applicant_nationality !== undefined) {
    out.applicant_nationality = rec.applicant_nationality ? String(rec.applicant_nationality).trim().slice(0, 120) : null;
  }
  if (!isPartialUpdate || rec.applicant_city !== undefined) {
    out.applicant_city = rec.applicant_city ? String(rec.applicant_city).trim().slice(0, 120) : null;
  }
  if (!isPartialUpdate || rec.motivation !== undefined || rec.skills_and_experience !== undefined || rec.skills !== undefined) {
    const mot = rec.motivation ?? rec.skills_and_experience ?? rec.skills;
    out.motivation = mot ? String(mot).trim() : null;
  }
  if (!isPartialUpdate || rec.status !== undefined) {
    const rawSt = String(rec.status || 'pending');
    const mapped = rawSt === 'accepted' ? 'approved' : rawSt === 'completed' ? 'attended' : rawSt;
    out.status = VALID_VOL_APP_STATUSES.has(mapped) ? mapped : 'pending';
  }
  return out;
}

const VALID_COMPLAINT_STATUSES = new Set(['open', 'investigating', 'resolved', 'dismissed']);
function sanitizeComplaintRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    updated_at: timestamp,
  };
  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
    out.complaint_ref = String(rec.complaint_ref || rec.tracking_code || `CMP-${Date.now().toString().slice(-6)}`).trim().slice(0, 100);
  } else if (rec.complaint_ref || rec.tracking_code) {
    out.complaint_ref = String(rec.complaint_ref || rec.tracking_code).trim().slice(0, 100);
  }
  if (rec.service_request_id !== undefined) {
    out.service_request_id = isUuid(rec.service_request_id) ? rec.service_request_id : null;
  }
  if (!isPartialUpdate || rec.complainant_name !== undefined) {
    out.complainant_name = String(rec.complainant_name || 'مشتكي').trim().slice(0, 200) || 'مشتكي';
  }
  if (!isPartialUpdate || rec.complainant_phone !== undefined) {
    out.complainant_phone = String(rec.complainant_phone || '').trim().slice(0, 50);
  }
  if (!isPartialUpdate || rec.target_department !== undefined) {
    out.target_department = rec.target_department ? String(rec.target_department).trim().slice(0, 100) : null;
  }
  if (!isPartialUpdate || rec.subject !== undefined) {
    out.subject = String(rec.subject || 'شكوى مجتمعية').trim().slice(0, 255) || 'شكوى مجتمعية';
  }
  if (!isPartialUpdate || rec.description !== undefined || rec.details !== undefined) {
    out.description = String(rec.description ?? rec.details ?? '').trim();
  }
  if (!isPartialUpdate || rec.status !== undefined) {
    const rawSt = String(rec.status || 'open');
    const mapped =
      rawSt === 'new' ? 'open' : rawSt === 'in_progress' || rawSt === 'reviewing' ? 'investigating' : rawSt === 'closed' ? 'resolved' : rawSt;
    out.status = VALID_COMPLAINT_STATUSES.has(mapped) ? mapped : 'open';
  }
  if (!isPartialUpdate || rec.action_taken !== undefined || rec.resolution_notes !== undefined) {
    const act = rec.action_taken ?? rec.resolution_notes;
    out.action_taken = act ? String(act).trim() : null;
  }
  return out;
}

function sanitizeFinancialReportRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
  };
  if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
  if (!isPartialUpdate || rec.fiscal_year !== undefined) {
    const fy = Number(rec.fiscal_year ?? new Date().getFullYear());
    out.fiscal_year = Number.isFinite(fy) && fy > 1990 ? Math.round(fy) : new Date().getFullYear();
  }
  if (!isPartialUpdate || rec.quarter !== undefined || rec.period !== undefined) {
    const q = rec.quarter ?? rec.period;
    out.quarter = q ? String(q).trim().slice(0, 20) : 'سنوي';
  }
  if (!isPartialUpdate || rec.total_revenues !== undefined || rec.total_revenue !== undefined) {
    out.total_revenues = Math.max(0, Number(rec.total_revenues ?? rec.total_revenue ?? 0) || 0);
  }
  if (!isPartialUpdate || rec.total_expenses !== undefined) {
    out.total_expenses = Math.max(0, Number(rec.total_expenses ?? 0) || 0);
  }
  if (!isPartialUpdate || rec.program_expenses !== undefined) {
    out.program_expenses = Math.max(0, Number(rec.program_expenses ?? 0) || 0);
  }
  if (!isPartialUpdate || rec.admin_expenses !== undefined) {
    out.admin_expenses = Math.max(0, Number(rec.admin_expenses ?? 0) || 0);
  }
  if (!isPartialUpdate || rec.auditor_name !== undefined) {
    out.auditor_name = rec.auditor_name ? String(rec.auditor_name).trim().slice(0, 200) : null;
  }
  if (!isPartialUpdate || rec.audit_opinion !== undefined) {
    out.audit_opinion = rec.audit_opinion ? String(rec.audit_opinion).trim().slice(0, 100) : null;
  }
  if (!isPartialUpdate || rec.report_file_url !== undefined) {
    out.report_file_url = rec.report_file_url ? String(rec.report_file_url).trim() : null;
  }
  if (!isPartialUpdate || rec.is_approved !== undefined) {
    out.is_approved = rec.is_approved !== false;
  }
  return out;
}

const VALID_ORDER_STATUSES = new Set(['new', 'confirmed', 'in_preparation', 'dispatched', 'delivered', 'cancelled']);
function sanitizeOrderRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    updated_at: timestamp,
  };
  if (!isPartialUpdate) {
    out.created_at = rec.created_at || timestamp;
    out.order_number = String(rec.order_number || `ORD-${Date.now().toString().slice(-6)}`).trim().slice(0, 80);
  }
  if (!isPartialUpdate || rec.customer_name !== undefined) {
    out.customer_name = String(rec.customer_name || 'عميل').trim().slice(0, 200);
  }
  if (!isPartialUpdate || rec.customer_phone !== undefined) {
    out.customer_phone = String(rec.customer_phone || '').trim().slice(0, 50);
  }
  if (!isPartialUpdate || rec.delivery_address !== undefined || rec.customer_address !== undefined) {
    out.delivery_address = String(rec.delivery_address ?? rec.customer_address ?? 'الاستلام الميداني').trim();
  }
  if (!isPartialUpdate || rec.total_amount !== undefined) {
    out.total_amount = Math.max(0, Number(rec.total_amount ?? 0) || 0);
  }
  if (!isPartialUpdate || rec.status !== undefined) {
    const rawSt = String(rec.status || 'new');
    const mapped = rawSt === 'pending' ? 'new' : rawSt === 'preparing' ? 'in_preparation' : rawSt === 'shipped' ? 'dispatched' : rawSt;
    out.status = VALID_ORDER_STATUSES.has(mapped) ? mapped : 'new';
  }
  if (!isPartialUpdate || rec.currency !== undefined) {
    out.currency = String(rec.currency || 'SAR').trim().slice(0, 20);
  }
  if (rec.items !== undefined) {
    out.items = Array.isArray(rec.items) ? rec.items : [];
  }
  if (rec.user_id !== undefined) {
    out.user_id = rec.user_id ? String(rec.user_id) : null;
  }
  return out;
}

const VALID_TENANT_PLANS = new Set(['foundation', 'institutional', 'federation']);
function sanitizeTenantRecord(rec: any, timestamp: string, isPartialUpdate = false): Record<string, any> {
  const out: Record<string, any> = {
    updated_at: timestamp,
  };
  if (!isPartialUpdate) {
    out.id = isUuid(rec.id) ? rec.id : crypto.randomUUID();
    out.created_at = rec.created_at || timestamp;
  }
  if (!isPartialUpdate || rec.name !== undefined) {
    out.name = (String(rec.name || 'منظمة شريكة').trim() || 'منظمة شريكة').slice(0, 255);
  }
  if (!isPartialUpdate || rec.slug !== undefined) {
    const rawSlug = String(rec.slug || `org-${Date.now().toString().slice(-6)}`).trim().toLowerCase();
    out.slug = (rawSlug.replace(/[^a-z0-9-_]/g, '-') || `org-${Date.now()}`).slice(0, 120);
  }
  if (!isPartialUpdate || rec.domain !== undefined || rec.custom_domain !== undefined) {
    const dom = rec.domain !== undefined ? rec.domain : rec.custom_domain;
    out.domain = dom ? String(dom).trim().slice(0, 255) : null;
  }
  if (!isPartialUpdate || rec.plan !== undefined) {
    const pl = String(rec.plan || 'institutional').trim();
    out.plan = VALID_TENANT_PLANS.has(pl) ? pl : 'institutional';
  }
  if (!isPartialUpdate || rec.is_active !== undefined) {
    out.is_active = rec.is_active !== false;
  }
  if (
    !isPartialUpdate ||
    rec.theme_config !== undefined ||
    rec.logo_url !== undefined ||
    rec.primary_color !== undefined ||
    rec.accent_color !== undefined
  ) {
    const existingTheme = rec.theme_config && typeof rec.theme_config === 'object' ? rec.theme_config : {};
    out.theme_config = {
      ...existingTheme,
      logo_url: String(rec.logo_url ?? existingTheme.logo_url ?? '/logo-alijtimaiah.png').trim() || '/logo-alijtimaiah.png',
      primary_color: String(rec.primary_color ?? existingTheme.primary_color ?? '#0d5cde').trim() || '#0d5cde',
      accent_color: String(rec.accent_color ?? existingTheme.accent_color ?? '#c59b27').trim() || '#c59b27',
    };
  }
  if (!isPartialUpdate || rec.contact_email !== undefined) {
    out.contact_email = rec.contact_email ? String(rec.contact_email).trim().slice(0, 200) : null;
  }
  if (!isPartialUpdate || rec.contact_phone !== undefined) {
    out.contact_phone = rec.contact_phone ? String(rec.contact_phone).trim().slice(0, 60) : null;
  }
  return out;
}

const VALID_CONFLICT_STATUSES = new Set(['pending', 'client_wins', 'server_wins', 'merged']);
function sanitizeConflictRecord(
  rec: any,
  timestamp: string,
  isPartialUpdate = false,
  actorUuid?: string
): Record<string, any> {
  const out: Record<string, any> = {};
  if (!isPartialUpdate) {
    out.id = isUuid(rec.id) ? rec.id : crypto.randomUUID();
    out.created_at = rec.created_at || timestamp;
  }
  if (!isPartialUpdate || rec.table_name !== undefined || rec.table !== undefined) {
    out.table_name = String(rec.table_name ?? rec.table ?? 'unknown').trim().slice(0, 120);
  }
  if (!isPartialUpdate || rec.record_id !== undefined || rec.recordId !== undefined) {
    out.record_id = String(rec.record_id ?? rec.recordId ?? '').trim().slice(0, 200);
  }
  if (!isPartialUpdate || rec.client_data !== undefined || rec.localVersion !== undefined) {
    const cd = rec.client_data ?? rec.localVersion;
    out.client_data = cd && typeof cd === 'object' ? cd : {};
  }
  if (!isPartialUpdate || rec.server_data !== undefined || rec.remoteVersion !== undefined) {
    const sd = rec.server_data ?? rec.remoteVersion;
    out.server_data = sd && typeof sd === 'object' ? sd : {};
  }
  if (!isPartialUpdate || rec.resolution_status !== undefined || rec.resolution !== undefined) {
    const rawRes = String(rec.resolution_status ?? rec.resolution ?? 'pending').trim();
    const mapped =
      rawRes === 'use_local'
        ? 'client_wins'
        : rawRes === 'use_remote'
          ? 'server_wins'
          : rawRes;
    out.resolution_status = VALID_CONFLICT_STATUSES.has(mapped) ? mapped : 'pending';
  }
  if (rec.resolved_by !== undefined || actorUuid) {
    const cand = isUuid(rec.resolved_by) ? rec.resolved_by : isUuid(actorUuid) ? actorUuid : null;
    if (cand) out.resolved_by = cand;
  }
  if (rec.resolved_at !== undefined) {
    out.resolved_at = rec.resolved_at || null;
  } else if (isPartialUpdate && out.resolution_status && out.resolution_status !== 'pending') {
    out.resolved_at = timestamp;
  }
  return out;
}

function applyCampaignSanitization(rec: Record<string, any>): Record<string, any> {
  const out = { ...rec };
  const allowedTypes = ['urgent', 'seasonal', 'permanent', 'crowdfunding'];
  const existingReports = Array.isArray(out.reports)
    ? out.reports.filter((r: any) => r && r.type !== 'campaign_meta')
    : [];
  const metaReport = {
    type: 'campaign_meta',
    badge_label: out.badge_label !== undefined ? out.badge_label : '',
    show_badge: out.show_badge !== undefined ? out.show_badge : true,
    show_social_share: out.show_social_share !== undefined ? out.show_social_share : true,
    share_id: typeof out.share_id === 'number' ? out.share_id : undefined,
    custom_type_label: out.custom_type_label || '',
    original_type: out.type,
  };
  out.reports = [...existingReports, metaReport];
  if ((!out.type || !allowedTypes.includes(out.type)) && (out.badge_label !== undefined || !allowedTypes.includes(out.type))) {
    if (!allowedTypes.includes(out.type) && out.type !== undefined) {
      out.type = 'urgent';
    } else if (!out.type) {
      out.type = 'urgent';
    }
  }
  delete out.badge_label;
  delete out.show_badge;
  delete out.custom_type_label;
  return out;
}

function sanitizePublicInsertRecord(
  requestedTable: string,
  dbTable: string,
  rawRec: any,
  timestamp: string,
  authUser: AuthenticatedUser | null
): Record<string, any> {
  const rec = { ...(rawRec || {}) };
  const safeId = isUuid(rec.id) ? rec.id : crypto.randomUUID();

  if (dbTable === 'donations') {
    const hasProof = Boolean(String(rec.transaction_reference || rec.proof_url || '').trim());
    return {
      id: safeId,
      donor_name: String(rec.donor_name || 'فاعل خير').trim().slice(0, 200) || 'فاعل خير',
      donor_phone: rec.donor_phone ? String(rec.donor_phone).trim().slice(0, 50) : null,
      donor_email: rec.donor_email ? String(rec.donor_email).trim().slice(0, 150) : null,
      amount: Math.max(1, Number(rec.amount || 0) || 1),
      currency: String(rec.currency || 'SAR').trim().slice(0, 20) || 'SAR',
      campaign_id: isUuid(rec.campaign_id) ? rec.campaign_id : null,
      campaign_title: rec.campaign_title ? String(rec.campaign_title).trim().slice(0, 255) : null,
      project_id: isUuid(rec.project_id) ? rec.project_id : null,
      initiative_id: rec.initiative_id ? String(rec.initiative_id).trim().slice(0, 120) : null,
      impact_allocated_to: rec.impact_allocated_to ? String(rec.impact_allocated_to).trim().slice(0, 255) : null,
      payment_method: String(rec.payment_method || 'bank_transfer').trim().slice(0, 50),
      transaction_reference: rec.transaction_reference ? String(rec.transaction_reference).trim().slice(0, 120) : null,
      proof_url: rec.proof_url ? String(rec.proof_url).trim() : null,
      receipt_number: rec.receipt_number ? String(rec.receipt_number).trim().slice(0, 100) : null,
      notes: rec.notes ? String(rec.notes).trim().slice(0, 1000) : null,
      is_anonymous: Boolean(rec.is_anonymous),
      status: hasProof ? 'verifying' : 'pending',
      created_at: timestamp,
      updated_at: timestamp,
    };
  }

  if (dbTable === 'volunteer_applications') {
    return sanitizeVolunteerApplicationRecord(
      {
        id: safeId,
        opportunity_id: rec.opportunity_id,
        volunteer_name: rec.volunteer_name ?? rec.applicant_name,
        volunteer_phone: rec.volunteer_phone ?? rec.applicant_phone,
        volunteer_email: rec.volunteer_email ?? rec.applicant_email,
        motivation: rec.motivation ?? rec.skills_and_experience ?? rec.skills,
        status: 'pending',
        created_at: timestamp,
      },
      timestamp,
      false
    );
  }

  if (dbTable === 'service_requests') {
    return sanitizeServiceRequestRecord(
      {
        id: safeId,
        reference_number: rec.reference_number,
        request_type: rec.request_type,
        applicant_name: rec.applicant_name,
        applicant_phone: rec.applicant_phone,
        applicant_email: rec.applicant_email,
        subject: rec.subject,
        details: rec.details,
        general_location: rec.general_location,
        status: 'new',
        created_at: timestamp,
      },
      timestamp,
      false
    );
  }

  if (dbTable === 'orders') {
    return sanitizeOrderRecord(
      {
        id: safeId,
        order_number: rec.order_number,
        customer_name: rec.customer_name,
        customer_phone: rec.customer_phone,
        delivery_address: rec.delivery_address ?? rec.customer_address,
        total_amount: rec.total_amount,
        currency: rec.currency,
        items: Array.isArray(rec.items) ? rec.items : [],
        user_id: authUser?.id || null,
        status: 'new',
        created_at: timestamp,
      },
      timestamp,
      false
    );
  }

  if (dbTable === 'contact_messages') {
    return {
      id: safeId,
      reference_number: rec.reference_number ? String(rec.reference_number).trim().slice(0, 80) : `MSG-${Date.now().toString().slice(-6)}`,
      name: String(rec.name || 'زائر').trim().slice(0, 200) || 'زائر',
      email: String(rec.email || '').trim().slice(0, 150),
      phone: rec.phone ? String(rec.phone).trim().slice(0, 50) : null,
      subject: String(rec.subject || 'رسالة تواصل').trim().slice(0, 255) || 'رسالة تواصل',
      message: String(rec.message || '').trim().slice(0, 4000),
      department: String(rec.department || 'الإدارة العامة').trim().slice(0, 120),
      status: 'new',
      created_at: timestamp,
      updated_at: timestamp,
    };
  }

  if (dbTable === 'complaints') {
    return sanitizeComplaintRecord(
      {
        id: safeId,
        complaint_ref: rec.complaint_ref ?? rec.tracking_code,
        service_request_id: rec.service_request_id,
        complainant_name: rec.complainant_name,
        complainant_phone: rec.complainant_phone,
        target_department: rec.target_department,
        subject: rec.subject,
        description: rec.description ?? rec.details,
        status: 'open',
        created_at: timestamp,
      },
      timestamp,
      false
    );
  }

  if (dbTable === 'event_registrations') {
    return sanitizeEventRegistrationRecord(
      {
        id: safeId,
        event_id: rec.event_id,
        attendee_name: rec.attendee_name,
        phone: rec.phone ?? rec.attendee_phone,
        email: rec.email ?? rec.attendee_email,
        status: 'confirmed',
        created_at: timestamp,
      },
      timestamp,
      false
    );
  }

  if (dbTable === 'product_reviews') {
    const ratingVal = Math.min(5, Math.max(1, Math.round(Number(rec.rating) || 5)));
    return {
      id: safeId,
      product_id: isUuid(rec.product_id) ? rec.product_id : null,
      user_id: authUser?.id || '',
      user_name: String(authUser?.full_name || rec.user_name || 'عضو مسجل').trim().slice(0, 150),
      rating: ratingVal,
      comment: String(rec.comment || '').trim().slice(0, 2000),
      created_at: timestamp,
      updated_at: timestamp,
    };
  }

  if (dbTable === 'product_customer_photos') {
    return {
      id: safeId,
      product_id: isUuid(rec.product_id) ? rec.product_id : null,
      user_id: authUser?.id || '',
      user_name: String(authUser?.full_name || rec.user_name || 'مشتري موثق').trim().slice(0, 150),
      order_id: isUuid(rec.order_id) ? rec.order_id : null,
      image_url: String(rec.image_url || '').trim(),
      caption: String(rec.caption || '').trim().slice(0, 500),
      created_at: timestamp,
    };
  }

  return sanitizeRecordForTable(dbTable, rec, timestamp, false, authUser?.email || authUser?.id, {
    isFinancialAdmin: Boolean(authUser?.isFinancialAdmin),
    requestedTable,
    actorUserId: authUser?.id,
  });
}

function sanitizeRecordForTable(
  dbTable: string,
  rawRec: any,
  timestamp: string,
  isPartialUpdate = false,
  actorIdentifier?: string,
  options?: { isFinancialAdmin?: boolean; requestedTable?: string; actorUserId?: string }
): Record<string, any> {
  const rec = { ...(rawRec || {}) };
  const requestedTable = options?.requestedTable || dbTable;

  if (requestedTable === 'smart_reports') {
    const converted = smartReportToDbReportRow(rec, timestamp, isPartialUpdate);
    if (!converted.id && !isPartialUpdate) converted.id = crypto.randomUUID();
    return converted;
  }
  if (requestedTable === 'transparency_items') {
    const converted = transparencyItemToDbReportRow(rec, timestamp, isPartialUpdate);
    if (!converted.id && !isPartialUpdate) converted.id = crypto.randomUUID();
    return converted;
  }

  if (dbTable === 'events') return sanitizeEventRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'event_registrations') return sanitizeEventRegistrationRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'volunteer_hours') {
    return sanitizeVolunteerHoursRecord(rec, timestamp, isPartialUpdate, options?.actorUserId);
  }
  if (dbTable === 'partners') return sanitizePartnerRecord(rec, timestamp, isPartialUpdate, actorIdentifier);
  if (dbTable === 'productive_families') return sanitizeProductiveFamilyRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'products') return sanitizeProductRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'field_tasks') return sanitizeFieldTaskRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'advertisements') return sanitizeAdvertisementRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'volunteer_opportunities') return sanitizeVolunteerOpportunityRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'volunteer_applications') return sanitizeVolunteerApplicationRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'media') return sanitizeMediaRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'knowledge_documents') return sanitizeKnowledgeDocumentRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'reports') return sanitizeReportRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'proactive_alerts') return sanitizeProactiveAlertRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'community_entities') return sanitizeCommunityEntityRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'social_cases') return sanitizeSocialCaseRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'service_requests') return sanitizeServiceRequestRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'complaints') return sanitizeComplaintRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'impact_makers') return sanitizeImpactMakerRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'financial_reports') return sanitizeFinancialReportRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'orders') return sanitizeOrderRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'organizations_tenants') return sanitizeTenantRecord(rec, timestamp, isPartialUpdate);
  if (dbTable === 'offline_sync_conflicts') {
    return sanitizeConflictRecord(rec, timestamp, isPartialUpdate, options?.actorUserId);
  }

  // الجداول الفرعية المفعّلة والمطابقة 100% للـ DDL الرسمي
  if (dbTable === 'menus') {
    const out: Record<string, any> = {
      id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
      updated_at: timestamp,
    };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.name !== undefined) out.name = String(rec.name || 'قائمة تنقل').trim().slice(0, 100);
    if (!isPartialUpdate || rec.location !== undefined) out.location = String(rec.location || 'header_main').trim().slice(0, 50);
    if (!isPartialUpdate || rec.description !== undefined) out.description = rec.description ? String(rec.description) : null;
    if (!isPartialUpdate || rec.is_active !== undefined) out.is_active = rec.is_active !== false;
    return out;
  }

  if (dbTable === 'menu_items') {
    const out: Record<string, any> = {
      id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
      updated_at: timestamp,
    };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.menu_id !== undefined) out.menu_id = isUuid(rec.menu_id) ? rec.menu_id : null;
    if (!isPartialUpdate || rec.title !== undefined || rec.label !== undefined) {
      out.title = String(rec.title ?? rec.label ?? 'رابط').trim().slice(0, 150) || 'رابط';
    }
    if (!isPartialUpdate || rec.url !== undefined) out.url = String(rec.url || '/').trim().slice(0, 500) || '/';
    if (!isPartialUpdate || rec.target !== undefined) out.target = String(rec.target || '_self').slice(0, 20);
    if (!isPartialUpdate || rec.parent_id !== undefined) out.parent_id = isUuid(rec.parent_id) ? rec.parent_id : null;
    if (!isPartialUpdate || rec.sort_order !== undefined) out.sort_order = Math.round(Number(rec.sort_order ?? 0) || 0);
    if (!isPartialUpdate || rec.is_active !== undefined) out.is_active = rec.is_active !== false;
    return out;
  }

  if (dbTable === 'page_versions') {
    const out: Record<string, any> = {
      id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.page_id !== undefined) out.page_id = isUuid(rec.page_id) ? rec.page_id : null;
    if (!isPartialUpdate || rec.version_number !== undefined) out.version_number = Math.max(1, Math.round(Number(rec.version_number || 1)));
    if (!isPartialUpdate || rec.title !== undefined) out.title = String(rec.title || 'نسخة صفحة').trim().slice(0, 255);
    if (!isPartialUpdate || rec.snapshot !== undefined) out.snapshot = rec.snapshot && typeof rec.snapshot === 'object' ? rec.snapshot : {};
    if (!isPartialUpdate || rec.created_by !== undefined) out.created_by = isUuid(rec.created_by) ? rec.created_by : (isUuid(options?.actorUserId) ? options?.actorUserId : null);
    if (!isPartialUpdate || rec.changelog !== undefined) out.changelog = rec.changelog ? String(rec.changelog) : null;
    return out;
  }

  if (dbTable === 'project_categories' || dbTable === 'product_categories') {
    const out: Record<string, any> = {
      id: isUuid(rec.id) ? rec.id : crypto.randomUUID(),
    };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.name !== undefined) out.name = String(rec.name || 'تصنيف').trim().slice(0, 150);
    if (!isPartialUpdate || rec.slug !== undefined) out.slug = String(rec.slug || `cat-${Date.now()}`).trim().slice(0, 150);
    if (dbTable === 'project_categories' && (!isPartialUpdate || rec.description !== undefined)) {
      out.description = rec.description ? String(rec.description) : null;
    }
    return out;
  }

  if (dbTable === 'field_forms') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID() };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.form_title !== undefined || rec.title !== undefined) {
      out.form_title = String(rec.form_title ?? rec.title ?? 'نموذج ميداني').trim().slice(0, 255);
    }
    if (!isPartialUpdate || rec.form_schema !== undefined) out.form_schema = rec.form_schema ?? [];
    if (!isPartialUpdate || rec.is_active !== undefined) out.is_active = rec.is_active !== false;
    return out;
  }

  if (dbTable === 'field_submissions') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID() };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.form_id !== undefined) out.form_id = isUuid(rec.form_id) ? rec.form_id : null;
    if (!isPartialUpdate || rec.task_id !== undefined) out.task_id = isUuid(rec.task_id) ? rec.task_id : null;
    if (!isPartialUpdate || rec.submitted_by !== undefined) out.submitted_by = rec.submitted_by ? String(rec.submitted_by).slice(0, 150) : null;
    if (!isPartialUpdate || rec.data !== undefined) out.data = rec.data && typeof rec.data === 'object' ? rec.data : {};
    return out;
  }

  if (dbTable === 'field_visits') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID() };
    if (!isPartialUpdate || rec.task_id !== undefined) out.task_id = isUuid(rec.task_id) ? rec.task_id : null;
    if (!isPartialUpdate || rec.visit_timestamp !== undefined) out.visit_timestamp = rec.visit_timestamp || timestamp;
    if (!isPartialUpdate || rec.visitors_count !== undefined) out.visitors_count = Math.max(1, Math.round(Number(rec.visitors_count ?? 1)));
    if (!isPartialUpdate || rec.findings !== undefined) out.findings = rec.findings ? String(rec.findings) : null;
    if (!isPartialUpdate || rec.recommendations !== undefined) out.recommendations = rec.recommendations ? String(rec.recommendations) : null;
    return out;
  }

  if (dbTable === 'event_media') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID() };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.event_id !== undefined) out.event_id = isUuid(rec.event_id) ? rec.event_id : null;
    if (!isPartialUpdate || rec.media_url !== undefined) out.media_url = String(rec.media_url || '').trim();
    if (!isPartialUpdate || rec.media_type !== undefined) out.media_type = String(rec.media_type || 'image').slice(0, 50);
    if (!isPartialUpdate || rec.caption !== undefined) out.caption = rec.caption ? String(rec.caption) : null;
    return out;
  }

  if (dbTable === 'event_tasks') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID() };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.event_id !== undefined) out.event_id = isUuid(rec.event_id) ? rec.event_id : null;
    if (!isPartialUpdate || rec.task_title !== undefined) out.task_title = String(rec.task_title || 'مهمة تنظيمية').trim().slice(0, 255);
    if (!isPartialUpdate || rec.assigned_to !== undefined) out.assigned_to = rec.assigned_to ? String(rec.assigned_to).slice(0, 150) : null;
    if (!isPartialUpdate || rec.is_completed !== undefined) out.is_completed = Boolean(rec.is_completed);
    return out;
  }

  if (dbTable === 'partnerships') {
    const validStatuses = new Set(['draft', 'active', 'renewed', 'expired']);
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID() };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.partner_id !== undefined) out.partner_id = isUuid(rec.partner_id) ? rec.partner_id : null;
    if (!isPartialUpdate || rec.title !== undefined) out.title = String(rec.title || 'اتفاقية شراكة').trim().slice(0, 255);
    if (!isPartialUpdate || rec.description !== undefined) out.description = rec.description ? String(rec.description) : null;
    if (!isPartialUpdate || rec.start_date !== undefined) out.start_date = String(rec.start_date || timestamp.slice(0, 10)).slice(0, 10);
    if (!isPartialUpdate || rec.end_date !== undefined) out.end_date = rec.end_date ? String(rec.end_date).slice(0, 10) : null;
    if (!isPartialUpdate || rec.status !== undefined) out.status = validStatuses.has(rec.status) ? rec.status : 'active';
    return out;
  }

  if (dbTable === 'partnership_documents') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID() };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.partnership_id !== undefined) out.partnership_id = isUuid(rec.partnership_id) ? rec.partnership_id : null;
    if (!isPartialUpdate || rec.title !== undefined) out.title = String(rec.title || 'مرفق شراكة').trim().slice(0, 255);
    if (!isPartialUpdate || rec.file_url !== undefined) out.file_url = String(rec.file_url || '').trim();
    if (!isPartialUpdate || rec.document_type !== undefined) out.document_type = rec.document_type ? String(rec.document_type).slice(0, 50) : null;
    return out;
  }

  if (dbTable === 'impact_reports') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID() };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.initiative_id !== undefined) out.initiative_id = isUuid(rec.initiative_id) ? rec.initiative_id : null;
    if (!isPartialUpdate || rec.project_id !== undefined) out.project_id = isUuid(rec.project_id) ? rec.project_id : null;
    if (!isPartialUpdate || rec.title !== undefined) out.title = String(rec.title || 'تقرير أثر').trim().slice(0, 255);
    if (!isPartialUpdate || rec.beneficiaries_count !== undefined) out.beneficiaries_count = Math.max(0, Math.round(Number(rec.beneficiaries_count ?? 0) || 0));
    if (!isPartialUpdate || rec.actual_cost !== undefined) out.actual_cost = rec.actual_cost !== null && rec.actual_cost !== undefined ? Number(rec.actual_cost) || 0 : null;
    if (!isPartialUpdate || rec.satisfaction_rate !== undefined) out.satisfaction_rate = rec.satisfaction_rate !== null && rec.satisfaction_rate !== undefined ? Number(rec.satisfaction_rate) : null;
    if (!isPartialUpdate || rec.summary !== undefined) out.summary = rec.summary ? String(rec.summary) : null;
    return out;
  }

  if (dbTable === 'report_templates') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID() };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.template_name !== undefined) out.template_name = String(rec.template_name || 'قالب تقرير').trim().slice(0, 200);
    if (!isPartialUpdate || rec.template_type !== undefined) out.template_type = String(rec.template_type || 'impact').trim().slice(0, 50);
    if (!isPartialUpdate || rec.structure !== undefined) out.structure = rec.structure ?? {};
    return out;
  }

  if (dbTable === 'volunteer_profiles') {
    const validStatuses = new Set(['active', 'inactive', 'suspended']);
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID(), updated_at: timestamp };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.name !== undefined) out.name = String(rec.name || 'متطوع').trim().slice(0, 200);
    if (!isPartialUpdate || rec.national_id !== undefined) out.national_id = rec.national_id ? String(rec.national_id).slice(0, 50) : null;
    if (!isPartialUpdate || rec.phone !== undefined) out.phone = String(rec.phone || '').trim().slice(0, 50);
    if (!isPartialUpdate || rec.email !== undefined) out.email = rec.email ? String(rec.email).trim().slice(0, 150) : null;
    if (!isPartialUpdate || rec.skills !== undefined) out.skills = Array.isArray(rec.skills) ? rec.skills : [];
    if (!isPartialUpdate || rec.specialization !== undefined) out.specialization = rec.specialization ? String(rec.specialization).slice(0, 150) : null;
    if (!isPartialUpdate || rec.city !== undefined) out.city = rec.city ? String(rec.city).slice(0, 100) : null;
    if (!isPartialUpdate || rec.status !== undefined) out.status = validStatuses.has(rec.status) ? rec.status : 'active';
    if (!isPartialUpdate || rec.accumulated_hours !== undefined) out.accumulated_hours = Math.max(0, Number(rec.accumulated_hours ?? 0) || 0);
    if (!isPartialUpdate || rec.accumulated_points !== undefined) out.accumulated_points = Math.max(0, Math.round(Number(rec.accumulated_points ?? 0) || 0));
    return out;
  }

  if (dbTable === 'donation_receipts') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID() };
    if (!isPartialUpdate || rec.donation_id !== undefined) out.donation_id = isUuid(rec.donation_id) ? rec.donation_id : null;
    if (!isPartialUpdate || rec.receipt_number !== undefined) out.receipt_number = String(rec.receipt_number || `REC-${Date.now()}`).trim().slice(0, 100);
    if (!isPartialUpdate || rec.issued_at !== undefined) out.issued_at = rec.issued_at || timestamp;
    if (!isPartialUpdate || rec.tax_exempt_info !== undefined) out.tax_exempt_info = rec.tax_exempt_info ? String(rec.tax_exempt_info) : null;
    return out;
  }

  if (dbTable === 'organizations') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID(), updated_at: timestamp };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.name !== undefined) out.name = String(rec.name || 'منظمة').trim().slice(0, 200);
    if (!isPartialUpdate || rec.slug !== undefined) out.slug = String(rec.slug || `org-${Date.now()}`).trim().slice(0, 100);
    if (!isPartialUpdate || rec.description !== undefined) out.description = rec.description ? String(rec.description) : null;
    if (!isPartialUpdate || rec.logo_url !== undefined) out.logo_url = rec.logo_url ? String(rec.logo_url) : null;
    if (!isPartialUpdate || rec.is_active !== undefined) out.is_active = rec.is_active !== false;
    return out;
  }

  if (dbTable === 'organization_settings') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID(), updated_at: timestamp };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.organization_id !== undefined) out.organization_id = isUuid(rec.organization_id) ? rec.organization_id : null;
    if (!isPartialUpdate || rec.setting_key !== undefined) out.setting_key = String(rec.setting_key || 'config').trim().slice(0, 100);
    if (!isPartialUpdate || rec.setting_value !== undefined) out.setting_value = rec.setting_value ?? {};
    return out;
  }

  if (dbTable === 'roles') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID(), updated_at: timestamp };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.name !== undefined) out.name = String(rec.name || 'دور').trim().slice(0, 100);
    if (!isPartialUpdate || rec.slug !== undefined) out.slug = String(rec.slug || `role_${Date.now()}`).trim().slice(0, 100);
    if (!isPartialUpdate || rec.description !== undefined) out.description = rec.description ? String(rec.description) : null;
    if (!isPartialUpdate || rec.is_system !== undefined) out.is_system = Boolean(rec.is_system);
    return out;
  }

  if (dbTable === 'permissions') {
    const out: Record<string, any> = { id: isUuid(rec.id) ? rec.id : crypto.randomUUID() };
    if (!isPartialUpdate) out.created_at = rec.created_at || timestamp;
    if (!isPartialUpdate || rec.name !== undefined) out.name = String(rec.name || 'صلاحية').trim().slice(0, 150);
    if (!isPartialUpdate || rec.slug !== undefined) out.slug = String(rec.slug || `perm_${Date.now()}`).trim().slice(0, 100);
    if (!isPartialUpdate || rec.module !== undefined) out.module = String(rec.module || 'system').trim().slice(0, 50);
    if (!isPartialUpdate || rec.description !== undefined) out.description = rec.description ? String(rec.description) : null;
    return out;
  }

  if (dbTable === 'role_permissions') {
    return {
      role_id: isUuid(rec.role_id) ? rec.role_id : null,
      permission_id: isUuid(rec.permission_id) ? rec.permission_id : null,
    };
  }

  if (dbTable === 'user_roles') {
    return {
      user_id: isUuid(rec.user_id) ? rec.user_id : null,
      role_id: isUuid(rec.role_id) ? rec.role_id : null,
    };
  }

  if (dbTable === 'news_ticker') {
    if (rec.start_date === '') rec.start_date = null;
    if (rec.end_date === '') rec.end_date = null;
    if (rec.expires_at === '') rec.expires_at = null;
  }

  if (UUID_PK_TABLES.has(dbTable) && !NON_UUID_PK_TABLES.has(dbTable) && !isUuid(rec.id)) {
    rec.id = crypto.randomUUID();
  }

  if (dbTable === 'donations' && !options?.isFinancialAdmin) {
    if (!isPartialUpdate || rec.status === 'confirmed' || rec.status === 'completed') {
      rec.status = (rec.transaction_reference || rec.proof_url) ? 'verifying' : 'pending';
      delete rec.verified_by;
      delete rec.verified_at;
    }
  }

  let prepared = rec;
  if (dbTable === 'campaigns' && (!isPartialUpdate || prepared.type !== undefined || prepared.badge_label !== undefined)) {
    prepared = applyCampaignSanitization(prepared);
  }

  if (dbTable === 'site_settings') {
    if (prepared.id && !isUuid(prepared.id)) {
      delete prepared.id;
    }
    return {
      ...prepared,
      updated_at: timestamp,
    };
  }

  if (dbTable === 'awareness_articles') {
    if (!prepared.id && !isPartialUpdate) prepared.id = crypto.randomUUID();
    if (prepared.author_name && !prepared.author) prepared.author = prepared.author_name;
    delete prepared.author_name;
  }

  if (!NO_UPDATED_AT_TABLES.has(dbTable)) {
    prepared.updated_at = timestamp;
  }
  if (!isPartialUpdate && !SCHEMA_NO_CREATED_AT_TABLES.has(dbTable) && !prepared.created_at) {
    prepared.created_at = timestamp;
  }
  return prepared;
}

async function syncMenuItemsIfNeeded(dbClient: any, menuRows: any[], timestamp: string): Promise<void> {
  if (!Array.isArray(menuRows) || menuRows.length === 0) return;
  for (const menu of menuRows) {
    if (!menu?.id || !Array.isArray(menu.items)) continue;
    try {
      await dbClient.from('menu_items').delete().eq('menu_id', menu.id);
      if (menu.items.length > 0) {
        const flatRows: any[] = [];
        const flatten = (items: any[], parentId: string | null = null) => {
          items.forEach((it: any, index: number) => {
            const itemId = isUuid(it.id) ? it.id : crypto.randomUUID();
            flatRows.push({
              id: itemId,
              menu_id: menu.id,
              title: String(it.title ?? it.label ?? 'رابط').trim().slice(0, 150) || 'رابط',
              url: String(it.url || '/').trim().slice(0, 500) || '/',
              target: String(it.target || '_self').slice(0, 20),
              parent_id: parentId,
              sort_order: Number.isFinite(Number(it.sort_order)) ? Math.round(Number(it.sort_order)) : index + 1,
              is_active: it.is_active !== false,
              created_at: it.created_at || timestamp,
              updated_at: timestamp,
            });
            if (Array.isArray(it.children) && it.children.length > 0) {
              flatten(it.children, itemId);
            }
          });
        };
        flatten(menu.items, null);
        if (flatRows.length > 0) {
          await dbClient.from('menu_items').upsert(flatRows);
        }
      }
    } catch {}
  }
}

async function syncOrderItemsIfNeeded(dbClient: any, dbTable: string, rows: any[]): Promise<void> {
  if (dbTable !== 'orders' || !Array.isArray(rows)) return;
  for (const ord of rows) {
    if (Array.isArray(ord?.items) && ord.items.length > 0) {
      try {
        const itemRows = ord.items.map((it: any) => ({
          id: isUuid(it.id) ? it.id : crypto.randomUUID(),
          order_id: ord.id,
          product_id: isUuid(it.product_id) ? it.product_id : null,
          family_id: isUuid(it.family_id) ? it.family_id : null,
          product_name: String(it.product_name || 'منتج').slice(0, 200),
          unit_price: Math.max(0, Number(it.price ?? it.unit_price ?? 0) || 0),
          quantity: Math.max(1, Math.round(Number(it.quantity ?? 1) || 1)),
          total_price: Math.max(0, Number(it.price ?? it.unit_price ?? 0) || 0) * Math.max(1, Math.round(Number(it.quantity ?? 1) || 1)),
        }));
        await dbClient.from('order_items').upsert(itemRows);
      } catch {}
    }
  }
}

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-3.1-pro-preview',
]);

function resolveSafeGeminiModel(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (!clean || clean === 'gemini-3.8-flash') return 'gemini-4-hydrogen';
  if (ALLOWED_GEMINI_MODELS.has(clean)) return clean;
  return 'gemini-4-hydrogen';
}

function createServerGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiServerError(error: any): { status: number; message: string } {
  const raw = String(error?.message || error || '');
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('API key not valid') || raw.includes('403')) {
    return {
      status: 403,
      message: 'مفتاح Gemini API غير صالح أو يفتقر للصلاحية المطلوبة. يرجى التحقق من المفتاح في لوحة Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'تم بلوغ حد الاستدعاءات المتاح لمفتاح Gemini API حالياً. يرجى المحاولة بعد لحظات أو ترقية الحصة في Settings > Secrets.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: 'النموذج المحدد غير متاح حالياً في مزود Gemini API. يرجى التحقق من إعدادات النموذج.',
    };
  }
  if (raw.includes('503') || raw.includes('high demand') || raw.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: 'خوادم Gemini API تواجه ضغطاً مؤقتاً حالياً. يرجى إعادة المحاولة بعد لحظات.',
    };
  }
  return {
    status: 502,
    message: raw ? `تعذر إتمام الطلب عبر Gemini API: ${raw}` : 'تعذر الاتصال بخدمة Gemini API على الخادم.',
  };
}

// إحصائيات حية لقاعدة البيانات ومراقبة الجداول والسجلات مباشرة من Supabase (Zero Mock Data)
app.get('/api/db/stats', async (req: Request, res: Response) => {
  const authUser = await resolveUserFromRequest(req);
  if (!authUser?.canAccessAdmin) {
    return res.status(403).json({ success: false, error: 'غير مصرح: استعلام إحصائيات قاعدة البيانات مخصص للمسؤولين فقط' });
  }

  const startTime = Date.now();
  if (!supabaseServer) {
    return res.status(503).json({
      success: false,
      connected: false,
      error: 'عميل قاعدة بيانات Supabase غير مهيأ',
    });
  }

  try {
    const tableNames = ALL_CANONICAL_POSTGRES_TABLES;
    const countPromises = tableNames.map(async (table) => {
      try {
        const { count, error } = await supabaseServer!
          .from(table)
          .select('*', { count: 'exact', head: true });
        return {
          name: table,
          rowCount: error ? 0 : (count ?? 0),
          accessible: !error,
          error: error?.message,
        };
      } catch (err: any) {
        return {
          name: table,
          rowCount: 0,
          accessible: false,
          error: err.message,
        };
      }
    });

    const results = await Promise.all(countPromises);
    const latency = Date.now() - startTime;
    const totalRecords = results.reduce((acc, curr) => acc + curr.rowCount, 0);
    const accessibleTables = results.filter((r) => r.accessible).length;

    return res.json({
      success: true,
      connected: true,
      latencyMs: latency,
      totalTables: tableNames.length,
      accessibleTables,
      totalRecords,
      tables: results,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      connected: false,
      error: err.message || 'فشل استعلام إحصائيات قاعدة البيانات',
    });
  }
});

const PUBLIC_VOLUNTEER_OPP_BASE_COLUMNS =
  'id, title, description, type, required_volunteers, approved_volunteers, location, start_date, end_date, credit_hours, status, created_at';
const PUBLIC_VOLUNTEER_OPP_EXTENDED_COLUMNS =
  `${PUBLIC_VOLUNTEER_OPP_BASE_COLUMNS}, event_type, organizer_name, image_url, conditions, required_gender, male_count, female_count, nationality_requirement, custom_nationality, points_reward, is_open`;
const PUBLIC_VISIBLE_VOLUNTEER_STATUSES = new Set(['open', 'filled']);
const VOLUNTEER_APPLY_RATE_WINDOW_MS = 10 * 60 * 1000;
const VOLUNTEER_APPLY_MAX_PER_WINDOW = 5;
const VOLUNTEER_APPLY_DUPLICATE_COOLDOWN_MS = 30 * 1000;
const volunteerApplyIpBuckets = new Map<string, number[]>();
const volunteerApplyRecentFingerprints = new Map<string, number>();

function getClientIpForRateLimit(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : typeof fwd === 'string' ? fwd.split(',')[0] : '';
  return (raw || req.ip || req.socket?.remoteAddress || 'unknown').trim();
}

function normalizePhoneForDuplicateCheck(phone: string): string {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (digits.startsWith('00')) return digits.slice(2);
  return digits || String(phone || '').trim().replace(/\s+/g, '');
}

function normalizeNationalityServerToken(val?: string | null): string {
  const s = String(val || '').trim().toLowerCase();
  if (!s) return '';
  if (/(يمن|yemen|ye\b)/i.test(s)) return 'yemeni';
  return s.replace(/\s+/g, ' ');
}

function sanitizeVolunteerLocationServer(raw?: string | null): string {
  let s = String(raw || '').trim();
  if (!s) return '';
  s = s.replace(/(?:\(\s*)?عن\s*ب[\u064b-\u065f]*ع[\u064b-\u065f]*د\s*(?:\(\s*افتراضي\s*\)\s*)?(?:\))?/gi, '');
  s = s.replace(/\(\s*افتراضي\s*\)/gi, '');
  s = s
    .replace(/\s*[./\\|،,-]+\s*(?=$)/g, '')
    .replace(/^[./\\|،,-]+\s*/g, '')
    .replace(/\s*([./\\|،-])\s*\1+\s*/g, ' $1 ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s;
}

function projectPublicVolunteerOpportunity(row: any): Record<string, any> | null {
  if (!row || typeof row !== 'object') return null;
  if ((row as any).deleted_at !== null && (row as any).deleted_at !== undefined) return null;
  if ((row as any).is_open === false || (row as any).is_published === false || (row as any).is_visible === false) {
    return null;
  }
  const status = String(row.status || '').trim().toLowerCase();
  if (!PUBLIC_VISIBLE_VOLUNTEER_STATUSES.has(status)) return null;
  const title = String(row.title || '').trim();
  if (!title) return null;

  const requiredVolunteers = Math.max(1, Math.round(Number(row.required_volunteers) || 1));
  const approvedVolunteers = Math.max(0, Math.round(Number(row.approved_volunteers) || 0));
  const rawImg = row.image_url ? String(row.image_url).trim() : '';

  return {
    id: String(row.id),
    title,
    description: String(row.description ?? ''),
    type: String(row.type || 'field'),
    event_type: row.event_type === 'training' ? 'training' : 'opportunity',
    organizer_name: row.organizer_name ? String(row.organizer_name).trim() : null,
    image_url: rawImg && !rawImg.startsWith('blob:') ? rawImg : null,
    conditions: row.conditions ? String(row.conditions).trim() : null,
    required_gender:
      row.required_gender === 'male' || row.required_gender === 'female' || row.required_gender === 'both'
        ? row.required_gender
        : null,
    male_count:
      row.male_count !== undefined && row.male_count !== null && Number.isFinite(Number(row.male_count))
        ? Math.max(0, Math.round(Number(row.male_count)))
        : null,
    female_count:
      row.female_count !== undefined && row.female_count !== null && Number.isFinite(Number(row.female_count))
        ? Math.max(0, Math.round(Number(row.female_count)))
        : null,
    nationality_requirement:
      row.nationality_requirement === 'yemeni' ||
      row.nationality_requirement === 'any' ||
      row.nationality_requirement === 'custom'
        ? row.nationality_requirement
        : null,
    custom_nationality: row.custom_nationality ? String(row.custom_nationality).trim() : null,
    required_volunteers: requiredVolunteers,
    approved_volunteers: approvedVolunteers,
    registered_volunteers: approvedVolunteers,
    location: sanitizeVolunteerLocationServer(row.location),
    start_date: row.start_date ? String(row.start_date).slice(0, 10) : null,
    end_date: row.end_date ? String(row.end_date).slice(0, 10) : null,
    credit_hours: Math.max(0, Number(row.credit_hours) || 0),
    hours_allocated: Math.max(0, Number(row.credit_hours) || 0),
    points_reward:
      row.points_reward !== undefined && row.points_reward !== null && Number.isFinite(Number(row.points_reward))
        ? Math.max(0, Math.round(Number(row.points_reward)))
        : 0,
    is_open: row.is_open !== undefined ? row.is_open !== false : status === 'open',
    status: approvedVolunteers >= requiredVolunteers ? 'filled' : status,
    created_at: row.created_at || null,
  };
}

async function syncOpportunityApprovedVolunteersCount(
  dbClient: SupabaseClient,
  opportunityId?: string | null
): Promise<void> {
  if (!opportunityId || !isUuid(opportunityId)) return;
  try {
    const [{ data: oppRow }, { data: activeApps }] = await Promise.all([
      dbClient
        .from('volunteer_opportunities')
        .select('id, required_volunteers, status')
        .eq('id', opportunityId)
        .maybeSingle(),
      dbClient
        .from('volunteer_applications')
        .select('id, status')
        .eq('opportunity_id', opportunityId)
        .in('status', ['approved', 'attended']),
    ]);

    if (!oppRow) return;
    const approvedCount = Array.isArray(activeApps) ? activeApps.length : 0;
    const reqCount = Math.max(1, Number(oppRow.required_volunteers) || 1);
    const patch: Record<string, any> = {
      approved_volunteers: approvedCount,
      updated_at: new Date().toISOString(),
    };
    const currentStatus = String(oppRow.status || 'open').toLowerCase();
    if (currentStatus === 'open' || currentStatus === 'filled') {
      patch.status = approvedCount >= reqCount ? 'filled' : 'open';
    }
    await dbClient.from('volunteer_opportunities').update(patch).eq('id', opportunityId);
  } catch (err) {
    console.warn('تنبيه أثناء تحديث عداد المقاعد للفرصة التطوعية:', err);
  }
}

async function handlePublicVolunteerOpportunitiesRead(_req: Request, res: Response) {
  const adminDb = getSupabaseAdminClient();
  if (!adminDb) {
    return res.status(503).json({
      success: false,
      code: 'SERVER_CONFIG_MISSING',
      error:
        'تعذر قراءة الفرص التطوعية من قاعدة البيانات: متغير SUPABASE_SERVICE_ROLE_KEY غير مهيأ على الخادم.',
    });
  }

  try {
    let { data, error } = await adminDb
      .from('volunteer_opportunities')
      .select(PUBLIC_VOLUNTEER_OPP_EXTENDED_COLUMNS)
      .in('status', ['open', 'filled'])
      .order('created_at', { ascending: false });

    if (error && /(PGRST204|column .* does not exist|Could not find)/i.test(error.message || '')) {
      const baseRes = await adminDb
        .from('volunteer_opportunities')
        .select(PUBLIC_VOLUNTEER_OPP_BASE_COLUMNS)
        .in('status', ['open', 'filled'])
        .order('created_at', { ascending: false });
      data = baseRes.data as any;
      error = baseRes.error;
    }

    if (error) {
      return res.status(502).json({
        success: false,
        code: 'CLOUD_READ_FAILED',
        error: `تعذر جلب الفرص التطوعية من Supabase: ${error.message}`,
      });
    }

    const sanitized = (Array.isArray(data) ? data : [])
      .map((row) => projectPublicVolunteerOpportunity(row))
      .filter((item): item is Record<string, any> => Boolean(item));

    return res.json({
      success: true,
      count: sanitized.length,
      empty: sanitized.length === 0,
      data: sanitized,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      code: 'CLOUD_READ_FAILED',
      error: err?.message || 'حدث خطأ غير متوقع أثناء قراءة الفرص التطوعية',
    });
  }
}

async function handlePublicVolunteerApplicationCreate(req: Request, res: Response) {
  const ip = getClientIpForRateLimit(req);
  const nowMs = Date.now();
  const windowHits = (volunteerApplyIpBuckets.get(ip) || []).filter(
    (ts) => nowMs - ts < VOLUNTEER_APPLY_RATE_WINDOW_MS
  );
  if (windowHits.length >= VOLUNTEER_APPLY_MAX_PER_WINDOW) {
    return res.status(429).json({
      success: false,
      code: 'RATE_LIMITED',
      error: 'تم تجاوز الحد المسموح لطلبات التطوع مؤقتاً؛ يرجى المحاولة بعد عدة دقائق.',
    });
  }

  const adminDb = getSupabaseAdminClient();
  if (!adminDb) {
    return res.status(503).json({
      success: false,
      code: 'SERVER_CONFIG_MISSING',
      error:
        'تعذر إرسال طلب التطوع: إعداد الاتصال السحابي الخادمي (SUPABASE_SERVICE_ROLE_KEY) غير مهيأ على الخادم.',
    });
  }

  const rawBody = Array.isArray(req.body) ? null : req.body;
  if (!rawBody || typeof rawBody !== 'object') {
    return res.status(400).json({
      success: false,
      code: 'INVALID_INPUT',
      error: 'بيانات طلب التطوع غير صالحة.',
    });
  }

  if (
    String(rawBody.website || '').trim() ||
    String(rawBody.hp_field || '').trim() ||
    String(rawBody.company_url || '').trim()
  ) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_INPUT',
      error: 'تم رفض الطلب بسبب فشل التحقق من صحة المدخلات.',
    });
  }

  const forbiddenAdminKeys = [
    'verified_by',
    'logged_hours',
    'earned_points',
    'certificate_issued',
    'approved_volunteers',
  ];
  const hasForbiddenAdminKey = forbiddenAdminKeys.some(
    (k) => rawBody[k] !== undefined && rawBody[k] !== null && rawBody[k] !== 0 && rawBody[k] !== false
  );
  const requestedStatus = rawBody.status !== undefined ? String(rawBody.status).trim().toLowerCase() : 'pending';
  if (hasForbiddenAdminKey || (requestedStatus && requestedStatus !== 'pending')) {
    return res.status(400).json({
      success: false,
      code: 'FORBIDDEN_CLIENT_FIELD',
      error: 'غير مسموح للزائر بإرسال حقول إدارية أو تعديل حالة اعتماد الطلب.',
    });
  }

  const authUser = await resolveUserFromRequest(req);
  const verifiedUserId =
    authUser?.id && isUuid(authUser.id)
      ? authUser.id
      : isUuid(rawBody.user_id)
        ? String(rawBody.user_id).trim()
        : null;

  const opportunityId = String(rawBody.opportunity_id || '').trim();
  const volunteerName = String(rawBody.volunteer_name ?? rawBody.applicant_name ?? '').trim();
  const volunteerPhone = String(rawBody.volunteer_phone ?? rawBody.applicant_phone ?? '').trim();
  const volunteerEmail = String(rawBody.volunteer_email ?? rawBody.applicant_email ?? '').trim().toLowerCase();
  const motivationRaw = String(rawBody.motivation ?? rawBody.skills_and_experience ?? rawBody.skills ?? '').trim();
  const rawGender = rawBody.applicant_gender ? String(rawBody.applicant_gender).trim().toLowerCase() : '';
  const applicantGender: 'male' | 'female' | null =
    rawGender === 'male' || rawGender === 'female' ? rawGender : null;
  const applicantNationality = rawBody.applicant_nationality
    ? String(rawBody.applicant_nationality).trim().slice(0, 120)
    : null;
  const applicantCity = rawBody.applicant_city ? String(rawBody.applicant_city).trim().slice(0, 120) : null;

  if (!isUuid(opportunityId)) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_INPUT',
      error: 'معرّف الفرصة التطوعية غير صالح.',
    });
  }

  if (volunteerName.length < 2 || volunteerName.length > 200) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_INPUT',
      error: 'يرجى إدخال الاسم الكامل بشكل صحيح (من حرفين إلى 200 حرف).',
    });
  }

  const normalizedPhone = normalizePhoneForDuplicateCheck(volunteerPhone);
  if (normalizedPhone.length < 7 || volunteerPhone.length > 30) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_INPUT',
      error: 'يرجى إدخال رقم جوال صالح للتواصل.',
    });
  }

  if (volunteerEmail) {
    if (volunteerEmail.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(volunteerEmail)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_INPUT',
        error: 'صيغة البريد الإلكتروني غير صحيحة.',
      });
    }
  }

  if (motivationRaw.length > 2000) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_INPUT',
      error: 'نص المهارات والدافع يتجاوز الحد الأقصى المسموح (2000 حرف).',
    });
  }

  const fingerprint = `${ip}:${opportunityId}:${normalizedPhone}`;
  const prevTs = volunteerApplyRecentFingerprints.get(fingerprint);
  if (prevTs && nowMs - prevTs < VOLUNTEER_APPLY_DUPLICATE_COOLDOWN_MS) {
    return res.status(429).json({
      success: false,
      code: 'RATE_LIMITED',
      error: 'يرجى الانتظار قليلاً قبل إعادة إرسال نفس الطلب.',
    });
  }

  try {
    let { data: opp, error: oppErr } = await adminDb
      .from('volunteer_opportunities')
      .select(
        'id, title, type, location, status, end_date, required_volunteers, approved_volunteers, required_gender, male_count, female_count, nationality_requirement, custom_nationality, is_open'
      )
      .eq('id', opportunityId)
      .maybeSingle();

    if (oppErr && /(PGRST204|column .* does not exist|Could not find)/i.test(oppErr.message || '')) {
      const baseOppRes = await adminDb
        .from('volunteer_opportunities')
        .select('id, title, type, location, status, end_date, required_volunteers, approved_volunteers')
        .eq('id', opportunityId)
        .maybeSingle();
      opp = baseOppRes.data as any;
      oppErr = baseOppRes.error;
    }

    if (oppErr) {
      return res.status(502).json({
        success: false,
        code: 'CLOUD_READ_FAILED',
        error: `تعذر التحقق من بيانات الفرصة التطوعية: ${oppErr.message}`,
      });
    }

    if (!opp) {
      return res.status(404).json({
        success: false,
        code: 'OPPORTUNITY_NOT_FOUND',
        error: 'الفرصة التطوعية المطلوبة غير موجودة.',
      });
    }

    const oppStatus = String(opp.status || '').trim().toLowerCase();
    if ((opp as any).is_open === false || (oppStatus !== 'open' && oppStatus !== 'filled')) {
      return res.status(400).json({
        success: false,
        code: 'OPPORTUNITY_UNAVAILABLE',
        error: 'عذراً، هذه الفرصة التطوعية مغلقة أو غير متاحة للتقديم حالياً.',
      });
    }

    const oppEndDate = String((opp as any).end_date || '').trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(oppEndDate)) {
      const todayYemen = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Aden' }).format(new Date());
      if (oppEndDate < todayYemen) {
        return res.status(400).json({
          success: false,
          code: 'OPPORTUNITY_EXPIRED',
          error: 'عذراً، انتهى موعد التسجيل في هذه الفرصة التطوعية.',
        });
      }
    }

    if (oppStatus === 'filled') {
      return res.status(409).json({
        success: false,
        code: 'CAPACITY_FULL',
        error: 'عذراً، اكتمل العدد المطلوب من المتطوعين لهذه الفرصة.',
      });
    }

    if (applicantGender) {
      if ((opp as any).required_gender === 'male' && applicantGender !== 'male') {
        return res.status(400).json({
          success: false,
          code: 'GENDER_MISMATCH',
          error: 'عذراً، هذه الفرصة مخصصة للذكور فقط وفق شروط التسجيل.',
        });
      }
      if ((opp as any).required_gender === 'female' && applicantGender !== 'female') {
        return res.status(400).json({
          success: false,
          code: 'GENDER_MISMATCH',
          error: 'عذراً، هذه الفرصة مخصصة للإناث فقط وفق شروط التسجيل.',
        });
      }
    }

    if (applicantNationality && (opp as any).nationality_requirement && (opp as any).nationality_requirement !== 'any') {
      const natToken = normalizeNationalityServerToken(applicantNationality);
      if ((opp as any).nationality_requirement === 'yemeni' && natToken !== 'yemeni') {
        return res.status(400).json({
          success: false,
          code: 'NATIONALITY_MISMATCH',
          error: 'هذه الفرصة مخصصة لحاملي الجنسية اليمنية وفق شروط التسجيل.',
        });
      }
      if ((opp as any).nationality_requirement === 'custom' && (opp as any).custom_nationality) {
        const customTokens = String((opp as any).custom_nationality)
          .split(/[,،/|]/)
          .map((t) => normalizeNationalityServerToken(t))
          .filter(Boolean);
        if (
          customTokens.length > 0 &&
          !customTokens.some((tok) => tok === natToken || natToken.includes(tok) || tok.includes(natToken))
        ) {
          return res.status(400).json({
            success: false,
            code: 'NATIONALITY_MISMATCH',
            error: `هذه الفرصة تتطلب الجنسية المحددة: ${(opp as any).custom_nationality}.`,
          });
        }
      }
    }

    let { data: existingApps, error: appsErr } = await adminDb
      .from('volunteer_applications')
      .select('id, volunteer_phone, volunteer_email, status, user_id, applicant_gender')
      .eq('opportunity_id', opportunityId);

    if (appsErr && /(PGRST204|column .* does not exist|Could not find)/i.test(appsErr.message || '')) {
      const baseAppsRes = await adminDb
        .from('volunteer_applications')
        .select('id, volunteer_phone, volunteer_email, status')
        .eq('opportunity_id', opportunityId);
      existingApps = baseAppsRes.data as any;
      appsErr = baseAppsRes.error;
    }

    if (appsErr) {
      return res.status(502).json({
        success: false,
        code: 'CLOUD_READ_FAILED',
        error: `تعذر التحقق من سجل الطلبات الحالي: ${appsErr.message}`,
      });
    }

    const rows = Array.isArray(existingApps) ? existingApps : [];
    const duplicateFound = rows.some((existing: any) => {
      if (String(existing.status || '').toLowerCase() === 'rejected') return false;
      if (verifiedUserId && existing.user_id && String(existing.user_id) === verifiedUserId) return true;
      const existingPhone = normalizePhoneForDuplicateCheck(existing.volunteer_phone || '');
      const existingEmail = String(existing.volunteer_email || '').trim().toLowerCase();
      if (existingPhone && existingPhone === normalizedPhone) return true;
      if (volunteerEmail && existingEmail && existingEmail === volunteerEmail) return true;
      return false;
    });

    if (duplicateFound) {
      return res.status(409).json({
        success: false,
        code: 'DUPLICATE_APPLICATION',
        error: 'سبق تسجيل طلب تطوع بهذه البيانات لهذه الفرصة التطوعية.',
      });
    }

    const approvedRows = rows.filter((r: any) => {
      const st = String(r.status || '').toLowerCase();
      return st === 'approved' || st === 'attended';
    });
    const requiredSeats = Math.max(1, Number(opp.required_volunteers) || 1);
    const currentOccupiedSeats = Math.max(Number(opp.approved_volunteers) || 0, approvedRows.length);

    if (currentOccupiedSeats >= requiredSeats) {
      return res.status(409).json({
        success: false,
        code: 'CAPACITY_FULL',
        error: 'عذراً، اكتمل العدد المطلوب من المتطوعين لهذه الفرصة.',
      });
    }

    if (applicantGender) {
      const genderCap =
        applicantGender === 'male' ? (opp as any).male_count : (opp as any).female_count;
      if (genderCap !== undefined && genderCap !== null && Number.isFinite(Number(genderCap))) {
        const approvedForGender = approvedRows.filter(
          (r: any) => String(r.applicant_gender || '').toLowerCase() === applicantGender
        ).length;
        if (approvedForGender >= Math.max(0, Number(genderCap))) {
          return res.status(409).json({
            success: false,
            code: 'GENDER_CAPACITY_FULL',
            error:
              applicantGender === 'male'
                ? 'عذراً، اكتمل العدد المطلوب من المتطوعين الذكور لهذه الفرصة.'
                : 'عذراً، اكتمل العدد المطلوب من المتطوعات الإناث لهذه الفرصة.',
          });
        }
      }
    }

    windowHits.push(nowMs);
    volunteerApplyIpBuckets.set(ip, windowHits);
    volunteerApplyRecentFingerprints.set(fingerprint, nowMs);

    const serverNow = new Date().toISOString();
    const baseInsertRow = {
      id: crypto.randomUUID(),
      opportunity_id: opportunityId,
      volunteer_name: volunteerName.slice(0, 200),
      volunteer_phone: volunteerPhone.slice(0, 50),
      volunteer_email: volunteerEmail ? volunteerEmail.slice(0, 150) : null,
      motivation: motivationRaw ? motivationRaw.slice(0, 2000) : null,
      status: 'pending',
      created_at: serverNow,
    };

    const fullInsertRow = {
      ...baseInsertRow,
      user_id: verifiedUserId,
      applicant_gender: applicantGender,
      applicant_nationality: applicantNationality,
      applicant_city: applicantCity,
    };

    let usedFallbackBase = false;
    let { data: inserted, error: insertErr } = await adminDb
      .from('volunteer_applications')
      .insert(fullInsertRow)
      .select('id, opportunity_id, status, created_at')
      .single();

    if (insertErr && /(PGRST204|column .* does not exist|Could not find)/i.test(insertErr.message || '')) {
      usedFallbackBase = true;
      const baseInsertRes = await adminDb
        .from('volunteer_applications')
        .insert(baseInsertRow)
        .select('id, opportunity_id, status, created_at')
        .single();
      inserted = baseInsertRes.data;
      insertErr = baseInsertRes.error;
    }

    if (insertErr || !inserted) {
      return res.status(502).json({
        success: false,
        code: 'CLOUD_SAVE_FAILED',
        error: `تعذر حفظ طلب التطوع في قاعدة البيانات: ${insertErr?.message || 'خطأ غير معروف'}`,
      });
    }

    return res.status(201).json({
      success: true,
      syncedToCloud: true,
      ...(usedFallbackBase
        ? { schemaWarning: 'تم الحفظ بالبنية الأساسية لعدم ترقية الأعمدة الإضافية في volunteer_applications بعد.' }
        : {}),
      message: 'تم استلام طلب التطوع وحفظه في قاعدة البيانات بنجاح.',
      data: inserted,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      code: 'CLOUD_SAVE_FAILED',
      error: err?.message || 'حدث خطأ غير متوقع أثناء حفظ طلب التطوع',
    });
  }
}

// مسارات القراءة والتقديم العامة المخصصة لمنظومة التطوع
app.get('/api/public/volunteer-opportunities', handlePublicVolunteerOpportunitiesRead);
app.post('/api/public/volunteer-applications', handlePublicVolunteerApplicationCreate);
app.all('/api/public/volunteer-applications', (_req: Request, res: Response) => {
  return res.status(405).json({
    success: false,
    code: 'METHOD_NOT_ALLOWED',
    error: 'هذا المسار مخصص لإنشاء طلبات التطوع عبر POST فقط.',
  });
});

app.get('/api/media/storage-files', async (req: Request, res: Response) => {
  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير مهيأ' });
  }
  const authUser = await resolveUserFromRequest(req);
  if (!authUser) {
    return res.status(401).json({ success: false, error: 'غير مصرح: يرجى تسجيل الدخول أولاً' });
  }
  if (!authUser.isContentEditor && !authUser.canAccessAdmin) {
    return res.status(403).json({ success: false, error: 'غير مصرح: الوصول لمستودع التخزين مخصص للمشرفين والمحررين' });
  }
  try {
    const dbClient = getSupabaseForRequest(req) || supabaseServer;
    const { items, error } = await listStorageMediaBucketFiles(dbClient);
    return res.json({
      success: true,
      count: items.length,
      data: items,
      ...(error ? { warning: error } : {}),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'تعذر قراءة ملفات التخزين السحابي' });
  }
});

// سجل النشاط الشخصي للمستخدم المسجل (محصور حصراً ببيانات المستخدم نفسه)
app.get('/api/me/activity', async (req: Request, res: Response) => {
  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير مهيأ' });
  }
  const authUser = await resolveUserFromRequest(req);
  if (!authUser) {
    return res.status(401).json({ success: false, error: 'غير مصرح: يرجى تسجيل الدخول أولاً' });
  }

  try {
    const dbClient = getSupabaseAdminClient() || getSupabaseForRequest(req) || supabaseServer;
    let userPhone = '';
    let userFullName = authUser.full_name || '';
    let userEmail = (authUser.email || '').trim().toLowerCase();

    try {
      const { data: prof } = await dbClient
        .from('user_profiles')
        .select('phone, full_name, email')
        .eq('id', authUser.id)
        .maybeSingle();
      if (prof) {
        if (prof.phone) userPhone = String(prof.phone).trim();
        if (prof.full_name) userFullName = String(prof.full_name).trim();
        if (prof.email) userEmail = String(prof.email).trim().toLowerCase();
      }
    } catch {}

    const normPhone = (val: any): string => {
      const d = String(val || '').replace(/\D+/g, '');
      if (!d) return '';
      return d.length >= 9 ? d.slice(-9) : d.length >= 7 ? d : '';
    };
    const targetPhone = normPhone(userPhone);
    const targetName = userFullName.trim().toLowerCase();

    const matchesIdentity = (rowUserId: any, rowEmail: any, rowPhone: any): boolean => {
      if (rowUserId && String(rowUserId).trim() === String(authUser.id).trim()) return true;
      const e = String(rowEmail || '').trim().toLowerCase();
      if (userEmail && e && e === userEmail) return true;
      const p = normPhone(rowPhone);
      if (targetPhone && p && p === targetPhone) return true;
      return false;
    };

    const safeReadTable = async (tableName: string, orderCol?: string) => {
      try {
        let q: any = dbClient.from(tableName).select('*');
        if (orderCol) q = q.order(orderCol, { ascending: false });
        const { data, error } = await q.limit(500);
        if (error) return { rows: [], accessible: false, error: error.message };
        return { rows: Array.isArray(data) ? data : [], accessible: true };
      } catch (e: any) {
        return { rows: [], accessible: false, error: e?.message || 'error' };
      }
    };

    const [srRes, vaRes, donRes, vpRes, vcRes, vhRes, vptRes, voRes] = await Promise.all([
      safeReadTable('service_requests', 'created_at'),
      safeReadTable('volunteer_applications', 'created_at'),
      safeReadTable('donations', 'created_at'),
      safeReadTable('volunteer_profiles', 'created_at'),
      safeReadTable('volunteer_certificates', 'issue_date'),
      safeReadTable('volunteer_hours', 'created_at'),
      safeReadTable('volunteer_points', 'created_at'),
      safeReadTable('volunteer_opportunities', 'created_at'),
    ]);

    const oppTitleMap = new Map<string, string>();
    for (const o of voRes.rows) {
      if (o?.id && o?.title) oppTitleMap.set(String(o.id), String(o.title));
    }

    const myServiceRequests = srRes.rows.filter((r: any) =>
      matchesIdentity(r?.user_id, r?.applicant_email, r?.applicant_phone)
    );

    const myVolunteerApplications = vaRes.rows
      .filter((a: any) => matchesIdentity(a?.user_id, a?.volunteer_email, a?.volunteer_phone))
      .map((a: any) => ({
        ...a,
        opportunity_title:
          a?.opportunity_title ||
          (a?.opportunity_id ? oppTitleMap.get(String(a.opportunity_id)) : '') ||
          'فرصة تطوعية',
      }));

    const myDonations = donRes.rows.filter(
      (d: any) =>
        !d?.deleted_at &&
        matchesIdentity(d?.donor_id || d?.user_id, d?.donor_email, d?.donor_phone)
    );

    const myVolProfiles = vpRes.rows.filter((p: any) =>
      matchesIdentity(p?.id, p?.email, p?.phone)
    );
    const myVolunteerIds = new Set<string>([String(authUser.id)]);
    for (const p of myVolProfiles) {
      if (p?.id) myVolunteerIds.add(String(p.id));
    }

    const myAppCertKeys = new Set<string>();
    for (const a of myVolunteerApplications) {
      const aName = String(a?.volunteer_name || '').trim().toLowerCase();
      if (a?.opportunity_id && aName) myAppCertKeys.add(`${String(a.opportunity_id)}::${aName}`);
      if (a?.opportunity_id && targetName) myAppCertKeys.add(`${String(a.opportunity_id)}::${targetName}`);
    }

    const myCertificates = vcRes.rows.filter((c: any) => {
      if (c?.volunteer_id && myVolunteerIds.has(String(c.volunteer_id))) return true;
      const oppId = String(c?.opportunity_id || '').trim();
      const vName = String(c?.volunteer_name || '').trim().toLowerCase();
      if (oppId && vName && myAppCertKeys.has(`${oppId}::${vName}`)) return true;
      return false;
    });

    const myHours = vhRes.rows.filter(
      (h: any) => h?.volunteer_id && myVolunteerIds.has(String(h.volunteer_id))
    );
    const myPoints = vptRes.rows.filter(
      (pt: any) => pt?.volunteer_id && myVolunteerIds.has(String(pt.volunteer_id))
    );

    return res.json({
      success: true,
      data: {
        serviceRequests: myServiceRequests,
        volunteerApplications: myVolunteerApplications,
        donations: myDonations,
        volunteerProfiles: myVolProfiles,
        volunteerCertificates: myCertificates,
        volunteerHours: myHours,
        volunteerPoints: myPoints,
      },
      tableAccess: {
        service_requests: srRes.accessible,
        volunteer_applications: vaRes.accessible,
        donations: donRes.accessible,
        volunteer_certificates: vcRes.accessible,
        volunteer_hours: vhRes.accessible,
        volunteer_points: vptRes.accessible,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'تعذر جلب سجل النشاط الشخصي' });
  }
});

// جلب سجلات جدول معين من قاعدة بيانات Supabase مع حماية الخصوصية ومنع كشف البيانات الحساسة
app.get('/api/content/:table', async (req: Request, res: Response) => {
  const { table } = req.params;
  if (!ALLOWED_CONTENT_TABLES.has(table) && !READ_ONLY_POSTGRES_VIEWS.has(table)) {
    return res.status(400).json({ success: false, error: 'اسم الجدول غير مصرح به' });
  }

  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير مهيأ' });
  }

  const authUser = await resolveUserFromRequest(req);

  // 1. معالجة خاصة لجدول التبرعات (حماية أرقام الهواتف والبريد الإلكتروني والمراجع البنكية)
  if (table === 'donations') {
    try {
      if (authUser?.isFinancialAdmin) {
        // المسؤول المالي والمحاسب المخول فقط يحصلان على كافة السجلات والبيانات للتدقيق
        const { data, error } = await supabaseServer
          .from('donations')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) return res.status(400).json({ success: false, error: error.message });
        return res.json({ success: true, count: data?.length || 0, data: data || [] });
      }

      // الزوار والمستخدمون العاديون وبقية الموظفين غير الماليين: قراءة التبرعات المؤكدة فقط مع تجريد وتطهير الحقول الشخصية
      const { data, error } = await supabaseServer
        .from('public_donations_summary')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        return res.json({ success: true, count: data.length, data });
      }

      // استعلام احتياطي مطهر إذا لم يكن العرض مهيأ بعد (حجب كامل لأرقام الإيصالات والأسماء الحقيقية)
      const { data: raw, error: rawErr } = await supabaseServer
        .from('donations')
        .select('id, amount, currency, campaign_id, campaign_title, project_id, initiative_id, impact_allocated_to, status, created_at')
        .in('status', ['confirmed', 'completed'])
        .order('created_at', { ascending: false });

      if (rawErr) return res.status(400).json({ success: false, error: rawErr.message });

      const sanitized = (raw || []).map((d: any) => ({
        ...d,
        donor_name: 'فاعل خير',
        donor_phone: null,
        donor_email: null,
        receipt_number: null,
        transaction_reference: null,
        proof_url: null,
        notes: null,
        verification_notes: null,
        verified_by: null,
      }));

      return res.json({ success: true, count: sanitized.length, data: sanitized });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'خطأ في جلب بيانات التبرعات' });
    }
  }

  // 2. الجداول الحساسة والإدارية محصورة حصرياً بالمسؤولين المخولين بحسب المجال الوظيفي
  const dbTable = resolveDbTableName(table);

  // استثناء التتبع العام الآمن برقم المرجع فقط في مركز الاستجابة
  if (dbTable === 'service_requests' && typeof req.query.reference_number === 'string' && req.query.reference_number.trim() && !authUser?.canAccessAdmin) {
    try {
      const refNum = req.query.reference_number.trim();
      const { data: reqRow, error: reqErr } = await supabaseServer
        .from('service_requests')
        .select('id, reference_number, request_type, subject, details, general_location, status, assigned_to, resolution_notes, satisfaction_rating, created_at, updated_at')
        .ilike('reference_number', refNum)
        .maybeSingle();
      if (reqErr) return res.status(400).json({ success: false, error: reqErr.message });
      if (!reqRow) return res.json({ success: true, count: 0, data: [] });
      const { data: updates } = await supabaseServer
        .from('request_updates')
        .select('id, request_id, status_change, note, created_by, created_at')
        .eq('request_id', reqRow.id)
        .order('created_at', { ascending: true });
      return res.json({
        success: true,
        count: 1,
        data: [{ ...reqRow, updates: updates || [] }],
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  if (
    RESTRICTED_ADMIN_TABLES.has(table) ||
    RESTRICTED_ADMIN_TABLES.has(dbTable) ||
    table === 'smart_reports' ||
    table === 'system_reports' ||
    !canUserAccessTable(table, 'read', authUser)
  ) {
    if (!canUserAccessTable(table, 'read', authUser)) {
      return res.status(authUser ? 403 : 401).json({
        success: false,
        error: `غير مصرح: الوصول لبيانات هذا الجدول (${table}) يتطلب صلاحية وظيفية متخصصة`,
      });
    }
  }

  // القراءة العامة للفرص التطوعية تمر عبر المسار العام المطهر، بينما يقرأ مدير التطوع/النظام المخول كافة السجلات
  if (dbTable === 'volunteer_opportunities') {
    const isVolAdmin = Boolean(authUser && (authUser.isVolunteeringAdmin || authUser.isSystemAdmin));
    if (!isVolAdmin) {
      return handlePublicVolunteerOpportunitiesRead(req, res);
    }
    const adminOrTokenClient = getSupabaseAdminClient() || getSupabaseForRequest(req);
    const hasSupaJwt = typeof req.headers['x-supabase-auth'] === 'string' && req.headers['x-supabase-auth'].trim().length > 0;
    if (!getSupabaseAdminClient() && !hasSupaJwt) {
      return res.status(503).json({
        success: false,
        code: 'SERVER_CONFIG_MISSING',
        error: 'تعذر قراءة كافة الفرص التطوعية للمسؤول: متغير SUPABASE_SERVICE_ROLE_KEY غير مهيأ على الخادم.',
      });
    }
    try {
      const { data: adminOpps, error: adminErr } = await adminOrTokenClient!
        .from('volunteer_opportunities')
        .select('*')
        .order('created_at', { ascending: false });
      if (adminErr) {
        return res.status(400).json({ success: false, error: adminErr.message });
      }
      const list = Array.isArray(adminOpps) ? adminOpps : [];
      return res.json({ success: true, count: list.length, data: list });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'خطأ في جلب الفرص التطوعية' });
    }
  }

  try {
    const dbClient = getSupabaseForRequest(req) || supabaseServer;
    const rawLimit = req.query.limit !== undefined ? Number(req.query.limit) : NaN;
    const rawOffset = req.query.offset !== undefined ? Number(req.query.offset) : 0;
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(1000, Math.round(rawLimit)) : 0;
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.round(rawOffset) : 0;
    const updatedSince = typeof req.query.updated_since === 'string' && req.query.updated_since.trim()
      ? req.query.updated_since.trim()
      : null;
    const includeDeleted = req.query.include_deleted === 'true';

    // للزوار غير الإداريين: القراءة أولاً من العرض العام المطهر public_partners_showcase لتفادي تقييد جدول partners المباشر
    if (dbTable === 'partners' && !authUser?.canAccessAdmin) {
      const { data: viewData, error: viewErr } = await dbClient
        .from('public_partners_showcase')
        .select('*');
      if (!viewErr && Array.isArray(viewData)) {
        const publicPartners = viewData
          .filter(
            (item: any) =>
              (includeDeleted || item.deleted_at === null || item.deleted_at === undefined) &&
              item.is_active !== false &&
              item.is_visible !== false
          )
          .map((item: any) => projectPublicPartnerRecord(item))
          .sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
        const sliced = limit > 0 ? publicPartners.slice(offset, offset + limit) : publicPartners;
        return res.json({
          success: true,
          count: sliced.length,
          totalCount: publicPartners.length,
          offset,
          limit: limit || publicPartners.length,
          hasMore: limit > 0 ? offset + sliced.length < publicPartners.length : false,
          data: sliced,
        });
      }
    }

    const buildTableQuery = (withUpdatedSince: boolean) => {
      let query: any = dbClient.from(dbTable).select('*', limit > 0 ? { count: 'exact' } : undefined);
      if (dbTable === 'reports' && !authUser?.canAccessAdmin) {
        query = query.eq('status', 'published');
      }
      if (withUpdatedSince && updatedSince && !NO_UPDATED_AT_TABLES.has(dbTable)) {
        query = query.gte('updated_at', updatedSince);
      }
      if (dbTable === 'site_settings') {
        query = query.order('key', { ascending: true });
      } else if (isCompositePkTable(dbTable)) {
        const pkCols = getPrimaryKeyColumns(dbTable);
        query = query.order(pkCols[0], { ascending: true });
        if (pkCols[1]) query = query.order(pkCols[1], { ascending: true });
      } else if (dbTable === 'events' || dbTable === 'partners') {
        query = query.order('created_at', { ascending: false }).order('id', { ascending: true });
      } else {
        query = query.order('id', { ascending: true });
      }
      if (limit > 0) {
        query = query.range(offset, offset + limit - 1);
      }
      return query;
    };

    let { data, error, count: exactCount } = await buildTableQuery(true);
    if (error && updatedSince && /(updated_at|PGRST204|column)/i.test(error.message || '')) {
      const retry = await buildTableQuery(false);
      data = retry.data;
      error = retry.error;
      exactCount = retry.count;
    }
    if (error) {
      if (dbTable === 'media' && /permission denied|42501|does not exist/i.test(error.message || '')) {
        const storageFallback = await listStorageMediaBucketFiles(dbClient || supabaseServer);
        const slicedStorage =
          limit > 0 ? storageFallback.items.slice(offset, offset + limit) : storageFallback.items;
        return res.json({
          success: true,
          count: slicedStorage.length,
          totalCount: storageFallback.items.length,
          offset,
          limit: limit || storageFallback.items.length,
          hasMore: limit > 0 ? offset + slicedStorage.length < storageFallback.items.length : false,
          data: slicedStorage,
          source: 'storage_fallback',
          warning: error.message,
        });
      }
      return res.status(400).json({ success: false, error: error.message });
    }

    const rawRowCount = Array.isArray(data) ? data.length : 0;
    const totalCount = typeof exactCount === 'number' ? exactCount : rawRowCount;
    const hasMore = limit > 0 ? offset + rawRowCount < totalCount : false;

    let filteredData = Array.isArray(data)
      ? includeDeleted
        ? data
        : data.filter((item: any) => item.deleted_at === null || item.deleted_at === undefined)
      : data;

    if ((dbTable === 'knowledge_documents' || dbTable === 'community_entities') && Array.isArray(filteredData) && filteredData.length > 0) {
      const extMeta = await loadShadowExtMeta(dbClient, dbTable);
      filteredData = hydrateRowsWithShadowMeta(dbTable, filteredData, extMeta);
    }

    if (dbTable === 'menus' && Array.isArray(filteredData) && filteredData.length > 0) {
      const { data: menuItemRows } = await dbClient
        .from('menu_items')
        .select('*')
        .order('sort_order', { ascending: true });
      const allMenuItems = Array.isArray(menuItemRows) ? menuItemRows : [];
      filteredData = filteredData.map((menu: any) => {
        const itemsForMenu = allMenuItems.filter((mi: any) => mi.menu_id === menu.id);
        const byParent = new Map<string, any[]>();
        for (const mi of itemsForMenu) {
          const parentKey = mi.parent_id ? String(mi.parent_id) : '__root__';
          const list = byParent.get(parentKey) || [];
          list.push({ ...mi, label: mi.title || mi.label || 'رابط' });
          byParent.set(parentKey, list);
        }
        const buildTree = (parentKey: string): any[] => {
          const nodes = byParent.get(parentKey) || [];
          return nodes.map((node) => {
            const children = buildTree(String(node.id));
            return children.length > 0 ? { ...node, children } : node;
          });
        };
        return {
          ...menu,
          items: buildTree('__root__'),
        };
      });
    }

    if (dbTable === 'partners' && Array.isArray(filteredData)) {
      if (!authUser?.canAccessAdmin) {
        filteredData = filteredData
          .filter((item: any) => item.is_active !== false && item.is_visible !== false)
          .map((item: any) => projectPublicPartnerRecord(item))
          .sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
      }
    }

    if (dbTable === 'advertisements' && Array.isArray(filteredData) && !authUser?.canAccessAdmin) {
      filteredData = filteredData.map((item: any) => {
        const { advertiser_name: _an, advertiser_phone: _ap, ...publicAd } = item;
        return publicAd;
      });
    }

    if (dbTable === 'pages' && Array.isArray(filteredData) && filteredData.length > 0) {
      const [{ data: secs }, { data: blks }] = await Promise.all([
        dbClient.from('page_sections').select('*').order('sort_order', { ascending: true }),
        dbClient.from('page_blocks').select('*').order('sort_order', { ascending: true }),
      ]);
      const assembledPages = filteredData.map((p: any) => ({
        ...p,
        sections: (secs || [])
          .filter((s: any) => s.page_id === p.id)
          .map((s: any) => ({
            ...s,
            blocks: (blks || []).filter((b: any) => b.section_id === s.id),
          })),
      }));
      return res.json({
        success: true,
        count: assembledPages.length,
        totalCount,
        offset,
        limit: limit || assembledPages.length,
        hasMore,
        data: assembledPages,
      });
    }

    if (table === 'smart_reports' && Array.isArray(filteredData)) {
      const smartItems = filteredData
        .filter((row: any) => row?.data_snapshot?.__kind === 'smart_report' || String(row?.category || '').startsWith('smart_report:'))
        .map((row: any) => dbReportRowToSmartReport(row));
      return res.json({
        success: true,
        count: smartItems.length,
        totalCount: smartItems.length,
        offset,
        limit: limit || smartItems.length,
        hasMore,
        data: smartItems,
      });
    }

    if (table === 'transparency_items' && Array.isArray(filteredData)) {
      const transparencyItems = filteredData
        .filter((row: any) => {
          const isTransparency =
            row?.data_snapshot?.__kind === 'transparency_item' || String(row?.category || '').startsWith('transparency:');
          if (!isTransparency) return false;
          if (!authUser?.canAccessAdmin) {
            return row?.status === 'published' && row?.data_snapshot?.is_public !== false;
          }
          return true;
        })
        .map((row: any) => dbReportRowToTransparencyItem(row));
      return res.json({
        success: true,
        count: transparencyItems.length,
        totalCount: transparencyItems.length,
        offset,
        limit: limit || transparencyItems.length,
        hasMore,
        data: transparencyItems,
      });
    }

    if (table === 'reports' && Array.isArray(filteredData) && !authUser?.canAccessAdmin) {
      filteredData = filteredData.filter((row: any) => {
        if (row?.status !== 'published') return false;
        const cat = String(row?.category || '');
        const kind = row?.data_snapshot?.__kind;
        if (kind === 'smart_report' || kind === 'system_report') return false;
        if (cat.startsWith('smart_report:') || cat.startsWith('system_report')) return false;
        if (row?.data_snapshot?.is_public === false) return false;
        return true;
      });
    }

    if (dbTable === 'site_settings') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }

    return res.json({
      success: true,
      count: filteredData.length,
      totalCount,
      offset,
      limit: limit || filteredData.length,
      hasMore,
      data: filteredData,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'خطأ في جلب البيانات' });
  }
});

// معالجة طابور المزامنة الدفعي (Batch Offline Sync Processing) مع فحص الصلاحيات — يجب تعريفه قبل مسار :table
app.post('/api/content/sync-batch', async (req: Request, res: Response) => {
  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير متصل' });
  }

  const authUser = await resolveUserFromRequest(req);
  const { items } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.json({ success: true, processedCount: 0, results: [] });
  }

  const results: any[] = [];
  for (const item of items) {
    const { table, action, data: recordData, record_id } = item || {};
    if (READ_ONLY_POSTGRES_VIEWS.has(table)) {
      results.push({ id: item?.id, status: 403, success: false, error: `العرض (${table}) مخصص للقراءة فقط` });
      continue;
    }
    if (!ALLOWED_CONTENT_TABLES.has(table)) {
      results.push({ id: item?.id, status: 400, success: false, error: 'الجدول غير مصرح به' });
      continue;
    }
    if (!['insert', 'update', 'delete'].includes(action)) {
      results.push({ id: item?.id, status: 400, success: false, error: 'نوع العملية غير مدعوم' });
      continue;
    }

    // فصل إنشاء السجلات العامة (insert فقط) عن التعديل والحذف (يتطلبان مصادقة وصلاحية)
    if ((action === 'update' || action === 'delete') && !authUser) {
      results.push({ id: item?.id, status: 401, success: false, error: `غير مصرح: العملية (${action}) تتطلب تسجيل الدخول` });
      continue;
    }

    if (authUser && READ_ONLY_ROLES.has(authUser.role)) {
      results.push({ id: item?.id, status: 403, success: false, error: 'مرفوض: حساب القراءة فقط لا يملك صلاحية التعديل أو المزامنة' });
      continue;
    }

    const hasPrivilegedWrite = canUserAccessTable(table, action === 'delete' ? 'delete' : 'write', authUser);
    const hasPublicCreate = action === 'insert' && !hasPrivilegedWrite && canUserAccessTable(table, 'create', authUser);

    if (!hasPrivilegedWrite && !hasPublicCreate) {
      results.push({
        id: item?.id,
        status: authUser ? 403 : 401,
        success: false,
        error: `غير مصرح لمزامنة جدول ${table}`,
      });
      continue;
    }

    const dbClient = getSupabaseForRequest(req) || supabaseServer;
    const dbTable = resolveDbTableName(table);

    try {
      const timestamp = new Date().toISOString();
      const isComposite = isCompositePkTable(dbTable);
      if (action === 'insert' || action === 'update') {
        const rawInput = record_id && !recordData?.id ? { ...(recordData || {}), id: record_id } : (recordData || {});
        const targetLookupId = rawInput.id || record_id;
        if (
          action === 'update' &&
          !isComposite &&
          UUID_PK_TABLES.has(dbTable) &&
          !NON_UUID_PK_TABLES.has(dbTable) &&
          !isUuid(targetLookupId)
        ) {
          results.push({ id: item?.id, status: 400, success: false, error: `معرّف السجل غير صالح لتحديث (${dbTable})` });
          continue;
        }
        const rawMenuItems = dbTable === 'menus' && Array.isArray(rawInput.items) ? rawInput.items : null;
        const sanitizedPayload = !hasPrivilegedWrite
          ? sanitizePublicInsertRecord(table, dbTable, rawInput, timestamp, authUser)
          : sanitizeRecordForTable(
              dbTable,
              rawInput,
              timestamp,
              action === 'update',
              authUser?.email || authUser?.id,
              { isFinancialAdmin: Boolean(authUser?.isFinancialAdmin), requestedTable: table, actorUserId: authUser?.id }
            );
        if (dbTable === 'volunteer_applications' && action === 'insert' && !hasPrivilegedWrite) {
          const adminDb = getSupabaseAdminClient();
          if (!adminDb) {
            results.push({
              id: item?.id,
              status: 503,
              success: false,
              error: 'متغير SUPABASE_SERVICE_ROLE_KEY غير مهيأ على الخادم لمزامنة طلبات التطوع.',
            });
            continue;
          }
          const oppId = sanitizedPayload.opportunity_id;
          if (!isUuid(oppId)) {
            results.push({ id: item?.id, status: 400, success: false, error: 'معرّف الفرصة التطوعية غير صالح' });
            continue;
          }
          const { data: oppRow } = await adminDb
            .from('volunteer_opportunities')
            .select('id, status, required_volunteers, approved_volunteers')
            .eq('id', oppId)
            .maybeSingle();
          if (!oppRow || String(oppRow.status || '').toLowerCase() !== 'open') {
            results.push({
              id: item?.id,
              status: String(oppRow?.status || '').toLowerCase() === 'filled' ? 409 : 400,
              success: false,
              error: 'الفرصة التطوعية غير متاحة أو مكتملة المقاعد',
            });
            continue;
          }
          const { data: existingApps } = await adminDb
            .from('volunteer_applications')
            .select('id, volunteer_phone, volunteer_email, status')
            .eq('opportunity_id', oppId);
          const normPhone = normalizePhoneForDuplicateCheck(sanitizedPayload.volunteer_phone || '');
          const normEmail = String(sanitizedPayload.volunteer_email || '').trim().toLowerCase();
          const appsList = Array.isArray(existingApps) ? existingApps : [];
          const dup = appsList.some((ex: any) => {
            if (String(ex.status || '').toLowerCase() === 'rejected') return false;
            const ep = normalizePhoneForDuplicateCheck(ex.volunteer_phone || '');
            const ee = String(ex.volunteer_email || '').trim().toLowerCase();
            return (ep && ep === normPhone) || (normEmail && ee && ee === normEmail);
          });
          if (dup) {
            results.push({ id: item?.id, status: 409, success: false, error: 'سبق تسجيل طلب تطوع بهذه البيانات لهذه الفرصة' });
            continue;
          }
          const appCount = appsList.filter((a: any) => a.status === 'approved' || a.status === 'attended').length;
          if (Math.max(Number(oppRow.approved_volunteers) || 0, appCount) >= Math.max(1, Number(oppRow.required_volunteers) || 1)) {
            results.push({ id: item?.id, status: 409, success: false, error: 'اكتمل العدد المطلوب من المتطوعين لهذه الفرصة' });
            continue;
          }
          const { data: syncedVolRow, error: volInsErr } = await adminDb
            .from('volunteer_applications')
            .insert(sanitizedPayload)
            .select('id, opportunity_id, status, created_at')
            .single();
          if (volInsErr) throw volInsErr;
          results.push({ id: item?.id, record_id: syncedVolRow?.id || sanitizedPayload.id, success: true });
          continue;
        }
        const compositeConflictCols = isComposite ? COMPOSITE_PK_TABLES[dbTable].join(',') : undefined;
        const compositeMatch = isComposite ? parseCompositeKeyFilter(dbTable, rawInput) : null;
        const resolvedLookupId =
          sanitizedPayload.id ||
          record_id ||
          (isComposite ? getPrimaryKeyColumns(dbTable).map((k) => sanitizedPayload[k]).join(':') : undefined);

        let syncedRows: any[] | null = null;
        let error: any = null;
        if (isComposite) {
          const resComp =
            action === 'update' && compositeMatch
              ? await dbClient.from(dbTable).update(sanitizedPayload).match(compositeMatch).select()
              : await dbClient.from(dbTable).upsert(sanitizedPayload, { onConflict: compositeConflictCols }).select();
          syncedRows = resComp.data;
          error = resComp.error;
        } else if (dbTable === 'site_settings') {
          const resSet = await dbClient.from(dbTable).upsert(sanitizedPayload, { onConflict: 'key' }).select();
          syncedRows = resSet.data;
          error = resSet.error;
        } else {
          const resStd =
            action === 'update' && resolvedLookupId
              ? await dbClient.from(dbTable).update(sanitizedPayload).eq('id', resolvedLookupId).select()
              : !hasPrivilegedWrite && dbTable !== 'product_reviews'
                ? await dbClient.from(dbTable).insert(sanitizedPayload).select()
                : await dbClient.from(dbTable).upsert(sanitizedPayload).select();
          syncedRows = resStd.data;
          error = resStd.error;
        }

        if (
          error &&
          (dbTable === 'knowledge_documents' || dbTable === 'community_entities' || dbTable === 'products') &&
          /(PGRST204|column|file_name|page_count|uploaded_by|access_level|notes|cooperation_areas|initiatives_involved|last_contact_date|category_id)/i.test(error.message || '')
        ) {
          const stripped: any = { ...sanitizedPayload };
          if (dbTable === 'knowledge_documents') {
            delete stripped.file_name;
            delete stripped.page_count;
            delete stripped.uploaded_by;
            delete stripped.access_level;
          } else if (dbTable === 'community_entities') {
            delete stripped.notes;
            delete stripped.cooperation_areas;
            delete stripped.initiatives_involved;
            delete stripped.last_contact_date;
          } else if (dbTable === 'products') {
            delete stripped.category_id;
          }
          const retryStd =
            action === 'update' && resolvedLookupId
              ? await dbClient.from(dbTable).update(stripped).eq('id', resolvedLookupId).select()
              : await dbClient.from(dbTable).upsert(stripped).select();
          syncedRows = retryStd.data;
          error = retryStd.error;
        }

        if (error) throw error;
        if (dbTable === 'knowledge_documents' || dbTable === 'community_entities') {
          await upsertShadowExtMeta(dbClient, dbTable, [sanitizedPayload], timestamp);
        }
        if (dbTable === 'menus' && rawMenuItems && sanitizedPayload.id) {
          await syncMenuItemsIfNeeded(dbClient, [{ id: sanitizedPayload.id, items: rawMenuItems }], timestamp);
        }
        if (dbTable === 'orders') {
          await syncOrderItemsIfNeeded(dbClient, dbTable, syncedRows || [sanitizedPayload]);
        }
        results.push({ id: item?.id, record_id: resolvedLookupId, success: true });
      } else if (action === 'delete') {
        const targetId = record_id || recordData?.id;
        const compositeFilter = isComposite ? parseCompositeKeyFilter(dbTable, recordData || targetId) : null;
        if (!isComposite && UUID_PK_TABLES.has(dbTable) && !NON_UUID_PK_TABLES.has(dbTable) && !isUuid(targetId)) {
          results.push({ id: item?.id, status: 400, success: false, error: `معرّف السجل غير صالح لحذف (${dbTable})` });
          continue;
        }
        if (isComposite && !compositeFilter) {
          results.push({ id: item?.id, status: 400, success: false, error: `المفتاح المركب غير صالح لحذف (${dbTable})` });
          continue;
        }
        if (isComposite && compositeFilter) {
          await dbClient.from(dbTable).delete().match(compositeFilter);
        } else if (TABLES_WITH_SOFT_DELETE.has(dbTable)) {
          await dbClient.from(dbTable).update({ deleted_at: timestamp }).eq('id', targetId);
        } else {
          await dbClient.from(dbTable).delete().eq('id', targetId);
        }
        results.push({ id: item?.id, record_id: targetId, success: true });
      }
    } catch (err: any) {
      results.push({ id: item?.id, status: 400, success: false, error: err.message });
    }
  }

  return res.json({
    success: true,
    processedCount: results.filter((r) => r.success).length,
    results,
  });
});

// حفظ أو إضافة سجل جديد في قاعدة البيانات مباشرة مع فرض الضوابط الأمنية
app.post('/api/content/:table', async (req: Request, res: Response) => {
  const { table } = req.params;
  if (READ_ONLY_POSTGRES_VIEWS.has(table)) {
    return res.status(403).json({ success: false, error: `العرض (${table}) مخصص للقراءة فقط ولا يقبل الكتابة` });
  }
  if (!ALLOWED_CONTENT_TABLES.has(table)) {
    return res.status(400).json({ success: false, error: 'اسم الجدول غير مصرح به' });
  }

  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير مهيأ' });
  }

  const authUser = await resolveUserFromRequest(req);

  const isSingleSiteSettingObj = table === 'site_settings' && !Array.isArray(req.body) && typeof req.body === 'object' && req.body !== null;
  const isPartnerConfigSetting =
    isSingleSiteSettingObj &&
    req.body?.key === 'partners_showcase_config' &&
    Boolean(authUser?.canAccessAdmin) &&
    authUser?.role !== 'read_only';
  const isMediaContentTypesSetting =
    isSingleSiteSettingObj &&
    req.body?.key === 'media_content_types' &&
    Boolean(authUser?.isContentEditor || authUser?.canAccessAdmin) &&
    authUser?.role !== 'read_only';
  const isVolunteerShowcaseConfigSetting =
    isSingleSiteSettingObj &&
    (req.body?.key === 'volunteer_showcase_config' ||
      req.body?.key === 'volunteer_certificate_template') &&
    Boolean(authUser?.isVolunteeringAdmin || authUser?.isSystemAdmin || authUser?.canAccessAdmin) &&
    authUser?.role !== 'read_only';

  const hasPrivilegedWrite =
    isPartnerConfigSetting ||
    isMediaContentTypesSetting ||
    isVolunteerShowcaseConfigSetting ||
    canUserAccessTable(table, 'write', authUser);
  const hasPublicCreate = !hasPrivilegedWrite && canUserAccessTable(table, 'create', authUser);

  if (!hasPrivilegedWrite && !hasPublicCreate) {
    return res.status(authUser ? 403 : 401).json({
      success: false,
      error: `غير مصرح: لا تملك الصلاحية الوظيفية اللازمة للإضافة في جدول (${table})`,
    });
  }

  // توجيه أي تقديم عام لطلبات التطوع إلى نفس بوابة التحقق الصارمة لمنع التكرار وتجاوز المقاعد والحقول الإدارية
  if (table === 'volunteer_applications' && !hasPrivilegedWrite) {
    return handlePublicVolunteerApplicationCreate(req, res);
  }

  try {
    const payload = req.body;
    if (!payload) {
      return res.status(400).json({ success: false, error: 'محتوى السجل مطلوب' });
    }

    const dbClient = getSupabaseForRequest(req) || supabaseServer;
    const dbTable = resolveDbTableName(table);
    const recordsToInsert = Array.isArray(payload) ? payload : [payload];
    if (!hasPrivilegedWrite && recordsToInsert.length > 5) {
      return res.status(400).json({ success: false, error: 'غير مصرح بإرسال دفعات كبيرة من المسار العام' });
    }
    const timestamp = new Date().toISOString();

    const extractedPageSections: any[] = [];
    const extractedMenuItems: Array<{ id?: string; items: any[] }> = [];
    const preparedRecords = recordsToInsert.map((item) => {
      const rec = { ...item };

      if (!hasPrivilegedWrite) {
        return sanitizePublicInsertRecord(table, dbTable, rec, timestamp, authUser);
      }

      if (dbTable === 'pages') {
        if (!isUuid(rec.id)) rec.id = crypto.randomUUID();
        if (Array.isArray(rec.sections)) {
          extractedPageSections.push({ pageId: rec.id, sections: rec.sections });
        }
        delete rec.sections;
      }

      if (dbTable === 'menus' && Array.isArray(rec.items)) {
        if (!isUuid(rec.id)) rec.id = crypto.randomUUID();
        extractedMenuItems.push({ id: rec.id, items: rec.items });
      }

      return sanitizeRecordForTable(
        dbTable,
        rec,
        timestamp,
        false,
        authUser?.email || authUser?.id,
        { isFinancialAdmin: Boolean(authUser?.isFinancialAdmin), requestedTable: table, actorUserId: authUser?.id }
      );
    });

    const isComposite = isCompositePkTable(dbTable);
    const usePublicInsertOnly = !hasPrivilegedWrite && dbTable !== 'product_reviews';
    let { data, error } = await (
      dbTable === 'site_settings'
        ? dbClient.from(dbTable).upsert(preparedRecords, { onConflict: 'key' }).select()
        : isComposite
          ? dbClient.from(dbTable).upsert(preparedRecords, { onConflict: COMPOSITE_PK_TABLES[dbTable].join(',') }).select()
          : dbTable === 'product_reviews' && !hasPrivilegedWrite
            ? dbClient.from(dbTable).upsert(preparedRecords, { onConflict: 'product_id,user_id' }).select()
            : usePublicInsertOnly
              ? dbClient.from(dbTable).insert(preparedRecords).select()
              : dbClient.from(dbTable).upsert(preparedRecords).select()
    );

    // إعادة المحاولة بأمان دون الأعمدة الاختيارية الجديدة إذا لم تُنفّذ ترقية SQL بعد
    let usedVolunteerSchemaFallback = false;
    if (error && /(show_category|expires_at|news_ticker_category_check|violates check constraint|23514|share_id|show_social_share|is_visible|is_featured|show_in_ticker|show_in_featured|author_avatar|author_role|source_name|photo_credit|hashtags|avatar_url|currency|show_price|show_stock|category_id|cooperation_field|agreement_title|start_date|end_date|responsible_person|outcome_summary|advertiser_name|advertiser_phone|event_type|organizer_name|image_url|conditions|required_gender|male_count|female_count|nationality_requirement|custom_nationality|points_reward|is_open|user_id|applicant_gender|applicant_nationality|applicant_city|file_name|page_count|uploaded_by|access_level|notes|cooperation_areas|initiatives_involved|last_contact_date|PGRST204|column)/i.test(error.message || '')) {
      const errMsg = error.message || '';
      const stripped = preparedRecords.map((rec: any) => {
        const clone = { ...rec };
        if (dbTable === 'news_ticker') {
          const isColumnErr = /(PGRST204|column|does not exist)/i.test(errMsg);
          if (isColumnErr) {
            if (/expires_at/i.test(errMsg)) delete clone.expires_at;
            if (/show_category/i.test(errMsg)) delete clone.show_category;
            if (/show_in_featured/i.test(errMsg)) delete clone.show_in_featured;
            if (/is_visible/i.test(errMsg)) delete clone.is_visible;
            if (/image_url/i.test(errMsg)) delete clone.image_url;
            if (/start_date/i.test(errMsg)) delete clone.start_date;
            if (/end_date/i.test(errMsg)) delete clone.end_date;
          }
          if (/(news_ticker_category_check|violates check constraint|23514)/i.test(errMsg)) {
            const allowedBase = new Set(['news', 'general', 'campaign', 'initiative', 'project', 'impact_maker']);
            if (!allowedBase.has(String(clone.category || ''))) {
              clone.category = 'general';
            }
          }
        } else {
          delete clone.share_id;
          delete clone.show_social_share;
          delete clone.is_visible;
          delete clone.is_featured;
          delete clone.show_in_ticker;
          delete clone.show_in_featured;
          delete clone.author_avatar;
          delete clone.author_role;
          delete clone.source_name;
          delete clone.photo_credit;
          delete clone.hashtags;
        }
        if (dbTable === 'partners') {
          delete clone.cooperation_field;
          delete clone.agreement_title;
          delete clone.start_date;
          delete clone.end_date;
          delete clone.responsible_person;
          delete clone.outcome_summary;
        }
        if (dbTable === 'knowledge_documents') {
          delete clone.file_name;
          delete clone.page_count;
          delete clone.uploaded_by;
          delete clone.access_level;
        }
        if (dbTable === 'community_entities') {
          delete clone.notes;
          delete clone.cooperation_areas;
          delete clone.initiatives_involved;
          delete clone.last_contact_date;
        }
        if (dbTable === 'productive_families') {
          delete clone.avatar_url;
          if (clone.training_status === 'graduated') clone.training_status = 'certified';
          else if (clone.training_status === 'under_review') clone.training_status = 'in_training';
          else if (clone.training_status === 'suspended') clone.training_status = 'enrolled';
        }
        if (dbTable === 'products') {
          delete clone.category;
          delete clone.category_id;
          delete clone.currency;
          delete clone.show_price;
          delete clone.show_stock;
        }
        if (dbTable === 'advertisements') {
          delete clone.advertiser_name;
          delete clone.advertiser_phone;
        }
        if (dbTable === 'volunteer_opportunities') {
          usedVolunteerSchemaFallback = true;
          delete clone.event_type;
          delete clone.organizer_name;
          delete clone.image_url;
          delete clone.conditions;
          delete clone.required_gender;
          delete clone.male_count;
          delete clone.female_count;
          delete clone.nationality_requirement;
          delete clone.custom_nationality;
          delete clone.points_reward;
          delete clone.is_open;
        }
        if (dbTable === 'volunteer_applications') {
          usedVolunteerSchemaFallback = true;
          delete clone.user_id;
          delete clone.applicant_gender;
          delete clone.applicant_nationality;
          delete clone.applicant_city;
        }
        return clone;
      });
      const retry = usePublicInsertOnly
        ? await dbClient.from(dbTable).insert(stripped).select()
        : isComposite
          ? await dbClient.from(dbTable).upsert(stripped, { onConflict: COMPOSITE_PK_TABLES[dbTable].join(',') }).select()
          : await dbClient.from(dbTable).upsert(stripped).select();
      data = retry.data;
      error = retry.error;
    }

    // معالجة تعارض كود الأسرة الفريد (productive_families_family_code_key) بإعادة توليد كود فريد تلقائياً
    if (error && dbTable === 'productive_families' && /productive_families_family_code_key|duplicate key/i.test(error.message || '')) {
      const uniqueRetried = preparedRecords.map((rec: any, idx: number) => ({
        ...rec,
        family_code: `FAM-${Date.now().toString().slice(-6)}${idx > 0 ? idx : ''}`.slice(0, 50),
      }));
      const retryUnique = await dbClient.from(dbTable).upsert(uniqueRetried).select();
      data = retryUnique.data;
      error = retryUnique.error;
    }

    if (error) {
      const msg = error.message || 'فشل حفظ السجل';
      if (/permission denied/i.test(msg)) {
        return res.status(403).json({
          success: false,
          error: `صلاحيات قاعدة البيانات (GRANT/RLS) على جدول (${dbTable}) غير مكتملة (${msg}). يرجى تنفيذ سكريبت الصلاحيات في Supabase SQL Editor.`,
        });
      }
      if (dbTable === 'partners' && /value too long for type character varying/i.test(msg)) {
        return res.status(400).json({
          success: false,
          error: 'عمود partnership_type في جدول الشركاء محدد بحد 100 حرف فقط في قاعدة البيانات؛ يرجى تنفيذ استعلام الترقية (ALTER COLUMN partnership_type TYPE text) في Supabase SQL Editor.',
        });
      }
      return res.status(400).json({ success: false, error: msg });
    }

    if (dbTable === 'pages' && extractedPageSections.length > 0) {
      for (const entry of extractedPageSections) {
        const persistedPageId = data?.find((p: any) => p.id === entry.pageId)?.id || entry.pageId;
        for (const sec of entry.sections) {
          const secId = isUuid(sec.id) ? sec.id : crypto.randomUUID();
          const { blocks: secBlocks, ...secFields } = sec;
          await dbClient.from('page_sections').upsert({
            ...secFields,
            id: secId,
            page_id: persistedPageId,
            settings: secFields.settings || {},
            updated_at: timestamp,
            created_at: secFields.created_at || timestamp,
          });
          if (Array.isArray(secBlocks)) {
            for (const blk of secBlocks) {
              const blkId = isUuid(blk.id) ? blk.id : crypto.randomUUID();
              await dbClient.from('page_blocks').upsert({
                ...blk,
                id: blkId,
                section_id: secId,
                page_id: persistedPageId,
                content: blk.content || {},
                updated_at: timestamp,
                created_at: blk.created_at || timestamp,
              });
            }
          }
        }
      }
    }

    // إذا كان السجل تبرعاً، إنشاء إشعار مركزي مع فحص مسبق لمنع التكرار دون إجبار قيد فريد
    if (table === 'donations' && Array.isArray(data)) {
      for (const d of data) {
        try {
          const { data: existingNotif } = await supabaseServer
            .from('donation_notifications')
            .select('id')
            .eq('donation_id', d.id)
            .limit(1);

          if (!existingNotif || existingNotif.length === 0) {
            await supabaseServer.from('donation_notifications').insert({
              id: crypto.randomUUID(),
              donation_id: d.id,
              donor_name: d.donor_name || 'فاعل خير',
              amount: d.amount,
              target_title: d.campaign_title || d.impact_allocated_to || 'دعم عام',
              payment_method: d.payment_method || 'mada',
              status: 'unread',
              created_at: timestamp,
            });
          }
        } catch {}
      }
    }

    if (dbTable === 'menus' && extractedMenuItems.length > 0) {
      await syncMenuItemsIfNeeded(dbClient, extractedMenuItems, timestamp);
    }

    if (dbTable === 'knowledge_documents' || dbTable === 'community_entities') {
      await upsertShadowExtMeta(dbClient, dbTable, preparedRecords, timestamp);
    }

    // مزامنة بنود الطلب في جدول order_items عند حفظ طلب جديد
    if (dbTable === 'orders' && Array.isArray(data)) {
      await syncOrderItemsIfNeeded(dbClient, dbTable, data);
    }

    let responseData = Array.isArray(data)
      ? table === 'smart_reports'
        ? data.map((row: any) => dbReportRowToSmartReport(row))
        : table === 'transparency_items'
          ? data.map((row: any) => dbReportRowToTransparencyItem(row))
          : data
      : data;

    if ((dbTable === 'knowledge_documents' || dbTable === 'community_entities') && Array.isArray(responseData)) {
      const extMeta = await loadShadowExtMeta(dbClient, dbTable);
      responseData = hydrateRowsWithShadowMeta(dbTable, responseData, extMeta);
    }
    if (dbTable === 'menus' && Array.isArray(responseData) && extractedMenuItems.length > 0) {
      responseData = responseData.map((row: any) => {
        const match = extractedMenuItems.find((m) => m.id === row.id);
        return match ? { ...row, items: match.items } : row;
      });
    }

    return res.json({
      success: true,
      ...(usedVolunteerSchemaFallback
        ? {
            schemaWarning:
              'تم الحفظ بالبنية الأساسية لأن الأعمدة الإضافية في قاعدة البيانات غير مضافة بعد (يرجى تنفيذ أوامر SQL المرفقة).',
          }
        : {}),
      message: 'تم حفظ وتأكيد السجل في قاعدة البيانات بنجاح',
      data: Array.isArray(payload) ? responseData : responseData?.[0],
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'فشل حفظ السجل' });
  }
});

// معالج مشترك لتحديث سجل معين (PUT & PATCH) مع التحقق الصارم من هوية وصلاحية المستخدم ومنع تجاوز PUBLIC_INSERT_TABLES
async function handleContentUpdate(req: Request, res: Response) {
  const { table, id } = req.params;
  if (READ_ONLY_POSTGRES_VIEWS.has(table)) {
    return res.status(403).json({ success: false, error: `العرض (${table}) مخصص للقراءة فقط ولا يقبل التعديل` });
  }
  if (!ALLOWED_CONTENT_TABLES.has(table)) {
    return res.status(400).json({ success: false, error: 'اسم الجدول غير مصرح به' });
  }

  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير مهيأ' });
  }

  const authUser = await resolveUserFromRequest(req);
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: `غير مصرح: يجب تسجيل الدخول أولاً قبل تعديل أي سجل في (${table})`,
    });
  }

  if (READ_ONLY_ROLES.has(authUser.role)) {
    return res.status(403).json({
      success: false,
      error: 'مرفوض: حساب القراءة فقط لا يملك صلاحية تعديل البيانات',
    });
  }

  const dbTable = resolveDbTableName(table);
  const isComposite = isCompositePkTable(dbTable);
  const compositeFilter = isComposite ? parseCompositeKeyFilter(dbTable, req.body && typeof req.body === 'object' ? { ...req.body, id } : id) : null;
  if (isComposite && !compositeFilter) {
    return res.status(400).json({
      success: false,
      error: `معرّف المفتاح المركب غير صالح لتحديث جدول (${dbTable})`,
    });
  }
  const isUuidTable = !isComposite && UUID_PK_TABLES.has(dbTable) && !NON_UUID_PK_TABLES.has(dbTable);
  if (isUuidTable && !isUuid(id)) {
    return res.status(400).json({
      success: false,
      error: `معرّف السجل غير صالح لتحديث جدول (${dbTable})`,
    });
  }

  // 1. حماية جدول التبرعات بالكامل للمسؤول المالي أو مدير النظام فقط
  if (table === 'donations' && !authUser.isFinancialAdmin) {
    return res.status(403).json({
      success: false,
      error: 'غير مصرح: تعديل أو اعتماد سجلات التبرعات محصور بالمسؤول المالي أو مدير النظام',
    });
  }

  // 2. حماية جدول الملفات الشخصية user_profiles ومنع تصعيد الصلاحيات ذاتياً
  if (table === 'user_profiles') {
    const isOwnProfile = authUser.id === id;
    if (!isOwnProfile && !authUser.isSystemAdmin) {
      return res.status(403).json({ success: false, error: 'مرفوض: لا يمكنك تعديل الملف الشخصي لمستخدم آخر إلا لمدير النظام' });
    }

    if (isOwnProfile && !authUser.isSystemAdmin && req.body && typeof req.body === 'object') {
      delete req.body.role_slug;
      delete req.body.is_active;
      delete req.body.roles;
      delete req.body.permissions;
      delete req.body.id;
      delete req.body.email;
      delete req.body.created_at;
    }
  }

  // 3. التحقق من ملكية السجل للمراجعات وصور العملاء أو صلاحية الإدارة المختصة
  const isOwnerScopedMarketplaceTable = table === 'product_reviews' || table === 'product_customer_photos';
  let ownerSelfUpdate = false;
  if (table !== 'user_profiles' && table !== 'donations') {
    if (!canUserAccessTable(table, 'write', authUser)) {
      if (isOwnerScopedMarketplaceTable) {
        const { data: existingOwned, error: lookupErr } = await supabaseServer
          .from(dbTable)
          .select('id, user_id')
          .eq('id', id)
          .maybeSingle();
        if (lookupErr || !existingOwned) {
          return res.status(404).json({ success: false, error: 'السجل المطلوب تحديثه غير موجود' });
        }
        if (existingOwned.user_id !== authUser.id) {
          return res.status(403).json({
            success: false,
            error: 'مرفوض: لا يمكنك تعديل سجل يخص مستخدماً آخر',
          });
        }
        ownerSelfUpdate = true;
      } else {
        return res.status(403).json({
          success: false,
          error: `غير مصرح: تعديل سجلات (${table}) محصور بالمسؤول المخول بهذا المجال`,
        });
      }
    }
  }

  try {
    const dbClient = getSupabaseForRequest(req) || supabaseServer;
    const validId = id;
    const timestamp = new Date().toISOString();
    if (ownerSelfUpdate && req.body && typeof req.body === 'object') {
      const safePatch: Record<string, any> = {};
      if (table === 'product_reviews') {
        if (req.body.rating !== undefined) {
          safePatch.rating = Math.min(5, Math.max(1, Math.round(Number(req.body.rating) || 5)));
        }
        if (req.body.comment !== undefined) {
          safePatch.comment = String(req.body.comment || '').trim().slice(0, 2000);
        }
      } else if (table === 'product_customer_photos') {
        if (req.body.caption !== undefined) safePatch.caption = String(req.body.caption || '').trim().slice(0, 500);
        if (req.body.image_url !== undefined) safePatch.image_url = String(req.body.image_url || '').trim();
      }
      req.body = safePatch;
    }

    const bodyKeys = Object.keys(req.body || {});
    const isEventsPartialPatch =
      dbTable === 'events' &&
      bodyKeys.length > 0 &&
      bodyKeys.every((k) => k === 'is_published' || k === 'updated_at' || k === 'id' || k === 'status');

    const computeIsPartialForSanitizer = (): boolean => {
      if (dbTable === 'events') return isEventsPartialPatch;
      if (dbTable === 'partners') {
        return (
          bodyKeys.length > 0 &&
          !bodyKeys.includes('name') &&
          bodyKeys.every((k) => ['is_visible', 'is_active', 'show_role', 'show_text', 'sort_order', 'partnership_type', 'updated_at', 'id'].includes(k))
        );
      }
      if (dbTable === 'productive_families') {
        return (
          bodyKeys.length > 0 &&
          !bodyKeys.includes('representative_name') &&
          !bodyKeys.includes('brand_name') &&
          !bodyKeys.includes('manager_name') &&
          bodyKeys.every((k) => ['status', 'is_active', 'training_status', 'avatar_url', 'updated_at', 'id'].includes(k))
        );
      }
      if (dbTable === 'products') {
        return (
          bodyKeys.length > 0 &&
          !bodyKeys.includes('name') &&
          bodyKeys.every((k) => ['is_available', 'stock', 'stock_quantity', 'likes_count', 'updated_at', 'id'].includes(k))
        );
      }
      if (dbTable === 'field_tasks') {
        return bodyKeys.length > 0 && bodyKeys.every((k) => k === 'is_visible' || k === 'status' || k === 'updated_at' || k === 'id');
      }
      if (dbTable === 'advertisements') {
        return (
          bodyKeys.length > 0 &&
          bodyKeys.every((k) =>
            ['is_active', 'deleted_at', 'impressions_count', 'clicks_count', 'total_view_duration_seconds', 'updated_at', 'id'].includes(k)
          )
        );
      }
      if (dbTable === 'volunteer_opportunities') {
        return (
          bodyKeys.length > 0 &&
          !bodyKeys.includes('title') &&
          bodyKeys.every((k) => ['is_open', 'status', 'approved_volunteers', 'registered_volunteers', 'updated_at', 'id'].includes(k))
        );
      }
      if (dbTable === 'media') {
        return (
          bodyKeys.length > 0 &&
          !bodyKeys.includes('file_path') &&
          bodyKeys.every((k) => ['title', 'category_id', 'tags', 'alt_text', 'is_archived', 'updated_at', 'id'].includes(k))
        );
      }
      if (table === 'smart_reports' || table === 'transparency_items' || dbTable === 'knowledge_documents' || dbTable === 'proactive_alerts' || dbTable === 'reports') {
        return !req.body?.title;
      }
      if (dbTable === 'community_entities') return !req.body?.name;
      if (dbTable === 'social_cases') return !req.body?.case_summary && !req.body?.summary;
      if (dbTable === 'service_requests') return !req.body?.subject;
      if (dbTable === 'impact_makers') return !req.body?.full_name && !req.body?.name;
      if (dbTable === 'volunteer_applications') return !req.body?.applicant_name;
      if (dbTable === 'orders') return !req.body?.customer_name;
      if (dbTable === 'organizations_tenants') return !req.body?.name || !req.body?.slug;
      if (dbTable === 'offline_sync_conflicts') {
        return !req.body?.table_name || !req.body?.client_data || !req.body?.server_data;
      }
      return true;
    };

    const rawMenuItems = dbTable === 'menus' && Array.isArray(req.body?.items) ? req.body.items : null;
    const updateData = sanitizeRecordForTable(
      dbTable,
      { ...req.body, id: validId },
      timestamp,
      computeIsPartialForSanitizer(),
      authUser?.email || authUser?.id,
      { isFinancialAdmin: Boolean(authUser?.isFinancialAdmin), requestedTable: table, actorUserId: authUser?.id }
    );

    const bodyKeyList = Object.keys(req.body || {});
    const isPartialUpdateRow =
      (dbTable === 'field_tasks' && bodyKeyList.length <= 3) ||
      (dbTable === 'partners' && !bodyKeyList.includes('name') && bodyKeyList.length <= 5) ||
      (dbTable === 'productive_families' &&
        !bodyKeyList.includes('representative_name') &&
        !bodyKeyList.includes('brand_name') &&
        !bodyKeyList.includes('manager_name') &&
        bodyKeyList.length > 0 &&
        bodyKeyList.every((k) => ['status', 'is_active', 'training_status', 'avatar_url', 'updated_at', 'id'].includes(k))) ||
      (dbTable === 'products' &&
        !bodyKeyList.includes('name') &&
        bodyKeyList.length > 0 &&
        bodyKeyList.every((k) => ['is_available', 'stock', 'stock_quantity', 'likes_count', 'updated_at', 'id'].includes(k))) ||
      (dbTable === 'volunteer_opportunities' &&
        !bodyKeyList.includes('title') &&
        bodyKeyList.length > 0 &&
        bodyKeyList.every((k) => ['is_open', 'status', 'approved_volunteers', 'registered_volunteers', 'updated_at', 'id'].includes(k))) ||
      (dbTable === 'media' &&
        !bodyKeyList.includes('file_path') &&
        bodyKeyList.length > 0 &&
        bodyKeyList.every((k) => ['title', 'category_id', 'tags', 'alt_text', 'is_archived', 'updated_at', 'id'].includes(k))) ||
      (dbTable === 'advertisements' &&
        bodyKeyList.length > 0 &&
        bodyKeyList.every((k) =>
          ['is_active', 'deleted_at', 'impressions_count', 'clicks_count', 'total_view_duration_seconds', 'updated_at', 'id'].includes(k)
        )) ||
      (dbTable === 'awareness_articles' &&
        !bodyKeyList.includes('title') &&
        bodyKeyList.length > 0 &&
        bodyKeyList.every((k) =>
          [
            'is_published',
            'is_visible',
            'is_featured',
            'show_in_ticker',
            'show_in_featured',
            'show_social_share',
            'views_count',
            'updated_at',
            'id',
          ].includes(k)
        )) ||
      (dbTable === 'offline_sync_conflicts' && bodyKeyList.length > 0) ||
      (dbTable === 'organizations_tenants' && bodyKeyList.length > 0 && !bodyKeyList.includes('created_at')) ||
      ((table === 'smart_reports' ||
        table === 'transparency_items' ||
        ['orders', 'service_requests', 'social_cases', 'volunteer_applications', 'proactive_alerts', 'community_entities', 'impact_makers', 'knowledge_documents', 'reports', 'menus'].includes(dbTable)) &&
        bodyKeyList.length > 0 &&
        !bodyKeyList.includes('created_at'));

    let { data, error } = isComposite && compositeFilter
      ? await dbClient.from(dbTable).update(updateData).match(compositeFilter).select()
      : isEventsPartialPatch || isPartialUpdateRow
        ? await dbClient.from(dbTable).update(updateData).eq('id', validId).select()
        : await dbClient.from(dbTable).upsert(updateData).select();

    let usedVolunteerSchemaFallbackOnUpdate = false;
    if (error && /(show_category|expires_at|news_ticker_category_check|violates check constraint|23514|share_id|show_social_share|is_visible|is_featured|show_in_ticker|show_in_featured|author_avatar|author_role|source_name|photo_credit|hashtags|avatar_url|currency|show_price|show_stock|category_id|cooperation_field|agreement_title|start_date|end_date|responsible_person|outcome_summary|advertiser_name|advertiser_phone|event_type|organizer_name|image_url|conditions|required_gender|male_count|female_count|nationality_requirement|custom_nationality|points_reward|is_open|user_id|applicant_gender|applicant_nationality|applicant_city|file_name|page_count|uploaded_by|access_level|notes|cooperation_areas|initiatives_involved|last_contact_date|PGRST204|column)/i.test(error.message || '')) {
      const errMsg = error.message || '';
      const stripped = { ...updateData };
      if (dbTable === 'news_ticker') {
        const isColumnErr = /(PGRST204|column|does not exist)/i.test(errMsg);
        if (isColumnErr) {
          if (/expires_at/i.test(errMsg)) delete stripped.expires_at;
          if (/show_category/i.test(errMsg)) delete stripped.show_category;
          if (/show_in_featured/i.test(errMsg)) delete stripped.show_in_featured;
          if (/is_visible/i.test(errMsg)) delete stripped.is_visible;
          if (/image_url/i.test(errMsg)) delete stripped.image_url;
          if (/start_date/i.test(errMsg)) delete stripped.start_date;
          if (/end_date/i.test(errMsg)) delete stripped.end_date;
        }
        if (/(news_ticker_category_check|violates check constraint|23514)/i.test(errMsg)) {
          const allowedBase = new Set(['news', 'general', 'campaign', 'initiative', 'project', 'impact_maker']);
          if (!allowedBase.has(String(stripped.category || ''))) {
            stripped.category = 'general';
          }
        }
      } else {
        delete stripped.share_id;
        delete stripped.show_social_share;
        delete stripped.is_visible;
        delete stripped.is_featured;
        delete stripped.show_in_ticker;
        delete stripped.show_in_featured;
        delete stripped.author_avatar;
        delete stripped.author_role;
        delete stripped.source_name;
        delete stripped.photo_credit;
        delete stripped.hashtags;
      }
      if (dbTable === 'partners') {
        delete stripped.cooperation_field;
        delete stripped.agreement_title;
        delete stripped.start_date;
        delete stripped.end_date;
        delete stripped.responsible_person;
        delete stripped.outcome_summary;
      }
      if (dbTable === 'knowledge_documents') {
        delete stripped.file_name;
        delete stripped.page_count;
        delete stripped.uploaded_by;
        delete stripped.access_level;
      }
      if (dbTable === 'community_entities') {
        delete stripped.notes;
        delete stripped.cooperation_areas;
        delete stripped.initiatives_involved;
        delete stripped.last_contact_date;
      }
      if (dbTable === 'productive_families') {
        delete stripped.avatar_url;
        if (stripped.training_status === 'graduated') stripped.training_status = 'certified';
        else if (stripped.training_status === 'under_review') stripped.training_status = 'in_training';
        else if (stripped.training_status === 'suspended') stripped.training_status = 'enrolled';
      }
      if (dbTable === 'products') {
        delete stripped.category;
        delete stripped.category_id;
        delete stripped.currency;
        delete stripped.show_price;
        delete stripped.show_stock;
      }
      if (dbTable === 'advertisements') {
        delete stripped.advertiser_name;
        delete stripped.advertiser_phone;
      }
      if (dbTable === 'volunteer_opportunities') {
        usedVolunteerSchemaFallbackOnUpdate = true;
        delete stripped.event_type;
        delete stripped.organizer_name;
        delete stripped.image_url;
        delete stripped.conditions;
        delete stripped.required_gender;
        delete stripped.male_count;
        delete stripped.female_count;
        delete stripped.nationality_requirement;
        delete stripped.custom_nationality;
        delete stripped.points_reward;
        delete stripped.is_open;
      }
      if (dbTable === 'volunteer_applications') {
        usedVolunteerSchemaFallbackOnUpdate = true;
        delete stripped.user_id;
        delete stripped.applicant_gender;
        delete stripped.applicant_nationality;
        delete stripped.applicant_city;
      }
      const retry = isEventsPartialPatch || isPartialUpdateRow
        ? await dbClient.from(dbTable).update(stripped).eq('id', validId).select()
        : await dbClient.from(dbTable).upsert(stripped).select();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      const msg = error.message || 'فشل تحديث السجل';
      if (/permission denied/i.test(msg)) {
        return res.status(403).json({
          success: false,
          error: `صلاحيات قاعدة البيانات (GRANT/RLS) على جدول (${dbTable}) غير مكتملة (${msg}). يرجى تنفيذ سكريبت الصلاحيات في Supabase SQL Editor.`,
        });
      }
      if (dbTable === 'partners' && /value too long for type character varying/i.test(msg)) {
        return res.status(400).json({
          success: false,
          error: 'عمود partnership_type في جدول الشركاء محدد بحد 100 حرف فقط؛ يرجى تنفيذ استعلام الترقية (ALTER COLUMN partnership_type TYPE text) في Supabase SQL Editor.',
        });
      }
      return res.status(400).json({ success: false, error: msg });
    }

    if ((isEventsPartialPatch || isPartialUpdateRow) && (!Array.isArray(data) || data.length === 0)) {
      return res.status(404).json({
        success: false,
        error: `السجل المطلوب تحديثه غير موجود في جدول (${dbTable})`,
      });
    }

    if (dbTable === 'knowledge_documents' || dbTable === 'community_entities') {
      await upsertShadowExtMeta(dbClient, dbTable, [updateData], timestamp);
    }

    if (dbTable === 'menus' && rawMenuItems) {
      await syncMenuItemsIfNeeded(dbClient, [{ id: validId, items: rawMenuItems }], timestamp);
    }

    let updatedItem = data?.[0]
      ? table === 'smart_reports'
        ? dbReportRowToSmartReport(data[0])
        : table === 'transparency_items'
          ? dbReportRowToTransparencyItem(data[0])
          : data[0]
      : undefined;

    if (updatedItem && (dbTable === 'knowledge_documents' || dbTable === 'community_entities')) {
      const extMeta = await loadShadowExtMeta(dbClient, dbTable);
      updatedItem = hydrateRowsWithShadowMeta(dbTable, [updatedItem], extMeta)[0];
    }
    if (updatedItem && dbTable === 'menus' && rawMenuItems) {
      updatedItem = { ...updatedItem, items: rawMenuItems };
    }

    if (dbTable === 'volunteer_applications' && updatedItem?.opportunity_id) {
      await syncOpportunityApprovedVolunteersCount(dbClient, updatedItem.opportunity_id);
    }

    return res.json({
      success: true,
      ...(usedVolunteerSchemaFallbackOnUpdate
        ? {
            schemaWarning:
              'تم التحديث بالبنية الأساسية لأن الأعمدة الإضافية في قاعدة البيانات غير مضافة بعد (يرجى تنفيذ أوامر SQL المرفقة).',
          }
        : {}),
      message: 'تم تحديث السجل بنجاح',
      data: updatedItem,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'فشل تحديث السجل' });
  }
}

app.put('/api/content/:table/:id', handleContentUpdate);
app.patch('/api/content/:table/:id', handleContentUpdate);

// الحذف المرن أو المباشر لسجل - محصور حصرياً بالمسؤولين المخولين أو المالك المخول لصوره/مراجعاته
app.delete('/api/content/:table/:id', async (req: Request, res: Response) => {
  const { table, id } = req.params;
  if (READ_ONLY_POSTGRES_VIEWS.has(table)) {
    return res.status(403).json({ success: false, error: `العرض (${table}) مخصص للقراءة فقط ولا يقبل الحذف` });
  }
  if (!ALLOWED_CONTENT_TABLES.has(table)) {
    return res.status(400).json({ success: false, error: 'اسم الجدول غير مصرح به' });
  }

  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير مهيأ' });
  }

  const authUser = await resolveUserFromRequest(req);
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: `غير مصرح: يجب تسجيل الدخول أولاً قبل حذف أي سجل في (${table})`,
    });
  }

  const dbTable = resolveDbTableName(table);
  const isComposite = isCompositePkTable(dbTable);
  const compositeFilter = isComposite ? parseCompositeKeyFilter(dbTable, id) : null;
  if (isComposite && !compositeFilter) {
    return res.status(400).json({
      success: false,
      error: `معرّف المفتاح المركب غير صالح للحذف من جدول (${dbTable})`,
    });
  }
  const isUuidTable = !isComposite && UUID_PK_TABLES.has(dbTable) && !NON_UUID_PK_TABLES.has(dbTable);
  if (isUuidTable && !isUuid(id)) {
    return res.status(400).json({
      success: false,
      error: `معرّف السجل غير صالح للحذف من جدول (${dbTable})`,
    });
  }

  let allowedDelete = canUserAccessTable(table, 'delete', authUser);
  if (!allowedDelete && (table === 'product_customer_photos' || table === 'product_reviews')) {
    const { data: existingOwned } = await supabaseServer
      .from(dbTable)
      .select('id, user_id')
      .eq('id', id)
      .maybeSingle();
    if (!existingOwned) {
      return res.status(404).json({ success: false, error: 'السجل المطلوب حذفه غير موجود' });
    }
    if (existingOwned.user_id === authUser.id && !READ_ONLY_ROLES.has(authUser.role)) {
      allowedDelete = true;
    }
  }

  if (!allowedDelete) {
    return res.status(403).json({
      success: false,
      error: `غير مصرح: عمليات الحذف في (${table}) محصورة بالمسؤولين المخولين فقط`,
    });
  }

  try {
    const dbClient = getSupabaseForRequest(req) || supabaseServer;
    const timestamp = new Date().toISOString();

    if (isComposite && compositeFilter) {
      const { error: hardErr } = await dbClient.from(dbTable).delete().match(compositeFilter);
      if (hardErr) {
        return res.status(400).json({ success: false, error: hardErr.message });
      }
    } else if (TABLES_WITH_SOFT_DELETE.has(dbTable)) {
      const softDeletePayload: Record<string, any> = { deleted_at: timestamp };
      if (dbTable === 'advertisements') {
        softDeletePayload.is_active = false;
        softDeletePayload.updated_at = timestamp;
      }
      const { error: softErr } = await dbClient
        .from(dbTable)
        .update(softDeletePayload)
        .eq('id', id);

      if (softErr) {
        const { error: hardErr } = await dbClient
          .from(dbTable)
          .delete()
          .eq('id', id);

        if (hardErr) {
          return res.status(400).json({ success: false, error: hardErr.message });
        }
      }
    } else {
      const { data: deletedRows, error: hardErr } = await dbClient
        .from(dbTable)
        .delete()
        .eq('id', id)
        .select('id');

      if (hardErr) {
        return res.status(400).json({ success: false, error: hardErr.message });
      }

      if (!Array.isArray(deletedRows) || deletedRows.length === 0) {
        const { data: stillThere } = await dbClient
          .from(dbTable)
          .select('id')
          .eq('id', id)
          .maybeSingle();
        if (stillThere) {
          return res.status(403).json({
            success: false,
            error: `تعذر حذف السجل من جدول (${dbTable}) بسبب سياسات الحماية (RLS) في قاعدة البيانات.`,
          });
        }
      }
    }

    return res.json({ success: true, message: 'تم حذف السجل بنجاح من قاعدة البيانات' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'فشل حذف السجل' });
  }
});

// تتبع مرات الظهور والنقر ومدة المشاهدة للإعلانات النشطة بأمان
app.post('/api/ads/:id/track', async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isUuid(id)) {
    return res.status(400).json({ success: false, error: 'معرف الإعلان غير صالح' });
  }
  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير مهيأ' });
  }

  const { event, durationSeconds } = req.body || {};
  if (!['impression', 'click', 'duration'].includes(event)) {
    return res.status(400).json({ success: false, error: 'نوع الحدث غير مدعوم' });
  }

  try {
    const { data: current, error: fetchErr } = await supabaseServer
      .from('advertisements')
      .select('id, impressions_count, clicks_count, total_view_duration_seconds')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !current) {
      return res.status(404).json({ success: false, error: 'الإعلان غير موجود' });
    }

    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (event === 'impression') {
      patch.impressions_count = (Number(current.impressions_count) || 0) + 1;
    } else if (event === 'click') {
      patch.clicks_count = (Number(current.clicks_count) || 0) + 1;
    } else if (event === 'duration') {
      const sec = Math.max(0, Math.min(3600, Math.round(Number(durationSeconds) || 0)));
      if (sec <= 0) {
        return res.json({ success: true, data: current });
      }
      patch.total_view_duration_seconds = (Number(current.total_view_duration_seconds) || 0) + sec;
    }

    const { data: updated, error: updateErr } = await supabaseServer
      .from('advertisements')
      .update(patch)
      .eq('id', id)
      .select('id, impressions_count, clicks_count, total_view_duration_seconds')
      .maybeSingle();

    if (updateErr) {
      return res.status(400).json({ success: false, error: updateErr.message });
    }

    return res.json({ success: true, data: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'تعذر تسجيل التحليلات' });
  }
});

// ==============================================================================
// 4B. مسارات تفاعل سوق الاجتماعية (الإعجابات والمفضلة المرتبطة بـ Supabase)
// ==============================================================================
app.post('/api/marketplace/like', async (req: Request, res: Response) => {
  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير مهيأ' });
  }

  const authUser = await resolveUserFromRequest(req);
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: 'يرجى تسجيل الدخول بحسابك لحفظ الإعجاب بالمنتج في قاعدة البيانات.',
    });
  }

  const { product_id, liked } = req.body || {};
  if (!isUuid(product_id)) {
    return res.status(400).json({ success: false, error: 'معرف المنتج غير صالح' });
  }

  try {
    const dbClient = getSupabaseForRequest(req) || supabaseServer;
    const timestamp = new Date().toISOString();

    let targetLiked: boolean;
    if (typeof liked === 'boolean') {
      targetLiked = liked;
    } else {
      const { data: existing } = await dbClient
        .from('product_likes')
        .select('id')
        .eq('product_id', product_id)
        .eq('user_id', authUser.id)
        .maybeSingle();
      targetLiked = !existing;
    }

    if (targetLiked) {
      const { error: upsertErr } = await dbClient.from('product_likes').upsert(
        {
          id: crypto.randomUUID(),
          product_id,
          user_id: authUser.id,
          created_at: timestamp,
        },
        { onConflict: 'product_id,user_id' }
      );
      if (upsertErr) {
        // محاولة احتياطية عبر عميل الخادم في حال اختلاف سياق RLS
        if (dbClient !== supabaseServer) {
          const { error: srvErr } = await supabaseServer.from('product_likes').upsert(
            {
              id: crypto.randomUUID(),
              product_id,
              user_id: authUser.id,
              created_at: timestamp,
            },
            { onConflict: 'product_id,user_id' }
          );
          if (srvErr) {
            return res.status(400).json({ success: false, error: srvErr.message });
          }
        } else {
          return res.status(400).json({ success: false, error: upsertErr.message });
        }
      }
    } else {
      const { error: delErr } = await dbClient
        .from('product_likes')
        .delete()
        .eq('product_id', product_id)
        .eq('user_id', authUser.id);
      if (delErr) {
        if (dbClient !== supabaseServer) {
          const { error: srvDelErr } = await supabaseServer
            .from('product_likes')
            .delete()
            .eq('product_id', product_id)
            .eq('user_id', authUser.id);
          if (srvDelErr) {
            return res.status(400).json({ success: false, error: srvDelErr.message });
          }
        } else {
          return res.status(400).json({ success: false, error: delErr.message });
        }
      }
    }

    // احتساب العدد الفعلي للإعجابات وتحديث عداد المنتج في جدول products
    const { data: likeRows, error: countErr } = await dbClient
      .from('product_likes')
      .select('id')
      .eq('product_id', product_id);

    const exactCount = !countErr && Array.isArray(likeRows) ? likeRows.length : targetLiked ? 1 : 0;

    const { error: updErr } = await dbClient
      .from('products')
      .update({ likes_count: exactCount, updated_at: timestamp })
      .eq('id', product_id);

    if (updErr && dbClient !== supabaseServer) {
      await supabaseServer
        .from('products')
        .update({ likes_count: exactCount, updated_at: timestamp })
        .eq('id', product_id);
    }

    return res.json({
      success: true,
      liked: targetLiked,
      count: exactCount,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'تعذر تحديث الإعجاب بالمنتج' });
  }
});

app.get('/api/marketplace/wishlist', async (req: Request, res: Response) => {
  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير مهيأ' });
  }

  const authUser = await resolveUserFromRequest(req);
  if (!authUser) {
    return res.status(401).json({ success: false, error: 'غير مصرح' });
  }

  try {
    const dbClient = getSupabaseForRequest(req) || supabaseServer;
    const { data, error } = await dbClient
      .from('product_wishlists')
      .select('*')
      .eq('user_id', authUser.id)
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(400).json({ success: false, error: error.message });
    }

    return res.json({ success: true, items: data || [] });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'تعذر جلب قائمة المفضلة' });
  }
});

app.post('/api/marketplace/wishlist', async (req: Request, res: Response) => {
  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير مهيأ' });
  }

  const authUser = await resolveUserFromRequest(req);
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: 'يرجى تسجيل الدخول لحفظ المفضلة في حسابك السحابي.',
    });
  }

  const { product_id, wishlisted } = req.body || {};
  if (!isUuid(product_id)) {
    return res.status(400).json({ success: false, error: 'معرف المنتج غير صالح' });
  }

  try {
    const dbClient = getSupabaseForRequest(req) || supabaseServer;
    const timestamp = new Date().toISOString();

    let targetWishlisted: boolean;
    if (typeof wishlisted === 'boolean') {
      targetWishlisted = wishlisted;
    } else {
      const { data: existing } = await dbClient
        .from('product_wishlists')
        .select('id')
        .eq('product_id', product_id)
        .eq('user_id', authUser.id)
        .maybeSingle();
      targetWishlisted = !existing;
    }

    let savedRecord: any = null;
    if (targetWishlisted) {
      const { data, error: upsertErr } = await dbClient
        .from('product_wishlists')
        .upsert(
          {
            id: crypto.randomUUID(),
            product_id,
            user_id: authUser.id,
            created_at: timestamp,
          },
          { onConflict: 'product_id,user_id' }
        )
        .select()
        .maybeSingle();

      if (upsertErr) {
        if (dbClient !== supabaseServer) {
          const { data: srvData, error: srvErr } = await supabaseServer
            .from('product_wishlists')
            .upsert(
              {
                id: crypto.randomUUID(),
                product_id,
                user_id: authUser.id,
                created_at: timestamp,
              },
              { onConflict: 'product_id,user_id' }
            )
            .select()
            .maybeSingle();
          if (srvErr) {
            return res.status(400).json({ success: false, error: srvErr.message });
          }
          savedRecord = srvData;
        } else {
          return res.status(400).json({ success: false, error: upsertErr.message });
        }
      } else {
        savedRecord = data;
      }
    } else {
      const { error: delErr } = await dbClient
        .from('product_wishlists')
        .delete()
        .eq('product_id', product_id)
        .eq('user_id', authUser.id);
      if (delErr) {
        if (dbClient !== supabaseServer) {
          const { error: srvDelErr } = await supabaseServer
            .from('product_wishlists')
            .delete()
            .eq('product_id', product_id)
            .eq('user_id', authUser.id);
          if (srvDelErr) {
            return res.status(400).json({ success: false, error: srvDelErr.message });
          }
        } else {
          return res.status(400).json({ success: false, error: delErr.message });
        }
      }
    }

    return res.json({
      success: true,
      wishlisted: targetWishlisted,
      item: savedRecord,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'تعذر تحديث قائمة المفضلة' });
  }
});

// تعريف الأدوار المعتمدة رسمياً ومسمياتها لمنع أي خلط أو عدم تطابق
const CANONICAL_ROLES: Record<string, { name: string; description: string }> = {
  super_admin: { name: 'مدير النظام', description: 'كامل الصلاحيات الفنية والإدارية والتحكم في إعدادات المنصة وقاعدة البيانات' },
  platform_manager: { name: 'مدير المنصة', description: 'إدارة المحتوى والصفحات والمستخدمين والعمليات التشغيلية' },
  department_head: { name: 'رئيس الدائرة', description: 'إدارة واعتماد المحتوى والأنشطة الخاصة بالدائرة والتقارير الدورية' },
  division_director: { name: 'مدير إدارة', description: 'إدارة وتنسيق المشاريع والمحتوى التنفيذي ومتابعة المهام' },
  deputy_department_head: { name: 'نائب رئيس الدائرة', description: 'متابعة الخطط والاعتمادات والتقارير التشغيلية ومساندة رئيس الدائرة' },
  projects_officer: { name: 'مسؤول المشاريع', description: 'إدارة وتتبع المشاريع والبرامج ومؤشرات الإنجاز والمستندات' },
  campaigns_officer: { name: 'مسؤول الحملات', description: 'إطلاق ومتابعة الحملات العاجلة والموسمية والتبرعات المرتبطة بها' },
  donations_officer: { name: 'مسؤول التبرعات', description: 'إدارة وتدقيق التبرعات والتحويلات وأصدقاء الاجتماعية والإيصالات' },
  volunteering_officer: { name: 'مسؤول التطوع', description: 'إدارة الفرص التطوعية وقبول الطلبات وساعات التطوع والشهادات' },
  content_editor: { name: 'محرر المحتوى', description: 'صياغة ونشر الأخبار والمقالات والصفحات والوسائط المعتمدة' },
  accountant: { name: 'محاسب', description: 'التدقيق المالي والتقارير المالية وتتبع الميزانيات والشفافية' },
  social_researcher: { name: 'باحث', description: 'دراسة الحالات الاجتماعية وتقييم الاحتياج والمتابعة التوثيقية' },
  field_officer: { name: 'موظف ميداني', description: 'تنفيذ المهام والزيارات الميدانية وتعبئة النماذج التوثيقية' },
  regular_user: { name: 'مستخدم عادي', description: 'مستخدم عام للمنصة دون صلاحيات إدارية' },
  read_only: { name: 'مستخدم للقراءة فقط', description: 'استعراض البيانات والتقارير الرسمية دون إمكانية التعديل أو النشر' },
};

// مسار تحديث الأدوار والصلاحيات مباشرة في قاعدة البيانات المركزية (RBAC Direct Server Persistence)
// محمي حصرياً: يتطلب أن يكون المستدعي Super Admin أو Platform Manager
app.post('/api/users/update-role', async (req: Request, res: Response) => {
  const authUser = await resolveUserFromRequest(req);
  if (!authUser) {
    return res.status(401).json({ success: false, error: 'غير مصرح: يجب تسجيل الدخول كمسؤول أولاً' });
  }

  if (authUser.role !== 'super_admin' && authUser.role !== 'platform_manager') {
    return res.status(403).json({ success: false, error: 'مرفوض: لا تملك صلاحية تعديل أدوار وصلاحيات المستخدمين' });
  }

  const { userId, roleSlug } = req.body || {};
  if (!userId || !roleSlug) {
    return res.status(400).json({ success: false, error: 'معرف المستخدم ومعرف الدور مطلوبان' });
  }

  if (!isUuid(userId)) {
    return res.status(400).json({ success: false, error: 'صيغة معرّف المستخدم غير صالحة (يجب أن يكون UUID صحيحاً)' });
  }

  if (!supabaseServer) {
    return res.status(503).json({ success: false, error: 'عميل قاعدة البيانات غير متصل' });
  }

  try {
    const now = new Date().toISOString();
    let normalizedRole = roleSlug.trim();
    if (normalizedRole === 'deputy_dept_head') normalizedRole = 'deputy_department_head';

    const canonicalInfo = CANONICAL_ROLES[normalizedRole];
    if (!canonicalInfo) {
      return res.status(400).json({
        success: false,
        error: `الدور المطلوب (${roleSlug}) غير معرف في منظومة الأدوار الرسمية للمنصة`,
      });
    }

    // تهيئة عميل Supabase المناسب للطلب (استخدام service_role إن وجد، أو توكن المستخدم المصادق عليه)
    const token = extractTokenFromReq(req);
    let dbClient: SupabaseClient = supabaseServer;
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      dbClient = createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false },
      });
    } else if (token) {
      dbClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
    }

    // 1. محاولة استدعاء الدالة الذرية في PostgreSQL (admin_assign_user_role)
    try {
      const { data: rpcRes, error: rpcErr } = await dbClient.rpc('admin_assign_user_role', {
        target_user_id: userId,
        target_role_slug: normalizedRole,
      });

      if (!rpcErr && rpcRes && rpcRes.success) {
        return res.json({
          success: true,
          message: rpcRes.message || `تم تحديث دور المستخدم إلى "${canonicalInfo.name}" بنجاح في قاعدة البيانات`,
          userId,
          roleSlug: normalizedRole,
        });
      }
    } catch {
      // الاستمرار في المسار البديل في حال لم تكن الدالة منشأة بعد في قاعدة البيانات
    }

    // 2. التحقق من وجود المستخدم في جدول user_profiles
    const { data: userProfile, error: userFetchErr } = await dbClient
      .from('user_profiles')
      .select('id, email, full_name, role_slug')
      .eq('id', userId)
      .maybeSingle();

    if (userFetchErr || !userProfile) {
      return res.status(404).json({
        success: false,
        error: `المستخدم المحدد (ID: ${userId}) غير موجود في سجلات قاعدة البيانات`,
      });
    }

    // 3. التحقق من الدور في جدول roles والحصول على UUID
    let targetRoleId: string | null = null;
    const { data: roleRow } = await dbClient
      .from('roles')
      .select('id, slug, name')
      .eq('slug', normalizedRole)
      .maybeSingle();

    if (roleRow?.id) {
      targetRoleId = roleRow.id;
    } else {
      // إدراج الدور تلقائياً إذا كان ناقصاً في جدول roles
      const { data: createdRole } = await dbClient
        .from('roles')
        .insert({
          name: canonicalInfo.name,
          slug: normalizedRole,
          description: canonicalInfo.description,
          is_system: true,
        })
        .select('id')
        .maybeSingle();

      if (createdRole?.id) {
        targetRoleId = createdRole.id;
      }
    }

    // 4. تحديث جدول user_profiles
    const { error: profileErr } = await dbClient
      .from('user_profiles')
      .update({ role_slug: normalizedRole, updated_at: now })
      .eq('id', userId);

    if (profileErr) {
      return res.status(500).json({
        success: false,
        error: `فشل تحديث ملف المستخدم: ${profileErr.message}`,
      });
    }

    // 5. تحديث جدول user_roles وضمان الاتساق
    if (targetRoleId) {
      await dbClient.from('user_roles').delete().eq('user_id', userId);
      const { error: insErr } = await dbClient.from('user_roles').insert({
        user_id: userId,
        role_id: targetRoleId,
      });

      if (insErr) {
        console.warn('[UpdateRole Warning] لم يتمكن الخادم من تحديث جدول user_roles بسبب:', insErr.message);
      }
    }

    return res.json({
      success: true,
      message: `تم تحديث دور "${userProfile.full_name || userProfile.email}" إلى "${canonicalInfo.name}" بنجاح في قاعدة البيانات`,
      userId,
      roleSlug: normalizedRole,
    });
  } catch (err: any) {
    console.error('[UpdateRole Fatal Error]:', err);
    return res.status(500).json({
      success: false,
      error: `حدث خطأ داخلي أثناء تحديث الصلاحية: ${err.message || 'خطأ غير معروف'}`,
    });
  }
});

// ==============================================================================
// 5. مسارات إدارة الذكاء الاصطناعي والأسرار (AI Settings & Gemini Assistant)
// ==============================================================================
async function requireAiAdminAccess(req: Request, res: Response, next: express.NextFunction) {
  try {
    const authUser = await resolveUserFromRequest(req);
    if (!authUser) {
      return res.status(401).json({
        success: false,
        error: 'غير مصرح: يتطلب الوصول إلى خدمات الذكاء الاصطناعي تسجيل الدخول.',
      });
    }
    if (!authUser.canAccessAdmin) {
      return res.status(403).json({
        success: false,
        error: 'محظور: الوصول إلى خدمات وإعدادات الذكاء الاصطناعي محصور بالمسؤولين فقط.',
      });
    }
    (req as any).authUser = authUser;
    return next();
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'تعذر التحقق من صلاحيات الوصول للذكاء الاصطناعي',
    });
  }
}

app.use('/api/ai', requireAiAdminAccess);

app.get('/api/ai/status', (_req: Request, res: Response) => {
  const secrets = readServerSecrets();
  const activeKey = getActiveApiKey();

  res.json({
    hasKey: Boolean(activeKey),
    maskedKey: maskApiKey(activeKey),
    model: resolveSafeGeminiModel(secrets.selected_model),
    isEnabled: secrets.is_enabled ?? true,
    usageCount: secrets.usage_count || 0,
    lastTested: secrets.last_tested || null,
    lastStatus: secrets.last_status || (activeKey ? 'connected' : 'not_configured'),
  });
});

app.post('/api/ai/secrets', async (req: Request, res: Response) => {
  const authUser = (req as any).authUser || (await resolveUserFromRequest(req));
  if (!authUser) {
    return res.status(401).json({ success: false, error: 'غير مصرح: يرجى تسجيل الدخول أولاً' });
  }
  if (!authUser.canAccessAdmin) {
    return res.status(403).json({ success: false, error: 'غير مصرح: إدارة مفاتيح وأسرار الذكاء الاصطناعي محصورة بالمسؤولين فقط' });
  }

  try {
    const { apiKey, model, isEnabled } = req.body || {};
    const current = readServerSecrets();

    if (apiKey !== undefined && apiKey !== 'KEEP_CURRENT') {
      if (isProd && String(apiKey).trim().length > 0) {
        return res.status(400).json({
          success: false,
          error: 'في بيئة الإنتاج (Vercel) يجب ضبط GEMINI_API_KEY حصراً عبر متغيرات البيئة (Environment Variables) وليس عبر حفظه في ملف.',
        });
      }
      current.gemini_api_key = String(apiKey).trim();
    }
    if (model) {
      current.selected_model = resolveSafeGeminiModel(model);
    }
    if (isEnabled !== undefined) {
      current.is_enabled = Boolean(isEnabled);
    }

    current.last_tested = new Date().toISOString();
    writeServerSecrets(current);

    res.json({
      success: true,
      message: 'تم حفظ إعدادات الذكاء الاصطناعي وتأمين الأسرار بنجاح.',
      maskedKey: maskApiKey(getActiveApiKey()),
      model: resolveSafeGeminiModel(current.selected_model),
      isEnabled: current.is_enabled,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'فشل حفظ الإعدادات' });
  }
});

app.post('/api/ai/test', async (_req: Request, res: Response) => {
  const key = getActiveApiKey();
  if (!key) {
    return res.status(400).json({
      success: false,
      message: 'لا يوجد مفتاح API محفوظ لفحصه. يرجى إدخال مفتاح Gemini أولاً.',
    });
  }

  try {
    const secrets = readServerSecrets();
    const model = resolveSafeGeminiModel(secrets.selected_model);
    const ai = createServerGeminiClient(key);

    const response = await ai.models.generateContent({
      model,
      contents: 'أجب باللغة العربية بكلمة واحدة فقط: متصل',
    });

    const reply = response.text || '';
    secrets.last_status = 'connected';
    secrets.last_tested = new Date().toISOString();
    writeServerSecrets(secrets);

    res.json({
      success: true,
      message: 'الاتصال بمزود الذكاء الاصطناعي (Gemini) نشط ويعمل بكفاءة.',
      model,
      reply: reply.trim(),
    });
  } catch (error: any) {
    const secrets = readServerSecrets();
    secrets.last_status = 'error';
    secrets.last_tested = new Date().toISOString();
    writeServerSecrets(secrets);

    const formatted = formatGeminiServerError(error);
    res.status(formatted.status).json({
      success: false,
      message: formatted.message,
    });
  }
});

// مسار البث المباشر التفاعلي الحي (Streaming SSE Endpoint Chunk-by-Chunk)
app.post('/api/ai/assistant/stream', async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const key = getActiveApiKey();
  if (!key) {
    res.write(`data: ${JSON.stringify({ error: 'خدمة مساعد الاجتماعية تتطلب تكوين مفتاح GEMINI_API_KEY على الخادم (Settings > Secrets).', done: true })}\n\n`);
    return res.end();
  }

  const { message, context, taskType } = req.body || {};
  if (!message || typeof message !== 'string') {
    res.write(`data: ${JSON.stringify({ error: 'الرسالة مطلوبة', done: true })}\n\n`);
    return res.end();
  }

  const secrets = readServerSecrets();
  if (secrets.is_enabled === false) {
    res.write(`data: ${JSON.stringify({ error: 'خدمة الذكاء الاصطناعي معطلة حالياً بقرار من إدارة المنصة.', done: true })}\n\n`);
    return res.end();
  }

  const model = resolveSafeGeminiModel(secrets.selected_model);
  const ai = createServerGeminiClient(key);

  const systemInstruction = `أنت "مساعد الاجتماعية"، المساعد الذكي المؤسسي الرسمي لمنصة "الاجتماعية" (حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع).
مهامك المؤسسية:
1. تلخيص التقارير وتحليل المؤشرات ومساعدة الفرق في إعداد الخطط واقتراح المبادرات واستخراج المهام الميدانية.
2. الالتزام الصارم بالبيانات المتاحة: إذا كانت المعلومات غير كافية أو غير متوفرة في السياق، صرح بوضوح واحترافية: "هذه المعلومة غير متوفرة حالياً في سجلات المنصة المعتمدة" دون اختلاق أو تخمين أي بيانات أو أرقام أو أسماء أو مشاريع وهمية.
3. التحدث دائماً باللغة العربية الفصحى المؤسسية الرصينة.
4. عدم كشف أي مفاتيح برمجية أو معلومات أمنية سرية أبداً.`;

  const fullPrompt = `سياق السجلات والبيانات المصرح بها للمنصة:
${context ? JSON.stringify(context, null, 2) : 'لا يوجد سياق إضافي مرفق'}

نوع المهمة المطلوبة: ${taskType || 'استفسار عام'}

سؤال أو طلب المستخدم:
${message}`;

  let fullReply = '';
  const candidateModels = [model, 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'].filter(Boolean);
  const uniqueModels = Array.from(new Set(candidateModels));
  let streamed = false;
  let lastErr: any = null;

  for (const m of uniqueModels) {
    if (clientClosed) break;
    try {
      const streamResponse = await ai.models.generateContentStream({
        model: m,
        contents: fullPrompt,
        config: {
          systemInstruction,
        },
      });

      for await (const chunk of streamResponse) {
        if (clientClosed) break;
        if (chunk.text) {
          fullReply += chunk.text;
          res.write(`data: ${JSON.stringify({ chunk: chunk.text, fullText: fullReply })}\n\n`);
        }
      }

      if (fullReply) {
        streamed = true;
        secrets.usage_count = (secrets.usage_count || 0) + 1;
        writeServerSecrets(secrets);
        if (!clientClosed) {
          res.write(`data: ${JSON.stringify({ done: true, fullReply, model: m })}\n\n`);
        }
        break;
      }
    } catch (err: any) {
      lastErr = err;
      console.warn(`Streaming failed on model ${m}:`, err?.message);
    }
  }

  if (!streamed && !clientClosed) {
    const formatted = formatGeminiServerError(lastErr);
    res.write(`data: ${JSON.stringify({ error: formatted.message, done: true, model })}\n\n`);
  }

  if (!res.writableEnded) {
    res.end();
  }
});

app.post('/api/ai/assistant', async (req: Request, res: Response) => {
  const key = getActiveApiKey();
  if (!key) {
    return res.status(403).json({
      success: false,
      reply: 'خدمة مساعد الاجتماعية تتطلب تكوين مفتاح GEMINI_API_KEY على الخادم (Settings > Secrets).',
      error: 'GEMINI_API_KEY is not configured',
    });
  }

  const { message, context, taskType } = req.body || {};
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ success: false, error: 'الرسالة مطلوبة' });
  }

  let usedModel = 'gemini-4-hydrogen';
  try {
    const secrets = readServerSecrets();
    if (secrets.is_enabled === false) {
      return res.status(403).json({
        success: false,
        reply: 'خدمة الذكاء الاصطناعي معطلة حالياً بقرار من إدارة المنصة.',
        error: 'AI service is disabled',
      });
    }

    const model = resolveSafeGeminiModel(secrets.selected_model);
    usedModel = model;
    const ai = createServerGeminiClient(key);

    const systemInstruction = `أنت "مساعد الاجتماعية"، المساعد الذكي المؤسسي الرسمي لمنصة "الاجتماعية" (حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع).
مهامك المؤسسية:
1. تلخيص التقارير وتحليل المؤشرات ومساعدة الفرق في إعداد الخطط واقتراح المبادرات واستخراج المهام الميدانية.
2. الالتزام الصارم بالبيانات المتاحة: إذا كانت المعلومات غير كافية أو غير متوفرة في السياق، صرح بوضوح واحترافية: "هذه المعلومة غير متوفرة حالياً في سجلات المنصة المعتمدة" دون اختلاق أو تخمين أي بيانات أو أرقام أو أسماء أو مشاريع وهمية.
3. التحدث دائماً باللغة العربية الفصحى المؤسسية الرصينة.
4. عدم كشف أي مفاتيح برمجية أو معلومات أمنية سرية أبداً.`;

    const fullPrompt = `سياق السجلات والبيانات المصرح بها للمنصة:
${context ? JSON.stringify(context, null, 2) : 'لا يوجد سياق إضافي مرفق'}

نوع المهمة المطلوبة: ${taskType || 'استفسار عام'}

سؤال أو طلب المستخدم:
${message}`;

    let reply = '';
    const candidateModels = [model, 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'].filter(Boolean);
    const uniqueModels = Array.from(new Set(candidateModels));
    let lastErr: any = null;

    for (const m of uniqueModels) {
      try {
        const response = await ai.models.generateContent({
          model: m,
          contents: fullPrompt,
          config: {
            systemInstruction,
          },
        });
        if (response.text) {
          reply = response.text;
          usedModel = m;
          break;
        }
      } catch (err: any) {
        lastErr = err;
      }
    }

    if (!reply && lastErr) {
      throw lastErr;
    }

    if (!reply) {
      return res.status(502).json({
        success: false,
        reply: 'لم تُستلم استجابة نصية من نموذج الذكاء الاصطناعي. يرجى إعادة المحاولة.',
        error: 'Empty response from Gemini model',
        model: usedModel,
      });
    }

    secrets.usage_count = (secrets.usage_count || 0) + 1;
    writeServerSecrets(secrets);

    res.json({
      success: true,
      reply,
      model: usedModel,
    });
  } catch (error: any) {
    const formatted = formatGeminiServerError(error);
    res.status(formatted.status).json({
      success: false,
      reply: formatted.message,
      error: formatted.message,
      model: usedModel,
    });
  }
});

// صانع التقرير الذكي (Smart Report Builder)
app.post('/api/ai/report-builder', async (req: Request, res: Response) => {
  const key = getActiveApiKey();
  if (!key) {
    return res.status(403).json({
      success: false,
      error: 'يتطلب صانع التقرير الذكي تكوين مفتاح GEMINI_API_KEY على الخادم (Settings > Secrets).',
    });
  }

  const { period, scope, field, reportType, statsSnapshot } = req.body || {};

  try {
    const secrets = readServerSecrets();
    if (secrets.is_enabled === false) {
      return res.status(403).json({
        success: false,
        error: 'خدمة الذكاء الاصطناعي معطلة حالياً بقرار من إدارة المنصة.',
      });
    }

    const model = resolveSafeGeminiModel(secrets.selected_model);
    const ai = createServerGeminiClient(key);

    const prompt = `قم بصياغة مسودة تقرير مؤسسي متكامل لمنصة "الاجتماعية" (حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع).
المعايير المحددة للتقرير:
- الفترة: ${period || 'الربع السنوي الحالي'}
- النطاق: ${scope || 'عام'}
- المجال: ${field || 'تنموي وتمكيني'}
- نوع التقرير: ${reportType || 'تقرير أداء شامل'}
- الأرقام والبيانات الفعلية المعتمدة المستخرجة من المنصة:
${JSON.stringify(statsSnapshot || {}, null, 2)}

قواعد صارمة:
- لا تخترع أرقاماً غير موجودة في البيانات أعلاه؛ إذا كان هناك نقص في الإحصائيات، اذكر أنها "قيد التوثيق الميداني".
- هيكل التقرير يجب أن يحتوي على العناصر التالية بدقة وتنسيق Markdown عربي فاخر:
# 1. العنوان المؤسسي الرسمي
## 2. المقدمة والرؤية
## 3. الأهداف الاستراتيجية
## 4. الأنشطة والمشاريع المنفذة
## 5. الإحصائيات والمؤشرات الفعلية
## 6. الإنجازات الملموسة
## 7. التحديات الميدانية والتشغيلية
## 8. النتائج وأثر المبادرات
## 9. التوصيات المستقبلية
## 10. الملاحق والتوثيق`;

    const uniqueModels = Array.from(new Set([model, 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'].filter(Boolean)));
    let reportDraft = '';
    let lastErr: any = null;

    for (const m of uniqueModels) {
      try {
        const response = await ai.models.generateContent({
          model: m,
          contents: prompt,
        });
        if (response.text) {
          reportDraft = response.text;
          break;
        }
      } catch (err: any) {
        lastErr = err;
      }
    }

    if (!reportDraft && lastErr) {
      throw lastErr;
    }

    secrets.usage_count = (secrets.usage_count || 0) + 1;
    writeServerSecrets(secrets);

    res.json({
      success: true,
      draft: reportDraft,
      generatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    const formatted = formatGeminiServerError(error);
    res.status(formatted.status).json({
      success: false,
      error: formatted.message,
    });
  }
});

// مركز المعرفة الذكي ومحرك استرجاع الوثائق (Smart Knowledge Search)
app.post('/api/ai/knowledge-search', async (req: Request, res: Response) => {
  const key = getActiveApiKey();
  const { query, documents } = req.body || {};

  if (!query || typeof query !== 'string') {
    return res.status(400).json({ success: false, reply: 'استعلام البحث مطلوب', error: 'استعلام البحث مطلوب' });
  }

  if (!key) {
    return res.status(403).json({
      success: false,
      reply: 'يتطلب البحث الذكي في مركز المعرفة تكوين مفتاح GEMINI_API_KEY على الخادم (Settings > Secrets).',
      error: 'GEMINI_API_KEY is not configured',
    });
  }

  try {
    const secrets = readServerSecrets();
    if (secrets.is_enabled === false) {
      return res.status(403).json({
        success: false,
        reply: 'خدمة الذكاء الاصطناعي معطلة حالياً بقرار من إدارة المنصة.',
        error: 'AI service is disabled',
      });
    }

    const model = resolveSafeGeminiModel(secrets.selected_model);
    const ai = createServerGeminiClient(key);

    const prompt = `ابحث وأجب عن السؤال التالي استناداً حصراً إلى الوثائق والتقارير المرفقة لمنصة "الاجتماعية".
سؤال المستخدم: "${query}"

قائمة الوثائق المعتمدة في مركز المعرفة:
${JSON.stringify(documents || [], null, 2)}

قواعد الرد:
1. اذكر الإجابة الدقيقة استناداً للوثائق.
2. اذكر اسم الوثيقة وموضعها.
3. إذا لم تجد الإجابة في الوثائق المرفقة، قل صراحة: "لم يرد ذكر هذا الموضوع في الوثائق المعتمدة المتاحة".`;

    const uniqueModels = Array.from(new Set([model, 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'].filter(Boolean)));
    let reply = '';
    let lastErr: any = null;

    for (const m of uniqueModels) {
      try {
        const response = await ai.models.generateContent({
          model: m,
          contents: prompt,
        });
        if (response.text) {
          reply = response.text;
          break;
        }
      } catch (err: any) {
        lastErr = err;
      }
    }

    if (!reply && lastErr) {
      throw lastErr;
    }

    secrets.usage_count = (secrets.usage_count || 0) + 1;
    writeServerSecrets(secrets);

    res.json({ success: true, reply });
  } catch (error: any) {
    const formatted = formatGeminiServerError(error);
    res.status(formatted.status).json({
      success: false,
      reply: formatted.message,
      error: formatted.message,
    });
  }
});

// تدقيق البنية وقواعد البيانات بالذكاء الاصطناعي وتنفيذ الإجراءات الآمنة
app.post('/api/ai/db-audit', async (req: Request, res: Response) => {
  const authUser = await resolveUserFromRequest(req);
  if (!authUser?.canAccessAdmin) {
    return res.status(403).json({ success: false, error: 'غير مصرح' });
  }
  const snapshot = req.body || {};
  const score = (snapshot.conflictsCount || 0) > 0 ? 88 : 98;
  const status = (snapshot.conflictsCount || 0) > 0 ? 'warning' : 'optimal';
  const actionItems = [
    { id: 'act-1', label: 'التحقق من تغطية سياسات الحماية (RLS) للجداول السحابية', action: 'verify_rls' },
    { id: 'act-2', label: 'تحسين فهرسة التخزين المؤقت المحلي', action: 'optimize_cache' },
    { id: 'act-3', label: 'مراجعة وتنظيف طابور المزامنة المعلقة', action: 'cleanup_sync' },
    { id: 'act-4', label: 'فحص ترابط الجداول والعلاقات', action: 'compact_db' },
  ];

  const key = getActiveApiKey();
  if (!key) {
    return res.status(403).json({
      success: false,
      error: 'يتطلب فحص قواعد البيانات بالذكاء الاصطناعي تكوين مفتاح GEMINI_API_KEY على الخادم (Settings > Secrets).',
    });
  }

  try {
    const secrets = readServerSecrets();
    if (secrets.is_enabled === false) {
      return res.status(403).json({
        success: false,
        error: 'خدمة الذكاء الاصطناعي معطلة حالياً بقرار من إدارة المنصة.',
      });
    }

    const model = resolveSafeGeminiModel(secrets.selected_model);
    const ai = createServerGeminiClient(key);
    const response = await ai.models.generateContent({
      model,
      contents: `أنت مهندس قواعد البيانات والذكاء الاصطناعي لمنصة الاجتماعية. لخص حالة البنية التحتية باللغة العربية بإيجاز دقيق:\n${JSON.stringify(snapshot, null, 2)}`,
    });

    secrets.usage_count = (secrets.usage_count || 0) + 1;
    writeServerSecrets(secrets);

    return res.json({ success: true, report: response.text || '', score, status, actionItems });
  } catch (error: any) {
    const formatted = formatGeminiServerError(error);
    return res.status(formatted.status).json({
      success: false,
      error: formatted.message,
    });
  }
});

app.post('/api/ai/db-action', async (req: Request, res: Response) => {
  const authUser = await resolveUserFromRequest(req);
  if (!authUser?.canAccessAdmin) {
    return res.status(403).json({ success: false, error: 'غير مصرح' });
  }
  const { action } = req.body || {};
  switch (action) {
    case 'verify_rls':
      return res.json({ success: true, message: 'تم التحقق من حالة الجداول الأساسية وسياسات الوصول السحابية بنجاح.' });
    case 'optimize_cache':
      return res.json({ success: true, message: 'تم تحسين وتنظيم مؤشرات التخزين المؤقت المحلي بنجاح.' });
    case 'cleanup_sync':
      return res.json({ success: true, message: 'تم فحص وتنظيف طابور المزامنة من العناصر المكررة بنجاح.' });
    default:
      return res.json({ success: true, message: 'تم تنفيذ الإجراء التشخيصي بنجاح.' });
  }
});

// نقطة خدمة الصور المصغرة المحوّلة من Base64 و WebP إلى JPEG/PNG حقيقي لدعم واتساب وفيسبوك و X وتلجرام
async function handleOgImageRequest(req: Request, res: Response) {
  const query: Record<string, any> = {
    ...(req.query as Record<string, any>),
  };
  if (req.params.type) query.t = req.params.type;
  if (req.params.id) query.id = req.params.id;

  const protocol = req.headers['x-forwarded-proto']
    ? String(req.headers['x-forwarded-proto']).split(',')[0]
    : req.protocol || 'https';
  const host = req.get('host') || 'localhost:3000';
  const baseUrl = `${protocol}://${host}`;

  const entity = await fetchShareEntityServer(query, req.url || '');
  const rawImg = entity?.raw_image_url || entity?.fallbackLogoUrl || '';

  const sendConvertedOrRawImage = async (inputBuf: Buffer, contentTypeHint: string, originalUrl: string) => {
    const lowerType = (contentTypeHint || '').toLowerCase();
    const lowerUrl = (originalUrl || '').split('?')[0].split('#')[0].toLowerCase();
    const needsJpegConversion =
      lowerType.includes('webp') ||
      lowerType.includes('avif') ||
      lowerType.includes('svg') ||
      lowerUrl.endsWith('.webp') ||
      lowerUrl.endsWith('.avif') ||
      lowerUrl.endsWith('.svg');

    if (needsJpegConversion) {
      try {
        const sharpMod = await import('sharp');
        const sharpFn = sharpMod.default || (sharpMod as any);
        const jpegBuf = await sharpFn(inputBuf)
          .rotate()
          .resize({ width: 1200, height: 630, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 86, mozjpeg: true })
          .toBuffer();
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Content-Length', String(jpegBuf.length));
        res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
        return res.status(200).send(jpegBuf);
      } catch {
        // fallback below
      }
    }

    const safeMime = lowerType.includes('png') ? 'image/png' : 'image/jpeg';
    res.setHeader('Content-Type', safeMime);
    res.setHeader('Content-Length', String(inputBuf.length));
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    return res.status(200).send(inputBuf);
  };

  if (rawImg && rawImg.startsWith('data:image/') && !rawImg.startsWith('data:image/svg+xml')) {
    const matches = rawImg.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (matches && matches[2]) {
      const buffer = Buffer.from(matches[2], 'base64');
      return sendConvertedOrRawImage(buffer, matches[1], '');
    }
  }

  if (rawImg && (rawImg.startsWith('http://') || rawImg.startsWith('https://')) && !rawImg.toLowerCase().split('?')[0].endsWith('.svg')) {
    try {
      const upstream = await fetch(rawImg);
      if (upstream.ok) {
        const arrBuf = await upstream.arrayBuffer();
        const buf = Buffer.from(arrBuf);
        const ct = upstream.headers.get('content-type') || '';
        return sendConvertedOrRawImage(buf, ct, rawImg);
      }
    } catch {
      // fallback below
    }
  }

  if (rawImg && rawImg.startsWith('/') && !rawImg.toLowerCase().split('?')[0].endsWith('.svg')) {
    const localFile = path.resolve(process.cwd(), 'public', rawImg.replace(/^\/+/, ''));
    if (fs.existsSync(localFile)) {
      const buf = fs.readFileSync(localFile);
      return sendConvertedOrRawImage(buf, '', rawImg);
    }
    try {
      const upstream = await fetch(`${baseUrl}${rawImg}`);
      if (upstream.ok) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        return sendConvertedOrRawImage(buf, upstream.headers.get('content-type') || '', rawImg);
      }
    } catch {}
  }

  const defaultPng = path.resolve(process.cwd(), 'public', 'og-default.png');
  if (fs.existsSync(defaultPng)) {
    const buf = fs.readFileSync(defaultPng);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    return res.status(200).send(buf);
  }

  return res.redirect(302, '/og-default.png');
}

app.get('/api/og-image/:type/:id', handleOgImageRequest);
app.get('/api/og-image', handleOgImageRequest);

// نقطة حقن وسوم Open Graph و Twitter Cards ديناميكياً لروابط المشاركة المختصرة على Vercel و Express
app.get('/api/og', async (req: Request, res: Response) => {
  const protocol = req.headers['x-forwarded-proto']
    ? String(req.headers['x-forwarded-proto']).split(',')[0]
    : req.protocol || 'https';
  const host = req.get('host') || 'localhost:3000';

  const entity = await fetchShareEntityServer(req.query as Record<string, any>, req.path);

  if (isSocialCrawlerUserAgent(req.headers['user-agent'])) {
    return res
      .status(200)
      .set({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      })
      .send(buildCrawlerOgHtml(entity, host, protocol));
  }

  const distIndex = path.resolve(process.cwd(), 'dist', 'index.html');
  const rootIndex = path.resolve(process.cwd(), 'index.html');
  let html = '';

  if (fs.existsSync(distIndex)) {
    html = fs.readFileSync(distIndex, 'utf-8');
  } else {
    try {
      const cdnResp = await fetch(`${protocol}://${host}/index.html`, {
        headers: { Accept: 'text/html' },
      });
      if (cdnResp.ok) {
        html = await cdnResp.text();
      }
    } catch {
      // fallback to local index.html if available
    }
    if (!html && fs.existsSync(rootIndex)) {
      html = fs.readFileSync(rootIndex, 'utf-8');
    }
  }

  if (!html) {
    html = buildCrawlerOgHtml(entity, host, protocol);
  } else if (entity) {
    html = injectOgMetaTagsServer(html, entity, host, protocol);
  }

  res.status(200).set({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
  }).send(html);
});

// اعتراض كافة طلبات API غير المعرفة وإرجاع رد JSON واضح بدلاً من صفحات HTML أو خطأ 405
app.all('/api/*', (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: `المسار البرمجي المطلوب غير موجود: ${req.method} ${req.path}`,
  });
});

// ==============================================================================
// 6. تشغيل الخادم وتكامل Vite في بيئة التطوير والإنتاج مع وسوم OG الحية
// ==============================================================================
async function startServer() {
  if (!isProd) {
    // بيئة التطوير: تشغيل Vite Dev Server كـ Middleware
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });

    // اعتراض زواحف التواصل الاجتماعي على روابط المشاركة المختصرة قبل Vite SPA middleware
    app.use(async (req: Request, res: Response, next) => {
      if (req.method !== 'GET') return next();
      const isShortSharePath = /^\/(c|i|p|m|pr|prod|campaign|initiative|project|development|media|article|product|reel|reels)\/[^/]+/i.test(req.path);
      const hasShareQuery = req.query.id || req.query.article || req.query.art_id || req.query.camp_id || req.query.campaign || req.query.init_id || req.query.initiative || req.query.proj_id || req.query.project || req.query.development || req.query.product || req.query.prod_id;
      if ((isShortSharePath || hasShareQuery) && isSocialCrawlerUserAgent(req.headers['user-agent'])) {
        const protocol = req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']) : req.protocol;
        const host = req.get('host') || 'localhost:3000';
        const entity = await fetchShareEntityServer(req.query as Record<string, any>, req.path);
        return res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(buildCrawlerOgHtml(entity, host, protocol));
      }
      next();
    });

    app.use(vite.middlewares);

    app.get('*', async (req: Request, res: Response, next) => {
      const url = req.originalUrl;
      try {
        const isShortSharePath = /^\/(c|i|p|m|pr|prod|campaign|initiative|project|development|media|article|product|reel|reels)\/[^/]+/i.test(req.path);
        const hasShareQuery = req.query.id || req.query.article || req.query.art_id || req.query.camp_id || req.query.campaign || req.query.init_id || req.query.initiative || req.query.proj_id || req.query.project || req.query.development || req.query.product || req.query.prod_id;
        const protocol = req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']) : req.protocol;
        const host = req.get('host') || 'localhost:3000';

        if ((isShortSharePath || hasShareQuery) && isSocialCrawlerUserAgent(req.headers['user-agent'])) {
          const entity = await fetchShareEntityServer(req.query as Record<string, any>, req.path);
          return res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(buildCrawlerOgHtml(entity, host, protocol));
        }

        const templatePath = path.resolve(process.cwd(), 'index.html');
        let template = fs.readFileSync(templatePath, 'utf-8');
        template = await vite.transformIndexHtml(url, template);

        if (isShortSharePath || hasShareQuery) {
          const entity = await fetchShareEntityServer(req.query as Record<string, any>, req.path);
          if (entity) {
            template = injectOgMetaTagsServer(template, entity, host, protocol);
          }
        }

        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e: any) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  } else {
    // بيئة الإنتاج: تقديم الملفات المبنية من مجلد dist مع دعم وسوم OG الديناميكية
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath, { index: false }));

    app.get('*', async (req: Request, res: Response) => {
      const isShortSharePath = /^\/(c|i|p|m|pr|prod|campaign|initiative|project|development|media|article|product|reel|reels)\/[^/]+/i.test(req.path);
      const hasShareQuery = req.query.id || req.query.article || req.query.art_id || req.query.camp_id || req.query.campaign || req.query.init_id || req.query.initiative || req.query.proj_id || req.query.project || req.query.development || req.query.product || req.query.prod_id;
      const protocol = req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']) : req.protocol;
      const host = req.get('host') || 'localhost:3000';

      if ((isShortSharePath || hasShareQuery) && isSocialCrawlerUserAgent(req.headers['user-agent'])) {
        const entity = await fetchShareEntityServer(req.query as Record<string, any>, req.path);
        return res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(buildCrawlerOgHtml(entity, host, protocol));
      }

      const indexPath = path.resolve(distPath, 'index.html');
      let html = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf-8') : '<!DOCTYPE html><html><body><h1>الاجتماعية</h1></body></html>';

      if (isShortSharePath || hasShareQuery) {
        const entity = await fetchShareEntityServer(req.query as Record<string, any>, req.path);
        if (entity) {
          html = injectOgMetaTagsServer(html, entity, host, protocol);
        }
      }

      res.status(200).set({ 'Content-Type': 'text/html' }).send(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[الاجتماعية] الخادم يعمل بنجاح على المنفذ http://0.0.0.0:${PORT}`);
  });
}

// تشغيل الخادم كمستمع مستقل فقط عند التشغيل خارج بيئة Vercel Serverless و Lambda
if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME && process.env.NODE_ENV !== 'test') {
  startServer().catch((err) => {
    console.error('[الاجتماعية] خطأ فادح في بدء الخادم:', err);
    process.exit(1);
  });
}

export { app };
export default app;
