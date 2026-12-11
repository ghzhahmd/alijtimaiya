/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * تعريفات وأنواع المصادقة والصلاحيات - منصة الاجتماعية
 */

import { Role, UserProfile } from '../../types/database';

export const AUTH_USER_KEY = 'al_ijtimaiah_auth_user';
export const OFFLINE_SESSION_KEY = 'active_admin_session';

export interface AuthState {
  user: UserProfile | null;
  role: Role;
  isAuthenticated: boolean;
  isOfflineMode?: boolean;
}

export const DEFAULT_SUPER_ADMIN_ROLE: Role = {
  id: 'role-super-admin',
  name: 'مدير النظام',
  slug: 'super_admin',
  description: 'كامل الصلاحيات الفنية والإدارية والتحكم في إعدادات المنصة وقاعدة البيانات',
  is_system: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export const DEFAULT_REGULAR_USER_ROLE: Role = {
  id: 'role-regular-user',
  name: 'مستخدم عادي',
  slug: 'regular_user',
  description: 'مستخدم عام غير مخول بالدخول للوحة التحكم الإدارية',
  is_system: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};
