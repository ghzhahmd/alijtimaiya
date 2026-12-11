/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة الحملات الاجتماعية - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Flame,
  HeartHandshake,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Calendar,
  FolderKanban,
  ExternalLink,
  X,
  CreditCard,
  Building,
  Wallet,
  Coins,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { Campaign, CampaignStatus, CampaignType, Project, DonationMethod } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';

export const CampaignsAdminView: React.FC = () => {
  const [campaigns, setCampaigns] = useState<Campaign[]>(dbPhase2.getCampaigns());
  const [projects] = useState<Project[]>(dbPhase2.getProjects());
  const [showModal, setShowModal] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [showDonateModal, setShowDonateModal] = useState<Campaign | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [type, setType] = useState<CampaignType>('urgent');
  const [status, setStatus] = useState<CampaignStatus>('active');
  const [goalStatement, setGoalStatement] = useState('');
  const [duration, setDuration] = useState('30 يوماً');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [targetAmount, setTargetAmount] = useState(100000);
  const [linkedProjectId, setLinkedProjectId] = useState('');

  // Quick donate modal fields
  const [donorName, setDonorName] = useState('');
  const [donorPhone, setDonorPhone] = useState('');
  const [donateAmount, setDonateAmount] = useState(500);
  const [paymentMethod, setPaymentMethod] = useState<DonationMethod>('online');

  const canManage = authService.hasPermission('campaigns:manage');

  const typeLabels: Record<CampaignType, string> = {
    urgent: 'حملة عاجلة',
    disaster: 'كوارث وأزمات',
    seasonal: 'موسمية',
    permanent: 'دائمة',
    crowdfunding: 'تمويل جماعي',
  };

  const statusLabels: Record<CampaignStatus, { text: string; bg: string; textCol: string }> = {
    upcoming: { text: 'قادمة', bg: 'bg-blue-50', textCol: 'text-blue-700' },
    active: { text: 'نشطة', bg: 'bg-emerald-50', textCol: 'text-emerald-700' },
    completed: { text: 'منتهية', bg: 'bg-slate-100', textCol: 'text-slate-700' },
    paused: { text: 'متوقفة مؤقتاً', bg: 'bg-amber-50', textCol: 'text-amber-700' },
  };

  const openAdd = () => {
    setEditingCampaign(null);
    setTitle('');
    setType('urgent');
    setStatus('active');
    setGoalStatement('');
    setDuration('30 يوماً');
    setStartDate(new Date().toISOString().split('T')[0]);
    setEndDate('');
    setTargetAmount(100000);
    setLinkedProjectId('');
    setShowModal(true);
  };

  const openEdit = (c: Campaign) => {
    setEditingCampaign(c);
    setTitle(c.title);
    setType(c.type);
    setStatus(c.status);
    setGoalStatement(c.goal_statement);
    setDuration(c.duration);
    setStartDate(c.start_date || '');
    setEndDate(c.end_date || '');
    setTargetAmount(c.target_amount);
    setLinkedProjectId(c.linked_project_id || '');
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    dbPhase2.saveCampaign({
      id: editingCampaign?.id,
      title,
      type,
      status,
      goal_statement: goalStatement,
      duration,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
      target_amount: Number(targetAmount),
      linked_project_id: linkedProjectId || undefined,
    });

    setCampaigns(dbPhase2.getCampaigns());
    setShowModal(false);
  };

  const handleTogglePause = (c: Campaign) => {
    const nextStatus: CampaignStatus = c.status === 'active' ? 'paused' : 'active';
    dbPhase2.saveCampaign({
      ...c,
      status: nextStatus,
    });
    setCampaigns(dbPhase2.getCampaigns());
  };

  const handleConfirmDonation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!showDonateModal) return;

    dbPhase2.recordDonation({
      donor_name: donorName.trim() || 'فاعل خير',
      donor_phone: donorPhone.trim() || undefined,
      amount: Number(donateAmount),
      campaign_id: showDonateModal.id,
      campaign_title: showDonateModal.title,
      project_id: showDonateModal.linked_project_id,
      payment_method: paymentMethod,
    });

    setCampaigns(dbPhase2.getCampaigns());
    setShowDonateModal(null);
    setDonorName('');
    setDonorPhone('');
    setDonateAmount(500);
  };

  const handleDelete = (id: string, campTitle: string) => {
    if (!window.confirm(`هل أنت متأكد من حذف الحملة "${campTitle}"؟`)) return;
    dbPhase2.deleteCampaign(id);
    setCampaigns(dbPhase2.getCampaigns());
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">إدارة الحملات والمبادرات التمويلية</h2>
          <p className="text-xs text-slate-500 mt-1">
            إطلاق ومتابعة الحملات العاجلة والموسمية والدائمة واحتساب المبالغ المعتمدة من التبرعات المؤكدة فعلياً.
          </p>
        </div>

        {canManage && (
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>إطلاق حملة جديدة</span>
          </button>
        )}
      </div>

      {/* Campaigns Grid */}
      {campaigns.length === 0 ? (
        <EmptyState
          icon={Flame}
          title="لا توجد حملات نشطة مسجلة حاليًا"
          description="يمكن لإدارة المنصة إنشاء أول حملة اجتماعية أو موسمية والبدء بجمع التبرعات الموثقة."
          actionText={canManage ? 'إطلاق أول حملة' : undefined}
          onAction={openAdd}
          className="bg-white py-16"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {campaigns.map((c) => {
            const st = statusLabels[c.status];
            const pct = c.target_amount > 0 ? Math.round((c.achieved_amount / c.target_amount) * 100) : 0;
            const linkedProj = projects.find((p) => p.id === c.linked_project_id);

            return (
              <div
                key={c.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      {typeLabels[c.type]}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${st.bg} ${st.textCol}`}>
                      {st.text}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 mb-1.5">{c.title}</h3>
                  <p className="text-xs text-slate-500 line-clamp-2 mb-3 leading-relaxed">{c.goal_statement}</p>

                  {/* Dates & Linked Project Badges */}
                  <div className="flex flex-wrap items-center gap-2 mb-3 text-[10px] text-slate-500">
                    {c.start_date && (
                      <span className="flex items-center gap-1 font-mono bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>{c.start_date} {c.end_date ? `إلى ${c.end_date}` : ''}</span>
                      </span>
                    )}

                    {linkedProj && (
                      <span className="flex items-center gap-1 bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md border border-blue-100 font-bold truncate max-w-[150px]">
                        <FolderKanban className="w-3 h-3 shrink-0" />
                        <span className="truncate">{linkedProj.title}</span>
                      </span>
                    )}
                  </div>

                  {/* Funding Bar */}
                  <div className="mb-4 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span className="text-slate-800 font-mono tabular-nums">
                        {c.achieved_amount.toLocaleString('ar-SA')} ر.س
                      </span>
                      <span className="text-slate-400 font-mono tabular-nums">
                        الهدف: {c.target_amount.toLocaleString('ar-SA')} ر.س
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${Math.min(pct, 100)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-bold">
                      <span>النسبة المحققة فعلياً: {pct}%</span>
                      <span>المتبرعون المعتمدون: {c.donor_count}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <button
                    onClick={() => setShowDonateModal(c)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition cursor-pointer"
                  >
                    <HeartHandshake className="w-3.5 h-3.5" />
                    <span>قيد تبرع</span>
                  </button>

                  {canManage && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleTogglePause(c)}
                        className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                        title={c.status === 'active' ? 'إيقاف مؤقت' : 'تنشيط'}
                      >
                        {c.status === 'active' ? (
                          <PauseCircle className="w-4 h-4 text-amber-600" />
                        ) : (
                          <PlayCircle className="w-4 h-4 text-emerald-600" />
                        )}
                      </button>

                      <button
                        onClick={() => openEdit(c)}
                        className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                        title="تعديل الحملة"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleDelete(c.id, c.title)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="حذف الحملة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: New / Edit Campaign */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-4 border-b pb-3">
              {editingCampaign ? 'تعديل بيانات الحملة التمويلية' : 'إطلاق حملة اجتماعية جديدة'}
            </h3>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">عنوان الحملة *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: حملة كسوة الشتاء التنموية"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نوع الحملة</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as CampaignType)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                  >
                    <option value="urgent">حملة عاجلة</option>
                    <option value="disaster">كوارث وأزمات</option>
                    <option value="seasonal">موسمية (رمضان، الأضحى، الشتاء)</option>
                    <option value="permanent">دائمة (كفالة، سقيا، كسوة)</option>
                    <option value="crowdfunding">تمويل جماعي محدد</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الحالة</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as CampaignStatus)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                  >
                    <option value="active">نشطة</option>
                    <option value="upcoming">قادمة</option>
                    <option value="paused">متوقفة مؤقتاً</option>
                    <option value="completed">منتهية</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ربط بمشروع تنموي (إن وجد)</label>
                <select
                  value={linkedProjectId}
                  onChange={(e) => setLinkedProjectId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">بدون ربط بمشروع</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">بيان الهدف والمبررات</label>
                <textarea
                  rows={2}
                  value={goalStatement}
                  onChange={(e) => setGoalStatement(e.target.value)}
                  placeholder="الهدف الميداني والإنساني للحملة..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ البدء</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ الانتهاء</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المبلغ المستهدف (ر.س) *</label>
                  <input
                    type="number"
                    required
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المدة المقدرة نصياً</label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="مثال: 30 يوماً"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t pt-4">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition shadow-xs"
                >
                  حفظ الحملة
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Quick Real Donation Registration */}
      {showDonateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl text-right">
            <h3 className="text-sm font-bold text-slate-900 mb-1">قيد تبرع للحملة</h3>
            <p className="text-xs text-slate-500 mb-4">{showDonateModal.title}</p>

            <form onSubmit={handleConfirmDonation} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المتبرع</label>
                <input
                  type="text"
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  placeholder="فاعل خير"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف (لإرسال السند)</label>
                <input
                  type="tel"
                  value={donorPhone}
                  onChange={(e) => setDonorPhone(e.target.value)}
                  placeholder="05XXXXXXXX"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">طريقة الدفع الفعلية</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as DonationMethod)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                >
                  <option value="online">تبرع إلكتروني (بطاقة دفع)</option>
                  <option value="bank_transfer">تحويل بنكي رسمي</option>
                  <option value="e_wallet">محفظة إلكترونية</option>
                  <option value="cash">تبرع نقدي مسلّم</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">مبلغ التبرع (ر.س) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={donateAmount}
                  onChange={(e) => setDonateAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono font-bold text-emerald-700"
                />
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition"
                >
                  تأكيد وقيد التبرع
                </button>
                <button
                  type="button"
                  onClick={() => setShowDonateModal(null)}
                  className="px-3 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl"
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
