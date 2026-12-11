/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة صُنّاع الأثر ووسام الاجتماعية - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  Award,
  Plus,
  Star,
  CheckCircle2,
  Edit2,
  Trash2,
} from 'lucide-react';
import { saasService } from '../../services/saas';
import { dbPhase2 } from '../../services/db_phase2';
import { ImpactMakerItem } from '../../types/phase3';
import { EmptyState } from '../../components/EmptyState';

export const ImpactMakersAdminView: React.FC = () => {
  const [items, setItems] = useState<ImpactMakerItem[]>(() => saasService.getImpactMakers());
  const [showModal, setShowModal] = useState(false);
  const [showMedalModal, setShowMedalModal] = useState(false);
  const [selectedMaker, setSelectedMaker] = useState<ImpactMakerItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isAwarding, setIsAwarding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  // Form
  const [name, setName] = useState('');
  const [field, setField] = useState('تمكين اقتصادي وأسر منتجة');
  const [summary, setSummary] = useState('');
  const [beneficiaries, setBeneficiaries] = useState(100);
  const [medalCitation, setMedalCitation] = useState('');

  const loadData = () => {
    setItems(saasService.getImpactMakers());
  };

  useEffect(() => {
    saasService.fetchImpactMakersAsync().then(setItems).catch(() => {});
  }, []);

  const handleOpenEdit = (maker: ImpactMakerItem) => {
    setSelectedMaker(maker);
    setName(maker.name || '');
    setField(maker.field || '');
    setSummary(maker.impact_summary || '');
    setBeneficiaries(Number(maker.beneficiaries_served ?? 0) || 0);
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    const delRes = await saasService.deleteImpactMakerAsync(id);
    setConfirmDeleteId(null);
    loadData();
    setSaveNotice(
      delRes.syncedToCloud
        ? { text: 'تم حذف صانع الأثر ومزامنة الحذف مع السحابة.' }
        : { text: delRes.error || 'تم الحذف محلياً، وتعذر الحذف السحابي الفوري.', isError: true }
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!name.trim() || !summary.trim()) {
      setFormError('يرجى إدخال اسم المبادرة وملخص الأثر الميداني.');
      return;
    }
    setFormError(null);
    setIsSaving(true);
    try {
      const savedMaker = await saasService.saveImpactMakerAsync({
        id: selectedMaker ? selectedMaker.id : undefined,
        name: name.trim(),
        field: field.trim(),
        impact_summary: summary.trim(),
        beneficiaries_served: beneficiaries,
        achievements: selectedMaker?.achievements || ['تحقيق معايير الأثر الميداني', 'توثيق التدريب والتأهيل'],
      });

      if (savedMaker.syncedToCloud !== false) {
        dbPhase2.autoPublishToTicker('impact_maker', {
          id: savedMaker.id,
          name: savedMaker.name,
          goal: savedMaker.impact_summary,
          badge_text: 'وسام الاجتماعية',
        });
      }

      setShowModal(false);
      setSelectedMaker(null);
      setName('');
      setSummary('');
      loadData();
      setSaveNotice(
        savedMaker.syncedToCloud !== false
          ? { text: 'تم حفظ بيانات صانع الأثر ومزامنتها مع Supabase بنجاح.' }
          : { text: savedMaker.syncError || 'تم الحفظ محلياً، وتعذرت المزامنة الفورية مع السحابة.', isError: true }
      );
    } catch (err: any) {
      setFormError(err?.message || 'حدث خطأ أثناء حفظ بيانات صانع الأثر.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAwardMedal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMaker || isAwarding) return;
    setFormError(null);
    setIsAwarding(true);
    try {
      const awarded = await saasService.awardSocialMedalAsync(selectedMaker.id, medalCitation);

      if (awarded?.syncedToCloud !== false) {
        dbPhase2.autoPublishToTicker('impact_maker', {
          id: selectedMaker.id,
          name: selectedMaker.name,
          goal: `تم منح وسام الاجتماعية لـ ${selectedMaker.name}: ${medalCitation || 'تقديراً لإسهاماته في صناعة الأثر'}`,
          badge_text: 'وسام الاجتماعية',
        });
      }

      setShowMedalModal(false);
      setSelectedMaker(null);
      setMedalCitation('');
      loadData();
      setSaveNotice(
        awarded?.syncedToCloud !== false
          ? { text: 'تم منح وسام الاجتماعية وتوثيقه في السحابة بنجاح.' }
          : { text: awarded?.syncError || 'تم منح الوسام محلياً، وتعذرت المزامنة السحابية الفورية.', isError: true }
      );
    } catch (err: any) {
      setFormError(err?.message || 'حدث خطأ أثناء منح وسام الاجتماعية.');
    } finally {
      setIsAwarding(false);
    }
  };

  return (
    <div className="space-y-6 text-right">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-amber-100 text-amber-800 rounded-xl">
              <Award className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">إدارة صُنّاع الأثر ووسام الاجتماعية</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            توثيق المبادرات المتميزة، المشاريع المستدامة، وإصدار "وسام الاجتماعية للأثر المجتمعي".
          </p>
        </div>

        <button
          onClick={() => {
            setSelectedMaker(null);
            setName('');
            setSummary('');
            setBeneficiaries(100);
            setShowModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>إضافة مبادرة / صانع أثر</span>
        </button>
      </div>

      {saveNotice && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold ${
            saveNotice.isError
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {saveNotice.text}
        </div>
      )}

      {/* Grid */}
      {items.length === 0 ? (
        <EmptyState
          icon={Award}
          title="لم يتم تسجيل صُنّاع أثر بعد"
          description="يمكنك توثيق أول مبادرة رائدة أو فريق إنجاز متميز لمنحهم التقدير المؤسسي."
          actionText="إضافة أول صانع أثر"
          onAction={() => {
            setSelectedMaker(null);
            setName('');
            setSummary('');
            setBeneficiaries(100);
            setShowModal(true);
          }}
          className="bg-white py-14"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((maker) => (
            <div
              key={maker.id}
              className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4 hover:shadow-md transition relative"
            >
              {maker.has_social_medal ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                  <span>حائز على وسام الاجتماعية ({maker.medal_award_date})</span>
                </span>
              ) : (
                <span className="inline-block text-[10px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-md">
                  مرشح معتمد
                </span>
              )}

              <div>
                <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-md inline-block mb-1">
                  {maker.field}
                </span>
                <h3 className="text-base font-black text-slate-900">{maker.name}</h3>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                {maker.impact_summary}
              </p>

              {maker.medal_citation && (
                <div className="bg-amber-50/60 p-3 rounded-2xl border border-amber-100 text-[11px] text-amber-900 leading-relaxed">
                  <strong>نص حيثيات الوسام:</strong> {maker.medal_citation}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs gap-2">
                <span className="text-slate-500">
                  المستفيدون: <strong>{Number(maker.beneficiaries_served ?? 0) || 0}</strong>
                </span>

                <div className="flex items-center gap-1.5">
                  {!maker.has_social_medal ? (
                    <button
                      onClick={() => {
                        setSelectedMaker(maker);
                        setMedalCitation(`تقديراً للإسهام المتميز في مبادرة ${maker.name} وتحقيق أثر مجتمعي مستدام.`);
                        setShowMedalModal(true);
                      }}
                      className="flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 px-3 py-1.5 rounded-xl transition cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                      <span>منح وسام الاجتماعية</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>معتمد</span>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenEdit(maker)}
                    className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-xl transition cursor-pointer"
                    title="تعديل"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>

                  {confirmDeleteId === maker.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(maker.id)}
                        className="px-2 py-1 text-[10px] font-bold text-white bg-rose-600 rounded-lg cursor-pointer"
                      >
                        حذف
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 text-[10px] font-bold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(maker.id)}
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

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-black text-slate-900">
              {selectedMaker ? 'تعديل بيانات صانع الأثر' : 'إضافة مبادرة لصُنّاع الأثر'}
            </h3>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 font-bold text-rose-800">
                  {formError}
                </div>
              )}
              <div>
                <label className="block font-bold text-slate-700 mb-1">اسم المبادرة / الفريق *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">المجال التنموي *</label>
                <input
                  type="text"
                  required
                  value={field}
                  onChange={(e) => setField(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">ملخص الأثر الميداني المحقق *</label>
                <textarea
                  rows={3}
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 resize-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">عدد المستفيدين الموثقين</label>
                <input
                  type="number"
                  min={1}
                  value={beneficiaries}
                  onChange={(e) => setBeneficiaries(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl text-white bg-blue-700 hover:bg-blue-800 font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'جاري الحفظ...' : 'حفظ في السجل'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Award Medal Modal */}
      {showMedalModal && selectedMaker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#05276b]/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-2 text-amber-700">
              <Star className="w-5 h-5 fill-amber-400" />
              <h3 className="text-base font-black text-slate-900">
                منح وسام الاجتماعية للأثر المجتمعي
              </h3>
            </div>

            <p className="text-xs text-slate-600">
              الجهة المرشحة: <strong>{selectedMaker.name}</strong>
            </p>

            <form onSubmit={handleAwardMedal} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">نص حيثيات منح الوسام *</label>
                <textarea
                  rows={4}
                  required
                  value={medalCitation}
                  onChange={(e) => setMedalCitation(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 resize-none font-medium"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowMedalModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isAwarding}
                  className="px-5 py-2 rounded-xl text-blue-950 bg-amber-400 hover:bg-amber-500 font-black cursor-pointer disabled:opacity-50"
                >
                  {isAwarding ? 'جاري الإصدار...' : 'إصدار الوسام رسمياً'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
