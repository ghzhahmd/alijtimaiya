/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * دليل المجتمع والمختصين - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import { Plus, BookOpen, Users, Building, GraduationCap, Stethoscope, ShieldCheck, Trash2, CheckCircle2, Edit2, Phone, Mail } from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { CommunityDirectoryEntry, CommunityEntityType } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';

const DB_SUPPORTED_ENTITY_TYPES: CommunityEntityType[] = [
  'specialist',
  'charity',
  'counseling_center',
  'neighborhood_committee',
  'mediator',
];

export const CommunityDirectoryAdminView: React.FC = () => {
  const [entries, setEntries] = useState<CommunityDirectoryEntry[]>(() => dbPhase2.getCommunityDirectory());
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<CommunityDirectoryEntry | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  const [name, setName] = useState('');
  const [entityType, setEntityType] = useState<CommunityEntityType>('specialist');
  const [field, setField] = useState('الإصلاح والتوجيه الأسري');
  const [location, setLocation] = useState('مأرب');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [notes, setNotes] = useState('');

  const canManage = authService.hasRole('super_admin') || authService.hasRole('platform_manager');

  const typeLabels: Record<CommunityEntityType, { text: string; icon: React.ElementType }> = {
    specialist: { text: 'مختص ومستشار', icon: ShieldCheck },
    charity: { text: 'جمعية خيرية', icon: Building },
    counseling_center: { text: 'مركز إرشاد وتوجيه', icon: Building },
    neighborhood_committee: { text: 'لجنة حي ومجتمع', icon: Users },
    mediator: { text: 'مصلح ووسيط مجتمعي', icon: Users },
    social_figure: { text: 'شخصية اجتماعية (محلي)', icon: Users },
    reformer: { text: 'مصلح اجتماعي (محلي)', icon: Users },
    institution: { text: 'مؤسسة أهلية (محلي)', icon: Building },
    initiative: { text: 'مبادرة مجتمعية (محلي)', icon: Users },
    center: { text: 'مركز تنموي (محلي)', icon: Building },
    health_facility: { text: 'منشأة صحية (محلي)', icon: Stethoscope },
    educational_facility: { text: 'منشأة تعليمية (محلي)', icon: GraduationCap },
    partner: { text: 'شريك استراتيجي (محلي)', icon: Building },
  };

  const filtered = entries.filter((e) => {
    if (typeFilter !== 'all' && e.entity_type !== typeFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return e.name.toLowerCase().includes(q) || e.field.toLowerCase().includes(q);
    }
    return true;
  });

  useEffect(() => {
    dbPhase2.syncAllFromSupabase().then(() => {
      setEntries(dbPhase2.getCommunityDirectory());
    }).catch(() => {});
  }, []);

  const openAddModal = () => {
    setEditingEntry(null);
    setFormError(null);
    setName('');
    setEntityType('specialist');
    setField('الإصلاح والتوجيه الأسري');
    setLocation('مأرب');
    setContactPhone('');
    setContactEmail('');
    setNotes('');
    setShowModal(true);
  };

  const openEditModal = (entry: CommunityDirectoryEntry) => {
    setEditingEntry(entry);
    setFormError(null);
    setName(entry.name || '');
    setEntityType(entry.entity_type || 'specialist');
    setField(entry.field || '');
    setLocation(entry.general_location || '');
    setContactPhone(entry.contact_phone || '');
    setContactEmail(entry.contact_email || '');
    setNotes(entry.notes || '');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!name.trim()) {
      setFormError('يرجى إدخال اسم الجهة أو المختص.');
      return;
    }
    setFormError(null);
    setSaveNotice(null);
    setIsSaving(true);
    try {
      const { syncedToCloud } = await dbPhase2.saveCommunityEntryAsync({
        id: editingEntry?.id,
        name: name.trim(),
        entity_type: entityType,
        field,
        general_location: location,
        contact_phone: contactPhone.trim() || undefined,
        contact_email: contactEmail.trim() || undefined,
        notes,
      });

      setEntries(dbPhase2.getCommunityDirectory());
      setShowModal(false);
      setEditingEntry(null);
      setName('');
      setContactPhone('');
      setContactEmail('');
      setNotes('');
      setSaveNotice(
        syncedToCloud
          ? { text: 'تم حفظ بيانات الدليل ومزامنتها مع Supabase بنجاح.' }
          : { text: 'تم الحفظ محلياً؛ قد يكون التصنيف غير مدعوم سحابياً أو الاتصال متوقفاً.', isError: true }
      );
    } catch (err: any) {
      setFormError(err?.message || 'حدث خطأ أثناء حفظ البيانات. يرجى المحاولة مرة أخرى.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleVerify = async (id: string) => {
    const { syncedToCloud } = await dbPhase2.toggleCommunityVerifyAsync(id);
    setEntries(dbPhase2.getCommunityDirectory());
    setSaveNotice(
      syncedToCloud
        ? { text: 'تم تحديث حالة الاعتماد ومزامنتها في Supabase.' }
        : { text: 'تم تحديث الحالة محلياً، وتعذرت المزامنة الفورية مع السحابة.', isError: true }
    );
  };

  const handleDelete = async (id: string) => {
    const { syncedToCloud } = await dbPhase2.deleteCommunityEntryAsync(id);
    setConfirmDeleteId(null);
    setEntries(dbPhase2.getCommunityDirectory());
    setSaveNotice(
      syncedToCloud
        ? { text: 'تم حذف السجل من الدليل وقاعدة البيانات.' }
        : { text: 'تم حذف السجل محلياً، وتعذر الحذف السحابي الفوري.', isError: true }
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">دليل المجتمع والمختصين والمراكز</h2>
          <p className="text-xs text-slate-500 mt-1">
            سجل موثق للشخصيات والمصلحين والمراكز الاجتماعية ولجان الأحياء الداعمة للمجتمع.
          </p>
        </div>

        {canManage && (
          <button
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة إلى الدليل</span>
          </button>
        )}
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

      {/* Filter and Search */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو التخصص..."
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
          >
            <option value="all">كافة الفئات</option>
            {Object.entries(typeLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v.text}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Entries List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="لا توجد بيانات مسجلة في دليل المجتمع"
          description="يمكن إضافة المصلحين الاجتماعيين، الأكاديميين، المستشارين الأسريين، والمراكز المعتمدة."
          actionText={canManage ? 'إضافة إلى الدليل' : undefined}
          onAction={openAddModal}
          className="bg-white py-16"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const Icon = typeLabels[item.entity_type]?.icon || Users;
            return (
              <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800">
                    {typeLabels[item.entity_type]?.text}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {canManage ? (
                      <button
                        type="button"
                        onClick={() => handleToggleVerify(item.id)}
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold cursor-pointer inline-flex items-center gap-1 ${
                          item.is_verified !== false
                            ? 'text-emerald-700 bg-emerald-50'
                            : 'text-amber-700 bg-amber-50'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{item.is_verified !== false ? 'معتمد' : 'قيد المراجعة'}</span>
                      </button>
                    ) : (
                      <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-bold">
                        {item.is_verified !== false ? 'معتمد' : 'قيد المراجعة'}
                      </span>
                    )}

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="p-1 text-slate-400 hover:text-blue-700 rounded-lg cursor-pointer"
                        title="تعديل"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {canManage && (
                      confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="px-2 py-0.5 text-[10px] font-bold text-white bg-rose-600 rounded-md cursor-pointer"
                          >
                            حذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1.5 py-0.5 text-[10px] font-bold text-slate-600 bg-slate-100 rounded-md cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 mb-2">
                  <div className="p-2 rounded-xl bg-slate-100 text-blue-700">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{item.name}</h3>
                </div>

                <p className="text-xs text-slate-600 mb-2">{item.field}</p>

                {(item.contact_phone || item.contact_email) && (
                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 mb-2" dir="ltr">
                    {item.contact_phone && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Phone className="w-3 h-3 text-blue-600" />
                        {item.contact_phone}
                      </span>
                    )}
                    {item.contact_email && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Mail className="w-3 h-3 text-blue-600" />
                        {item.contact_email}
                      </span>
                    )}
                  </div>
                )}

                <div className="pt-2 border-t text-[11px] text-slate-400 flex justify-between">
                  <span>الموقع: {item.general_location}</span>
                  <span>آخر تواصل: {item.last_contact_date}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: New / Edit Entry */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-4 border-b pb-3">
              {editingEntry ? 'تعديل بيانات الدليل المجتمعي' : 'إضافة إلى دليل المجتمع'}
            </h3>
            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الاسم أو الجهة *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: د. إبراهيم ... (مستشار أسري)"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الفئة (المدعومة في قاعدة البيانات)</label>
                <select
                  value={entityType}
                  onChange={(e) => setEntityType(e.target.value as CommunityEntityType)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                >
                  {DB_SUPPORTED_ENTITY_TYPES.map((k) => (
                    <option key={k} value={k}>
                      {typeLabels[k].text}
                    </option>
                  ))}
                  {!DB_SUPPORTED_ENTITY_TYPES.includes(entityType) && (
                    <option value={entityType}>{typeLabels[entityType]?.text || entityType}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">مجال الاختصاص والخبرة</label>
                <input
                  type="text"
                  value={field}
                  onChange={(e) => setField(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الموقع العام</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">هاتف التواصل</label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+967 ..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">البريد الإلكتروني</label>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="contact@example.org"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات التعاون والتنسيق (محلية)</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
                  {formError}
                </div>
              )}

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'جاري الحفظ...' : editingEntry ? 'حفظ التعديلات' : 'حفظ في الدليل'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setEditingEntry(null);
                  }}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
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
