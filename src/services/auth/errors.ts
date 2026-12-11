/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * ترجمة ومعالجة رسائل أخطاء Supabase Auth إلى اللغة العربية الفصحى السلسة
 */

export function translateAuthError(errMsg: string): string {
  if (!errMsg) return 'حدث خطأ أثناء المصادقة، يرجى إعادة المحاولة.';
  const lower = errMsg.toLowerCase();

  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_grant') ||
    lower.includes('user not found') ||
    lower.includes('invalid email or password')
  ) {
    return 'بيانات تسجيل الدخول غير صحيحة، يرجى التأكد من البريد الإلكتروني وكلمة المرور.';
  }
  if (lower.includes('email not confirmed')) {
    return 'البريد الإلكتروني غير مؤكد بعد. يرجى مراجعة رسائل بريدك الإلكتروني لتأكيد التسجيل.';
  }
  if (
    lower.includes('user already registered') ||
    lower.includes('already exists') ||
    lower.includes('email address is already in use')
  ) {
    return 'هذا البريد الإلكتروني مسجل بالفعل، يرجى تسجيل الدخول أو طلب استعادة كلمة المرور.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return 'كلمة المرور ضعيفة، يجب أن تتكون من 6 أحرف أو أرقام على الأقل.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'تم تجاوز الحد الأقصى للمحاولات، يرجى الانتظار قليلاً قبل المحاولة مجدداً.';
  }
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('connection')) {
    return 'تعذر الاتصال بالخادم، يرجى التأكد من اتصالك بالإنترنت.';
  }
  if (lower.includes('popup closed') || lower.includes('cancelled')) {
    return 'تم إلغاء عملية تسجيل الدخول بواسطة النافذة المنبثقة.';
  }
  if (lower.includes('not initialized') || lower.includes('is not initialized')) {
    return 'خدمة المصادقة السحابية (Supabase) غير مهيأة بعد، يرجى ضبط الرابط ومفتاح الوصول في إعدادات المنصة.';
  }
  return errMsg;
}
