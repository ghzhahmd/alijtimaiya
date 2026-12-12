/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * صفحة سياسة الخصوصية وحماية البيانات - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | https://alijtimaiya.com | info@alijtimaiya.com
 */

import React from 'react';
import {
  ShieldCheck,
  Lock,
  Database,
  FileText,
  UserCheck,
  Mail,
  ArrowRight,
  HardDrive,
} from 'lucide-react';
import { dbService } from '../../services/db';
import { resolvePlatformContactInfo } from '../../utils/platformContact';

interface PrivacyPolicyPageProps {
  onNavigate: (path: string) => void;
}

export const PrivacyPolicyPage: React.FC<PrivacyPolicyPageProps> = ({ onNavigate }) => {
  const settings = dbService.getSettings();
  const contactInfo = resolvePlatformContactInfo(settings.value);
  const platformName = settings.value.name || 'الاجتماعية';
  const officialEmail = contactInfo.email || 'info@alijtimaiya.com';

  const sections = [
    {
      icon: ShieldCheck,
      title: '1. نطاق السياسة وهوية المنصة',
      content: `تلتزم منصة "${platformName}" (alijtimaiya.com) بحماية خصوصية جميع الزوار، المتطوعين، المتبرعين، المستفيدين، والشركاء، وفق أعلى معايير الحوكمة الرقمية وأمن البيانات، وتوضّح هذه الوثيقة كيفية جمع المعلومات الشخصية وحفظها ومعالجتها وحمايتها عبر كافة خدمات المنصة ونماذجها الإلكترونية.`,
    },
    {
      icon: FileText,
      title: '2. البيانات التي نجمعها عبر نماذج المنصة',
      bullets: [
        'نماذج التطوع والفرص الميدانية: الاسم، البريد الإلكتروني، رقم الهاتف، الجنس، المدينة، المهارات والخبرة لتنسيق الفرص التطوعية وإصدار الشهادات المعتمدة.',
        'نماذج تأكيد التبرعات والمساهمات: اسم المساهم (أو اختيار الظهور كفاعل خير)، رقم الهاتف، المبلغ، المرجع البنكي، وصورة إشعار التحويل لغرض المطابقة المالية والشفافية.',
        'نماذج التواصل والاستفسارات: الاسم، البريد الإلكتروني، رقم الهاتف الاختياري، وموضوع الرسالة للرد المؤسسي والمتابعة.',
        'مركز الاستجابة وطلبات الخدمة والشكاوى: بيانات التواصل وتفاصيل الطلب أو البلاغ ورقم القيد لتمكين الفريق المختص من المعالجة والمتابعة.',
        'قصص الأثر والتوثيق الميداني: لا تُنشر أي قصة أو شهادة أو صورة في الواجهة العامة إلا بعد التحقق الميداني واستيفاء موافقة وتصريح صريح من صاحب العلاقة مع حماية سرية الحالات الاجتماعية بالكامل.',
      ],
    },
    {
      icon: Lock,
      title: '3. استخدام البيانات والسرية المؤسسية',
      bullets: [
        'تُستخدم البيانات حصراً لتقديم الخدمات الاجتماعية والتنموية، إدارة المبادرات والفرص التطوعية، تدقيق التبرعات، والرد على الطلبات.',
        'لا تقوم المنصة ببيع أو تأجير أو مشاركة البيانات الشخصية مع أي جهات تسويقية أو تجارية خارجية تحت أي ظرف.',
        'بيانات الحالات الاجتماعية ولجان إصلاح ذات البين تخضع لسرية مشددة وصلاحيات وصول مقيدة بالموظفين المخوّلين فقط (RBAC).',
      ],
    },
    {
      icon: Database,
      title: '4. الحفظ السحابي وأمن المعلومات',
      content:
        'يتم تخزين البيانات عبر بنية تحتية مشفرة ومؤمنة باستخدام اتصالات HTTPS، وضوابط عزل الصفوف (Row-Level Security) في قاعدة البيانات، والتحقق من الهوية عبر الخادم لمنع أي وصول غير مصرح به. كما تخضع نقاط الاتصال الحساسة وإدارة التكاملات البرمجية لتدقيق وصلاحيات إدارية صارمة.',
    },
    {
      icon: HardDrive,
      title: '5. العمل دون اتصال (Offline-First) والذاكرة المحلية',
      content:
        'لدعم فرق العمل الميداني في المناطق ضعيفة الاتصال، تستخدم المنصة تخزيناً محلياً مؤمناً داخل متصفح الجهاز (IndexedDB و LocalStorage) لحفظ المسودات وطوابير المزامنة مؤقتاً حتى استعادة الاتصال بالإنترنت وإتمام المزامنة، مع إتاحة مسح الجلسة فوراً عند تسجيل الخروج.',
    },
    {
      icon: UserCheck,
      title: '6. حقوقك في البيانات وسحب الموافقة',
      bullets: [
        'يحق لك طلب الاطلاع على بياناتك المسجلة أو تحديثها أو تصحيحها.',
        'يحق لك طلب حذف بيانات التواصل الخاصة بك أو سحب الموافقة المسبقة على نشر أي قصة أثر أو صورة مرتبطة بك في أي وقت.',
        'تتم معالجة جميع طلبات الخصوصية خلال مهلة مؤسسية قصيرة عبر البريد الرسمي المعتمد أدناه أو عبر مركز الاستجابة.',
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 py-10 sm:py-14 text-right" dir="rtl">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="hover:text-[#0956e8] font-semibold cursor-pointer"
          >
            الرئيسية
          </button>
          <span>/</span>
          <span className="text-slate-900 font-bold">سياسة الخصوصية وحماية البيانات</span>
        </div>

        {/* Hero Banner */}
        <div className="bg-gradient-to-br from-[#0956e8] via-[#073fa8] to-[#051a4c] rounded-3xl p-8 sm:p-11 text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10 max-w-3xl space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#e5b842] text-xs font-bold">
              <Lock className="w-3.5 h-3.5" />
              <span>الحوكمة الرقمية وحماية الخصوصية</span>
            </span>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
              سياسة الخصوصية وحماية البيانات
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">
              توثّق هذه السياسة التزام منصة "{platformName}" (
              <span dir="ltr" className="font-mono text-white">
                https://alijtimaiya.com
              </span>
              ) بحماية بيانات المستفيدين والمتطوعين والداعمين وجميع المستخدمين وفق ضوابط الشفافية والأمان المؤسسي.
            </p>
            <div className="pt-1 text-[11px] text-blue-200 font-semibold">
              آخر تحديث معتمد: {new Date().getFullYear()} • البريد الرسمي للخصوصية:{' '}
              <a href={`mailto:${officialEmail}`} dir="ltr" className="text-[#e5b842] underline font-mono">
                {officialEmail}
              </a>
            </div>
          </div>
        </div>

        {/* Policy Sections */}
        <div className="grid grid-cols-1 gap-5">
          {sections.map((sec) => {
            const IconComp = sec.icon;
            return (
              <section
                key={sec.title}
                className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0956e8] flex items-center justify-center shrink-0 border border-blue-100">
                    <IconComp className="w-5 h-5" />
                  </div>
                  <h2 className="text-base sm:text-lg font-black text-slate-900">{sec.title}</h2>
                </div>

                {sec.content && (
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{sec.content}</p>
                )}

                {sec.bullets && (
                  <ul className="space-y-2 pr-4 list-disc text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {sec.bullets.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>

        {/* Contact & Actions Card */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#0956e8]" />
              <span>التواصل بشأن الخصوصية أو طلبات الحذف والتعديل</span>
            </h3>
            <p className="text-xs text-slate-600">
              لأي استفسار أو طلب متعلق ببياناتك الشخصية، راسل مسؤول حماية البيانات عبر{' '}
              <a
                href={`mailto:${officialEmail}`}
                dir="ltr"
                className="font-mono font-bold text-[#0956e8] hover:underline"
              >
                {officialEmail}
              </a>{' '}
              أو قدّم طلباً عبر مركز الاستجابة الموحد.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/response')}
              className="px-4 py-2.5 rounded-xl bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold transition cursor-pointer"
            >
              تقديم طلب عبر مركز الاستجابة
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>العودة للرئيسية</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
