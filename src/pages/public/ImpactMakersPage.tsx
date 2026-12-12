/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * صفحة صُنّاع الأثر ووسام الاجتماعية - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * الميثاق: عرض المبادرات الأكثر أثراً والمشاريع المستدامة دون أي تصنيفات سياسية أو أحكام حساسة.
 */

import React, { useState, useEffect } from 'react';
import { Award, Star, Sparkles, HeartHandshake } from 'lucide-react';
import { saasService } from '../../services/saas';
import { dbPhase2 } from '../../services/db_phase2';
import { EmptyState } from '../../components/EmptyState';
import { ImpactMakerItem } from '../../types/phase3';
import { RichTextTokens } from '../../components/RichTextTokens';
import { normalizeImpactMakersList } from '../../utils/impactMakers';

interface ImpactMakersPageProps {
  onNavigate: (path: string) => void;
}

export const ImpactMakersPage: React.FC<ImpactMakersPageProps> = ({ onNavigate }) => {
  const [activeTab, setActiveTab] = useState<'makers' | 'medal'>('makers');
  const [items, setItems] = useState<ImpactMakerItem[]>(() =>
    normalizeImpactMakersList(saasService.getImpactMakers())
  );
  const [publishedStories, setPublishedStories] = useState<any[]>(() =>
    dbPhase2.getPublishedImpactStories()
  );
  const medaledItems = items.filter((i) => Boolean(i?.has_social_medal));

  useEffect(() => {
    const syncLocal = () => {
      setItems(normalizeImpactMakersList(saasService.getImpactMakers()));
      setPublishedStories(dbPhase2.getPublishedImpactStories());
    };
    const handleP2Update = (ev: Event) => {
      const table = (ev as CustomEvent)?.detail?.table;
      if (!table || table === 'impact_makers' || table === 'impact_reports') {
        syncLocal();
      }
    };

    saasService
      .fetchImpactMakersAsync()
      .then((res) => setItems(normalizeImpactMakersList(res)))
      .catch(() => {});

    window.addEventListener('al_ijtimaiah_p2_updated', handleP2Update);
    return () => {
      window.removeEventListener('al_ijtimaiah_p2_updated', handleP2Update);
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 py-12 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <button onClick={() => onNavigate('/')} className="hover:text-blue-700">
            الرئيسية
          </button>
          <span>/</span>
          <span className="text-slate-900 font-bold">صُنّاع الأثر ووسام الاجتماعية</span>
        </div>

        {/* Hero */}
        <div className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#051a4c] rounded-3xl p-8 sm:p-12 text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-amber-300 text-xs font-bold mb-3 border border-white/10">
              <Award className="w-3.5 h-3.5 text-amber-300" />
              <span>التقدير المؤسسي للأثر المجتمعي المستدام</span>
            </span>
            <h1 className="text-3xl sm:text-4xl font-black mb-3">صُنّاع الأثر المجتمعي</h1>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed mb-6">
              نحتفي بالمبادرات الأكثر أثراً، والمشاريع التنموية المستدامة، والفرق الميدانية التي أحدثت تحولاً حقيقياً في حياة المستفيدين، استناداً إلى معايير الحوكمة والنزاهة المؤسسية.
            </p>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('makers')}
                className={`px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer ${
                  activeTab === 'makers'
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 font-black shadow-sm'
                    : 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
                }`}
              >
                المبادرات الأكثر أثراً
              </button>
              <button
                onClick={() => setActiveTab('medal')}
                className={`px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer ${
                  activeTab === 'medal'
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 font-black shadow-sm'
                    : 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
                }`}
              >
                وسام الاجتماعية للأثر
              </button>
            </div>
          </div>
        </div>

        {/* Tab 1: صُنّاع الأثر */}
        {activeTab === 'makers' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-slate-900">سجل الإنجاز والمبادرات المتميزة</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  توثيق الممارسات التنموية الفضلى والمشاريع ذات الأثر المتعدي.
                </p>
              </div>
            </div>

            {items.length === 0 ? (
              <EmptyState
                icon={Award}
                title="سجل صُنّاع الأثر قيد التقييم والاعتماد"
                description="تخضع الترشيحات لمعايير التقييم المؤسسي الميداني المستقل قبل إدراجها رسمياً في لوحة الشرف."
                className="bg-white py-16"
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {items.map((maker) => (
                  <div
                    key={maker.id}
                    className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4 hover:shadow-md transition relative"
                  >
                    {maker.has_social_medal && (
                      <span className="absolute top-5 left-5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                        <span>وسام الاجتماعية</span>
                      </span>
                    )}

                    <div>
                      <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg">
                        {maker.field}
                      </span>
                      <h3 className="text-base font-black text-slate-900 mt-2">{maker.name}</h3>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      <RichTextTokens text={maker.impact_summary} onNavigate={onNavigate} />
                    </p>

                    {Array.isArray(maker.achievements) && maker.achievements.length > 0 && (
                      <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100 space-y-1.5">
                        <span className="text-[11px] font-bold text-slate-700 block">أبرز المخرجات:</span>
                        <ul className="text-xs text-slate-600 space-y-1 pr-4 list-disc">
                          {maker.achievements.map((ach, idx) => (
                            <li key={idx}>
                              <RichTextTokens text={ach} onNavigate={onNavigate} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span>المستفيدون المباشرون:</span>
                      <strong className="text-slate-900 tabular-nums">
                        {(Number(maker.beneficiaries_served ?? 0) || 0).toLocaleString('ar-SA')} مستفيد
                      </strong>
                    </div>

                    {(() => {
                      const linkedCount = publishedStories.filter(
                        (s) => s.impact_maker_id === maker.id
                      ).length;
                      if (linkedCount === 0) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => onNavigate('/impact')}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold border border-emerald-200 transition cursor-pointer"
                        >
                          <HeartHandshake className="w-3.5 h-3.5" />
                          <span>استعراض {linkedCount} قصة أثر موثقة</span>
                        </button>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: وسام الاجتماعية للأثر المجتمعي */}
        {activeTab === 'medal' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs">
              <div className="max-w-2xl mx-auto text-center space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto shadow-inner">
                  <Award className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-black text-slate-900">وسام الاجتماعية للأثر المجتمعي</h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  أعلى وسام تقديري تمنحه منصة "الاجتماعية" للجهات والمبادرات التي تحقق معايير الاستدامة والحوكمة والشمولية المجتمعية.
                </p>
              </div>

              <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 text-center">
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-2">
                  <span className="text-xl font-bold text-blue-700 tabular-nums">1</span>
                  <h4 className="text-xs font-bold text-slate-900">الأثر القابل للقياس</h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    تحقيق نتائج ميدانية مثبتة بالأرقام والوثائق الرسمية.
                  </p>
                </div>
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-2">
                  <span className="text-xl font-bold text-amber-700 tabular-nums">2</span>
                  <h4 className="text-xs font-bold text-slate-900">الاستدامة والتمكين</h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    تحول المستفيدين من الرعاية المؤقتة إلى الاعتماد على الذات والتمكين.
                  </p>
                </div>
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-2">
                  <span className="text-xl font-bold text-emerald-700 tabular-nums">3</span>
                  <h4 className="text-xs font-bold text-slate-900">الحوكمة والنزاهة</h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    الالتزام التام بالشفافية المالية ومعايير حفظ كرامة الإنسان.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-base font-black text-slate-900">المبادرات الحائزة على وسام الاجتماعية</h3>
              {medaledItems.length === 0 ? (
                <EmptyState
                  icon={Sparkles}
                  title="الدورة الحالية لوسام الاجتماعية قيد الترشيح"
                  description="سيتم إعلان الحاصلين على وسام الاجتماعية فور انعقاد لجان التحكيم والاعتماد السنوية."
                  className="bg-white py-12"
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {medaledItems.map((item) => (
                    <div key={item.id} className="bg-white rounded-3xl border border-amber-200 p-6 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-amber-800 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                          وسام الاجتماعية ({item.medal_award_date || 'الدورة الأولى'})
                        </span>
                        <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
                      </div>
                      <h4 className="text-base font-black text-slate-900">{item.name}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        <RichTextTokens text={item.medal_citation || item.impact_summary} onNavigate={onNavigate} />
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
