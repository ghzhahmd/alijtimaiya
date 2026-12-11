/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * نظام التحقق الصارم من البريد الإلكتروني ومنع الحسابات الوهمية والمؤقتة (Disposable Email Validation)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

// قائمة شاملة بالنطاقات المزودة لخدمات البريد المؤقت والوهمي (Disposable / Temporary Email Providers)
const DISPOSABLE_EMAIL_DOMAINS = new Set<string>([
  'tempmail.com',
  'temp-mail.org',
  'temp-mail.io',
  'temp-mail.care',
  'tempmailo.com',
  'tempail.com',
  'tempr.email',
  'tempmailgen.com',
  '10minutemail.com',
  '10minutemail.net',
  '10mail.org',
  'mailinator.com',
  'guerrillamail.com',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamail.info',
  'guerrillamail.biz',
  'guerrillamail.de',
  'guerrillamailblock.com',
  'sharklasers.com',
  'grr.la',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'cool.fr.nf',
  'courriel.fr.nf',
  'moncourrier.fr.nf',
  'monemail.fr.nf',
  'monmail.fr.nf',
  'throwawaymail.com',
  'trashmail.com',
  'trashmail.net',
  'trashmail.me',
  'trashmail.ws',
  'trashmail.org',
  'dispostable.com',
  'getairmail.com',
  'mohmal.com',
  'mohmal.im',
  'mohmal.in',
  'fakemailgenerator.com',
  'fakemail.net',
  'fakeemail.net',
  'fakeinbox.com',
  'fakeinbox.net',
  'crazymailing.com',
  'crazymailing.org',
  'emailondeck.com',
  'burnermail.io',
  'generator.email',
  'inboxkitten.com',
  'mytemp.email',
  'mytempemail.com',
  'nada.ltd',
  'getnada.com',
  'dropmail.me',
  'disposablemail.com',
  'harakirimail.com',
  'spamgourmet.com',
  'jetable.org',
  'maildrop.cc',
  'mintemail.com',
  'mailnesia.com',
  'armyspy.com',
  'cuvox.de',
  'dayrep.com',
  'fleckens.hu',
  'gustr.com',
  'jourrapide.com',
  'rhyta.com',
  'superrito.com',
  'teleworm.us',
  'einrot.com',
  'discard.email',
  'discardmail.com',
  'spambox.us',
  'trashymail.com',
  'pokemail.net',
  'spam4.me',
  'binkmail.com',
  'safetymail.info',
  'mailcatch.com',
  'inboxbear.com',
  'emailfake.com',
  'mailforspam.com',
  'throwaway.email',
  'trash-mail.at',
  'trashmail.at',
  'tempinbox.com',
  'incognitotmail.org',
]);

// كلمات دلالية تكشف النطاقات المولدة تلقائياً للبريد المؤقت
const SUSPICIOUS_DOMAIN_KEYWORDS = [
  'tempmail',
  'temp-mail',
  'throwaway',
  'disposable',
  'trashmail',
  'fakeinbox',
  'fakemail',
  '10minute',
  'burnermail',
  'mohmal',
  'spambox',
  'dispostable',
  'mailinator',
];

export interface EmailValidationResult {
  isValid: boolean;
  error?: string;
  normalizedEmail?: string;
  isDisposable?: boolean;
}

/**
 * فحص ما إذا كان النطاق ينتمي لمزود بريد مؤقت أو وهمي
 */
export function isDisposableEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const parts = email.trim().toLowerCase().split('@');
  if (parts.length !== 2) return false;
  const domain = parts[1];

  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return true;
  }

  // فحص الكلمات المفتاحية في النطاق
  for (const keyword of SUSPICIOUS_DOMAIN_KEYWORDS) {
    if (domain.includes(keyword)) {
      return true;
    }
  }

  return false;
}

/**
 * التحقق الصارم والشامل من صحة البريد الإلكتروني
 * ١. التأكد من عدم الفراغ
 * ٢. التحقق من البنية والصيغة الرسمية المعتمدة (RFC Standard)
 * ٣. منع عناوين البريد المؤقتة والوهمية (Disposable Emails)
 * ٤. التأكد من احتواء النطاق على امتداد سليم لا يقل عن حرفين
 */
export function validateEmail(email: string): EmailValidationResult {
  const normalized = (email || '').trim().toLowerCase();

  if (!normalized) {
    return {
      isValid: false,
      error: 'يرجى إدخال البريد الإلكتروني',
    };
  }

  // فحص الطول الإجمالي
  if (normalized.length < 5 || normalized.length > 254) {
    return {
      isValid: false,
      error: 'طول البريد الإلكتروني غير صالح (يجب أن يكون بين 5 و 254 حرفاً)',
    };
  }

  // فحص الصيغة الأساسية (RFC 5322 Compliant Regex)
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  if (!emailRegex.test(normalized)) {
    return {
      isValid: false,
      error: 'صيغة البريد الإلكتروني غير صحيحة. يرجى التأكد من كتابة البريد بصيغة سليمة (مثال: name@domain.com)',
    };
  }

  const parts = normalized.split('@');
  if (parts.length !== 2) {
    return {
      isValid: false,
      error: 'صيغة البريد الإلكتروني غير مكتملة',
    };
  }

  const [localPart, domain] = parts;

  // فحص الجزء المحلي
  if (localPart.length === 0 || localPart.length > 64) {
    return {
      isValid: false,
      error: 'اسم المستخدم في البريد الإلكتروني غير صالح',
    };
  }

  if (localPart.startsWith('.') || localPart.endsWith('.') || localPart.includes('..')) {
    return {
      isValid: false,
      error: 'لا يمكن أن يحتوي البريد الإلكتروني على نقاط متتالية أو يبدأ بنقطة',
    };
  }

  // فحص امتداد النطاق (TLD)
  const domainParts = domain.split('.');
  if (domainParts.length < 2) {
    return {
      isValid: false,
      error: 'نطاق البريد الإلكتروني غير مكتمل (يجب أن ينتهي بامتداد معتمد مثل .com أو .org)',
    };
  }

  const tld = domainParts[domainParts.length - 1];
  if (!tld || tld.length < 2 || !/^[a-zA-Z]+$/.test(tld)) {
    return {
      isValid: false,
      error: 'امتداد نطاق البريد الإلكتروني غير صالح',
    };
  }

  // فحص البريد المؤقت والوهمي (Disposable Email Prevention)
  if (isDisposableEmail(normalized)) {
    return {
      isValid: false,
      isDisposable: true,
      error: 'عذراً، يُمنع منعاً باتاً استخدام عناوين البريد الإلكتروني المؤقتة أو الوهمية (Disposable Emails). يرجى استخدام بريد إلكتروني شخصي أو مؤسسي حقيقي وموثوق.',
    };
  }

  return {
    isValid: true,
    normalizedEmail: normalized,
  };
}
