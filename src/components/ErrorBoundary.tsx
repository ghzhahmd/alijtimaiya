/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * حاجز حماية الأخطاء ومكافحة الشاشة البيضاء (Error Boundary Component)
 * منصة الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[الاجتماعية] خطأ غير معالج تم التقاطه في ErrorBoundary:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gradient-to-br from-[#0742b5] via-[#06328a] to-[#05276b] text-white flex items-center justify-center p-4 font-sans text-right" dir="rtl">
          <div className="max-w-md w-full bg-[#083ca3]/90 border border-blue-400/35 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#0956e8] border border-[#e5b842]/50 flex items-center justify-center mx-auto text-blue-200 shadow-md overflow-hidden p-1">
              <img src="/logo-alijtimaiah.png" alt="الاجتماعية" className="w-full h-full object-contain rounded-xl" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            </div>

            <div className="space-y-2">
              <h2 className="text-lg font-black text-white">حدث خطأ غير متوقع أثناء عرض الصفحة</h2>
              <p className="text-xs text-blue-100 leading-relaxed">
                تم التقاط الخطأ بأمان للحفاظ على استقرار التطبيق ومنع تجمد الشاشة. يمكنك إعادة تحميل الصفحة أو العودة للرئيسية.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 px-4 py-2.5 bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-md border border-blue-300/30"
              >
                إعادة تحميل الصفحة
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="flex-1 px-4 py-2.5 bg-[#05276b] hover:bg-[#06328a] text-blue-100 text-xs font-bold rounded-xl transition cursor-pointer border border-blue-400/30"
              >
                العودة للرئيسية
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
