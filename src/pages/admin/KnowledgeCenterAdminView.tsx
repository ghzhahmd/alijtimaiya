/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * مركز المعرفة والوثائق الذكي - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * الميثاق: محرك بحث وتحليل في ملفات PDF والتقارير والأدلة مع إظهار المرجع المتاح دون اختراع أي مصدر.
 */

import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Search,
  FileText,
  Sparkles,
  Plus,
  Eye,
  Edit2,
  Trash2,
  Upload,
  CheckCircle2,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { aiService } from '../../services/ai';
import { dbPhase2 } from '../../services/db_phase2';
import { KnowledgeDocument } from '../../types/phase3';
import { EmptyState } from '../../components/EmptyState';
import { sanitizeSafeFileUrl } from '../../utils/safeUrl';

export function getStoredDocs(): KnowledgeDocument[] {
  return dbPhase2.getKnowledgeDocuments();
}

const CATEGORY_LABELS: Record<string, string> = {
  all: 'كافة الوثائق',
  policy: 'سياسات وحوكمة',
  guide: 'أدلة إجرائية',
  study: 'دراسات وأبحاث',
  report: 'تقارير رسمية',
};

export const KnowledgeCenterAdminView: React.FC = () => {
  const [docs, setDocs] = useState<KnowledgeDocument[]>(() => getStoredDocs());
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<{ reply: string; sources?: any[] } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add / Edit doc modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState<KnowledgeDocument | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<KnowledgeDocument['category']>('guide');
  const [newSummary, setNewSummary] = useState('');
  const [newPageCount, setNewPageCount] = useState<number>(10);
  const [newFullText, setNewFullText] = useState('');
  const [newAccessLevel, setNewAccessLevel] = useState<KnowledgeDocument['access_level']>('staff');
  const [newFileUrl, setNewFileUrl] = useState('');
  const [newFileName, setNewFileName] = useState('');
  const [newFileType, setNewFileType] = useState<KnowledgeDocument['file_type']>('pdf');
  const [newFileSizeKb, setNewFileSizeKb] = useState<number | undefined>(undefined);
  const [newIsVerified, setNewIsVerified] = useState<boolean>(true);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [docFormError, setDocFormError] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // Selected Doc Modal
  const [selectedDoc, setSelectedDoc] = useState<KnowledgeDocument | null>(null);

  useEffect(() => {
    let active = true;
    dbPhase2.fetchKnowledgeDocumentsAsync().then((remoteDocs) => {
      if (!active) return;
      setDocs(remoteDocs);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const openAddModal = () => {
    setEditingDoc(null);
    setDocFormError(null);
    setNewTitle('');
    setNewCategory('guide');
    setNewSummary('');
    setNewPageCount(10);
    setNewFullText('');
    setNewAccessLevel('staff');
    setNewFileUrl('');
    setNewFileName('');
    setNewFileType('pdf');
    setNewFileSizeKb(undefined);
    setNewIsVerified(true);
    setShowAddModal(true);
  };

  const openEditModal = (doc: KnowledgeDocument) => {
    setEditingDoc(doc);
    setDocFormError(null);
    setNewTitle(doc.title || '');
    setNewCategory(doc.category || 'guide');
    setNewSummary(doc.content_summary || '');
    setNewPageCount(doc.page_count || 1);
    setNewFullText(doc.full_text || '');
    setNewAccessLevel(doc.access_level || 'staff');
    setNewFileUrl(doc.file_url || '');
    setNewFileName(doc.file_name || '');
    setNewFileType(doc.file_type || 'pdf');
    setNewFileSizeKb(doc.file_size_kb);
    setNewIsVerified(doc.is_verified !== false);
    setShowAddModal(true);
  };

  const handleUploadDocFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingFile(true);
    setSaveFeedback(null);
    try {
      const uploaded = await dbPhase2.uploadMediaFile(file);
      if (uploaded.success && uploaded.url) {
        setNewFileUrl(uploaded.url);
        setNewFileName(file.name);
        setNewFileSizeKb(Math.max(1, Math.round(file.size / 1024)));
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.doc') || lower.endsWith('.docx')) setNewFileType('doc');
        else if (lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv')) setNewFileType('xls');
        else if (lower.endsWith('.txt') || lower.endsWith('.md')) setNewFileType('txt');
        else setNewFileType('pdf');
        if (!newTitle.trim()) {
          setNewTitle(file.name.replace(/\.[^/.]+$/, ''));
        }
        setSaveFeedback({ text: uploaded.message || 'تم رفع الملف وتجهيز رابطه بنجاح.' });
      } else {
        setSaveFeedback({ text: uploaded.message || 'تعذر رفع الملف، يمكنك إدخال الرابط المباشر يدوياً.', isError: true });
      }
    } finally {
      setIsUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setAiAnswer(null);

    const res = await aiService.searchKnowledgeCenter(searchQuery.trim(), docs);
    setAiAnswer(res);
    setIsSearching(false);
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!newTitle.trim() || !newSummary.trim()) {
      setDocFormError('يرجى إدخال عنوان الوثيقة وملخص محتواها.');
      return;
    }

    setDocFormError(null);
    setIsSaving(true);
    setSaveFeedback(null);
    try {
      const { syncedToCloud } = await dbPhase2.saveKnowledgeDocAsync({
        id: editingDoc?.id,
        title: newTitle.trim(),
        category: newCategory,
        file_name: newFileName.trim() || editingDoc?.file_name || `${newTitle.trim().replace(/\s+/g, '_')}.${newFileType}`,
        file_url: newFileUrl.trim() || editingDoc?.file_url || '',
        file_type: newFileType,
        file_size_kb: newFileSizeKb || editingDoc?.file_size_kb,
        page_count: Number(newPageCount) || 1,
        is_verified: newIsVerified,
        content_summary: newSummary.trim(),
        full_text: newFullText.trim() || newSummary.trim(),
        uploaded_by: editingDoc?.uploaded_by || 'مدير النظام',
        access_level: newAccessLevel,
      });
      setDocs(dbPhase2.getKnowledgeDocuments());
      setShowAddModal(false);
      setEditingDoc(null);
      setNewTitle('');
      setNewSummary('');
      setNewFullText('');
      setNewFileUrl('');
      setNewFileName('');
      setSaveFeedback(
        syncedToCloud
          ? { text: editingDoc ? 'تم تحديث الوثيقة ومزامنتها مع Supabase بنجاح.' : 'تمت إضافة الوثيقة ومزامنتها مع Supabase بنجاح.' }
          : { text: 'تم الحفظ محلياً فقط، وتعذرت المزامنة الفورية مع السحابة.', isError: true }
      );
    } catch (err: any) {
      setDocFormError(err?.message || 'حدث خطأ أثناء حفظ الوثيقة. تم الإبقاء على المدخلات للمحاولة مجدداً.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    const { syncedToCloud } = await dbPhase2.deleteKnowledgeDocAsync(id);
    setDocs(dbPhase2.getKnowledgeDocuments());
    setConfirmDeleteId(null);
    if (selectedDoc?.id === id) setSelectedDoc(null);
    setSaveFeedback(
      syncedToCloud
        ? { text: 'تم حذف الوثيقة من السجل والسحابة.' }
        : { text: 'تم حذف الوثيقة محلياً، وتعذر حذفها من السحابة حالياً.', isError: true }
    );
  };

  const filteredDocs = docs.filter((d) => {
    if (activeCategory !== 'all' && d.category !== activeCategory) return false;
    return true;
  });

  return (
    <div className="space-y-6 text-right">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <BookOpen className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">مركز المعرفة والوثائق الذكي</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            البحث في الأدلة واللوائح والتقارير الرسمية مع توثيق المصدر والمراجع دون اختلاق.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>إضافة وثيقة للمركز المعرفي</span>
        </button>
      </div>

      {saveFeedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold ${
            saveFeedback.isError
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {saveFeedback.text}
        </div>
      )}

      {/* AI Semantic Search Box */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-bold text-slate-900">محرك البحث الذكي المستند للوثائق والمراجع</h3>
          </div>
          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
            ميثاق المصداقية مفعّل (بدون اختلاق)
          </span>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute right-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="اكتب استفسارك للبحث في لوائح المنصة (مثال: ما هي شروط سرية جلسات الوساطة؟ ضوابط قبول التبرعات؟)"
              className="w-full pr-10 pl-4 py-2.5 text-xs rounded-xl border border-slate-300 outline-none focus:border-blue-600 font-medium"
            />
          </div>

          <button
            type="submit"
            disabled={isSearching || !searchQuery.trim()}
            className="px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shrink-0 disabled:opacity-50"
          >
            {isSearching ? 'جاري التحليل واستخراج الاقتباسات...' : 'بحث دلالي ذكي'}
          </button>
        </form>

        {aiAnswer && (
          <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-blue-700 bg-blue-100/70 px-2.5 py-1 rounded-md inline-block">
                إجابة مستندة للمراجع المعتمدة
              </span>
              <button
                onClick={() => setAiAnswer(null)}
                className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                إغلاق
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
              {aiAnswer.reply}
            </p>

            {aiAnswer.sources && aiAnswer.sources.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <span className="text-[11px] font-bold text-slate-600 block">المراجع والوثائق المستند إليها:</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {aiAnswer.sources.map((src, idx) => (
                    <div key={idx} className="p-2.5 bg-white rounded-xl border border-slate-200 text-xs">
                      <p className="font-bold text-slate-800">{src.title || src.file_name}</p>
                      {src.relevance && (
                        <p className="text-[10px] text-slate-500 mt-0.5">{src.relevance}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Category Tabs */}
      <div className="flex gap-2 p-1 bg-slate-200/70 rounded-xl w-full sm:w-fit max-w-full overflow-x-auto">
        {Object.entries(CATEGORY_LABELS).map(([catKey, catLabel]) => (
          <button
            key={catKey}
            onClick={() => setActiveCategory(catKey)}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap ${
              activeCategory === catKey ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            {catLabel} {catKey === 'all' ? `(${docs.length})` : `(${docs.filter((d) => d.category === catKey).length})`}
          </button>
        ))}
      </div>

      {/* Documents List */}
      <div className="space-y-4">
        {filteredDocs.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="لا توجد وثائق مسجلة في هذا التصنيف"
            description="تُحمّل الوثائق مباشرة من قاعدة البيانات، ويمكن إضافة وثائق جديدة لإدراجها في الفهرس المعرفي."
            actionText="إضافة وثيقة الآن"
            onAction={openAddModal}
            className="bg-white py-12"
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredDocs.map((doc) => (
              <div
                key={doc.id}
                className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between hover:shadow-md transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg">
                        {CATEGORY_LABELS[doc.category] || doc.category}
                      </span>
                      {doc.is_verified !== false && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>موثقة</span>
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono uppercase bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                      {doc.file_type}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-slate-900 leading-snug">{doc.title}</h4>
                    <p className="text-xs text-slate-500 mt-2 line-clamp-3 leading-relaxed">
                      {doc.content_summary}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 mt-4">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-3">
                    <span>{doc.uploaded_by}</span>
                    <span>{doc.page_count} صفحة</span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setSelectedDoc(doc)}
                        className="px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>قراءة الوثيقة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(doc)}
                        className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-xl transition cursor-pointer"
                        title="تعديل الوثيقة"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {confirmDeleteId === doc.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleDeleteDoc(doc.id)}
                          className="px-2.5 py-1 text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                        >
                          تأكيد
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(doc.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                        title="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Document Details View */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div>
                <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg">
                  {CATEGORY_LABELS[selectedDoc.category] || selectedDoc.category}
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1">{selectedDoc.title}</h3>
              </div>
              <button
                onClick={() => setSelectedDoc(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">نوع الملف</span>
                <span className="font-mono font-bold text-slate-800 uppercase">{selectedDoc.file_type}</span>
              </div>
              <div className="p-2.5 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">عدد الصفحات</span>
                <span className="font-bold text-slate-800">{selectedDoc.page_count} صفحة</span>
              </div>
              <div className="p-2.5 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">مستوى الصلاحية</span>
                <span className="font-bold text-slate-800">
                  {selectedDoc.access_level === 'public' ? 'عام' : 'منسوبي المنصة'}
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-700 mb-1">الملخص التنفيذي</h4>
              <div className="p-3 bg-blue-50/50 border border-blue-100 rounded-xl text-xs text-slate-700 leading-relaxed">
                {selectedDoc.content_summary}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-700 mb-1">النصوص واللوائح المعتمدة</h4>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 leading-relaxed max-h-60 overflow-y-auto whitespace-pre-wrap font-sans">
                {selectedDoc.full_text || 'لا تتوفر نصوص تفصيلية مسجلة لهذه الوثيقة.'}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-[11px] text-slate-400">
              <span>الجهة الراعية: {selectedDoc.uploaded_by}</span>
              <div className="flex items-center gap-2">
                {(() => {
                  const safeDocUrl = sanitizeSafeFileUrl(selectedDoc.file_url);
                  if (safeDocUrl) {
                    return (
                      <a
                        href={safeDocUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>فتح / تحميل الملف</span>
                      </a>
                    );
                  }
                  if (selectedDoc.file_url) {
                    return (
                      <span className="text-[11px] font-bold text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg">
                        رابط الملف غير صالح للعرض الآمن
                      </span>
                    );
                  }
                  return null;
                })()}
                <button
                  onClick={() => setSelectedDoc(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Document */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-black text-slate-900 border-b pb-3">
              {editingDoc ? 'تعديل بيانات الوثيقة' : 'إضافة وثيقة أو لائحة جديدة'}
            </h3>

            <form onSubmit={handleAddDoc} className="space-y-3.5 text-xs">
              {docFormError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
                  {docFormError}
                </div>
              )}
              <div>
                <label className="block font-bold text-slate-700 mb-1">عنوان الوثيقة *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="مثال: الدليل الإجرائي لمصالحات النزاعات الأسرية"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">التصنيف *</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="policy">سياسات وحوكمة</option>
                    <option value="guide">أدلة إجرائية</option>
                    <option value="study">دراسات وأبحاث</option>
                    <option value="report">تقارير رسمية</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">عدد الصفحات</label>
                  <input
                    type="number"
                    min="1"
                    value={newPageCount}
                    onChange={(e) => setNewPageCount(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">مستوى الصلاحية</label>
                <select
                  value={newAccessLevel}
                  onChange={(e) => setNewAccessLevel(e.target.value as KnowledgeDocument['access_level'])}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="staff">منسوبي المنصة وإداراتها</option>
                  <option value="public">متاح للعامة</option>
                  <option value="admin">مقيد للإدارة العليا</option>
                </select>
              </div>

              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-700">ملف الوثيقة أو الرابط المباشر (اختياري)</label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl cursor-pointer transition">
                    {isUploadingFile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{isUploadingFile ? 'جاري الرفع...' : 'رفع ملف'}</span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
                      onChange={handleUploadDocFile}
                      disabled={isUploadingFile}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="url"
                  value={newFileUrl}
                  onChange={(e) => setNewFileUrl(e.target.value)}
                  placeholder="https://... أو ارفع الملف مباشرة"
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono text-[11px]"
                  dir="ltr"
                />
                <label className="flex items-center gap-2 text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={newIsVerified}
                    onChange={(e) => setNewIsVerified(e.target.checked)}
                  />
                  <span>وثيقة معتمدة وموثقة للمرجعية الرسمية</span>
                </label>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">ملخص محتوى الوثيقة *</label>
                <textarea
                  rows={2}
                  required
                  value={newSummary}
                  onChange={(e) => setNewSummary(e.target.value)}
                  placeholder="أدخل موجزاً يوضح نطاق الوثيقة وأهدافها..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 resize-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">النصوص واللوائح المرجعية *</label>
                <textarea
                  rows={4}
                  required
                  value={newFullText}
                  onChange={(e) => setNewFullText(e.target.value)}
                  placeholder="ألصق نصوص الوثيقة أو الأبواب هنا لتمكين محرك البحث الذكي من الإجابة بدقة مع ذكر المراجع..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 resize-none font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl text-white bg-blue-700 hover:bg-blue-800 font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'جاري الحفظ...' : editingDoc ? 'حفظ التعديلات' : 'حفظ في المركز المعرفي'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingDoc(null);
                  }}
                  className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
