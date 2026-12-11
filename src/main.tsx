/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * نقطة الدخول الرئيسية - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

// استيراد واجهات التوافق للمتصفحات القديمة أولاً
import './polyfills';

import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

// التعافي التلقائي عند تحديث حزم Vite لتفادي أخطاء ChunkLoadError على الهواتف القديمة
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    console.warn('[الاجتماعية] رصد تغيير في حزم البناء الجديدة، جاري تحديث الصفحة...', event);
    window.location.reload();
  });
}

// تسجيل Service Worker للأجهزة مع معالجة آمنة للأخطاء
if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('تعذر تسجيل ServiceWorker:', err);
    });
  });
}

const rootElement = document.getElementById('root');
if (rootElement) {
  try {
    const root = createRoot(rootElement);
    root.render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    );
    // وسم إتمام التحميل بنجاح لمنع إظهار واجهة الخطأ البديلة
    if (typeof window !== 'undefined') {
      (window as unknown as { __APP_MOUNTED__: boolean }).__APP_MOUNTED__ = true;
    }
  } catch (err) {
    console.error('[الاجتماعية] خطأ أثناء إنشاء جذر التطبيق:', err);
  }
}
