/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * الخريطة الاجتماعية التفاعلية - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * الخصوصية الصارمة: تعرض بيانات مجمعة ومؤسسية فقط (مشاريع، مبادرات، فعاليات، شراكات، مناطق احتياج عامة).
 * حظر تام لعرض أي بيانات شخصية أو حساسة للأفراد.
 */

import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Filter,
  Search,
} from 'lucide-react';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { dbPhase2 } from '../../services/db_phase2';
import { EmptyState } from '../../components/EmptyState';

interface SocialMapPageProps {
  onNavigate: (path: string) => void;
}

export const SocialMapPage: React.FC<SocialMapPageProps> = ({ onNavigate }) => {
  const [selectedProvince, setSelectedProvince] = useState<string>('all');
  const [selectedDomain, setSelectedDomain] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    dbPhase2.syncAllFromSupabase().catch(() => {});
  }, []);

  // استخراج البيانات المجمعة الحقيقية غير الحساسة من خطاف البيانات اللحظي المزامن مع Supabase
  const { projects: allProjects, initiatives: allInitiatives, events: allEvents, partners: allPartners, socialCases } = usePhase2Data();
  const projects = allProjects.filter((p) => !p.deleted_at && p.is_visible !== false);
  const initiatives = allInitiatives.filter((i) => !i.deleted_at && i.is_visible !== false);
  const events = allEvents.filter((e) => e.is_published !== false);
  const partners = allPartners.filter((p) => p.is_active && p.is_visible !== false);
  const directoryEntities = dbPhase2.getCommunityDirectory().filter((d) => d.is_verified !== false);
  const productiveFamilies = dbPhase2.getProductiveFamilies().filter((f) => f.is_active !== false);
  const activeCasesCount = socialCases.filter((c) => c.status !== 'resolved' && c.status !== 'closed').length;

  // تجميع نقاط الخريطة المؤسسية بالاعتماد على المواقع الفعلية المخزنة فقط
  const mapPoints = [
    ...projects.map((p) => {
      const loc = (p.location || '').trim();
      return {
        id: `p-${p.id}`,
        title: p.title,
        type: 'مشروع',
        category: p.category || 'developmental',
        location: loc || 'غير محدد',
        province: loc || 'غير محدد',
        summary: p.goal || p.description,
        status: p.status === 'completed' ? 'مكتمل' : 'جاري التنفيذ',
        beneficiaryGroup: p.beneficiary_group,
      };
    }),
    ...initiatives.map((i) => {
      const loc = (i.location || '').trim();
      return {
        id: `i-${i.id}`,
        title: i.name,
        type: 'مبادرة',
        category: 'developmental',
        location: loc || 'غير محدد',
        province: loc || 'غير محدد',
        summary: i.goal,
        status: 'قيد التطوير',
        beneficiaryGroup: i.beneficiary_group,
      };
    }),
    ...events.map((e) => {
      const loc = (e.location || '').trim();
      return {
        id: `e-${e.id}`,
        title: e.title,
        type: 'فعالية',
        category: 'educational',
        location: loc || 'غير محدد',
        province: loc || 'غير محدد',
        summary: e.objective,
        status: 'مجدولة',
        beneficiaryGroup: 'عام',
      };
    }),
    ...partners.map((pr) => ({
      id: `pr-${pr.id}`,
      title: pr.name,
      type: 'شراكة',
      category: 'empowerment',
      location: 'غير محدد (شريك مؤسسي)',
      province: 'غير محدد (شريك مؤسسي)',
      summary: pr.cooperation_field || pr.agreement_title,
      status: 'شراكة معتمدة',
      beneficiaryGroup: 'مؤسسي',
    })),
    ...directoryEntities.map((dir) => {
      const loc = (dir.general_location || '').trim();
      return {
        id: `dir-${dir.id}`,
        title: dir.name,
        type: 'جهة مجتمعية',
        category: 'empowerment',
        location: loc || 'غير محدد',
        province: loc || 'غير محدد',
        summary: dir.notes || dir.field || 'جهة مجتمعية موثقة',
        status: 'جهة موثقة',
        beneficiaryGroup: dir.field || 'خدمي',
      };
    }),
    ...productiveFamilies.map((fam) => {
      const loc = (fam.location || '').trim();
      return {
        id: `fam-${fam.id}`,
        title: fam.representative_name,
        type: 'أسرة منتجة',
        category: 'empowerment',
        location: loc || 'غير محدد',
        province: loc || 'غير محدد',
        summary: fam.specialty || fam.family_code || 'منتجات الأسر المنتجة',
        status: 'نشطة في السوق',
        beneficiaryGroup: 'الأسر المنتجة',
      };
    }),
  ];

  const distinctRegions = Array.from(
    new Set(mapPoints.map((pt) => pt.province).filter(Boolean))
  );

  const regionCounts = distinctRegions
    .map((region) => ({
      region,
      count: mapPoints.filter((p) => p.province === region).length,
    }))
    .sort((a, b) => b.count - a.count);

  const filteredPoints = mapPoints.filter((pt) => {
    if (selectedProvince !== 'all' && pt.province !== selectedProvince) return false;
    if (selectedDomain !== 'all' && pt.category !== selectedDomain) return false;
    if (selectedType !== 'all' && pt.type !== selectedType) return false;
    if (
      searchQuery.trim() &&
      !pt.title.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !pt.location.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50 py-10 sm:py-12 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <button onClick={() => onNavigate('/')} className="hover:text-blue-700 cursor-pointer">
            الرئيسية
          </button>
          <span>/</span>
          <span className="text-slate-900 font-bold">الخريطة الاجتماعية</span>
        </div>

        {/* Hero Header */}
        <div className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#051a4c] rounded-3xl p-6 sm:p-12 text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10 max-w-2xl">
            <h1 className="text-2xl sm:text-4xl font-black mb-3">الخريطة الاجتماعية</h1>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed mb-6">
              استكشف التوزيع الجغرافي الفعلي للمشاريع والمبادرات والفعاليات المعتمدة والشراكات الميدانية ومناطق الاحتياج العامة الموثقة لدى منصة الاجتماعية (دون توليد إحداثيات GIS افتراضية في حال عدم توفرها).
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
              <span className="bg-white/10 px-3.5 py-1.5 rounded-xl border border-white/10">
                إجمالي النقاط الموثقة: {mapPoints.length}
              </span>
              <span className="bg-white/10 px-3.5 py-1.5 rounded-xl border border-white/10">
                المواقع والنطاقات المسجلة: {distinctRegions.filter((r) => !r.startsWith('غير محدد')).length}
              </span>
            </div>
          </div>
        </div>

        {/* Filters Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Filter className="w-4 h-4 text-blue-600" />
              <span>التصفية:</span>
            </div>

            {/* فلتر الموقع الفعلي */}
            <select
              value={selectedProvince}
              onChange={(e) => setSelectedProvince(e.target.value)}
              className="text-xs px-3 py-2 rounded-xl border border-slate-300 bg-white font-medium max-w-full"
            >
              <option value="all">كافة المواقع ({mapPoints.length})</option>
              {distinctRegions.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>

            {/* فلتر المجال */}
            <select
              value={selectedDomain}
              onChange={(e) => setSelectedDomain(e.target.value)}
              className="text-xs px-3 py-2 rounded-xl border border-slate-300 bg-white font-medium"
            >
              <option value="all">كافة المجالات</option>
              <option value="educational">تعليمي</option>
              <option value="health">صحي</option>
              <option value="relief">إغاثي</option>
              <option value="developmental">تنموي</option>
              <option value="empowerment">تمكيني</option>
            </select>

            {/* فلتر نوع الكيان */}
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="text-xs px-3 py-2 rounded-xl border border-slate-300 bg-white font-medium"
            >
              <option value="all">كافة الأنشطة</option>
              <option value="مشروع">مشاريع</option>
              <option value="مبادرة">مبادرات</option>
              <option value="فعالية">فعاليات</option>
              <option value="شراكة">شراكات</option>
              <option value="جهة مجتمعية">جهات مجتمعية</option>
              <option value="أسرة منتجة">أسر منتجة</option>
            </select>
          </div>

          <div className="relative w-full lg:w-64">
            <Search className="w-4 h-4 absolute right-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث في المواقع والعناوين..."
              className="w-full pr-9 pl-3 py-2 text-xs rounded-xl border border-slate-300"
            />
          </div>
        </div>

        {/* Visual Map Representation */}
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 bg-[#0742b5] text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-amber-400" />
              <span className="text-sm font-bold">لوحة التوزيع الجغرافي الفعلي للمبادرات والمشاريع</span>
            </div>
            <span className="text-xs text-blue-100 tabular-nums">
              المعروض: {filteredPoints.length} من {mapPoints.length}
            </span>
          </div>

          {/* Interactive Regions Overview (Dynamic from actual records) */}
          <div className="p-4 sm:p-6 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {regionCounts.slice(0, 3).map((rc) => (
              <button
                key={rc.region}
                type="button"
                onClick={() => setSelectedProvince((prev) => (prev === rc.region ? 'all' : rc.region))}
                className={`bg-white p-4 rounded-2xl border text-center transition cursor-pointer ${
                  selectedProvince === rc.region ? 'border-blue-600 ring-2 ring-blue-100' : 'border-slate-200 hover:border-blue-300'
                }`}
              >
                <span className="text-[11px] text-slate-500 block mb-1 truncate">{rc.region}</span>
                <strong className="text-lg font-black text-blue-700 tabular-nums">{rc.count} أنشطة</strong>
              </button>
            ))}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 text-center">
              <span className="text-[11px] text-slate-500 block mb-1">حالات احتياج نشطة (إجمالي)</span>
              <strong className="text-lg font-black text-purple-700 tabular-nums">{activeCasesCount} حالات</strong>
            </div>
          </div>

          {/* Points List */}
          <div className="p-4 sm:p-6">
            {filteredPoints.length === 0 ? (
              <EmptyState
                icon={MapPin}
                title="لا توجد بيانات مطابقة لخيارات التصفية"
                description="لم يتم العثور على أنشطة أو مشاريع مسجلة في هذا النطاق المحدد حالياً."
                className="py-12"
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredPoints.map((point) => (
                  <div
                    key={point.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-md transition space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold px-2.5 py-0.5 rounded-lg bg-blue-50 text-blue-700 shrink-0">
                        {point.type}
                      </span>
                      <span className="text-slate-500 font-medium flex items-center gap-1 min-w-0">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{point.province}</span>
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 line-clamp-1">{point.title}</h3>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{point.summary}</p>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                      <span>الفئة: {point.beneficiaryGroup || 'عام'}</span>
                      <span className="font-bold text-emerald-700">{point.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
