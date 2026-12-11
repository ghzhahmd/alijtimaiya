/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * جلب بيانات المتطوع المسجل للتعبئة التلقائية الآمنة دون اختلاق أو تخمين
 */

import { authService } from '../services/auth';
import { getSupabaseClient } from '../services/supabase';

export interface ApplicantPrefillData {
  isAuthenticated: boolean;
  userId: string | null;
  fullName: string;
  phone: string;
  email: string;
  gender: 'male' | 'female' | '';
  nationality: string;
  city: string;
}

function normalizeRecordedGender(val: unknown): 'male' | 'female' | '' {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'male' || s === 'm' || s === 'ذكر') return 'male';
  if (s === 'female' || s === 'f' || s === 'أنثى' || s === 'انثى') return 'female';
  return '';
}

export async function fetchAuthenticatedApplicantPrefill(): Promise<ApplicantPrefillData> {
  const empty: ApplicantPrefillData = {
    isAuthenticated: false,
    userId: null,
    fullName: '',
    phone: '',
    email: '',
    gender: '',
    nationality: '',
    city: '',
  };

  try {
    let state = authService.getState();
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    const sb = getSupabaseClient();
    let sessionUser: any = null;

    if (sb && isOnline) {
      try {
        const refreshed = await authService.refreshCurrentUserProfile();
        if (refreshed) {
          state = authService.getState();
        }
        const { data: sessionData } = await sb.auth.getSession();
        sessionUser = sessionData?.session?.user || null;
      } catch {
        // المتابعة بالبيانات المحلية الموثقة للجلسة الحالية إن تعذر الاتصال
      }
    } else if (sb) {
      try {
        const { data: sessionData } = await sb.auth.getSession();
        sessionUser = sessionData?.session?.user || null;
      } catch {}
    }

    const user = state.user;
    const userId = user?.id || sessionUser?.id || null;
    if (!userId) {
      return empty;
    }

    const meta = (sessionUser?.user_metadata || {}) as Record<string, any>;
    const fullName = String(
      user?.full_name || meta.full_name || meta.name || ''
    ).trim();
    const phone = String(
      user?.phone || sessionUser?.phone || meta.phone || ''
    ).trim();
    const email = String(
      user?.email || sessionUser?.email || meta.email || ''
    ).trim();
    const gender = normalizeRecordedGender(meta.gender);
    const nationality = String(meta.nationality || '').trim();
    const city = String(meta.city || meta.governorate || '').trim();

    return {
      isAuthenticated: true,
      userId,
      fullName,
      phone,
      email,
      gender,
      nationality,
      city,
    };
  } catch {
    return empty;
  }
}
