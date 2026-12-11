/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * نافذة عرض وطباعة وتحميل شهادة التطوع الرسمية - منصة الاجتماعية
 */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Award, Check, Copy, Download, Printer, ShieldCheck, X } from 'lucide-react';
import { dbService, resolvePlatformLogo } from '../services/db';
import { dbPhase2 } from '../services/db_phase2';
import {
  formatCertificateTemplateText,
  VolunteerCertificateTemplateConfig,
} from '../utils/volunteerCertificateTemplate';
import { OFFICIAL_PLATFORM_URL, resolvePlatformContactInfo } from '../utils/platformContact';

export interface VolunteerCertificateRecord {
  id: string;
  certificate_code: string;
  volunteer_id?: string | null;
  opportunity_id?: string | null;
  volunteer_name: string;
  opportunity_title: string;
  total_hours: number;
  issue_date: string;
  certificate_url?: string | null;
}

interface VolunteerCertificateModalProps {
  certificate: VolunteerCertificateRecord | null;
  onClose: () => void;
  templateOverride?: VolunteerCertificateTemplateConfig | null;
}

function loadImageForCanvas(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!/^data:/i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export const VolunteerCertificateModal: React.FC<VolunteerCertificateModalProps> = ({
  certificate,
  onClose,
  templateOverride,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [template, setTemplate] = useState<VolunteerCertificateTemplateConfig>(() =>
    templateOverride || dbPhase2.getVolunteerCertificateTemplate()
  );

  useEffect(() => {
    if (templateOverride) {
      setTemplate(templateOverride);
      return;
    }
    setTemplate(dbPhase2.getVolunteerCertificateTemplate());
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail?.table || detail.table === 'volunteer_certificate_template') {
        setTemplate(dbPhase2.getVolunteerCertificateTemplate());
      }
    };
    window.addEventListener('al_ijtimaiah_p2_updated', onUpdated);
    return () => window.removeEventListener('al_ijtimaiah_p2_updated', onUpdated);
  }, [templateOverride, certificate]);

  useEffect(() => {
    if (!certificate) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [certificate, onClose]);

  if (!certificate || typeof document === 'undefined') return null;

  const settingsVal = dbService.getSettings().value as Record<string, any> | undefined;
  const platformName = String(settingsVal?.site_name || 'منصة الاجتماعية');
  const contactInfo = resolvePlatformContactInfo(settingsVal as any);
  const logoUrl = resolvePlatformLogo(settingsVal?.logo_url ? String(settingsVal.logo_url) : undefined);
  const hoursNum = Math.max(0, Number(certificate.total_hours) || 0);
  const verificationUrl =
    certificate.certificate_url && /^https?:\/\//i.test(certificate.certificate_url)
      ? certificate.certificate_url
      : `${OFFICIAL_PLATFORM_URL}/volunteers`;

  const headerSubtitle = formatCertificateTemplateText(
    template.header_subtitle || platformName,
    platformName
  );
  const certificateTitle = formatCertificateTemplateText(template.certificate_title, platformName);
  const badgeLabel = formatCertificateTemplateText(template.badge_label, platformName);
  const introText = formatCertificateTemplateText(template.intro_text, platformName);
  const completionText = formatCertificateTemplateText(template.completion_text, platformName);
  const footerNote = formatCertificateTemplateText(template.footer_note, platformName);
  const closingTitle = formatCertificateTemplateText(template.closing_title, platformName);
  const signerName = String(template.signer_name || '').trim();
  const signerTitle = String(template.signer_title || '').trim();
  const signatureUrl = String(template.signature_image_url || '').trim();

  const handleCopyCode = () => {
    if (!certificate.certificate_code) return;
    navigator.clipboard?.writeText(certificate.certificate_code).then(() => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    }).catch(() => {});
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPng = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = 1160;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // خلفية بيضاء أنيقة مع إطار ملكي أزرق وذهبي
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // خلفية ترويسة علوية متدرجة
      const headerGrad = ctx.createLinearGradient(0, 0, canvas.width, 235);
      headerGrad.addColorStop(0, '#0956e8');
      headerGrad.addColorStop(0.55, '#0742b5');
      headerGrad.addColorStop(1, '#05276b');
      ctx.fillStyle = headerGrad;
      ctx.fillRect(42, 42, canvas.width - 84, 200);

      // الإطار الخارجي والداخلي
      ctx.strokeStyle = '#0956e8';
      ctx.lineWidth = 10;
      ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56);

      ctx.strokeStyle = '#c59b27';
      ctx.lineWidth = 3;
      ctx.strokeRect(46, 46, canvas.width - 92, canvas.height - 92);

      // تحميل الشعار وصورة التوقيع بالتوازي
      const [logoImg, sigImg] = await Promise.all([
        loadImageForCanvas(logoUrl),
        signatureUrl ? loadImageForCanvas(signatureUrl) : Promise.resolve(null),
      ]);

      if (logoImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(1400, 142, 66, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.clip();
        ctx.drawImage(logoImg, 1342, 84, 116, 116);
        ctx.restore();
      }

      ctx.direction = 'rtl';
      ctx.textAlign = 'center';

      // عنوان المنصة داخل الترويسة
      ctx.fillStyle = '#e5b842';
      ctx.font = 'bold 28px Cairo, sans-serif';
      ctx.fillText(headerSubtitle, 800, 115);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 42px Cairo, sans-serif';
      ctx.fillText(certificateTitle, 800, 180);

      // شارة الإشهاد
      ctx.fillStyle = '#0956e8';
      ctx.font = 'bold 26px Cairo, sans-serif';
      ctx.fillText(introText, 800, 325);

      // اسم المتطوع
      ctx.fillStyle = '#071433';
      ctx.font = '900 52px Cairo, sans-serif';
      ctx.fillText(certificate.volunteer_name, 800, 410);

      // خط ذهبي فاصل
      ctx.strokeStyle = '#c59b27';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(460, 442);
      ctx.lineTo(1140, 442);
      ctx.stroke();

      // نص التقدير
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 26px Cairo, sans-serif';
      ctx.fillText(completionText, 800, 505);

      ctx.fillStyle = '#0956e8';
      ctx.font = '900 36px Cairo, sans-serif';
      ctx.fillText(`«${certificate.opportunity_title}»`, 800, 570);

      // صندوق البيانات السفلية
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.fillRect(140, 640, 1320, 145);
      ctx.strokeRect(140, 640, 1320, 145);

      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 22px Cairo, sans-serif';
      ctx.fillText('الساعات المعتمدة', 1220, 692);
      ctx.fillText('تاريخ الإصدار', 800, 692);
      ctx.fillText('رمز التحقق المعتمد', 380, 692);

      ctx.fillStyle = '#071433';
      ctx.font = '900 28px Cairo, sans-serif';
      ctx.fillText(`${hoursNum} ساعة تطوعية`, 1220, 750);
      ctx.fillText(certificate.issue_date || '—', 800, 750);

      ctx.fillStyle = '#0956e8';
      ctx.font = '900 28px monospace';
      ctx.fillText(certificate.certificate_code, 380, 750);

      // خط فاصل للتذييل
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(140, 830);
      ctx.lineTo(1460, 830);
      ctx.stroke();

      // التوقيع والاعتماد (يسار الشهادة) والملاحظة والجهة (يمين الشهادة)
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 20px Cairo, sans-serif';
      ctx.fillText(footerNote, 1080, 915);

      ctx.fillStyle = '#071433';
      ctx.font = '900 26px Cairo, sans-serif';
      ctx.fillText(closingTitle, 1080, 975);

      ctx.fillStyle = '#0956e8';
      ctx.font = 'bold 20px Cairo, sans-serif';
      ctx.fillText(badgeLabel, 1080, 1025);

      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 17px monospace';
      ctx.fillText(`${OFFICIAL_PLATFORM_URL}  ·  ${contactInfo.email}`, 1080, 1068);

      // منطقة التوقيع الرسمي (مركزها x=360)
      if (sigImg) {
        const maxSigW = 240;
        const maxSigH = 110;
        const ratio = Math.min(maxSigW / (sigImg.width || 240), maxSigH / (sigImg.height || 110));
        const drawW = Math.max(40, (sigImg.width || 200) * ratio);
        const drawH = Math.max(25, (sigImg.height || 90) * ratio);
        ctx.drawImage(sigImg, 360 - drawW / 2, 855 + (maxSigH - drawH) / 2, drawW, drawH);
      } else {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(240, 965);
        ctx.lineTo(480, 965);
        ctx.stroke();
      }

      if (signerName) {
        ctx.fillStyle = '#071433';
        ctx.font = '900 24px Cairo, sans-serif';
        ctx.fillText(signerName, 360, 1005);
      }
      if (signerTitle) {
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 20px Cairo, sans-serif';
        ctx.fillText(signerTitle, 360, signerName ? 1042 : 1015);
      }

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `certificate-${certificate.certificate_code || 'volunteer'}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="volunteer-cert-modal-title"
      dir="rtl"
      className="certificate-modal-backdrop fixed inset-0 z-[1000000] flex items-center justify-center bg-[#05276b]/75 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* شريط الأدوات العلوي (يُخفى عند الطباعة) */}
        <div className="no-print px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#0956e8]" />
            <h3 id="volunteer-cert-modal-title" className="text-sm font-black text-slate-900">
              معاينة شهادة الشكر والتقدير التطوعية
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#0956e8] hover:bg-[#063fb0] text-white transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة الشهادة</span>
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#c59b27] hover:bg-[#a07c1b] text-[#071433] transition cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'جاري التحميل...' : 'تحميل PNG'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة الشهادة"
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 rounded-xl transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* بطاقة الشهادة القابلة للطباعة */}
        <div className="p-4 sm:p-7 bg-slate-100/70">
          <div
            id="printable-volunteer-certificate"
            className="certificate-printable-card relative bg-white rounded-2xl border-4 border-[#0956e8] p-5 sm:p-8 shadow-sm text-center overflow-hidden"
          >
            <div className="border-2 border-[#c59b27]/70 rounded-xl p-5 sm:p-8 space-y-6">
              {/* ترويسة الشهادة */}
              <div className="bg-gradient-to-l from-[#0956e8] via-[#0742b5] to-[#05276b] text-white rounded-xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4 border border-[#c59b27]/40">
                <div className="flex items-center gap-3 text-right">
                  <div className="w-14 h-14 rounded-2xl bg-white p-1.5 shadow-md shrink-0 flex items-center justify-center">
                    <img
                      src={logoUrl}
                      alt={platformName}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[#e5b842] block">{headerSubtitle}</span>
                    <h4 className="text-lg sm:text-xl font-black text-white">
                      {certificateTitle}
                    </h4>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 border border-white/20 text-[11px] font-bold text-[#e5b842]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>{badgeLabel}</span>
                </div>
              </div>

              {/* نص التقدير */}
              <div className="space-y-3 py-2">
                <p className="text-xs sm:text-sm font-bold text-slate-500 leading-relaxed">
                  {introText}
                </p>
                <div className="text-2xl sm:text-3xl font-black text-[#071433] py-1 border-b-2 border-[#c59b27]/60 inline-block px-8">
                  {certificate.volunteer_name}
                </div>
                <p className="text-xs sm:text-sm font-bold text-slate-600 pt-2">
                  {completionText}
                </p>
                <p className="text-base sm:text-xl font-black text-[#0956e8]">
                  «{certificate.opportunity_title}»
                </p>
              </div>

              {/* تفاصيل الاعتماد ورمز التحقق */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-500 block">الساعات المعتمدة</span>
                  <strong className="text-sm font-black text-[#071433] tabular-nums">
                    {hoursNum.toLocaleString('ar-SA')} ساعة تطوعية
                  </strong>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-500 block">تاريخ الإصدار</span>
                  <strong className="text-sm font-black text-[#071433] font-mono" dir="ltr">
                    {certificate.issue_date || '—'}
                  </strong>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-500 block">رمز التحقق (Verification Code)</span>
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <strong
                      className="text-xs sm:text-[13px] font-black text-[#0956e8] font-mono tracking-normal whitespace-nowrap select-all"
                      dir="ltr"
                    >
                      {certificate.certificate_code}
                    </strong>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      aria-label="نسخ رمز التحقق"
                      className="no-print p-1 rounded-md text-slate-500 hover:text-[#0956e8] hover:bg-blue-50 transition cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-amber-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* التذييل والتوقيع الرسمي المعتمد */}
              <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-center sm:text-right space-y-1">
                  <p className="text-[11px] text-slate-500">{footerNote}</p>
                  <p className="text-xs font-black text-[#071433]">{closingTitle}</p>
                  <p className="text-[10px] font-mono text-[#0956e8]" dir="ltr">
                    {verificationUrl} · {contactInfo.email}
                  </p>
                </div>

                <div className="flex flex-col items-center justify-center min-w-[180px] text-center space-y-1">
                  {signatureUrl ? (
                    <div className="h-14 flex items-center justify-center px-3">
                      <img
                        src={signatureUrl}
                        alt={signerName || 'التوقيع الرسمي المعتمد'}
                        className="max-h-14 max-w-[180px] object-contain"
                      />
                    </div>
                  ) : (
                    <div className="w-36 h-8 border-b border-dashed border-slate-300" />
                  )}
                  {signerName && (
                    <strong className="text-xs font-black text-[#071433] block">
                      {signerName}
                    </strong>
                  )}
                  {signerTitle && (
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      {signerTitle}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
