/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * منشئ الصفحات الديناميكي (Dynamic Page Builder) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  Save,
  ArrowRight,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  History,
  Layout,
  FileText,
  Image,
  Video,
  BarChart,
  HelpCircle,
  Table,
  Check,
  RotateCcw,
  Sparkles,
  Layers,
  Send,
  Flag,
  Copy,
  GitCompare,
  MapPin,
  Users,
  Newspaper,
  HeartHandshake,
  Compass,
  CheckCircle2,
  Code,
  Palette,
  Type,
  RotateCw,
} from 'lucide-react';
import { dbService } from '../../services/db';
import { BlockType, Page, PageBlock, PageSection, PageStatus, PageVersion } from '../../types/database';
import { PLATFORM_FONT_OPTIONS } from '../../utils/sectionTitleStyle';

const BLOCK_TITLE_SIZE_OPTIONS = [
  { value: 'default', label: 'افتراضي متجاوب (الموصى به)' },
  { value: '1.15rem', label: 'مدمج (~18px)' },
  { value: '1.35rem', label: 'متوسط (~22px)' },
  { value: '1.65rem', label: 'كبير (~26px)' },
  { value: '2rem', label: 'كبير جداً (~32px)' },
  { value: '2.35rem', label: 'ضخم (~38px)' },
];

const BLOCK_SUBHEADING_SIZE_OPTIONS = [
  { value: 'default', label: 'افتراضي متجاوب (الموصى به)' },
  { value: '0.95rem', label: 'مدمج (~15px)' },
  { value: '1.1rem', label: 'متوسط (~18px)' },
  { value: '1.25rem', label: 'كبير (~20px)' },
  { value: '1.45rem', label: 'كبير جداً (~23px)' },
];

const BLOCK_BODY_SIZE_OPTIONS = [
  { value: 'default', label: 'افتراضي متجاوب (الموصى به)' },
  { value: '0.85rem', label: 'صغير مدمج (~13.5px)' },
  { value: '0.95rem', label: 'قياسي (~15px)' },
  { value: '1.05rem', label: 'مريح للقراءة (~17px)' },
  { value: '1.15rem', label: 'كبير وواضح (~18.5px)' },
];

const BLOCK_LINE_HEIGHT_OPTIONS = [
  { value: 'default', label: 'افتراضي متوازن (1.65)' },
  { value: '1.5', label: 'متقارب (1.5)' },
  { value: '1.75', label: 'مريح (1.75)' },
  { value: '2', label: 'واسع (2.0)' },
  { value: '2.25', label: 'موسّع جداً (2.25)' },
];

function sanitizeColorHex(val: unknown, fallback: string): string {
  const s = typeof val === 'string' ? val.trim() : '';
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

interface PageBuilderProps {
  pageId?: string;
  onBack: () => void;
  onViewPublic: (slug: string) => void;
}

export const PageBuilder: React.FC<PageBuilderProps> = ({ pageId, onBack, onViewPublic }) => {
  const existingPage = pageId ? dbService.getPageById(pageId) : null;

  // الحقول الأساسية
  const [name, setName] = useState(existingPage?.name || 'صفحة جديدة');
  const [slug, setSlug] = useState(existingPage?.slug || `page-${Date.now()}`);
  const [title, setTitle] = useState(existingPage?.title || 'عنوان الصفحة الجديد');
  const [description, setDescription] = useState(existingPage?.description || '');
  const [placement, setPlacement] = useState(existingPage?.placement || 'main');
  const [sortOrder, setSortOrder] = useState(existingPage?.sort_order || 1);
  const [status, setStatus] = useState<PageStatus>(existingPage?.status || 'draft');
  const [visibility, setVisibility] = useState(existingPage?.visibility || 'public');

  // إعدادات SEO
  const [seoTitle, setSeoTitle] = useState(existingPage?.seo_title || '');
  const [seoDescription, setSeoDescription] = useState(existingPage?.seo_description || '');

  // الأقسام والمكونات
  const [sections, setSections] = useState<PageSection[]>(
    existingPage?.sections && existingPage.sections.length > 0
      ? existingPage.sections
      : [
          {
            id: `sec-${Date.now()}`,
            page_id: pageId || 'new',
            name: 'القسم الرئيسي',
            sort_order: 1,
            is_visible: true,
            blocks: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ]
  );

  // نافذة إضافة مكون
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [showBlockPicker, setShowBlockPicker] = useState(false);

  // نافذة تعديل مكون
  const [editingBlock, setEditingBlock] = useState<PageBlock | null>(null);

  // نافذة سجل الإصدارات
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [versions, setVersions] = useState<PageVersion[]>(pageId ? dbService.getPageVersions(pageId) : []);
  const [comparingVersion, setComparingVersion] = useState<PageVersion | null>(null);

  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    const targetId = existingPage?.id || pageId;
    if (!targetId) return;
    dbService
      .fetchPageVersionsAsync(targetId)
      .then((rows) => {
        setVersions(rows);
      })
      .catch(() => {});
  }, [existingPage?.id, pageId]);

  const blockTypesMeta: { type: BlockType; name: string; icon: React.ElementType; defaultContent: Record<string, unknown> }[] = [
    { type: 'hero', name: 'واجهة رئيسية (Hero)', icon: Layout, defaultContent: { headline: 'عنوان بارز', description: 'وصف تمهيدي شامل' } },
    { type: 'text', name: 'نص تحريري', icon: FileText, defaultContent: { body: 'اكتب المحتوى النصي هنا...' } },
    { type: 'metrics', name: 'أرقام وإحصائيات', icon: BarChart, defaultContent: { items: [{ label: 'المستفيدون', value: '1,500+' }, { label: 'نسبة النجاح', value: '98%' }] } },
    { type: 'cards', name: 'بطاقات مميزة (Cards)', icon: Layers, defaultContent: { items: [{ title: 'خدمة التمكين', description: 'مسار تأهيل الأسر المنتجة', link: '/services' }] } },
    { type: 'gallery', name: 'معرض وسائط (Gallery)', icon: Image, defaultContent: { images: ['/logo-reform.svg'] } },
    { type: 'map', name: 'خريطة جغرافية (Map)', icon: MapPin, defaultContent: { title: 'الخريطة الجغرافية للمشاريع', region: 'الرياض' } },
    { type: 'partners', name: 'شركاء النجاح (Partners)', icon: Users, defaultContent: { title: 'شركاؤنا في العطاء', partner_types: ['مؤسسات مانحة', 'جمعيات خيرية'] } },
    { type: 'news', name: 'أخبار ومستجدات (News)', icon: Newspaper, defaultContent: { title: 'أحدث الأخبار والبيانات' } },
    { type: 'project', name: 'مشروع تنموي (Project)', icon: Compass, defaultContent: { title: 'مشروع كفالة الأسر المنتجة', description: 'مشروع تمكيني لدعم الاستقلال المالي' } },
    { type: 'campaign', name: 'حملة اجتماعية (Campaign)', icon: HeartHandshake, defaultContent: { title: 'حملة تفريج كربة', description: 'سداد ديون معسري قضايا الصلح' } },
    { type: 'donation', name: 'صندوق تبرع (Donation)', icon: Flag, defaultContent: { title: 'ساهم في دعم هذا المسار', suggested_amounts: [50, 100, 250, 500] } },
    { type: 'faq', name: 'أسئلة شائعة (FAQ)', icon: HelpCircle, defaultContent: { items: [{ question: 'كيف يتم التحقق من الحالات؟', answer: 'تخضع كافة الحالات لمسح ميداني وبحث اجتماعي معتمد.' }] } },
    { type: 'table', name: 'جدول بيانات', icon: Table, defaultContent: { headers: ['العنصر', 'التفاصيل'], rows: [['البرنامج', 'التمكين الأسري']] } },
    { type: 'image', name: 'صورة منفردة', icon: Image, defaultContent: { url: '/logo-reform.svg', caption: 'وصف الصورة' } },
    { type: 'video', name: 'فيديو مرئي', icon: Video, defaultContent: { url: '', title: 'فيديو المنصة' } },
    { type: 'form', name: 'نموذج تواصل', icon: Send, defaultContent: { title: 'نموذج التواصل', description: 'استقبال المراسلات الرسمية' } },
    { type: 'cta', name: 'زر ودعوة لإجراء (CTA)', icon: Flag, defaultContent: { title: 'انضم إلينا', button_text: 'تواصل الآن', button_link: '/page/contact' } },
    { type: 'custom', name: 'مكون مخصص (Custom)', icon: Code, defaultContent: { html: '<div class="p-4 bg-slate-50 text-slate-700">محتوى مخصص إضافي</div>' } },
  ];

  const handleSavePage = (customStatus?: PageStatus) => {
    const finalStatus = customStatus || status;
    const pageToSave: Partial<Page> & { title: string; slug: string } = {
      id: existingPage?.id,
      name,
      slug,
      title,
      description,
      placement: placement as Page['placement'],
      sort_order: Number(sortOrder),
      status: finalStatus,
      visibility: visibility as Page['visibility'],
      seo_title: seoTitle || title,
      seo_description: seoDescription || description,
      sections,
    };

    if (customStatus) {
      setStatus(customStatus);
    }

    const saved = dbService.savePage(pageToSave);
    if (saved.id) {
      setVersions(dbService.getPageVersions(saved.id));
    }

    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleAddBlock = (type: BlockType, sectionId: string) => {
    const meta = blockTypesMeta.find((b) => b.type === type);
    const newBlock: PageBlock = {
      id: `blk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      section_id: sectionId,
      page_id: pageId || 'new',
      block_type: type,
      title: meta?.name || 'مكون جديد',
      content: meta?.defaultContent ? JSON.parse(JSON.stringify(meta.defaultContent)) : {},
      sort_order: 10,
      is_visible: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setSections((prev) =>
      prev.map((sec) => (sec.id === sectionId ? { ...sec, blocks: [...sec.blocks, newBlock] } : sec))
    );

    setShowBlockPicker(false);
    setActiveSectionId(null);
  };

  const handleDuplicateBlock = (sectionId: string, block: PageBlock) => {
    const duplicated: PageBlock = {
      ...block,
      id: `blk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      title: `${block.title} (نسخة)`,
      content: JSON.parse(JSON.stringify(block.content || {})),
      sort_order: block.sort_order + 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setSections((prev) =>
      prev.map((sec) => (sec.id === sectionId ? { ...sec, blocks: [...sec.blocks, duplicated] } : sec))
    );
  };

  const handleMoveBlock = (sectionId: string, blockIndex: number, direction: 'up' | 'down') => {
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const newBlocks = [...sec.blocks];
        const targetIndex = direction === 'up' ? blockIndex - 1 : blockIndex + 1;
        if (targetIndex < 0 || targetIndex >= newBlocks.length) return sec;
        const temp = newBlocks[blockIndex];
        newBlocks[blockIndex] = newBlocks[targetIndex];
        newBlocks[targetIndex] = temp;
        return { ...sec, blocks: newBlocks };
      })
    );
  };

  const handleDeleteBlock = (sectionId: string, blockId: string) => {
    setSections((prev) =>
      prev.map((sec) =>
        sec.id === sectionId ? { ...sec, blocks: sec.blocks.filter((b) => b.id !== blockId) } : sec
      )
    );
  };

  const handleToggleBlockVisibility = (sectionId: string, blockId: string) => {
    setSections((prev) =>
      prev.map((sec) =>
        sec.id === sectionId
          ? {
              ...sec,
              blocks: sec.blocks.map((b) => (b.id === blockId ? { ...b, is_visible: !b.is_visible } : b)),
            }
          : sec
      )
    );
  };

  const handleRestoreVersion = (versionId: string) => {
    const restored = dbService.restorePageVersion(versionId);
    if (restored) {
      setName(restored.name);
      setTitle(restored.title);
      setDescription(restored.description || '');
      setPlacement(restored.placement);
      setStatus(restored.status);
      if (restored.sections) setSections(restored.sections);
      setShowHistoryModal(false);
      setComparingVersion(null);
      setVersions(dbService.getPageVersions(restored.id));
    }
  };

  return (
    <div className="space-y-6 text-right">
      {/* Top Header Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 transition cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-xl font-black text-slate-900">
              {existingPage ? `تعديل: ${title}` : 'إنشاء صفحة جديدة'}
            </h2>
            <p className="text-xs text-slate-500 font-mono" dir="ltr">
              /{slug}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {pageId && (
            <button
              onClick={() => {
                setShowHistoryModal(true);
                dbService.fetchPageVersionsAsync(pageId).then(setVersions).catch(() => {});
              }}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
            >
              <History className="w-4 h-4 text-slate-600" />
              <span>سجل الإصدارات ({versions.length})</span>
            </button>
          )}

          <button
            onClick={() => onViewPublic(slug)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>معاينة عامة</span>
          </button>

          <button
            onClick={() => handleSavePage('published')}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition cursor-pointer shadow-xs"
          >
            <Check className="w-4 h-4" />
            <span>نشر الصفحة الآن</span>
          </button>

          <button
            onClick={() => handleSavePage()}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{savedSuccess ? 'تم الحفظ بنجاح!' : 'حفظ كمسودة / تعديل'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Page Meta Column (1 col) */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="text-xs font-bold text-slate-900 border-b pb-2">بيانات الصفحة الأساسية</h3>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">عنوان الصفحة *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">الاسم الداخلي (للنظام)</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">الرابط الدائم (Slug) *</label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-left"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">وصف الصفحة</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">حالة النشر</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PageStatus)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="draft">مسودة</option>
                  <option value="review">قيد المراجعة</option>
                  <option value="approved">معتمدة</option>
                  <option value="published">منشورة</option>
                  <option value="archived">مؤرشفة</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الموقع في القوائم</label>
                <select
                  value={placement}
                  onChange={(e) => setPlacement(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="main">القائمة الرئيسية</option>
                  <option value="header">الترويسة العلوية</option>
                  <option value="footer">التذييل السفلي</option>
                  <option value="custom">صفحة منفردة</option>
                </select>
              </div>
            </div>

            {/* تنسيق عنوان ووصف الصفحة (الخط والحجم واللون) */}
            {sections[0] && (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Palette className="w-3.5 h-3.5 text-blue-700" />
                  <span>تنسيق عنوان ووصف الصفحة</span>
                </div>

                {(() => {
                  const headerSettings = (sections[0]?.settings || {}) as Record<string, any>;
                  const updateHeaderSetting = (key: string, val: string) => {
                    setSections((prev) =>
                      prev.map((sec, idx) =>
                        idx === 0
                          ? { ...sec, settings: { ...(sec.settings || {}), [key]: val } }
                          : sec
                      )
                    );
                  };

                  return (
                    <div className="space-y-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                      <span className="text-[11px] font-bold text-blue-800 block">العنوان الرئيسي للصفحة:</span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={String(headerSettings.page_title_font || '')}
                          onChange={(e) => updateHeaderSetting('page_title_font', e.target.value)}
                          className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white font-bold"
                        >
                          {PLATFORM_FONT_OPTIONS.map((f) => (
                            <option key={f.value} value={f.value}>{f.label}</option>
                          ))}
                        </select>
                        <select
                          value={String(headerSettings.page_title_size || 'default')}
                          onChange={(e) => updateHeaderSetting('page_title_size', e.target.value)}
                          className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white font-bold"
                        >
                          {BLOCK_TITLE_SIZE_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>{s.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={sanitizeColorHex(headerSettings.page_title_color, '#ffffff')}
                          onChange={(e) => updateHeaderSetting('page_title_color', e.target.value)}
                          className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white shrink-0"
                        />
                        <input
                          type="text"
                          value={String(headerSettings.page_title_color || '#ffffff')}
                          onChange={(e) => updateHeaderSetting('page_title_color', e.target.value)}
                          className="flex-1 px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 font-mono text-center bg-white"
                          dir="ltr"
                        />
                      </div>

                      <span className="text-[11px] font-bold text-amber-800 block pt-2 border-t border-slate-200/70">الوصف التمهيدي للصفحة:</span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={String(headerSettings.page_desc_font || '')}
                          onChange={(e) => updateHeaderSetting('page_desc_font', e.target.value)}
                          className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white font-bold"
                        >
                          {PLATFORM_FONT_OPTIONS.map((f) => (
                            <option key={f.value} value={f.value}>{f.label}</option>
                          ))}
                        </select>
                        <select
                          value={String(headerSettings.page_desc_size || 'default')}
                          onChange={(e) => updateHeaderSetting('page_desc_size', e.target.value)}
                          className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white font-bold"
                        >
                          {BLOCK_BODY_SIZE_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>{s.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={sanitizeColorHex(headerSettings.page_desc_color, '#fde68a')}
                          onChange={(e) => updateHeaderSetting('page_desc_color', e.target.value)}
                          className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white shrink-0"
                        />
                        <input
                          type="text"
                          value={String(headerSettings.page_desc_color || '#fde68a')}
                          onChange={(e) => updateHeaderSetting('page_desc_color', e.target.value)}
                          className="flex-1 px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 font-mono text-center bg-white"
                          dir="ltr"
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* SEO Meta Box */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-bold text-slate-900 border-b pb-2">تهيئة محركات البحث (SEO)</h3>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">عنوان الـ Meta</label>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder={title}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">وصف الـ Meta</label>
              <textarea
                rows={2}
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                placeholder={description}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 resize-none"
              />
            </div>
          </div>
        </div>

        {/* Sections & Blocks Builder Column (2 cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-blue-600" />
              <span className="text-sm font-bold text-slate-900">أقسام ومكونات الصفحة</span>
            </div>
          </div>

          {sections.map((section) => (
            <div key={section.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-800">{section.name}</span>
                <button
                  onClick={() => {
                    setActiveSectionId(section.id);
                    setShowBlockPicker(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة مكون</span>
                </button>
              </div>

              {section.blocks.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed rounded-xl">
                  لا توجد مكونات في هذا القسم بعد. اضغط "إضافة مكون" لبدء بناء المحتوى.
                </div>
              ) : (
                <div className="space-y-2">
                  {section.blocks.map((block, idx) => {
                    const meta = blockTypesMeta.find((b) => b.type === block.block_type);
                    const Icon = meta?.icon || FileText;
                    return (
                      <div
                        key={block.id}
                        className={`p-3.5 rounded-xl border flex items-center justify-between transition-colors ${
                          block.is_visible
                            ? 'bg-slate-50 border-slate-200'
                            : 'bg-slate-100/60 border-slate-200 opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-blue-100 text-blue-700">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="text-xs font-bold text-slate-900 block">{block.title}</span>
                            <span className="text-[10px] text-slate-400">
                              نوع المكون: {meta?.name || block.block_type}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleToggleBlockVisibility(section.id, block.id)}
                            title={block.is_visible ? 'إخفاء' : 'إظهار'}
                            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                          >
                            {block.is_visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                          </button>

                          <button
                            disabled={idx === 0}
                            onClick={() => handleMoveBlock(section.id, idx, 'up')}
                            className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            title="تحريك لأعلى"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>

                          <button
                            disabled={idx === section.blocks.length - 1}
                            onClick={() => handleMoveBlock(section.id, idx, 'down')}
                            className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            title="تحريك لأسفل"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => handleDuplicateBlock(section.id, block)}
                            className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                            title="تكرار المكون"
                          >
                            <Copy className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => setEditingBlock(block)}
                            className="px-2 py-1 text-[11px] font-bold text-blue-600 hover:bg-blue-50 rounded-md cursor-pointer"
                          >
                            تعديل المحتوى
                          </button>

                          <button
                            onClick={() => handleDeleteBlock(section.id, block.id)}
                            className="p-1.5 text-rose-500 hover:text-rose-700 rounded-md cursor-pointer"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Modal: Block Picker */}
      {showBlockPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[85vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-1">اختر نوع المكون لإضافته</h3>
            <p className="text-xs text-slate-500 mb-6">مكونات نظام إدارة المحتوى المعتمدة لمنصة الاجتماعية</p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {blockTypesMeta.map((b) => {
                const Icon = b.icon;
                return (
                  <button
                    key={b.type}
                    onClick={() => activeSectionId && handleAddBlock(b.type, activeSectionId)}
                    className="p-4 rounded-2xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50/50 flex flex-col items-center justify-center gap-2 transition group text-center cursor-pointer"
                  >
                    <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-slate-800">{b.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setShowBlockPicker(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Block Editor */}
      {editingBlock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-3 border-b pb-3">
              تعديل المكون: {editingBlock.title}
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">عنوان المكون</label>
                <input
                  type="text"
                  value={editingBlock.title || ''}
                  onChange={(e) => setEditingBlock({ ...editingBlock, title: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>

              {editingBlock.block_type === 'text' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">النص التحريري</label>
                  <textarea
                    rows={6}
                    value={String(editingBlock.content.body || '')}
                    onChange={(e) =>
                      setEditingBlock({
                        ...editingBlock,
                        content: { ...editingBlock.content, body: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                  />
                </div>
              )}

              {editingBlock.block_type === 'hero' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">العنوان الرئيسي</label>
                    <input
                      type="text"
                      value={String(editingBlock.content.headline || '')}
                      onChange={(e) =>
                        setEditingBlock({
                          ...editingBlock,
                          content: { ...editingBlock.content, headline: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الوصف التمهيدي</label>
                    <textarea
                      rows={3}
                      value={String(editingBlock.content.description || '')}
                      onChange={(e) =>
                        setEditingBlock({
                          ...editingBlock,
                          content: { ...editingBlock.content, description: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                    />
                  </div>
                </div>
              )}

              {editingBlock.block_type === 'image' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رابط الصورة (URL أو مسار)</label>
                  <input
                    type="text"
                    value={String(editingBlock.content.url || '')}
                    onChange={(e) =>
                      setEditingBlock({
                        ...editingBlock,
                        content: { ...editingBlock.content, url: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-left"
                    dir="ltr"
                  />
                </div>
              )}

              {editingBlock.block_type === 'cta' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">نص الزر</label>
                    <input
                      type="text"
                      value={String(editingBlock.content.button_text || '')}
                      onChange={(e) =>
                        setEditingBlock({
                          ...editingBlock,
                          content: { ...editingBlock.content, button_text: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">رابط التوجيه</label>
                    <input
                      type="text"
                      value={String(editingBlock.content.button_link || '')}
                      onChange={(e) =>
                        setEditingBlock({
                          ...editingBlock,
                          content: { ...editingBlock.content, button_link: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-left"
                      dir="ltr"
                    />
                  </div>
                </div>
              )}

              {(editingBlock.block_type === 'project' || editingBlock.block_type === 'campaign' || editingBlock.block_type === 'donation') && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الوصف المختصر</label>
                    <textarea
                      rows={3}
                      value={String(editingBlock.content.description || '')}
                      onChange={(e) =>
                        setEditingBlock({
                          ...editingBlock,
                          content: { ...editingBlock.content, description: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                    />
                  </div>
                </div>
              )}

              {editingBlock.block_type === 'news' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الوصف التمهيدي لقسم الأخبار</label>
                    <textarea
                      rows={2}
                      value={String(editingBlock.content.subtitle || '')}
                      onChange={(e) =>
                        setEditingBlock({
                          ...editingBlock,
                          content: { ...editingBlock.content, subtitle: e.target.value },
                        })
                      }
                      placeholder="اختياري: نص تعريفي يظهر أعلى بطاقات الأخبار..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الحد الأقصى للعرض (عدد الأخبار)</label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={Number(editingBlock.content.limit || 6)}
                      onChange={(e) =>
                        setEditingBlock({
                          ...editingBlock,
                          content: { ...editingBlock.content, limit: Number(e.target.value) || 6 },
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                    />
                  </div>
                </div>
              )}

              {editingBlock.block_type === 'video' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">رابط الفيديو (YouTube / Vimeo / MP4)</label>
                    <input
                      type="text"
                      value={String(editingBlock.content.url || '')}
                      onChange={(e) =>
                        setEditingBlock({
                          ...editingBlock,
                          content: { ...editingBlock.content, url: e.target.value },
                        })
                      }
                      placeholder="https://youtube.com/watch?v=... أو رابط مباشر"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-left"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">تعليق أو وصف الفيديو</label>
                    <input
                      type="text"
                      value={String(editingBlock.content.caption || '')}
                      onChange={(e) =>
                        setEditingBlock({
                          ...editingBlock,
                          content: { ...editingBlock.content, caption: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                    />
                  </div>
                </div>
              )}

              {editingBlock.block_type === 'custom' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">كود المحتوى المخصص (HTML / نص)</label>
                  <textarea
                    rows={6}
                    value={String(editingBlock.content.html || editingBlock.content.body || '')}
                    onChange={(e) =>
                      setEditingBlock({
                        ...editingBlock,
                        content: { ...editingBlock.content, html: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono resize-none"
                    dir="ltr"
                  />
                </div>
              )}
              {/* تخصيص الخطوط والأحجام والألوان والأيقونات لهذا المكون */}
              <div className="p-3.5 rounded-2xl border border-blue-200/80 bg-blue-50/40 space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-blue-100">
                  <div className="flex items-center gap-1.5 text-xs font-black text-blue-950">
                    <Type className="w-4 h-4 text-blue-700" />
                    <span>تنسيق الخطوط والأحجام والألوان والأيقونات</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextContent = { ...editingBlock.content };
                      delete nextContent.title_font;
                      delete nextContent.title_size;
                      delete nextContent.title_color;
                      delete nextContent.subheading_font;
                      delete nextContent.subheading_size;
                      delete nextContent.subheading_color;
                      delete nextContent.body_font;
                      delete nextContent.body_size;
                      delete nextContent.body_color;
                      delete nextContent.line_height;
                      nextContent.show_icons = true;
                      setEditingBlock({ ...editingBlock, content: nextContent });
                    }}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 hover:text-blue-700 bg-white px-2 py-1 rounded-lg border border-slate-200 cursor-pointer"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>افتراضي</span>
                  </button>
                </div>

                {/* خيار الأيقونات التوضيحية */}
                <label className="flex items-center gap-2 cursor-pointer bg-white px-3 py-2 rounded-xl border border-slate-200">
                  <input
                    type="checkbox"
                    checked={editingBlock.content.show_icons !== false}
                    onChange={(e) =>
                      setEditingBlock({
                        ...editingBlock,
                        content: { ...editingBlock.content, show_icons: e.target.checked },
                      })
                    }
                    className="w-4 h-4 text-blue-600 rounded cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    إظهار الأيقونات التوضيحية عند العناوين والبنود (رؤية المنصة، رسالتنا، أركان العمل)
                  </span>
                </label>

                {/* تنسيق عنوان المكون الرئيسي */}
                <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200/80">
                  <span className="text-[11px] font-black text-slate-800 block">
                    عنوان المكون الرئيسي (مثل: رؤية المنصة ورسالتها)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">نوع الخط</label>
                      <select
                        value={String(editingBlock.content.title_font || '')}
                        onChange={(e) =>
                          setEditingBlock({
                            ...editingBlock,
                            content: { ...editingBlock.content, title_font: e.target.value },
                          })
                        }
                        className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white font-bold"
                      >
                        {PLATFORM_FONT_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>{f.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">حجم الخط</label>
                      <select
                        value={String(editingBlock.content.title_size || 'default')}
                        onChange={(e) =>
                          setEditingBlock({
                            ...editingBlock,
                            content: { ...editingBlock.content, title_size: e.target.value },
                          })
                        }
                        className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white font-bold"
                      >
                        {BLOCK_TITLE_SIZE_OPTIONS.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">لون الخط</label>
                      <div className="flex items-center gap-1">
                        <input
                          type="color"
                          value={sanitizeColorHex(editingBlock.content.title_color, '#0f172a')}
                          onChange={(e) =>
                            setEditingBlock({
                              ...editingBlock,
                              content: { ...editingBlock.content, title_color: e.target.value },
                            })
                          }
                          className="w-8 h-8 rounded-lg border border-slate-300 p-0.5 bg-white cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={String(editingBlock.content.title_color || '#0f172a')}
                          onChange={(e) =>
                            setEditingBlock({
                              ...editingBlock,
                              content: { ...editingBlock.content, title_color: e.target.value },
                            })
                          }
                          className="flex-1 min-w-0 px-1.5 py-1.5 text-[10px] rounded-lg border border-slate-300 font-mono text-center"
                          dir="ltr"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* تنسيق العناوين الفرعية (رسالتنا / أركان العمل) */}
                {editingBlock.block_type === 'text' && (
                  <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200/80">
                    <span className="text-[11px] font-black text-slate-800 block">
                      العناوين الفرعية داخل النص (مثل: رسالتنا، أركان العمل)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">نوع الخط</label>
                        <select
                          value={String(editingBlock.content.subheading_font || '')}
                          onChange={(e) =>
                            setEditingBlock({
                              ...editingBlock,
                              content: { ...editingBlock.content, subheading_font: e.target.value },
                            })
                          }
                          className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white font-bold"
                        >
                          {PLATFORM_FONT_OPTIONS.map((f) => (
                            <option key={f.value} value={f.value}>{f.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">حجم الخط</label>
                        <select
                          value={String(editingBlock.content.subheading_size || 'default')}
                          onChange={(e) =>
                            setEditingBlock({
                              ...editingBlock,
                              content: { ...editingBlock.content, subheading_size: e.target.value },
                            })
                          }
                          className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white font-bold"
                        >
                          {BLOCK_SUBHEADING_SIZE_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>{s.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">لون الخط</label>
                        <div className="flex items-center gap-1">
                          <input
                            type="color"
                            value={sanitizeColorHex(editingBlock.content.subheading_color, '#0f172a')}
                            onChange={(e) =>
                              setEditingBlock({
                                ...editingBlock,
                                content: { ...editingBlock.content, subheading_color: e.target.value },
                              })
                            }
                            className="w-8 h-8 rounded-lg border border-slate-300 p-0.5 bg-white cursor-pointer shrink-0"
                          />
                          <input
                            type="text"
                            value={String(editingBlock.content.subheading_color || '#0f172a')}
                            onChange={(e) =>
                              setEditingBlock({
                                ...editingBlock,
                                content: { ...editingBlock.content, subheading_color: e.target.value },
                              })
                            }
                            className="flex-1 min-w-0 px-1.5 py-1.5 text-[10px] rounded-lg border border-slate-300 font-mono text-center"
                            dir="ltr"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* تنسيق النصوص والفقرات */}
                <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200/80">
                  <span className="text-[11px] font-black text-slate-800 block">
                    النصوص والفقرات وبنود العمل
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">نوع خط النص</label>
                      <select
                        value={String(editingBlock.content.body_font || '')}
                        onChange={(e) =>
                          setEditingBlock({
                            ...editingBlock,
                            content: { ...editingBlock.content, body_font: e.target.value },
                          })
                        }
                        className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white font-bold"
                      >
                        {PLATFORM_FONT_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>{f.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">حجم خط النص</label>
                      <select
                        value={String(editingBlock.content.body_size || 'default')}
                        onChange={(e) =>
                          setEditingBlock({
                            ...editingBlock,
                            content: { ...editingBlock.content, body_size: e.target.value },
                          })
                        }
                        className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white font-bold"
                      >
                        {BLOCK_BODY_SIZE_OPTIONS.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">تباعد الأسطر</label>
                      <select
                        value={String(editingBlock.content.line_height || 'default')}
                        onChange={(e) =>
                          setEditingBlock({
                            ...editingBlock,
                            content: { ...editingBlock.content, line_height: e.target.value },
                          })
                        }
                        className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white font-bold"
                      >
                        {BLOCK_LINE_HEIGHT_OPTIONS.map((lh) => (
                          <option key={lh.value} value={lh.value}>{lh.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">لون النص</label>
                      <div className="flex items-center gap-1">
                        <input
                          type="color"
                          value={sanitizeColorHex(editingBlock.content.body_color, '#334155')}
                          onChange={(e) =>
                            setEditingBlock({
                              ...editingBlock,
                              content: { ...editingBlock.content, body_color: e.target.value },
                            })
                          }
                          className="w-8 h-8 rounded-lg border border-slate-300 p-0.5 bg-white cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={String(editingBlock.content.body_color || '#334155')}
                          onChange={(e) =>
                            setEditingBlock({
                              ...editingBlock,
                              content: { ...editingBlock.content, body_color: e.target.value },
                            })
                          }
                          className="flex-1 min-w-0 px-1.5 py-1.5 text-[10px] rounded-lg border border-slate-300 font-mono text-center"
                          dir="ltr"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t pt-4">
              <button
                onClick={() => {
                  const nextSections = sections.map((sec) =>
                    sec.id === editingBlock.section_id
                      ? {
                          ...sec,
                          blocks: sec.blocks.map((b) => (b.id === editingBlock.id ? editingBlock : b)),
                        }
                      : sec
                  );
                  setSections(nextSections);
                  setEditingBlock(null);
                  if (existingPage?.id) {
                    const saved = dbService.savePage({
                      id: existingPage.id,
                      name,
                      slug,
                      title,
                      description,
                      placement: placement as Page['placement'],
                      sort_order: Number(sortOrder),
                      status,
                      visibility: visibility as Page['visibility'],
                      seo_title: seoTitle || title,
                      seo_description: seoDescription || description,
                      sections: nextSections,
                    });
                    if (saved.id) {
                      setVersions(dbService.getPageVersions(saved.id));
                    }
                    setSavedSuccess(true);
                    setTimeout(() => setSavedSuccess(false), 2500);
                  }
                }}
                className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer"
              >
                حفظ التعديل
              </button>
              <button
                onClick={() => setEditingBlock(null)}
                className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Version History */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-xl bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[85vh] flex flex-col">
            <h3 className="text-base font-bold text-slate-900 mb-1 flex items-center gap-2">
              <History className="w-5 h-5 text-blue-600" />
              <span>سجل إصدارات الصفحة وتاريخ التعديلات</span>
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              يمكنك استعراض كل إصدار سابق، مقارنة الفروق (Diff)، أو استعادة أي إصدار بضغطة زر.
            </p>

            <div className="flex-1 overflow-y-auto space-y-2.5">
              {versions.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  لا توجد إصدارات سابقة محفوظة بعد لهذه الصفحة.
                </div>
              ) : (
                versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md" dir="ltr">
                          v{ver.version_number}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{ver.title}</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block mt-1">{ver.changelog}</span>
                      <span className="text-[10px] text-slate-400 block mt-0.5" dir="ltr">
                        {new Date(ver.created_at).toLocaleString('ar-SA')}
                        {ver.created_by_name && ` • ${ver.created_by_name}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setComparingVersion(ver)}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition cursor-pointer"
                        title="مقارنة الفروق"
                      >
                        <GitCompare className="w-3.5 h-3.5 text-blue-600" />
                        <span>مقارنة</span>
                      </button>

                      <button
                        onClick={() => handleRestoreVersion(ver.id)}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>استعادة</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="mt-4 pt-4 border-t flex justify-end">
              <button
                onClick={() => setShowHistoryModal(false)}
                className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Version Diff View */}
      {comparingVersion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div className="flex items-center gap-2">
                <GitCompare className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">
                  مقارنة الفروق: الإصدار v{comparingVersion.version_number} مع الحالة الحالية
                </h3>
              </div>
              <button
                onClick={() => setComparingVersion(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              {/* Snapshot side */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <span className="font-bold text-slate-500 block text-[11px]">الإصدار السابق (v{comparingVersion.version_number})</span>
                <div>
                  <span className="text-slate-400 block text-[10px]">العنوان:</span>
                  <span className="font-bold text-slate-800">{comparingVersion.snapshot?.page?.title || 'غير محدد'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">الحالة:</span>
                  <span className="font-bold text-slate-800">{comparingVersion.snapshot?.page?.status}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">عدد الأقسام:</span>
                  <span className="font-bold text-slate-800">{comparingVersion.snapshot?.sections?.length || 0}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">عدد المكونات:</span>
                  <span className="font-bold text-slate-800">
                    {comparingVersion.snapshot?.sections?.reduce((sum, s) => sum + (s.blocks?.length || 0), 0) || 0}
                  </span>
                </div>
              </div>

              {/* Current side */}
              <div className="p-4 bg-blue-50/50 border border-blue-200 rounded-2xl space-y-3">
                <span className="font-bold text-blue-700 block text-[11px]">الحالة الحالية في المحرر</span>
                <div>
                  <span className="text-slate-400 block text-[10px]">العنوان:</span>
                  <span className="font-bold text-slate-800">{title}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">الحالة:</span>
                  <span className="font-bold text-slate-800">{status}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">عدد الأقسام:</span>
                  <span className="font-bold text-slate-800">{sections.length}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">عدد المكونات:</span>
                  <span className="font-bold text-slate-800">
                    {sections.reduce((sum, s) => sum + s.blocks.length, 0)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t">
              <button
                onClick={() => handleRestoreVersion(comparingVersion.id)}
                className="px-5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer"
              >
                استعادة هذا الإصدار وتطبيقه الآن
              </button>
              <button
                onClick={() => setComparingVersion(null)}
                className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                إغلاق المقارنة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
