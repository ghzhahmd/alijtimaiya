/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * أداة التحقق الآمن من روابط الملفات والمرفقات - منصة الاجتماعية
 */

const SAFE_DATA_MIME_PREFIXES = [
  'data:application/pdf;',
  'data:image/png;',
  'data:image/jpeg;',
  'data:image/jpg;',
  'data:image/webp;',
  'data:image/gif;',
  'data:text/plain;',
  'data:text/csv;',
  'data:application/msword;',
  'data:application/vnd.',
];

export function sanitizeSafeFileUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '/logo-reform.svg') return null;

  // السماح بالمسارات المحلية داخل الموقع (باستثناء // protocol-relative)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  // السماح بروابط HTTP/HTTPS الموثوقة فقط
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // ليست URL قياسية، نفحص بادئات data الآمنة
  }

  const lower = trimmed.toLowerCase();
  if (SAFE_DATA_MIME_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return trimmed;
  }

  return null;
}

export function triggerSafeFileDownload(url: string, fallbackFileName = 'document'): boolean {
  const safeUrl = sanitizeSafeFileUrl(url);
  if (!safeUrl || typeof document === 'undefined') return false;

  const anchor = document.createElement('a');
  anchor.href = safeUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  if (safeUrl.startsWith('data:')) {
    anchor.download = fallbackFileName;
  }
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return true;
}
