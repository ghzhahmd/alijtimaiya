/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * عرض الصفحات الديناميكية العامة - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Send,
  FileText,
  Compass,
  Target,
  ShieldCheck,
  Sparkles,
  Layers,
  Award,
  ChevronLeft,
  Mail,
  AlertCircle,
  Copy,
  Check,
} from 'lucide-react';
import { dbService } from '../../services/db';
import { dbPhase2 } from '../../services/db_phase2';
import { authService } from '../../services/auth';
import { validateEmail } from '../../utils/emailValidator';
import { EmptyState } from '../../components/EmptyState';
import { RichTextTokens } from '../../components/RichTextTokens';
import { PrivacyNoticeLink } from '../../components/PrivacyNoticeLink';
import {
  extractVimeoEmbedUrl,
  extractYouTubeEmbedUrl,
  getEditorialSectionMeta,
  isSafeMediaUrl,
  resolveArticleCoverImage,
} from '../../utils/editorialContent';
import { Page, PageBlock } from '../../types/database';
import { resolveContentTypeDisplayMeta } from '../../utils/contentTypeHelpers';

interface DynamicPageViewProps {
  slug: string;
  onNavigate: (path: string) => void;
}

function resolveFontStyle(font?: unknown): string | undefined {
  const f = typeof font === 'string' ? font.trim() : '';
  return f ? `'${f}', system-ui, sans-serif` : undefined;
}

function resolveSizeStyle(size?: unknown): string | undefined {
  const s = typeof size === 'string' ? size.trim() : '';
  return s && s !== 'default' ? s : undefined;
}

function resolveColorStyle(color?: unknown): string | undefined {
  const c = typeof color === 'string' ? color.trim() : '';
  return c ? c : undefined;
}

function getSubheadingMeta(line: string): { icon: React.ElementType; badgeClass: string; accentBorder: string } {
  const clean = line.trim();
  if (clean.includes('رسالتنا') || clean.includes('الرسالة')) {
    return {
      icon: Target,
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      accentBorder: 'border-r-blue-600',
    };
  }
  if (clean.includes('أركان') || clean.includes('ركائز') || clean.includes('مبادئ') || clean.includes('قيم')) {
    return {
      icon: ShieldCheck,
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      accentBorder: 'border-r-amber-500',
    };
  }
  if (clean.includes('رؤيتنا') || clean.includes('رؤية')) {
    return {
      icon: Compass,
      badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
      accentBorder: 'border-r-blue-700',
    };
  }
  return {
    icon: Layers,
    badgeClass: 'bg-slate-100 text-blue-700 border-slate-200',
    accentBorder: 'border-r-blue-600',
  };
}

export const DynamicPageView: React.FC<DynamicPageViewProps> = ({ slug, onNavigate }) => {
  const [page, setPage] = useState<Page | null>(() => dbService.getPageBySlug(slug));

  useEffect(() => {
    setPage(dbService.getPageBySlug(slug));
    dbService.syncAllFromSupabase().catch(() => {});

    const handlePagesUpdate = () => {
      setPage(dbService.getPageBySlug(slug));
    };

    window.addEventListener('al_ijtimaiah_pages_updated', handlePagesUpdate);
    window.addEventListener('al_ijtimaiah_menus_updated', handlePagesUpdate);
    window.addEventListener('al_ijtimaiah_db_updated', handlePagesUpdate);
    window.addEventListener('al_ijtimaiah_settings_updated', handlePagesUpdate);
    return () => {
      window.removeEventListener('al_ijtimaiah_pages_updated', handlePagesUpdate);
      window.removeEventListener('al_ijtimaiah_menus_updated', handlePagesUpdate);
      window.removeEventListener('al_ijtimaiah_db_updated', handlePagesUpdate);
      window.removeEventListener('al_ijtimaiah_settings_updated', handlePagesUpdate);
    };
  }, [slug]);

  useEffect(() => {
    if (!page?.title?.trim() || typeof document === 'undefined') return;
    const settings = dbService.getSettings();
    const platformName = settings?.value?.name || 'الاجتماعية';
    document.title = `${page.title.trim()} | ${platformName}`;
    return () => {
      const s = dbService.getSettings();
      const baseTitle = s?.value?.meta_title || `${s?.value?.name || 'الاجتماعية'}${s?.value?.motto ? ` | ${s.value.motto}` : ''}`;
      if (baseTitle) document.title = baseTitle;
    };
  }, [page?.title, page?.slug]);

  // حالة نموذج التواصل إذا وُجد في الصفحة مع التعبئة التلقائية لبيانات المستخدم المسجل
  const [formSubmitted, setFormSubmitted] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [copiedContactRef, setCopiedContactRef] = useState(false);
  const [isUserSignedIn, setIsUserSignedIn] = useState(() => Boolean(authService.getState().user));
  const [formData, setFormData] = useState(() => {
    const initialUser = authService.getState().user;
    return {
      name: initialUser?.full_name || '',
      email: initialUser?.email || '',
      phone: initialUser?.phone || '',
      subject: '',
      message: '',
    };
  });

  useEffect(() => {
    const applyUserProfile = (
      user: { full_name?: string; phone?: string; email?: string } | null | undefined
    ) => {
      setIsUserSignedIn(Boolean(user));
      if (!user) return;
      setFormData((prev) => ({
        ...prev,
        name: prev.name || user.full_name || '',
        email: prev.email || user.email || '',
        phone: prev.phone || user.phone || '',
      }));
    };

    applyUserProfile(authService.getState().user);
    const unsub = authService.subscribe((state) => applyUserProfile(state.user));
    authService.refreshCurrentUserProfile().then((user) => applyUserProfile(user));
    return () => unsub();
  }, []);

  if (!page || (page.status !== 'published' && page.slug !== 'home')) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20">
        <EmptyState
          title="الصفحة غير موجودة أو غير منشورة"
          description="الصفحة المطلوبة قد تكون قيد المراجعة أو تم نقلها."
          actionText="العودة للصفحة الرئيسية"
          onAction={() => onNavigate('/')}
        />
      </div>
    );
  }

  const pageHeaderSettings = (page.sections?.[0]?.settings || {}) as Record<string, any>;
  const pageTitleStyle: React.CSSProperties = {
    fontFamily: resolveFontStyle(pageHeaderSettings.page_title_font),
    fontSize: resolveSizeStyle(pageHeaderSettings.page_title_size),
    color: resolveColorStyle(pageHeaderSettings.page_title_color) || '#ffffff',
  };
  const pageDescStyle: React.CSSProperties = {
    fontFamily: resolveFontStyle(pageHeaderSettings.page_desc_font),
    fontSize: resolveSizeStyle(pageHeaderSettings.page_desc_size),
    color: resolveColorStyle(pageHeaderSettings.page_desc_color) || '#fde68a',
  };

  const handleCopyContactRef = async (ref: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(ref);
      } else {
        const ta = document.createElement('textarea');
        ta.value = ref;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedContactRef(true);
      setTimeout(() => setCopiedContactRef(false), 2200);
    } catch {}
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.name.trim() || !formData.subject.trim() || !formData.message.trim()) {
      setFormError('يرجى استكمال الحقول الإلزامية قبل الإرسال.');
      return;
    }

    const emailCheck = validateEmail(formData.email.trim());
    if (!emailCheck.isValid) {
      setFormError(emailCheck.error || 'يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }

    setFormLoading(true);

    try {
      // إرسال وحفظ حقيقي 100% في قاعدة بيانات Supabase
      const res = await dbService.submitContactMessage({
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        subject: formData.subject,
        message: formData.message,
      });

      if (!res.success) {
        setFormError(res.message);
        return;
      }

      setSubmittedRef(res.referenceNumber);
      setFormSubmitted(true);
    } catch (err) {
      console.error('خطأ إرسال نموذج التواصل:', err);
      setFormError('تعذر إرسال الرسالة حالياً، يرجى المحاولة مجدداً.');
    } finally {
      setFormLoading(false);
    }
  };

  const renderFormattedTextContent = (block: PageBlock) => {
    const c = (block.content || {}) as Record<string, any>;
    const rawBody = String(c.body || c.text || '');
    const showIcons = c.show_icons !== false;

    const subheadingStyle: React.CSSProperties = {
      fontFamily: resolveFontStyle(c.subheading_font),
      fontSize: resolveSizeStyle(c.subheading_size),
      color: resolveColorStyle(c.subheading_color),
    };
    const bodyStyle: React.CSSProperties = {
      fontFamily: resolveFontStyle(c.body_font),
      fontSize: resolveSizeStyle(c.body_size),
      color: resolveColorStyle(c.body_color),
      lineHeight: typeof c.line_height === 'string' && c.line_height !== 'default' ? c.line_height : undefined,
    };

    const lines = rawBody.split('\n');
    const elements: React.ReactNode[] = [];
    let currentParagraphLines: string[] = [];
    let currentListItems: { num: string; text: string }[] = [];

    const flushParagraph = (keyPrefix: string) => {
      if (currentParagraphLines.length === 0) return;
      const text = currentParagraphLines.join('\n').trim();
      currentParagraphLines = [];
      if (!text) return;
      elements.push(
        <p
          key={`p-${keyPrefix}`}
          className="text-sm sm:text-[15px] text-slate-700 leading-relaxed whitespace-pre-line"
          style={bodyStyle}
        >
          <RichTextTokens text={text} onNavigate={onNavigate} />
        </p>
      );
    };

    const flushList = (keyPrefix: string) => {
      if (currentListItems.length === 0) return;
      const items = [...currentListItems];
      currentListItems = [];
      elements.push(
        <div key={`list-${keyPrefix}`} className="grid grid-cols-1 gap-2.5 pt-1">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="flex items-start gap-3 p-3.5 sm:p-4 rounded-2xl bg-slate-50/90 hover:bg-blue-50/40 border border-slate-200/80 transition-colors"
            >
              {showIcons && (
                <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#0956e8] to-[#06328a] text-amber-300 text-xs font-black flex items-center justify-center shrink-0 shadow-xs mt-0.5 tabular-nums">
                  {item.num}
                </span>
              )}
              <span
                className="text-sm sm:text-[15px] font-medium text-slate-800 leading-relaxed flex-1"
                style={bodyStyle}
              >
                <RichTextTokens text={item.text} onNavigate={onNavigate} />
              </span>
            </div>
          ))}
        </div>
      );
    };

    lines.forEach((rawLine, index) => {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        flushParagraph(`empty-${index}`);
        flushList(`empty-${index}`);
        return;
      }

      const numberedMatch = trimmed.match(/^(\d+)[.\-)]\s+(.+)$/);
      if (numberedMatch) {
        flushParagraph(`prelist-${index}`);
        currentListItems.push({ num: numberedMatch[1], text: numberedMatch[2] });
        return;
      }

      const isSubheading =
        /^([^\n]{2,45}):$/.test(trimmed) ||
        /^(رسالتنا|أركان العمل|رؤيتنا|أهدافنا|قيمنا)[\s:：]*$/.test(trimmed);

      if (isSubheading) {
        flushParagraph(`presub-${index}`);
        flushList(`presub-${index}`);
        const cleanHeading = trimmed.replace(/[:：]+$/, '');
        const meta = getSubheadingMeta(cleanHeading);
        const SubIcon = meta.icon;
        elements.push(
          <div
            key={`sub-${index}`}
            className={`flex items-center gap-2.5 pt-4 pb-1 border-t border-slate-100 first:border-t-0 first:pt-0`}
          >
            {showIcons && (
              <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 shadow-2xs ${meta.badgeClass}`}>
                <SubIcon className="w-4 h-4" />
              </div>
            )}
            <h4
              className="text-base sm:text-lg font-black text-slate-900 tracking-tight"
              style={subheadingStyle}
            >
              {cleanHeading}
            </h4>
          </div>
        );
        return;
      }

      flushList(`postlist-${index}`);
      currentParagraphLines.push(rawLine);
    });

    flushParagraph('end');
    flushList('end');

    return <div className="space-y-4">{elements}</div>;
  };

  const renderBlock = (block: PageBlock) => {
    if (!block.is_visible) return null;
    const c = (block.content || {}) as Record<string, any>;
    const showIcons = c.show_icons !== false;

    const blockTitleStyle: React.CSSProperties = {
      fontFamily: resolveFontStyle(c.title_font),
      fontSize: resolveSizeStyle(c.title_size),
      color: resolveColorStyle(c.title_color),
    };
    const blockBodyStyle: React.CSSProperties = {
      fontFamily: resolveFontStyle(c.body_font),
      fontSize: resolveSizeStyle(c.body_size),
      color: resolveColorStyle(c.body_color),
      lineHeight: typeof c.line_height === 'string' && c.line_height !== 'default' ? c.line_height : undefined,
    };

    switch (block.block_type) {
      case 'hero':
        return (
          <div key={block.id} className="py-12 text-center bg-blue-50/50 rounded-3xl p-8 mb-8 border border-blue-100">
            <h2 className="text-3xl font-black text-slate-900 mb-3" style={blockTitleStyle}>
              {block.title}
            </h2>
            {Boolean(c.description) && (
              <p className="text-sm text-slate-600 max-w-2xl mx-auto" style={blockBodyStyle}>
                <RichTextTokens text={String(c.description)} onNavigate={onNavigate} />
              </p>
            )}
          </div>
        );

      case 'text':
        return (
          <div
            key={block.id}
            className="bg-white rounded-3xl p-6 sm:p-9 shadow-sm shadow-blue-950/5 border border-slate-200/90 mb-8 space-y-5 relative overflow-hidden"
          >
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-l from-[#0956e8] via-blue-600 to-[#c59b27]" />

            {block.title && (
              <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                {showIcons && (
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] text-amber-300 flex items-center justify-center shadow-sm shadow-blue-900/15 border border-blue-400/25 shrink-0">
                    <Compass className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <h3
                    className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight"
                    style={blockTitleStyle}
                  >
                    {block.title}
                  </h3>
                  <div className="flex items-center gap-1 mt-1.5">
                    <span className="w-10 h-1 rounded-full bg-blue-700" />
                    <span className="w-4 h-1 rounded-full bg-[#c59b27]" />
                  </div>
                </div>
              </div>
            )}

            {renderFormattedTextContent(block)}
          </div>
        );

      case 'image':
        return (
          <div key={block.id} className="rounded-2xl overflow-hidden shadow-xs border border-slate-200 mb-8">
            <img
              src={String(c.url || '/logo-reform.svg')}
              alt={block.title || 'صورة'}
              className="w-full max-h-[480px] object-cover"
              referrerPolicy="no-referrer"
            />
            {block.title && <p className="p-3 text-xs text-slate-500 bg-white border-t">{block.title}</p>}
          </div>
        );

      case 'form':
        return (
          <div
            key={block.id}
            className="bg-white rounded-3xl p-5 sm:p-8 lg:p-10 shadow-sm shadow-blue-950/5 border border-slate-200/90 mb-8 max-w-3xl mx-auto relative overflow-hidden"
          >
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-l from-[#0956e8] via-blue-600 to-[#c59b27]" />

            <div className="flex items-start gap-3 pb-5 mb-6 border-b border-slate-100 text-right">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] text-amber-300 flex items-center justify-center shadow-sm shadow-blue-900/15 border border-blue-400/25 shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight" style={blockTitleStyle}>
                  {block.title || 'نموذج التواصل'}
                </h3>
                {Boolean(c.description) && (
                  <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-relaxed" style={blockBodyStyle}>
                    {String(c.description)}
                  </p>
                )}
              </div>
            </div>

            {formSubmitted ? (
              <div className="p-6 sm:p-8 rounded-3xl bg-emerald-50/80 border border-emerald-200 text-emerald-900 text-center space-y-4 shadow-xs">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-xs border border-emerald-200">
                  <CheckCircle2 className="w-8 h-8 sm:w-9 sm:h-9" />
                </div>
                <div className="space-y-1.5">
                  <h4 className="font-black text-base sm:text-lg text-emerald-950">تم استلام رسالتك وقيدها بنجاح في قاعدة البيانات</h4>
                  <p className="text-xs sm:text-[13px] text-emerald-800 max-w-md mx-auto leading-relaxed">
                    شكراً لتواصلك مع إدارة منصة الاجتماعية. تم توثيق رسالتك وسيقوم الفريق المعني بمراجعتها والرد عليك في أقرب وقت.
                  </p>
                </div>
                {submittedRef && (
                  <div className="p-3.5 bg-white rounded-2xl border border-emerald-200 max-w-xs mx-auto shadow-2xs space-y-2">
                    <span className="text-[11px] font-semibold text-slate-500 block">الرقم المرجعي للمتابعة:</span>
                    <div className="flex items-center justify-center gap-2">
                      <span className="font-mono tabular-nums text-base font-black text-blue-900 select-all" dir="ltr">
                        {submittedRef}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyContactRef(submittedRef)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition cursor-pointer"
                        title="نسخ الرقم المرجعي"
                      >
                        {copiedContactRef ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedContactRef ? 'تم النسخ' : 'نسخ'}</span>
                      </button>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const currentUser = authService.getState().user;
                    setFormSubmitted(false);
                    setSubmittedRef(null);
                    setFormError('');
                    setFormData({
                      name: currentUser?.full_name || '',
                      email: currentUser?.email || '',
                      phone: currentUser?.phone || '',
                      subject: '',
                      message: '',
                    });
                  }}
                  className="mt-2 inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs transition duration-150 cursor-pointer active:scale-95"
                >
                  إرسال رسالة جديدة
                </button>
              </div>
            ) : (
              <form onSubmit={handleFormSubmit} className="space-y-4 sm:space-y-5 text-right">
                {formError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">الاسم الكامل *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="أدخل اسمك الكريم"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[13px] rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">البريد الإلكتروني *</label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="name@example.com"
                      dir="ltr"
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[13px] rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-left font-mono focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">رقم الهاتف (اختياري)</label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+967 77xxxxxxx"
                      dir="ltr"
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[13px] rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-left font-mono focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">موضوع الرسالة *</label>
                  <input
                    type="text"
                    required
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    placeholder="موضوع التواصل أو الاستفسار أو المقترح"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm sm:text-[13px] rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 font-bold focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">نص الرسالة والتفاصيل *</label>
                  <textarea
                    rows={4}
                    required
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    placeholder="اكتب تفاصيل استفسارك أو مقترحك أو طلبك هنا..."
                    className="w-full px-4 py-3 text-sm sm:text-[13px] rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 resize-y min-h-[120px] transition leading-relaxed"
                  />
                </div>

                <PrivacyNoticeLink
                  actionLabel="بإرسال هذه الرسالة"
                  onNavigate={onNavigate}
                />

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={formLoading}
                    className="w-full min-h-[48px] flex items-center justify-center gap-2 px-6 py-3 text-sm sm:text-xs font-bold text-white bg-gradient-to-l from-[#0956e8] to-[#063fb0] hover:from-[#0742b5] hover:to-[#06328a] rounded-xl transition duration-150 cursor-pointer shadow-md shadow-blue-900/15 active:scale-[0.99] disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{formLoading ? 'جاري الإرسال والتوثيق في قاعدة البيانات...' : 'إرسال الرسالة إلى إدارة المنصة'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        );

      case 'metrics':
        return (
          <div key={block.id} className="bg-white rounded-3xl p-8 shadow-xs border border-slate-200 mb-8">
            {block.title && (
              <h3 className="text-xl font-bold text-slate-900 mb-6 text-center" style={blockTitleStyle}>
                {block.title}
              </h3>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {Array.isArray(c.items) && c.items.length > 0 ? (
                c.items.map((m: any, idx: number) => (
                  <div key={idx} className="p-4 bg-slate-50 rounded-2xl text-center border border-slate-100">
                    <span className="tabular-nums text-2xl font-black text-blue-700 block">{m.value}</span>
                    <span className="text-xs text-slate-600 mt-1 block font-medium">{m.label}</span>
                  </div>
                ))
              ) : (
                <div className="col-span-4 py-4 text-center text-xs text-slate-400">
                  {String(c.empty_message || 'بيانات المؤشرات موثقة من واقع سجلات المنصة')}
                </div>
              )}
            </div>
          </div>
        );

      case 'cards':
        return (
          <div key={block.id} className="mb-8">
            {block.title && (
              <h3 className="text-2xl font-black text-slate-900 mb-6 text-center" style={blockTitleStyle}>
                {block.title}
              </h3>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {Array.isArray(c.items) && c.items.length > 0 ? (
                c.items.map((card: any, idx: number) => (
                  <div key={idx} className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 space-y-3">
                    <h4 className="text-base font-bold text-slate-900">{card.title}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed" style={blockBodyStyle}>
                      {card.description}
                    </p>
                    {card.link && (
                      <button
                        onClick={() => onNavigate(card.link)}
                        className="text-xs font-bold text-blue-700 hover:text-blue-800 transition block mt-2"
                      >
                        {card.link_text || 'عرض المزيد ←'}
                      </button>
                    )}
                  </div>
                ))
              ) : (
                <div className="col-span-3 p-6 bg-white rounded-2xl text-center text-xs text-slate-400 border">
                  لا توجد بطاقات مسجلة حالياً
                </div>
              )}
            </div>
          </div>
        );

      case 'gallery':
        return (
          <div key={block.id} className="bg-white rounded-3xl p-8 shadow-xs border border-slate-200 mb-8">
            {block.title && (
              <h3 className="text-xl font-bold text-slate-900 mb-6" style={blockTitleStyle}>
                {block.title}
              </h3>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {Array.isArray(c.images) && c.images.length > 0 ? (
                c.images.map((img: any, idx: number) => (
                  <div key={idx} className="aspect-video rounded-xl overflow-hidden bg-slate-100 border">
                    <img src={img.url || img} alt={img.caption || `صورة ${idx + 1}`} className="w-full h-full object-cover" />
                  </div>
                ))
              ) : (
                <div className="col-span-3 py-6 text-center text-xs text-slate-400">
                  معرض الصور المعتمد
                </div>
              )}
            </div>
          </div>
        );

      case 'faq':
        return (
          <div key={block.id} className="bg-white rounded-3xl p-8 shadow-xs border border-slate-200 mb-8 space-y-4">
            {block.title && (
              <h3 className="text-xl font-bold text-slate-900 mb-4" style={blockTitleStyle}>
                {block.title}
              </h3>
            )}
            <div className="space-y-3">
              {Array.isArray(c.items) && c.items.length > 0 ? (
                c.items.map((item: any, idx: number) => (
                  <div key={idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-1.5">
                    <h4 className="text-sm font-bold text-slate-900">{item.question}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed" style={blockBodyStyle}>
                      {item.answer}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400">لا توجد أسئلة شائعة مضافة.</p>
              )}
            </div>
          </div>
        );

      case 'table':
        return (
          <div key={block.id} className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200 mb-8 overflow-hidden">
            {block.title && (
              <h3 className="text-lg font-bold text-slate-900 mb-4" style={blockTitleStyle}>
                {block.title}
              </h3>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                {Array.isArray(c.headers) && (
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <tr>
                      {c.headers.map((h: string, idx: number) => (
                        <th key={idx} className="py-2.5 px-3.5">{h}</th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody className="divide-y divide-slate-100">
                  {Array.isArray(c.rows) && c.rows.map((row: any[], rIdx: number) => (
                    <tr key={rIdx}>
                      {row.map((cell: any, cIdx: number) => (
                        <td key={cIdx} className="py-2.5 px-3.5 text-slate-700">{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'cta':
        return (
          <div key={block.id} className="py-10 px-8 text-center bg-blue-700 text-white rounded-3xl mb-8 shadow-sm space-y-4">
            <h3 className="text-2xl font-black" style={blockTitleStyle}>
              {block.title || String(c.title || 'ساهم معنا في دعم المجتمع')}
            </h3>
            {Boolean(c.description) && (
              <p className="text-xs sm:text-sm text-blue-100 max-w-xl mx-auto leading-relaxed" style={blockBodyStyle}>
                {String(c.description)}
              </p>
            )}
            <div>
              <button
                onClick={() => onNavigate(String(c.button_link || '/donate'))}
                className="px-6 py-3 text-xs font-bold bg-white text-blue-700 hover:bg-blue-50 rounded-xl transition shadow-xs cursor-pointer"
              >
                {String(c.button_text || 'انضم وساهم الآن')}
              </button>
            </div>
          </div>
        );

      case 'map':
        return (
          <div key={block.id} className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200 mb-8 space-y-3">
            <h3 className="text-lg font-bold text-slate-900" style={blockTitleStyle}>
              {block.title || 'الخريطة الجغرافية'}
            </h3>
            <div className="aspect-21/9 bg-slate-100 rounded-2xl flex items-center justify-center p-6 text-center text-slate-500 border">
              <div>
                <p className="text-xs font-bold text-slate-700 mb-1">الخريطة التفاعلية للمشاريع والتدخلات الاجتماعية</p>
                <p className="text-[11px] text-slate-400">يمكن استعراض النطاق الجغرافي الشامل عبر بوابة الخريطة التفاعلية.</p>
                <button
                  onClick={() => onNavigate('/map')}
                  className="mt-3 px-4 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition cursor-pointer"
                >
                  فتح الخريطة الاجتماعية العامة ←
                </button>
              </div>
            </div>
          </div>
        );

      case 'partners':
        return (
          <div key={block.id} className="bg-white rounded-3xl p-8 shadow-xs border border-slate-200 mb-8 text-center space-y-4">
            <h3 className="text-xl font-bold text-slate-900" style={blockTitleStyle}>
              {block.title || 'شركاء المسيرة'}
            </h3>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              شراكات استراتيجية ومؤسسية فاعلة تدعم مسارات التمكين والإصلاح المجتمعي.
            </p>
            <div className="flex flex-wrap justify-center items-center gap-6 pt-4">
              <span className="px-4 py-2 bg-slate-50 border rounded-xl text-xs font-bold text-slate-700">المؤسسات المانحة الشريكة</span>
              <span className="px-4 py-2 bg-slate-50 border rounded-xl text-xs font-bold text-slate-700">لجان الصلح وفض المنازعات</span>
              <span className="px-4 py-2 bg-slate-50 border rounded-xl text-xs font-bold text-slate-700">جمعيات التمكين الأسري</span>
            </div>
          </div>
        );

      case 'project':
      case 'campaign':
      case 'donation':
        return (
          <div key={block.id} className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#051a4c] text-white rounded-3xl p-8 mb-8 shadow-md space-y-4">
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-md bg-white/20 text-blue-100 uppercase">
              {block.block_type === 'project' ? 'مشروع تنموي مميز' : block.block_type === 'campaign' ? 'حملة اجتماعية معتمدة' : 'دعم فوري'}
            </span>
            <h3 className="text-2xl font-black" style={blockTitleStyle}>
              {block.title}
            </h3>
            {Boolean(c.description) && (
              <p className="text-xs sm:text-sm text-blue-100 max-w-xl leading-relaxed" style={blockBodyStyle}>
                {String(c.description)}
              </p>
            )}
            <div className="pt-2">
              <button
                onClick={() => onNavigate(block.block_type === 'project' ? '/admin/projects' : '/donate')}
                className="px-6 py-2.5 text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl transition cursor-pointer"
              >
                {block.block_type === 'donation' ? 'التبرع الآن' : 'استعراض التفاصيل والمساهمة'}
              </button>
            </div>
          </div>
        );

      case 'news': {
        const limit = Math.max(1, Math.min(12, Number(c.limit) || 6));
        const sectionFilter = typeof c.editorial_section === 'string' ? c.editorial_section.trim() : '';
        const dynamicContentTypes = dbPhase2.getContentTypes();
        const newsList = dbPhase2
          .getPublicAwarenessArticles()
          .filter(
            (a) =>
              !sectionFilter ||
              getEditorialSectionMeta(a).key === sectionFilter ||
              String(a.type || '').toLowerCase() === sectionFilter.toLowerCase()
          )
          .slice(0, limit);

        return (
          <div key={block.id} className="mb-8 space-y-5">
            {block.title && (
              <h3 className="text-xl sm:text-2xl font-black text-slate-900" style={blockTitleStyle}>
                {block.title}
              </h3>
            )}
            {newsList.length === 0 ? (
              <EmptyState
                description="لا توجد أخبار أو مقالات منشورة حالياً ضمن هذا القسم."
                className="bg-white py-8"
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {newsList.map((art) => {
                  const cover = resolveArticleCoverImage(art);
                  const typeMeta = resolveContentTypeDisplayMeta(art.type, dynamicContentTypes);
                  return (
                    <div
                      key={art.id}
                      onClick={() => {
                        if (typeof window !== 'undefined') {
                          window.dispatchEvent(new CustomEvent('open_article_detail', { detail: { article: art } }));
                        }
                      }}
                      className="bg-white rounded-2xl border border-slate-200 hover:border-[#0956e8]/50 shadow-xs hover:shadow-md transition overflow-hidden cursor-pointer flex flex-col justify-between"
                    >
                      {cover && (
                        <img
                          src={cover}
                          alt={art.title}
                          loading="lazy"
                          className="w-full h-40 object-cover"
                        />
                      )}
                      <div className="p-4 space-y-2">
                        <span className="text-[10px] font-bold text-[#0956e8] bg-blue-50 px-2 py-0.5 rounded-md inline-block">
                          {typeMeta.label}
                        </span>
                        <h4 className="text-sm font-black text-slate-900 line-clamp-2">{art.title}</h4>
                        {art.excerpt && (
                          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                            <RichTextTokens text={art.excerpt} onNavigate={onNavigate} />
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      }

      case 'video': {
        const rawUrl = String(c.url || c.video_url || '').trim();
        const yt = extractYouTubeEmbedUrl(rawUrl);
        const vm = extractVimeoEmbedUrl(rawUrl);
        return (
          <div key={block.id} className="bg-white rounded-3xl p-5 sm:p-6 shadow-xs border border-slate-200 mb-8 space-y-3">
            {block.title && (
              <h3 className="text-lg font-black text-slate-900" style={blockTitleStyle}>
                {block.title}
              </h3>
            )}
            {yt || vm ? (
              <div className="aspect-video w-full rounded-2xl overflow-hidden bg-[#05276b]">
                <iframe src={yt || vm!} title={block.title || 'فيديو'} allowFullScreen className="w-full h-full border-0" />
              </div>
            ) : rawUrl && isSafeMediaUrl(rawUrl) ? (
              <div className="aspect-video w-full rounded-2xl overflow-hidden bg-[#05276b]">
                <video src={rawUrl} controls playsInline preload="metadata" className="w-full h-full object-contain" />
              </div>
            ) : (
              <p className="text-xs text-slate-400">رابط الفيديو غير متاح حالياً.</p>
            )}
          </div>
        );
      }

      case 'custom':
        return (
          <div key={block.id} className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 mb-8 text-xs text-slate-700">
            {block.title && (
              <h3 className="text-base font-bold text-slate-900 mb-3" style={blockTitleStyle}>
                {block.title}
              </h3>
            )}
            <div className="prose max-w-none text-xs leading-relaxed whitespace-pre-line" style={blockBodyStyle}>
              <RichTextTokens text={String(c.html || c.body || c.text || '')} onNavigate={onNavigate} />
            </div>
          </div>
        );

      default:
        return (
          <div key={block.id} className="p-4 bg-slate-100 rounded-xl mb-4 text-xs text-slate-600">
            {block.title || `مكون من نوع: ${block.block_type}`}
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-blue-50/20 to-slate-50 py-6 sm:py-10 lg:py-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb Navigation */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-4 sm:mb-6">
          <button
            onClick={() => onNavigate('/')}
            className="inline-flex items-center min-h-[36px] px-1 hover:text-blue-700 font-semibold transition cursor-pointer"
          >
            الرئيسية
          </button>
          <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-900 font-bold">{page.title}</span>
        </div>

        {/* Institutional Page Header */}
        <div className="mb-6 sm:mb-8 rounded-3xl bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#051a4c] text-white p-5 sm:p-8 lg:p-10 shadow-xl shadow-blue-950/15 border border-blue-400/25 relative overflow-hidden text-right">
          <div className="absolute -top-16 -left-16 w-56 h-56 bg-amber-400/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -right-16 w-56 h-56 bg-sky-400/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 space-y-2.5 sm:space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/10 border border-white/15 text-[11px] font-bold text-amber-300 backdrop-blur-xs">
              <Award className="w-3.5 h-3.5" />
              <span>التعريف المؤسسي والهوية الرسمية</span>
            </div>

            <h1
              className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight"
              style={pageTitleStyle}
            >
              {page.title}
            </h1>

            {page.description && (
              <p
                className="text-xs sm:text-sm lg:text-base font-medium leading-relaxed max-w-3xl"
                style={pageDescStyle}
              >
                {page.description}
              </p>
            )}
          </div>
        </div>

        {/* Sections and Blocks */}
        {page.sections && page.sections.length > 0 ? (
          <div className="space-y-8">
            {page.sections
              .filter((sec) => sec.is_visible)
              .map((section) => (
                <div key={section.id}>
                  {section.blocks && section.blocks.map((block) => renderBlock(block))}
                </div>
              ))}
          </div>
        ) : (
          <EmptyState
            icon={FileText}
            description="لا توجد أقسام أو مكونات مضافة لهذه الصفحة حاليًا."
            className="bg-white py-12"
          />
        )}
      </div>
    </div>
  );
};
