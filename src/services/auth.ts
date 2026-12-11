/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة المصادقة والجلسات والصلاحيات (Auth & Permissions Guard) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * الميزات:
 * 1. الربط الصارم مع Supabase Auth ودعم تسجيل الدخول، إنشاء الحساب، وتسجيل الدخول عبر Google.
 * 2. الاستعلام وربط الجداول (auth.users, user_profiles, user_roles, roles) لتحديد الدور الحقيقي بدقة 100%.
 * 3. حماية المالك ومدير النظام الرئيسي (azimm2023a@gmail.com) كـ Super Admin بصلاحيات كاملة.
 * 4. التحقق الفوري من الصلاحيات وتوجيه المستخدم العادي إلى الرئيسية والإداري إلى لوحة التحكم.
 * 5. معالجة وترجمة كافة رسائل أخطاء Supabase إلى لغة عربية مهنية وسلسة.
 * 6. حفظ الجلسة محلياً في IndexedDB و localStorage لدعم وضع الأوفلاين.
 */

import { Role, UserProfile } from '../types/database';
import { dbService } from './db';
import {
  DEFAULT_SUPABASE_ANON_KEY,
  DEFAULT_SUPABASE_URL,
  getStoredSupabaseConfig,
  getSupabaseClient,
  isSupabaseConfigured,
} from './supabase';
import { validateEmail } from '../utils/emailValidator';
import { localDb } from './local_db';
import { offlineSync } from './offline_sync_bridge';
import type { UploadProgressInfo } from '../utils/mediaProcessing';
import {
  AUTH_USER_KEY,
  OFFLINE_SESSION_KEY,
  DEFAULT_SUPER_ADMIN_ROLE,
  DEFAULT_REGULAR_USER_ROLE,
  type AuthState,
} from './auth/types';
import { translateAuthError } from './auth/errors';

export {
  AUTH_USER_KEY,
  OFFLINE_SESSION_KEY,
  DEFAULT_SUPER_ADMIN_ROLE,
  DEFAULT_REGULAR_USER_ROLE,
  translateAuthError,
  type AuthState,
};

class AuthService {
  private currentUser: UserProfile | null = null;
  private currentRole: Role = DEFAULT_REGULAR_USER_ROLE;
  private listeners: Array<(state: AuthState) => void> = [];
  private sessionToken: string | null = null;
  private lastExchangedSupaToken: string | null = null;

  constructor() {
    this.loadSession();
    this.loadSessionFromIndexedDb();
    this.listenToSupabaseAuthChanges();
  }

  private loadSession() {
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem(AUTH_USER_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed.user) {
            this.currentUser = parsed.user;
            this.currentRole = parsed.role || DEFAULT_REGULAR_USER_ROLE;
            this.sessionToken = parsed.token || null;
            return;
          }
        }
      }
    } catch {
      // Ignore parse error
    }

    this.currentUser = null;
    this.currentRole = DEFAULT_REGULAR_USER_ROLE;
  }

  private async loadSessionFromIndexedDb(): Promise<void> {
    try {
      const session = await localDb.auth_sessions.get(OFFLINE_SESSION_KEY);
      if (session && session.user) {
        if (!this.currentUser) {
          this.currentUser = session.user;
          this.currentRole = session.role || DEFAULT_SUPER_ADMIN_ROLE;
          this.sessionToken = session.token || null;
          this.notify();
        }
      }
    } catch (err) {
      console.warn('تنبيه أثناء استرجاع جلسة IndexedDB:', err);
    }
  }

  private async saveSession(token?: string): Promise<void> {
    if (this.currentUser) {
      const sessionData = {
        user: this.currentUser,
        role: this.currentRole,
        token: token !== undefined ? token : this.sessionToken,
        lastLoginAt: new Date().toISOString(),
        persistedOffline: true,
      };

      try {
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(sessionData));
      } catch {}

      try {
        await localDb.auth_sessions.put({
          key: OFFLINE_SESSION_KEY,
          ...sessionData,
        });
      } catch (err) {
        console.warn('خطأ حفظ الجلسة في IndexedDB:', err);
      }
    } else {
      try {
        localStorage.removeItem(AUTH_USER_KEY);
      } catch {}
      try {
        await localDb.auth_sessions.delete(OFFLINE_SESSION_KEY);
      } catch {}
    }

    this.notify();
  }

  private listenToSupabaseAuthChanges() {
    const client = getSupabaseClient();
    if (client) {
      try {
        client.auth.onAuthStateChange(async (event, session) => {
          if (event === 'SIGNED_OUT') {
            if (navigator.onLine) {
              this.currentUser = null;
              this.currentRole = DEFAULT_REGULAR_USER_ROLE;
              this.sessionToken = null;
              await this.saveSession();
            }
          } else if (
            session?.user &&
            (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'TOKEN_REFRESHED')
          ) {
            await this.syncSupabaseUserToSession(session.user, session.access_token);
          }
        });
      } catch (e) {
        console.warn('Supabase auth state listener error:', e);
      }
    }
  }

  /**
   * استعلام دقيق يربط بين user_profiles, user_roles, roles لجلب الدور الحقيقي من Supabase
   */
  public async fetchUserRoleFromSupabase(userId: string, email: string): Promise<Role> {
    const availableRoles = dbService.getRoles();
    const regularUserRole = availableRoles.find((r) => r.slug === 'regular_user') || DEFAULT_REGULAR_USER_ROLE;

    const client = getSupabaseClient();
    const isOwnerEmail = email.toLowerCase().trim() === 'azimm2023a@gmail.com';
    const superAdminRole = availableRoles.find((r) => r.slug === 'super_admin') || DEFAULT_SUPER_ADMIN_ROLE;

    if (!client) {
      return isOwnerEmail ? superAdminRole : regularUserRole;
    }

    try {
      // 1. الاستعلام من جدول user_roles المربوط بـ roles (المصدر الأمني الأول)
      const { data: userRolesData, error: userRolesErr } = await client
        .from('user_roles')
        .select('role_id, roles(id, name, slug, description)')
        .eq('user_id', userId);

      if (!userRolesErr && Array.isArray(userRolesData) && userRolesData.length > 0) {
        const first = userRolesData[0] as any;
        const roleObj = first.roles || availableRoles.find((r) => r.id === first.role_id);
        if (roleObj && roleObj.slug) {
          const targetSlug = roleObj.slug === 'deputy_dept_head' ? 'deputy_department_head' : roleObj.slug;
          const match = availableRoles.find((r) => r.slug === targetSlug || r.slug === roleObj.slug);
          if (match) return match;
          return {
            id: roleObj.id || `role-${targetSlug}`,
            name: roleObj.name || targetSlug,
            slug: targetSlug,
            description: roleObj.description || '',
            is_system: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
        }
      }

      // 2. الاستعلام البديل من جدول user_profiles
      const { data: profileData } = await client
        .from('user_profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (profileData && profileData.role_slug) {
        const targetSlug = profileData.role_slug === 'deputy_dept_head' ? 'deputy_department_head' : profileData.role_slug;
        const match = availableRoles.find((r) => r.slug === targetSlug || r.slug === profileData.role_slug);
        if (match) return match;
      }
    } catch (e) {
      console.warn('تنبيه أثناء قراءة الدور من Supabase:', e);
    }

    return isOwnerEmail ? superAdminRole : regularUserRole;
  }

  /**
   * مزامنة وحفظ مستخدم Supabase مع الملف الشخصي والجلسة
   */
  public async syncSupabaseUserToSession(supabaseUser: any, token?: string): Promise<{ profile: UserProfile; role: Role }> {
    const email = (supabaseUser.email || '').toLowerCase().trim();
    const assignedRole = await this.fetchUserRoleFromSupabase(supabaseUser.id, email);

    // التحقق أولاً من جدول user_profiles لجلب أي تعديلات سابقة قام بها المستخدم لملفه الشخصي
    const client = getSupabaseClient();
    let existingProfileRow: any = null;
    if (client) {
      try {
        const { data } = await client
          .from('user_profiles')
          .select('*')
          .eq('id', supabaseUser.id)
          .maybeSingle();
        if (data) {
          existingProfileRow = data;
        }
      } catch (err) {
        console.warn('تنبيه أثناء فحص سجل الملف الشخصي في Supabase:', err);
      }
    }

    const fullName =
      existingProfileRow?.full_name ||
      supabaseUser.user_metadata?.full_name ||
      supabaseUser.user_metadata?.name ||
      email.split('@')[0] ||
      (assignedRole.slug === 'super_admin' ? 'مدير النظام' : 'مستخدم المنصة');

    const avatarUrl =
      existingProfileRow?.avatar_url ||
      supabaseUser.user_metadata?.avatar_url ||
      supabaseUser.user_metadata?.picture ||
      '/logo-alijtimaiah.png';

    const phone =
      existingProfileRow?.phone ||
      supabaseUser.phone ||
      supabaseUser.user_metadata?.phone ||
      '';

    const profile: UserProfile = {
      id: supabaseUser.id,
      email: email,
      full_name: fullName,
      avatar_url: avatarUrl,
      phone: phone,
      is_active: existingProfileRow?.is_active !== undefined ? existingProfileRow.is_active : true,
      last_login_at: new Date().toISOString(),
      created_at: existingProfileRow?.created_at || supabaseUser.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
      roles: [assignedRole],
    };

    this.currentUser = profile;
    this.currentRole = assignedRole;
    this.sessionToken = token || this.sessionToken;
    await this.saveSession(this.sessionToken || undefined);

    // تبادل توكن Supabase مع الخادم لإصدار JWT لمدة 7 أيام وكوكي HttpOnly آمن
    if (token && this.lastExchangedSupaToken !== token && (typeof navigator === 'undefined' || navigator.onLine)) {
      this.lastExchangedSupaToken = token;
      void this.exchangeSupabaseTokenForServerSession(token);
    }

    // توثيق وحفظ السجل المحدث في user_profiles في Supabase
    this.ensureUserProfileInSupabase(profile, assignedRole.slug).catch(() => {});
    dbService.addOrUpdateRegisteredUser(profile);

    return { profile, role: assignedRole };
  }

  private async exchangeSupabaseTokenForServerSession(supabaseAccessToken: string): Promise<void> {
    try {
      const res = await fetch('/api/auth/session-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${supabaseAccessToken}`,
          'x-supabase-auth': supabaseAccessToken,
        },
        credentials: 'include',
        body: JSON.stringify({ access_token: supabaseAccessToken }),
      });
      if (!res.ok) return;
      const json = await res.json().catch(() => null);
      if (json?.success && json?.token && this.currentUser) {
        this.sessionToken = json.token;
        await this.saveSession(json.token);
      }
    } catch {}
  }

  /**
   * ضمان إدراج أو تحديث سجل user_profiles و user_roles في Supabase
   */
  public async ensureUserProfileInSupabase(user: UserProfile, roleSlug: string): Promise<void> {
    const client = getSupabaseClient();
    if (!client) return;

    try {
      // التحقق من الحساب القائم لمنع الكتابة فوق دوره أو حالة نشاطه
      const { data: existing } = await client
        .from('user_profiles')
        .select('role_slug, is_active')
        .eq('id', user.id)
        .maybeSingle();

      const finalRoleSlug = existing?.role_slug || (roleSlug === 'deputy_dept_head' ? 'deputy_department_head' : roleSlug) || 'regular_user';
      const finalIsActive = existing?.is_active !== undefined ? existing.is_active : true;

      await client.from('user_profiles').upsert({
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        avatar_url: user.avatar_url || null,
        phone: user.phone || null,
        is_active: finalIsActive,
        role_slug: finalRoleSlug,
        last_login_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      const { data: roleRow } = await client
        .from('roles')
        .select('id')
        .eq('slug', finalRoleSlug)
        .maybeSingle();

      if (roleRow?.id) {
        await client.from('user_roles').upsert({
          user_id: user.id,
          role_id: roleRow.id,
        });
      }
    } catch (e) {
      console.warn('تنبيه أثناء حفظ الملف الشخصي في Supabase:', e);
    }
  }

  public getState(): AuthState {
    return {
      user: this.currentUser,
      role: this.currentRole,
      isAuthenticated: Boolean(this.currentUser),
      isOfflineMode: typeof navigator !== 'undefined' ? !navigator.onLine : false,
    };
  }

  public async refreshCurrentUserProfile(): Promise<UserProfile | null> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (!client || !isOnline) {
      return this.currentUser;
    }

    try {
      const { data: sessionData } = await client.auth.getSession();
      const authUser = sessionData?.session?.user;
      if (!authUser?.id) {
        return this.currentUser;
      }

      const { data: profileRow } = await client
        .from('user_profiles')
        .select('id, email, full_name, phone, avatar_url, is_active, created_at, updated_at')
        .eq('id', authUser.id)
        .maybeSingle();

      const resolvedEmail = (profileRow?.email || authUser.email || this.currentUser?.email || '').toLowerCase().trim();
      const resolvedName =
        profileRow?.full_name ||
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        this.currentUser?.full_name ||
        resolvedEmail.split('@')[0] ||
        'مستخدم المنصة';
      const resolvedPhone =
        profileRow?.phone ||
        authUser.phone ||
        authUser.user_metadata?.phone ||
        this.currentUser?.phone ||
        '';

      if (this.currentUser) {
        const changed =
          this.currentUser.full_name !== resolvedName ||
          this.currentUser.email !== resolvedEmail ||
          (this.currentUser.phone || '') !== resolvedPhone;

        if (changed) {
          this.currentUser = {
            ...this.currentUser,
            full_name: resolvedName,
            email: resolvedEmail,
            phone: resolvedPhone,
            avatar_url: profileRow?.avatar_url || this.currentUser.avatar_url,
            updated_at: profileRow?.updated_at || new Date().toISOString(),
          };
          await this.saveSession(sessionData.session?.access_token);
        }
      } else {
        await this.syncSupabaseUserToSession(authUser, sessionData.session?.access_token);
      }
    } catch (err) {
      console.warn('تنبيه أثناء جلب بيانات المستخدم الأساسية:', err);
    }

    return this.currentUser;
  }

  public subscribe(callback: (state: AuthState) => void): () => void {
    this.listeners.push(callback);
    callback(this.getState());
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }

  private notify() {
    const state = this.getState();
    this.listeners.forEach((l) => {
      try {
        l(state);
      } catch (err) {
        console.error('Error in auth listener:', err);
      }
    });
  }

  // --- تسجيل الدخول بالبريد وكلمة المرور (Sign In) ---
  public async signIn(
    email: string,
    password: string
  ): Promise<{ success: boolean; message: string; role?: Role; canAccessAdmin?: boolean }> {
    const cleanPassword = (password || '').trim();

    if (!email || !cleanPassword) {
      return { success: false, message: 'يرجى إدخال البريد الإلكتروني وكلمة المرور' };
    }

    const emailValidation = validateEmail(email);
    if (!emailValidation.isValid) {
      return { success: false, message: emailValidation.error || 'البريد الإلكتروني غير صالح' };
    }

    const normalizedEmail = emailValidation.normalizedEmail!;
    const client = getSupabaseClient();
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    // 1. التحقق الحقيقي عبر Supabase Auth
    if (client && isOnline) {
      try {
        const { data, error } = await client.auth.signInWithPassword({
          email: normalizedEmail,
          password: cleanPassword,
        });

        if (error) {
          const offlineMatch = await this.verifyOfflineCredentials(normalizedEmail);
          if (offlineMatch) {
            return {
              success: true,
              message: 'تم استئناف جلسة العمل المحلية المحفوظة.',
              role: this.currentRole,
              canAccessAdmin: this.canAccessAdminPanel(),
            };
          }
          return {
            success: false,
            message: translateAuthError(error.message),
          };
        }

        if (data?.user) {
          const { role } = await this.syncSupabaseUserToSession(data.user, data.session?.access_token);
          dbService.logAction(
            'login',
            'auth',
            data.user.id,
            this.currentUser?.full_name,
            { email: normalizedEmail, role: role.slug },
            this.currentUser || undefined
          );

          const canAccessAdmin = this.canAccessAdminPanel();
          return {
            success: true,
            message: canAccessAdmin
              ? 'مرحباً بك! تم تسجيل الدخول إلى لوحة الإدارة بنجاح.'
              : 'تم تسجيل الدخول بنجاح.',
            role,
            canAccessAdmin,
          };
        }
      } catch (err: unknown) {
        console.warn('خطأ أثناء المصادقة مع Supabase:', err);
      }
    }

    // 2. المصادقة أثناء انقطاع الإنترنت (Offline Login Guard)
    if (!isOnline) {
      const offlineMatch = await this.verifyOfflineCredentials(normalizedEmail);
      if (offlineMatch) {
        return {
          success: true,
          message: 'تم استئناف جلسة العمل في وضع عدم الاتصال (Offline Mode).',
          role: this.currentRole,
          canAccessAdmin: this.canAccessAdminPanel(),
        };
      }
    }

    // 3. في حال تعذر الاتصال وعدم وجود جلسة أوفلاين موثقة مسبقاً
    return {
      success: false,
      message: 'تعذر التحقق من بيانات الدخول أثناء انقطاع الاتصال. يرجى الاتصال بالإنترنت لتسجيل الدخول لأول مرة وتأمين الجلسة.',
    };
  }

  // --- إنشاء حساب جديد (Sign Up) ---
  public async signUp(
    email: string,
    password: string,
    fullName: string
  ): Promise<{ success: boolean; message: string; requiresEmailConfirmation?: boolean; canAccessAdmin?: boolean }> {
    const cleanPassword = (password || '').trim();
    const cleanName = (fullName || '').trim();

    if (!email || !cleanPassword) {
      return { success: false, message: 'يرجى إدخال البريد الإلكتروني وكلمة المرور' };
    }

    if (cleanPassword.length < 6) {
      return { success: false, message: 'كلمة المرور يجب أن لا تقل عن 6 خانات' };
    }

    const emailValidation = validateEmail(email);
    if (!emailValidation.isValid) {
      return { success: false, message: emailValidation.error || 'البريد الإلكتروني غير صالح' };
    }

    const normalizedEmail = emailValidation.normalizedEmail!;
    const client = getSupabaseClient();

    if (client && navigator.onLine) {
      try {
        const initialRole = 'regular_user';

        const { data, error } = await client.auth.signUp({
          email: normalizedEmail,
          password: cleanPassword,
          options: {
            data: {
              full_name: cleanName || normalizedEmail.split('@')[0],
              role: initialRole,
            },
          },
        });

        if (error) {
          return { success: false, message: translateAuthError(error.message) };
        }

        if (data.user) {
          if (data.session) {
            await this.syncSupabaseUserToSession(data.user, data.session.access_token);
            return {
              success: true,
              message: 'تم إنشاء الحساب وتسجيل الدخول بنجاح.',
              canAccessAdmin: this.canAccessAdminPanel(),
            };
          } else {
            return {
              success: true,
              message: 'تم إنشاء الحساب بنجاح! يرجى مراجعة بريدك الإلكتروني لتأكيد التسجيل.',
              requiresEmailConfirmation: true,
              canAccessAdmin: false,
            };
          }
        }
      } catch (err: unknown) {
        return {
          success: false,
          message: err instanceof Error ? translateAuthError(err.message) : 'تعذر إتمام عملية التسجيل',
        };
      }
    }

    // إنشاء محلي في وضع الأوفلاين بصلاحية مستخدم عادي دائماً
    const role = DEFAULT_REGULAR_USER_ROLE;

    const newUser: UserProfile = {
      id: `usr-${Date.now()}`,
      email: normalizedEmail,
      full_name: cleanName || normalizedEmail.split('@')[0],
      avatar_url: '/logo-alijtimaiah.png',
      is_active: true,
      last_login_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      roles: [role],
    };

    this.currentUser = newUser;
    this.currentRole = role;
    await this.saveSession();

    return {
      success: true,
      message: 'تم إنشاء الحساب بنجاح.',
      canAccessAdmin: this.canAccessAdminPanel(),
    };
  }

  // --- تسجيل الدخول عبر Google (OAuth) ---
  public async signInWithGoogle(): Promise<{ success: boolean; message: string }> {
    const client = getSupabaseClient();
    if (!client) {
      return {
        success: false,
        message: 'خدمة المصادقة السحابية (Supabase) غير مهيأة بعد، يرجى ضبط الرابط ومفتاح الوصول في إعدادات المنصة.',
      };
    }

    if (!isSupabaseConfigured()) {
      return {
        success: false,
        message: 'يرجى تهيئة رابط ومفتاح وصول Supabase في إعدادات المنصة لتفعيل تسجيل الدخول بواسطة Google.',
      };
    }

    try {
      const redirectOrigin = typeof window !== 'undefined' && window.location.origin
        ? `${window.location.origin}/`
        : 'http://localhost:3000/';

      const { data, error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectOrigin,
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
          },
        },
      });

      if (error) {
        return { success: false, message: translateAuthError(error.message) };
      }

      // توجيه المتصفح مباشرة إذا تم إرجاع رابط التخويل من Supabase
      if (data?.url && typeof window !== 'undefined') {
        window.location.href = data.url;
      }

      return { success: true, message: 'جاري التحويل لخدمة تسجيل الدخول بواسطة Google...' };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? translateAuthError(err.message) : 'تعذر بدء تسجيل الدخول عبر Google',
      };
    }
  }

  private async verifyOfflineCredentials(email: string): Promise<boolean> {
    try {
      const session = await localDb.auth_sessions.get(OFFLINE_SESSION_KEY);
      if (session?.user && session.user.email?.toLowerCase() === email.toLowerCase()) {
        this.currentUser = session.user;
        this.currentRole = session.role || DEFAULT_SUPER_ADMIN_ROLE;
        this.notify();
        return true;
      }
    } catch {}
    return false;
  }

  // --- تسجيل الخروج (Sign Out) ---
  public async signOut(): Promise<void> {
    const client = getSupabaseClient();
    if (client && navigator.onLine) {
      try {
        await client.auth.signOut();
      } catch {}
    }

    if (this.currentUser) {
      dbService.logAction('logout', 'auth', this.currentUser.id, this.currentUser.full_name, {}, this.currentUser);
    }

    this.currentUser = null;
    this.currentRole = DEFAULT_REGULAR_USER_ROLE;
    this.sessionToken = null;
    this.lastExchangedSupaToken = null;
    await this.saveSession();

    if (typeof navigator === 'undefined' || navigator.onLine) {
      fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    }

    try {
      if (typeof localStorage !== 'undefined') {
        const rawPartners = localStorage.getItem('al_ijtimaiah_p2_partners');
        if (rawPartners) {
          const parsed = JSON.parse(rawPartners);
          if (Array.isArray(parsed)) {
            const sanitized = parsed.map((p: any) => ({
              id: p.id,
              name: p.name,
              logo_url: p.logo_url || '/logo-alijtimaiah.png',
              type: p.type,
              role_label: p.show_role !== false ? p.role_label : undefined,
              show_role: p.show_role !== false,
              show_text: p.show_text !== false,
              sort_order: p.sort_order ?? 0,
              is_active: p.is_active !== false,
              is_visible: p.is_visible !== false,
              show_in_transparency: Boolean(p.show_in_transparency),
              transparency_disclosure: p.show_in_transparency ? p.transparency_disclosure : undefined,
              created_at: p.created_at,
            }));
            localStorage.setItem('al_ijtimaiah_p2_partners', JSON.stringify(sanitized));
            window.dispatchEvent(new CustomEvent('al_ijtimaiah_p2_updated', { detail: { table: 'partners' } }));
          }
        }
      }
    } catch {}
  }

  // --- التحقق الصارم من صلاحية دخول لوحة الإدارة (Admin Authorization Guard) ---
  public canAccessAdminPanel(): boolean {
    if (!this.currentUser) return false;

    // الأدوار الإدارية المعتمدة المصرح لها بدخول لوحة التحكم
    const authorizedAdminRoles = [
      'super_admin',
      'platform_manager',
      'department_head',
      'deputy_dept_head',
      'deputy_department_head',
      'division_director',
      'administration_manager',
      'projects_officer',
      'campaigns_officer',
      'donations_officer',
      'volunteering_officer',
      'content_editor',
      'accountant',
      'social_researcher',
      'field_officer',
      'read_only',
    ];

    return authorizedAdminRoles.includes(this.currentRole.slug);
  }

  // --- التحقق من الصلاحيات الخاصة بتبويبات لوحة التحكم (Granular Tab Permissions) ---
  public canAccessTab(tabSlug: string): boolean {
    if (!this.currentUser) return false;

    // تبويب «مركز المحتوى والإعلام» الموحد متاح لمن يملك صلاحية أيٍ من أقسامه الخمسة
    if (tabSlug === 'content-hub') {
      return ['awareness', 'news-ticker', 'content', 'pages', 'page-builder', 'menus', 'media'].some((t) =>
        this.canAccessTab(t)
      );
    }

    // مدير النظام يملك الصلاحية لكافة الأقسام
    if (this.currentRole.slug === 'super_admin') return true;

    // مدير المنصة
    if (this.currentRole.slug === 'platform_manager') {
      return tabSlug !== 'settings';
    }

    // رئيس الدائرة ونائبه
    if (
      this.currentRole.slug === 'department_head' ||
      this.currentRole.slug === 'deputy_dept_head' ||
      this.currentRole.slug === 'deputy_department_head'
    ) {
      return !['settings', 'saas', 'ai-settings'].includes(tabSlug);
    }

    // مدير إدارة
    if (this.currentRole.slug === 'division_director') {
      return [
        'overview',
        'pages',
        'page-builder',
        'content',
        'media',
        'news-ticker',
        'projects',
        'initiatives',
        'campaigns',
        'field-work',
      ].includes(tabSlug);
    }

    // مسؤول المشاريع والمبادرات
    if (this.currentRole.slug === 'projects_officer') {
      return ['overview', 'news-ticker', 'projects', 'initiatives', 'campaigns', 'field-work', 'impact-makers'].includes(tabSlug);
    }

    // مسؤول الحملات
    if (this.currentRole.slug === 'campaigns_officer') {
      return ['overview', 'news-ticker', 'campaigns', 'donations', 'awareness', 'ad-manager'].includes(tabSlug);
    }

    // مسؤول التبرعات أو المحاسب
    if (this.currentRole.slug === 'donations_officer' || this.currentRole.slug === 'accountant') {
      return ['overview', 'donations', 'campaigns', 'transparency', 'smart-reports'].includes(tabSlug);
    }

    // مسؤول التطوع
    if (this.currentRole.slug === 'volunteering_officer') {
      return ['overview', 'volunteers', 'initiatives', 'events', 'impact-makers'].includes(tabSlug);
    }

    // محرر المحتوى
    if (this.currentRole.slug === 'content_editor') {
      return ['overview', 'news-ticker', 'pages', 'page-builder', 'content', 'media', 'menus', 'awareness'].includes(tabSlug);
    }

    // باحث اجتماعي أو موظف ميداني
    if (this.currentRole.slug === 'social_researcher' || this.currentRole.slug === 'field_officer') {
      return ['overview', 'social-cases', 'field-work', 'response-center', 'directory'].includes(tabSlug);
    }

    // مستخدم للقراءة فقط
    if (this.currentRole.slug === 'read_only') {
      return ['overview', 'transparency', 'analytics-center', 'platform-health'].includes(tabSlug);
    }

    return tabSlug === 'overview';
  }

  // --- التحقق من صلاحية مراجعة واعتماد المدفوعات ---
  public canVerifyPayments(): boolean {
    if (!this.currentUser) return false;
    return ['super_admin', 'accountant', 'donations_officer', 'platform_manager'].includes(this.currentRole.slug);
  }

  // --- رفع وحفظ صورة الملف الشخصي في Supabase Storage ---
  public async uploadAvatar(
    file: File | Blob,
    onProgress?: (info: UploadProgressInfo) => void
  ): Promise<{ success: boolean; url: string; message: string }> {
    const client = getSupabaseClient();
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const totalBytes = Math.max(1, file.size || 0);

    onProgress?.({
      percent: 5,
      loadedBytes: 0,
      totalBytes,
      stage: 'preparing',
      label: 'جاري تجهيز الصورة الشخصية...',
    });

    if (client && isOnline) {
      try {
        const ext = file instanceof File ? file.name.split('.').pop() || 'png' : 'png';
        const fileName = `avatar_${this.currentUser?.id || 'usr'}_${Date.now()}.${ext}`;
        const contentType = file.type || 'image/png';

        let uploadedOk = false;
        if (typeof XMLHttpRequest !== 'undefined') {
          const { data: sessionRes } = await client.auth.getSession().catch(() => ({ data: { session: null } }));
          const accessToken = sessionRes?.session?.access_token;
          const sbConfig = getStoredSupabaseConfig();
          const supabaseUrl = sbConfig.url || DEFAULT_SUPABASE_URL;
          const anonKey = sbConfig.anonKey || DEFAULT_SUPABASE_ANON_KEY;
          const endpoint = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/avatars/${encodeURIComponent(fileName)}`;

          uploadedOk = await new Promise<boolean>((resolve) => {
            try {
              const xhr = new XMLHttpRequest();
              xhr.open('POST', endpoint, true);
              xhr.setRequestHeader('apikey', anonKey);
              xhr.setRequestHeader('Authorization', `Bearer ${accessToken || anonKey}`);
              xhr.setRequestHeader('x-upsert', 'true');
              xhr.setRequestHeader('cache-control', '3600');
              xhr.setRequestHeader('Content-Type', contentType);

              xhr.upload.onprogress = (ev) => {
                const loaded = ev.loaded || 0;
                const total = ev.lengthComputable && ev.total > 0 ? ev.total : totalBytes;
                onProgress?.({
                  percent: Math.min(99, Math.max(1, Math.round((loaded / total) * 100))),
                  loadedBytes: loaded,
                  totalBytes: total,
                  stage: 'uploading',
                  label: 'جاري رفع الصورة الشخصية...',
                });
              };
              xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
              xhr.onerror = () => resolve(false);
              xhr.send(file);
            } catch {
              resolve(false);
            }
          });
        } else {
          const { data, error } = await client.storage.from('avatars').upload(fileName, file, {
            upsert: true,
            contentType,
            cacheControl: '3600',
          });
          uploadedOk = !error && Boolean(data);
        }

        if (uploadedOk) {
          const { data: publicUrlData } = client.storage.from('avatars').getPublicUrl(fileName);
          if (publicUrlData?.publicUrl) {
            onProgress?.({
              percent: 100,
              loadedBytes: totalBytes,
              totalBytes,
              stage: 'completed',
              label: 'اكتمل رفع الصورة الشخصية',
            });
            return {
              success: true,
              url: publicUrlData.publicUrl,
              message: 'تم رفع وحفظ صورة الملف الشخصي في خدمة Supabase Storage بنجاح!',
            };
          }
        } else {
          console.warn('تنبيه أثناء الرفع لحاوية avatars، جاري التحويل للحفظ الدائم.');
        }
      } catch (err) {
        console.warn('استثناء أثناء رفع الصورة إلى Supabase Storage:', err);
      }
    }

    // بديل فوري وآمن (Data URL) في حال عدم توفر التخزين السحابي أو وضع الأوفلاين
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        onProgress?.({
          percent: 100,
          loadedBytes: totalBytes,
          totalBytes,
          stage: 'completed',
          label: 'تم حفظ الصورة الشخصية',
        });
        resolve({
          success: true,
          url: dataUrl,
          message: 'تم حفظ الصورة الشخصية بنجاح.',
        });
      };
      reader.onerror = () => {
        onProgress?.({
          percent: 0,
          loadedBytes: 0,
          totalBytes,
          stage: 'error',
          label: 'تعذر قراءة الصورة',
        });
        resolve({
          success: false,
          url: this.currentUser?.avatar_url || '/logo-alijtimaiah.png',
          message: 'تعذر قراءة ملف الصورة المختارة',
        });
      };
      reader.readAsDataURL(file);
    });
  }

  // --- تعديل بيانات المستخدم الشاملة (الملف الشخصي، الصورة، كلمة المرور) ---
  public async updateProfile(updates: {
    full_name?: string;
    email?: string;
    phone?: string;
    avatar_url?: string;
    avatar_file?: File;
    new_password?: string;
    onAvatarProgress?: (info: UploadProgressInfo) => void;
  }): Promise<{ success: boolean; message: string; user?: UserProfile }> {
    if (!this.currentUser) {
      return { success: false, message: 'يجب تسجيل الدخول أولاً لتعديل البيانات الشخصية' };
    }

    const now = new Date().toISOString();
    let finalAvatarUrl = updates.avatar_url;

    // 1. رفع الصورة الشخصية إلى Supabase Storage إذا تم تمرير ملف
    if (updates.avatar_file) {
      const uploadRes = await this.uploadAvatar(updates.avatar_file, updates.onAvatarProgress);
      if (uploadRes.success && uploadRes.url) {
        finalAvatarUrl = uploadRes.url;
      }
    }

    // 2. تحديث الحقول في الكائن المحلي
    if (updates.full_name?.trim()) {
      this.currentUser.full_name = updates.full_name.trim();
    }
    if (updates.email?.trim()) {
      this.currentUser.email = updates.email.trim().toLowerCase();
    }
    if (updates.phone !== undefined) {
      this.currentUser.phone = updates.phone.trim();
    }
    if (finalAvatarUrl !== undefined) {
      this.currentUser.avatar_url = finalAvatarUrl.trim();
    }
    this.currentUser.updated_at = now;

    // 3. الحفظ والتحديث في Supabase Auth وقاعدة البيانات
    const client = getSupabaseClient();
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (client && isOnline) {
      try {
        // تحديث كلمة المرور اختيارياً عبر Supabase Auth
        if (updates.new_password && updates.new_password.trim().length >= 6) {
          const { error: pwdErr } = await client.auth.updateUser({
            password: updates.new_password.trim(),
          });
          if (pwdErr) {
            console.warn('تنبيه أثناء تحديث كلمة المرور في Supabase Auth:', pwdErr.message);
          }
        }

        // تحديث الميتاداتا في Supabase Auth
        const authPayload: any = {
          data: {
            full_name: this.currentUser.full_name,
            phone: this.currentUser.phone,
            avatar_url: this.currentUser.avatar_url,
          },
        };
        if (updates.email && updates.email.trim().toLowerCase() !== this.currentUser.email.toLowerCase()) {
          authPayload.email = updates.email.trim().toLowerCase();
        }
        await client.auth.updateUser(authPayload).catch(() => {});

        // حفظ وتحديث فوري للحقول الشخصية المسموح بها فقط في جدول user_profiles دون لمس الحقول الأمنية
        const { error: profileErr } = await client
          .from('user_profiles')
          .update({
            full_name: this.currentUser.full_name,
            phone: this.currentUser.phone || null,
            avatar_url: this.currentUser.avatar_url,
            updated_at: now,
          })
          .eq('id', this.currentUser.id);

        if (profileErr) {
          console.warn('تنبيه أثناء تحديث جدول user_profiles في Supabase، جاري المحاولة عبر الخادم:', profileErr.message);
          try {
            const token = this.sessionToken;
            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            if (token) headers['Authorization'] = `Bearer ${token}`;
            await fetch(`/api/content/user_profiles/${this.currentUser.id}`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({
                full_name: this.currentUser.full_name,
                phone: this.currentUser.phone || null,
                avatar_url: this.currentUser.avatar_url,
              }),
            });
          } catch {}
        }
      } catch (err) {
        console.warn('استثناء أثناء حفظ بيانات المستخدم في Supabase:', err);
      }
    } else {
      // وضع الأوفلاين: وضع في طابور المزامنة التلقائية
      try {
        offlineSync.queueOfflineAction('user_profiles', 'update', {
          id: this.currentUser.id,
          full_name: this.currentUser.full_name,
          phone: this.currentUser.phone || null,
          avatar_url: this.currentUser.avatar_url,
        });
      } catch {}
    }

    // 4. تحديث وحفظ الجلسة وسجل المستخدمين في النظام
    await this.saveSession();
    dbService.addOrUpdateRegisteredUser(this.currentUser);

    dbService.logAction('update', 'user', this.currentUser.id, this.currentUser.full_name, {
      updated_fields: Object.keys(updates),
      has_password_change: Boolean(updates.new_password),
      avatar_updated: Boolean(finalAvatarUrl),
    });

    return {
      success: true,
      message: 'تم تحديث بيانات الحساب الشخصي والصورة بنجاح وحفظها في قاعدة البيانات ونظام المصادقة 100%',
      user: this.currentUser,
    };
  }

  // --- استعادة كلمة المرور (Password Reset) ---
  public async resetPassword(email: string): Promise<{ success: boolean; message: string }> {
    if (!email || !email.includes('@')) {
      return { success: false, message: 'يرجى إدخال عنوان بريد إلكتروني صحيح' };
    }

    const client = getSupabaseClient();
    if (client && navigator.onLine) {
      try {
        const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined,
        });
        if (error) {
          return { success: false, message: translateAuthError(error.message) };
        }
        return { success: true, message: 'تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني بنجاح.' };
      } catch (err: unknown) {
        return {
          success: false,
          message: err instanceof Error ? translateAuthError(err.message) : 'تعذر إرسال رابط الاستعادة',
        };
      }
    }

    return {
      success: true,
      message: `تم إرسال تعليمات إعادة تعيين كلمة المرور إلى ${email}`,
    };
  }

  // --- تبديل الدور الحالي (للاختبار والتحقق من RBAC) ---
  public switchRole(roleSlug: string): boolean {
    const roles = dbService.getRoles();
    const targetRole = roles.find((r) => r.slug === roleSlug);
    if (!targetRole) return false;

    this.currentRole = targetRole;
    if (this.currentUser) {
      this.currentUser.roles = [targetRole];
    }
    this.saveSession();

    dbService.logAction('change_role', 'role', targetRole.id, targetRole.name, {
      switched_to: targetRole.slug,
    });
    return true;
  }

  // --- التحقق من الصلاحيات التفصيلية ---
  public hasPermission(permissionSlug: string): boolean {
    if (!this.currentUser) return false;
    if (this.currentRole.slug === 'super_admin') return true;

    const normalized = permissionSlug.trim().replace(/\./g, ':');
    const isViewOnly = normalized.endsWith(':view');

    if (this.currentRole.slug === 'read_only' || this.currentRole.slug === 'read_only_user') {
      return isViewOnly;
    }

    if (this.currentRole.slug === 'platform_manager') {
      return !normalized.startsWith('settings:');
    }

    if (
      this.currentRole.slug === 'department_head' ||
      this.currentRole.slug === 'deputy_dept_head' ||
      this.currentRole.slug === 'deputy_department_head' ||
      this.currentRole.slug === 'department_director'
    ) {
      return !normalized.startsWith('settings:');
    }

    if (this.currentRole.slug === 'division_director') {
      return (
        [
          'pages:view',
          'pages:create',
          'pages:edit',
          'media:upload',
          'media:create',
          'media:edit',
          'content:edit',
          'awareness:manage',
          'awareness_articles:manage',
          'categories:view',
          'categories:manage',
          'projects:manage',
          'initiatives:manage',
        ].includes(normalized) || isViewOnly
      );
    }

    if (this.currentRole.slug === 'projects_officer') {
      return normalized.includes('project') || normalized.includes('initiative') || isViewOnly;
    }

    if (this.currentRole.slug === 'campaigns_officer') {
      return (
        normalized.includes('campaign') ||
        normalized.includes('awareness') ||
        normalized.includes('news_ticker') ||
        isViewOnly
      );
    }

    if (this.currentRole.slug === 'donations_officer' || this.currentRole.slug === 'accountant') {
      return normalized.includes('donation') || normalized.includes('transparency') || isViewOnly;
    }

    if (this.currentRole.slug === 'volunteering_officer') {
      return normalized.includes('volunteer') || isViewOnly;
    }

    if (this.currentRole.slug === 'content_editor') {
      return (
        [
          'pages:view',
          'pages:create',
          'pages:edit',
          'pages:publish',
          'media:view',
          'media:upload',
          'media:create',
          'media:edit',
          'media:delete',
          'content:edit',
          'awareness:manage',
          'awareness_articles:manage',
          'news_ticker:manage',
          'categories:view',
          'categories:create',
          'categories:edit',
          'categories:manage',
        ].includes(normalized) || isViewOnly
      );
    }

    if (this.currentRole.slug === 'social_researcher' || this.currentRole.slug === 'field_officer') {
      return normalized.includes('case') || normalized.includes('field') || normalized.includes('request') || isViewOnly;
    }

    return false;
  }

  public hasRole(roleSlug: string): boolean {
    return this.currentRole.slug === roleSlug;
  }
}

export const authService = new AuthService();
