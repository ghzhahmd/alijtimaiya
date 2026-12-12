/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * ميزة تأكيد الدفع للمتبرعين والمساهمين لمنع أي تلاعب بالأرقام
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import { ShieldCheck, CheckCircle2, AlertCircle, Upload, X, FileText, Hash, Building2, User, Phone, DollarSign } from 'lucide-react';
import { dbPhase2 } from '../services/db_phase2';
import { authService } from '../services/auth';
import { DonationMethod, DonationMethodItem, Initiative, Project, Campaign } from '../types/phase2';
import { validateEmail } from '../utils/emailValidator';
import { getSupabaseClient } from '../services/supabase';
import { PrivacyNoticeLink } from './PrivacyNoticeLink';

interface PaymentConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCampaignTitle?: string;
  onConfirmed?: () => void;
}

export const PaymentConfirmationModal: React.FC<PaymentConfirmationModalProps> = ({
  isOpen,
  onClose,
  defaultCampaignTitle = 'حملة الدعم المجتمعي العام',
  onConfirmed,
}) => {
  const [activeMethods, setActiveMethods] = useState<DonationMethodItem[]>(() => dbPhase2.getActiveDonationMethods());
  const [availableInitiatives, setAvailableInitiatives] = useState<Initiative[]>(() => dbPhase2.getInitiatives());
  const [availableProjects, setAvailableProjects] = useState<Project[]>(() => dbPhase2.getProjects());
  const [availableCampaigns, setAvailableCampaigns] = useState<Campaign[]>(() => dbPhase2.getCampaigns());

  const [donorName, setDonorName] = useState('');
  const [donorPhone, setDonorPhone] = useState('');
  const [donorEmail, setDonorEmail] = useState('');
  const [amount, setAmount] = useState<string>('');
  const [campaignTitle, setCampaignTitle] = useState(defaultCampaignTitle);
  const [paymentMethod, setPaymentMethod] = useState<DonationMethod>(() => {
    const list = dbPhase2.getActiveDonationMethods();
    return (list[0]?.slug as DonationMethod) || 'bank_transfer';
  });
  const [bankName, setBankName] = useState(() => {
    const list = dbPhase2.getActiveDonationMethods();
    return list[0]?.details?.bank_name || 'تحويل بنكي مباشر';
  });
  const [transactionRef, setTransactionRef] = useState('');
  const [proofImage, setProofImage] = useState<string>('');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [successInfo, setSuccessInfo] = useState<{ receiptNumber: string; message: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const isCustomOption = Boolean(
    campaignTitle &&
    campaignTitle !== 'حملة الدعم المجتمعي العام' &&
    campaignTitle !== 'دعم مشاريع الاجتماعية' &&
    campaignTitle !== 'صندوق التكافل والرعاية الأسرية' &&
    !availableInitiatives.some((i) => i.name === campaignTitle || `مبادرة: ${i.name}` === campaignTitle) &&
    !availableProjects.some((p) => p.title === campaignTitle || `مشروع: ${p.title}` === campaignTitle) &&
    !availableCampaigns.some((c) => c.title === campaignTitle || `حملة: ${c.title}` === campaignTitle)
  );

  useEffect(() => {
    if (isOpen) {
      setAvailableInitiatives(dbPhase2.getInitiatives());
      setAvailableProjects(dbPhase2.getProjects());
      setAvailableCampaigns(dbPhase2.getCampaigns());

      // مزامنة البرنامج أو الحملة المحددة من البطاقة فور فتح النافذة
      if (defaultCampaignTitle) {
        setCampaignTitle(defaultCampaignTitle);
      }

      // جلب بيانات المستخدم المسجل تلقائياً لتعبئة الحقول الأساسية
      const applyUserProfile = (user: { full_name?: string; phone?: string; email?: string } | null | undefined) => {
        if (!user) return;
        if (user.full_name) setDonorName((prev) => prev || user.full_name || '');
        if (user.phone) setDonorPhone((prev) => prev || user.phone || '');
        if (user.email) setDonorEmail((prev) => prev || user.email || '');
      };

      applyUserProfile(authService.getState().user);
      authService.refreshCurrentUserProfile().then((user) => {
        applyUserProfile(user);
      });

      // قراءة فورية من الذاكرة المحلية أولاً
      const localActive = dbPhase2.getActiveDonationMethods();
      if (localActive.length > 0) {
        setActiveMethods(localActive);
        if (!localActive.some((m) => m.slug === paymentMethod)) {
          setPaymentMethod(localActive[0].slug as DonationMethod);
          if (localActive[0].details?.bank_name) {
            setBankName(localActive[0].details.bank_name);
          }
        }
      }

      // جلب مباشر ولحظي من جدول donation_methods في Supabase (المفعلة فقط is_active = true)
      (async () => {
        try {
          const client = getSupabaseClient();
          if (client) {
            const { data, error } = await client
              .from('donation_methods')
              .select('*')
              .eq('is_active', true)
              .order('created_at', { ascending: true });

            if (!error && Array.isArray(data) && data.length > 0) {
              const live = data as DonationMethodItem[];
              setActiveMethods(live);
              if (!live.some((m) => m.slug === paymentMethod)) {
                setPaymentMethod(live[0].slug as DonationMethod);
                if (live[0].details?.bank_name) {
                  setBankName(live[0].details.bank_name);
                }
              }
              return;
            }
          }

          // بديل عبر مسار backend الآمن
          const res = await fetch('/api/content/donation_methods');
          if (res.ok) {
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
              const live = (json.data as DonationMethodItem[]).filter((m) => m.is_active);
              if (live.length > 0) {
                setActiveMethods(live);
                if (!live.some((m) => m.slug === paymentMethod)) {
                  setPaymentMethod(live[0].slug as DonationMethod);
                  if (live[0].details?.bank_name) {
                    setBankName(live[0].details.bank_name);
                  }
                }
              }
            }
          }
        } catch (e) {
          console.warn('تنبيه أثناء جلب طرق السداد من Supabase:', e);
        }
      })();
    }
  }, [isOpen, defaultCampaignTitle]);

  if (!isOpen) return null;

  const handleProofFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setErrorMessage('حجم ملف الإشعار يجب أن لا يتجاوز 5 ميجابايت');
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setProofImage(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!donorName.trim()) {
      setErrorMessage('يرجى إدخال اسم المتبرع أو المساهم');
      return;
    }

    const numericAmount = Number(amount);
    if (!amount.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorMessage('يرجى تحديد مبلغ تبرع صحيح');
      return;
    }

    if (!transactionRef.trim()) {
      setErrorMessage('الرقم المرجعي للعملية أو الحوالة البنكية إلزامي للتحقق ومنع التلاعب بالأرقام');
      return;
    }

    if (donorEmail.trim()) {
      const emailRes = validateEmail(donorEmail.trim());
      if (!emailRes.isValid) {
        setErrorMessage(emailRes.error || 'البريد الإلكتروني المدخل غير صالح');
        return;
      }
    }

    setLoading(true);

    try {
      const fullNotes = [
        bankName ? `البنك/الوسيلة: ${bankName}` : '',
        notes ? `ملاحظات: ${notes}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      // العثور على المبادرة أو المشروع أو الحملة المطابقة لربط التبرع بها بدقة
      const matchingInit = availableInitiatives.find(
        (i) => i.name === campaignTitle || `مبادرة: ${i.name}` === campaignTitle
      );
      const matchingProj = availableProjects.find(
        (p) => p.title === campaignTitle || `مشروع: ${p.title}` === campaignTitle
      );
      const matchingCamp = availableCampaigns.find(
        (c) => c.title === campaignTitle || `حملة: ${c.title}` === campaignTitle
      );

      const targetId = matchingCamp?.id || matchingProj?.id || matchingInit?.id;
      const cleanTitle = matchingInit
        ? matchingInit.name
        : matchingProj
        ? matchingProj.title
        : matchingCamp
        ? matchingCamp.title
        : campaignTitle;

      const newDonation = dbPhase2.recordDonation({
        donor_name: donorName.trim(),
        donor_phone: donorPhone.trim(),
        donor_email: donorEmail.trim(),
        amount: Number(amount),
        campaign_title: cleanTitle,
        campaign_id: targetId,
        project_id: matchingProj?.id,
        impact_allocated_to: matchingInit
          ? `مبادرة: ${matchingInit.name}`
          : matchingProj
          ? `مشروع: ${matchingProj.title}`
          : matchingCamp
          ? `حملة: ${matchingCamp.title}`
          : campaignTitle,
        payment_method: paymentMethod,
        transaction_reference: transactionRef.trim(),
        proof_url: proofImage || undefined,
        notes: fullNotes,
        status: 'verifying', // تحت المراجعة والتدقيق الإداري
      });

      setSuccessInfo({
        receiptNumber: newDonation.receipt_number,
        message:
          'تم استلام طلب تأكيد الدفع وإدراجه في سجل التحقق المالي بنجاح. لن يتم اعتماد المبلغ في الإحصائيات العامة إلا بعد مراجعته والتأكد منه والموافقة عليه حصراً من قِبل إدارة المنصة لمنع أي تلاعب بالأرقام.',
      });

      if (onConfirmed) onConfirmed();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر تسجيل تأكيد الدفع');
    } finally {
      setLoading(false);
    }
  };

  const handleResetAndClose = () => {
    setSuccessInfo(null);
    setDonorName('');
    setDonorPhone('');
    setDonorEmail('');
    setAmount('');
    setTransactionRef('');
    setProofImage('');
    setNotes('');
    setErrorMessage('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-4 text-right">
      <div className="w-full max-w-xl bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">تأكيد عملية الدفع والمساهمة</h3>
              <p className="text-xs text-slate-500">نظام التدقيق المالي والتحقق من الحوالات لمنع التلاعب بالأرقام</p>
            </div>
          </div>
          <button
            onClick={handleResetAndClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success View */}
        {successInfo ? (
          <div className="py-6 space-y-4 text-center">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto ring-8 ring-emerald-50">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h4 className="text-lg font-black text-slate-900">تم تسجيل إشعار الدفع بنجاح</h4>
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 max-w-md mx-auto text-xs space-y-2 text-right">
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <span className="text-slate-500">رقم السند المرجعي:</span>
                <span className="font-mono font-bold text-blue-700">{successInfo.receiptNumber}</span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <span className="text-slate-500">حالة العملية:</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                  قيد المراجعة والتدقيق الإداري
                </span>
              </div>
              <p className="text-slate-600 leading-relaxed pt-1 text-[11px]">{successInfo.message}</p>
            </div>
            <button
              onClick={handleResetAndClose}
              className="mt-4 px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-md"
            >
              تم الفهم والمتابعة
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {/* Alert on transparency rules */}
            <div className="p-3.5 bg-blue-50/70 rounded-2xl border border-blue-200 text-blue-900 text-xs flex items-start gap-2.5 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <span>
                <strong>ضمان النزاهة والشفافية:</strong> لا يتم إظهار أو اعتماد أي مبلغ مدفوع في النظام أو احتسابه في
                إحصائيات المنصة إلا بعد مراجعته والتحقق منه والموافقة عليه حصراً من قِبل إدارة المنصة أو المسؤول المخول.
              </span>
            </div>

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Donor Name & Amount */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المتبرع أو المساهم *</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                    placeholder="مثال: فاعل خير / أحمد العولقي"
                    className="w-full pr-10 pl-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-bold"
                  />
                  <User className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">المبلغ المحوّل (ر.س) *</label>
                <div className="relative">
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="أدخل المبلغ بالريال..."
                    className="w-full pr-10 pl-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-mono font-bold text-emerald-700"
                  />
                  <DollarSign className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Phone & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">رقم هاتف المحول / الواتساب</label>
                <div className="relative">
                  <input
                    type="tel"
                    value={donorPhone}
                    onChange={(e) => setDonorPhone(e.target.value)}
                    placeholder="+967xxxxxxxxx"
                    dir="ltr"
                    className="w-full pr-10 pl-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-mono"
                  />
                  <Phone className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">البريد الإلكتروني (اختياري للإشعار)</label>
                <input
                  type="email"
                  value={donorEmail}
                  onChange={(e) => setDonorEmail(e.target.value)}
                  placeholder="donor@example.com"
                  dir="ltr"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-mono"
                />
              </div>
            </div>

            {/* Payment Method & Bank */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">طريقة السداد المستخدمة *</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => {
                    const chosenSlug = e.target.value;
                    setPaymentMethod(chosenSlug as DonationMethod);
                    const chosen = activeMethods.find((m) => m.slug === chosenSlug);
                    if (chosen?.details?.bank_name) {
                      setBankName(chosen.details.bank_name);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                >
                  {activeMethods.map((m) => (
                    <option key={m.id} value={m.slug}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم البنك / المحفظة المحول إليها</label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="مثال: بنك الكريمي / مصرف الراجحي"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>
            </div>

            {/* Transaction Reference Number (CRUCIAL TO PREVENT TAMPERING) */}
            <div className="p-3 bg-amber-50/60 rounded-2xl border border-amber-200 space-y-1">
              <label className="block text-xs font-black text-amber-900">
                الرقم المرجعي للحوالة / رقم العملية البنكية (Transaction Ref) *
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="مثال: REF-98421098 أو رقم الإشعار البنكي"
                  dir="ltr"
                  className="w-full pr-10 pl-3 py-2.5 text-xs rounded-xl border border-amber-300 focus:outline-none focus:border-blue-600 font-mono font-bold text-slate-900 bg-white"
                />
                <Hash className="w-4 h-4 text-amber-600 absolute right-3 top-3 pointer-events-none" />
              </div>
              <p className="text-[10px] text-amber-800">
                هذا الرقم يُستخدم لمطابقة كشف الحساب البنكي الرسمي مع الحوالة بدقة تامة.
              </p>
            </div>

            {/* Campaign Title / Target Cause */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">المخصص لصالح الحملة أو البرنامج *</label>
                <span className="text-[11px] text-blue-700 font-bold">يمكنك التخصيص أو اختيار الدعم العام</span>
              </div>
              <select
                value={campaignTitle}
                onChange={(e) => setCampaignTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 bg-white font-bold text-slate-900 focus:outline-none focus:border-blue-600 transition"
              >
                <optgroup label="خيارات الدعم العام">
                  <option value="حملة الدعم المجتمعي العام">حملة الدعم المجتمعي العام</option>
                  <option value="دعم مشاريع الاجتماعية">دعم مشاريع الاجتماعية</option>
                  <option value="صندوق التكافل والرعاية الأسرية">صندوق التكافل والرعاية الأسرية</option>
                </optgroup>

                {availableInitiatives.length > 0 && (
                  <optgroup label="المبادرات المجتمعية">
                    {availableInitiatives.map((i) => (
                      <option key={`opt-init-${i.id}`} value={i.name}>
                        مبادرة: {i.name}
                      </option>
                    ))}
                  </optgroup>
                )}

                {availableProjects.length > 0 && (
                  <optgroup label="المشاريع التنموية">
                    {availableProjects.map((p) => (
                      <option key={`opt-proj-${p.id}`} value={p.title}>
                        مشروع: {p.title}
                      </option>
                    ))}
                  </optgroup>
                )}

                {availableCampaigns.length > 0 && (
                  <optgroup label="الحملات الاجتماعية">
                    {availableCampaigns.map((c) => (
                      <option key={`opt-camp-${c.id}`} value={c.title}>
                        حملة: {c.title}
                      </option>
                    ))}
                  </optgroup>
                )}

                {isCustomOption && (
                  <optgroup label="المحدد حالياً">
                    <option value={campaignTitle}>{campaignTitle}</option>
                  </optgroup>
                )}
              </select>
            </div>

            {/* Proof Attachment */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                إرفاق صورة إشعار التحويل أو السند (اختياري)
              </label>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl border border-slate-300 transition cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-blue-600" />
                  <span>{proofImage ? 'تغيير صورة الإشعار' : 'اختيار صورة السند'}</span>
                  <input type="file" accept="image/*" onChange={handleProofFile} className="hidden" />
                </label>
                {proofImage && (
                  <span className="text-xs text-emerald-700 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>تم إرفاق صورة السند</span>
                  </span>
                )}
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات إضافية</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="أي تفاصيل ترغب بإيصالها للمدقق المالي..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600"
              />
            </div>

            {/* Privacy Notice */}
            <PrivacyNoticeLink
              actionLabel="بإرسال تأكيد التبرع"
              onBeforeNavigate={onClose}
            />

            {/* Submit Buttons */}
            <div className="mt-5 flex justify-end gap-2 border-t pt-4">
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-md disabled:opacity-50"
              >
                {loading ? 'جاري الإرسال والتدقيق...' : 'إرسال تأكيد الدفع للمراجعة'}
              </button>
              <button
                type="button"
                onClick={handleResetAndClose}
                className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
