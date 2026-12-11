/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * إعدادات وقالب تصميم شهادة التطوع الرسمية والتوقيع المعتمد - منصة الاجتماعية
 */

export interface VolunteerCertificateTemplateConfig {
  header_subtitle: string;
  certificate_title: string;
  badge_label: string;
  intro_text: string;
  completion_text: string;
  footer_note: string;
  closing_title: string;
  signer_name: string;
  signer_title: string;
  signature_image_url: string;
  updated_at?: string;
}

export const DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE: VolunteerCertificateTemplateConfig = {
  header_subtitle: '',
  certificate_title: 'شهادة شكر وتقدير تطوعية',
  badge_label: 'وثيقة عطاء معتمدة',
  intro_text: 'تُشيد إدارة التطوع والعمل المجتمعي وتُقرّ بأن المتطوع / المتطوعة:',
  completion_text: 'قد أتمّ بنجاح والتزام مهام المشاركة التطوعية في:',
  footer_note: 'تم التحقق والاعتماد إلكترونياً ضمن منظومة التطوع الرسمية',
  closing_title: 'إدارة التطوع والعطاء',
  signer_name: '',
  signer_title: 'مدير إدارة التطوع والعمل المجتمعي',
  signature_image_url: '',
};

export function sanitizeCertificateSignatureUrl(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (/^javascript:/i.test(clean) || /^vbscript:/i.test(clean)) return '';
  if (
    /^https?:\/\//i.test(clean) ||
    clean.startsWith('/') ||
    /^data:image\/(png|jpeg|jpg|webp|svg\+xml|gif);base64,/i.test(clean)
  ) {
    return clean;
  }
  if (
    /^data:image\/svg\+xml;(?:utf8|charset=utf-8),/i.test(clean) &&
    !/<script|on[a-z]+\s*=|javascript:/i.test(clean)
  ) {
    return clean;
  }
  return '';
}

export function resolveVolunteerCertificateTemplate(
  raw?: Partial<VolunteerCertificateTemplateConfig> | null
): VolunteerCertificateTemplateConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const strOrDefault = (val: unknown, fallback: string, allowEmpty = false): string => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim();
    if (!trimmed) return allowEmpty ? '' : fallback;
    return trimmed;
  };

  return {
    header_subtitle: strOrDefault(src.header_subtitle, DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE.header_subtitle, true),
    certificate_title: strOrDefault(src.certificate_title, DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE.certificate_title),
    badge_label: strOrDefault(src.badge_label, DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE.badge_label),
    intro_text: strOrDefault(src.intro_text, DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE.intro_text),
    completion_text: strOrDefault(src.completion_text, DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE.completion_text),
    footer_note: strOrDefault(src.footer_note, DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE.footer_note),
    closing_title: strOrDefault(src.closing_title, DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE.closing_title),
    signer_name: strOrDefault(src.signer_name, DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE.signer_name, true),
    signer_title: strOrDefault(src.signer_title, DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE.signer_title, true),
    signature_image_url: sanitizeCertificateSignatureUrl(src.signature_image_url),
    updated_at: typeof src.updated_at === 'string' ? src.updated_at : undefined,
  };
}

export function formatCertificateTemplateText(text: string, platformName: string): string {
  return String(text || '').replace(/\{platform\}/gi, platformName || 'منصة الاجتماعية');
}
