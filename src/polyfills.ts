/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * واجهات التوافق البرمجية للمتصفحات القديمة (Polyfills for Older Browsers)
 * منصة الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

// 1. globalThis polyfill
if (typeof globalThis === 'undefined') {
  (window as unknown as { globalThis: Window }).globalThis = window;
}

// 2. Object.hasOwn polyfill
if (typeof Object.hasOwn !== 'function') {
  Object.hasOwn = function (obj: object, prop: PropertyKey): boolean {
    return Object.prototype.hasOwnProperty.call(obj, prop);
  };
}

// 3. Array.prototype.at polyfill
if (!Array.prototype.at) {
  Array.prototype.at = function (n: number) {
    n = Math.trunc(n) || 0;
    if (n < 0) n += this.length;
    if (n < 0 || n >= this.length) return undefined;
    return this[n];
  };
}

// 4. String.prototype.replaceAll polyfill
if (!String.prototype.replaceAll) {
  (String.prototype as any).replaceAll = function (str: any, newStr: any): string {
    if (Object.prototype.toString.call(str).toLowerCase() === '[object regexp]') {
      return this.replace(str as RegExp, newStr);
    }
    return this.replace(new RegExp(String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), newStr);
  };
}

// 5. Promise.allSettled polyfill
if (!Promise.allSettled) {
  Promise.allSettled = function <T>(promises: Iterable<T | PromiseLike<T>>): Promise<PromiseSettledResult<Awaited<T>>[]> {
    return Promise.all(
      Array.from(promises).map((p) =>
        Promise.resolve(p).then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason })
        )
      )
    );
  };
}

// 6. Safe structuredClone polyfill
if (typeof structuredClone === 'undefined') {
  (window as unknown as { structuredClone: <T>(val: T) => T }).structuredClone = function <T>(val: T): T {
    try {
      return JSON.parse(JSON.stringify(val));
    } catch {
      return val;
    }
  };
}

// 7. Fallback Clipboard copy helper for older Android/iOS WebViews
export function copyToClipboardFallback(text: string): boolean {
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.top = '-9999px';
    textArea.style.left = '-9999px';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    return successful;
  } catch (err) {
    console.warn('Fallback copy error:', err);
    return false;
  }
}

export async function copyTextSafely(text: string): Promise<boolean> {
  if (navigator?.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback if clipboard API fails (e.g. non-HTTPS iframe or older WebView permissions)
      return copyToClipboardFallback(text);
    }
  }
  return copyToClipboardFallback(text);
}
