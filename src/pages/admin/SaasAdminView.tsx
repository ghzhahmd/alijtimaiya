/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة المنظمات والجاهزية لتعدد المستأجرين (SaaS Ready) - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * المعمارية: عزل البيانات والتقارير والبحث والخريطة بين المنظمات عبر organization_id.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  CheckCircle2,
  Globe,
  RefreshCw,
  Cloud,
  CloudOff,
  Search,
  Edit3,
  Trash2,
  Eye,
  Power,
  AlertTriangle,
  Phone,
  UploadCloud,
} from 'lucide-react';
import { saasService } from '../../services/saas';
import { OrganizationTenant } from '../../types/phase3';

const PLAN_LABELS: Record<string, string> = {
  federation: 'اتحاد عام',
  institutional: 'مؤسسة شريكة',
  foundation: 'مؤسسة تأسيسية',
};

export const SaasAdminView: React.FC = () => {
  const [tenants, setTenants] = useState<OrganizationTenant[]>(saasService.getTenants());
  const [activeOrgId, setActiveOrgId] = useState<string>(saasService.getActiveTenantId());
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'warning' | 'error' } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [planFilter, setPlanFilter] = useState<'all' | 'federation' | 'institutional' | 'foundation'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Modals
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null);
  const [viewingTenant, setViewingTenant] = useState<OrganizationTenant | null>(null);
  const [confirmDeleteTenant, setConfirmDeleteTenant] = useState<OrganizationTenant | null>(null);
  const [saving, setSaving] = useState(false);
  const [migrating, setMigrating] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [domain, setDomain] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [logoUrl, setLogoUrl] = useState('/logo-alijtimaiah.png');
  const [primaryColor, setPrimaryColor] = useState('#0956e8');
  const [accentColor, setAccentColor] = useState('#c59b27');
  const [plan, setPlan] = useState<OrganizationTenant['plan']>('institutional');
  const [isActive, setIsActive] = useState(true);

  const [viewingOrgSettings, setViewingOrgSettings] = useState<Array<{ id: string; setting_key: string; setting_value: any; updated_at?: string }>>([]);
  const [newOrgSettingKey, setNewOrgSettingKey] = useState('');
  const [newOrgSettingVal, setNewOrgSettingVal] = useState('');
  const [savingOrgSetting, setSavingOrgSetting] = useState(false);

  const loadTenants = async (silent = false) => {
    if (!silent) setLoadingCloud(true);
    try {
      const res = await saasService.fetchTenantsAsync();
      setTenants(res.tenants);
      setCloudConnected(res.cloudLoaded);
      if (res.cloudLoaded) {
        saasService.reconcileOrganizationsMirrorAsync(res.tenants).catch(() => {});
      }
      if (!silent && !res.cloudLoaded && res.error) {
        setFeedback({
          type: 'warning',
          text: `تم تحميل المنظمات من التخزين المحلي. تنبيه السحابة: ${res.error}`,
        });
      }
    } finally {
      if (!silent) setLoadingCloud(false);
    }
  };

  useEffect(() => {
    if (!viewingTenant?.id) {
      setViewingOrgSettings([]);
      return;
    }
    saasService
      .getOrganizationSettingsAsync(viewingTenant.id)
      .then(setViewingOrgSettings)
      .catch(() => setViewingOrgSettings([]));
  }, [viewingTenant?.id]);

  const handleSaveOrgSetting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingTenant?.id || !newOrgSettingKey.trim() || savingOrgSetting) return;
    setSavingOrgSetting(true);
    try {
      let parsedVal: Record<string, any> = { value: newOrgSettingVal.trim() };
      try {
        const obj = JSON.parse(newOrgSettingVal);
        if (obj && typeof obj === 'object') parsedVal = obj;
      } catch {}
      await saasService.saveOrganizationSettingAsync(viewingTenant.id, newOrgSettingKey.trim(), parsedVal);
      const updated = await saasService.getOrganizationSettingsAsync(viewingTenant.id);
      setViewingOrgSettings(updated);
      setNewOrgSettingKey('');
      setNewOrgSettingVal('');
      showTempFeedback('تم حفظ إعداد المنظمة في جدول organization_settings.', 'success');
    } finally {
      setSavingOrgSetting(false);
    }
  };

  useEffect(() => {
    loadTenants(true);
    const onUpdate = () => {
      setTenants(saasService.getTenants());
      setActiveOrgId(saasService.getActiveTenantId());
    };
    window.addEventListener('al_ijtimaiah_tenants_updated', onUpdate);
    return () => window.removeEventListener('al_ijtimaiah_tenants_updated', onUpdate);
  }, []);

  const showTempFeedback = (text: string, type: 'success' | 'warning' | 'error') => {
    setFeedback({ text, type });
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 5500);
  };

  const resetForm = () => {
    setEditingTenantId(null);
    setName('');
    setSlug('');
    setDomain('');
    setContactEmail('');
    setContactPhone('');
    setLogoUrl('/logo-alijtimaiah.png');
    setPrimaryColor('#0956e8');
    setAccentColor('#c59b27');
    setPlan('institutional');
    setIsActive(true);
  };

  const openCreateModal = () => {
    resetForm();
    setShowFormModal(true);
  };

  const openEditModal = (t: OrganizationTenant) => {
    setEditingTenantId(t.id);
    setName(t.name);
    setSlug(t.slug);
    setDomain(t.domain || t.custom_domain || '');
    setContactEmail(t.contact_email || '');
    setContactPhone(t.contact_phone || '');
    setLogoUrl(t.logo_url || t.theme_config?.logo_url || '/logo-alijtimaiah.png');
    setPrimaryColor(t.primary_color || t.theme_config?.primary_color || '#0956e8');
    setAccentColor(t.accent_color || t.theme_config?.accent_color || '#c59b27');
    setPlan(t.plan || 'institutional');
    setIsActive(t.is_active !== false);
    setShowFormModal(true);
  };

  const handleSwitchTenant = (orgId: string) => {
    saasService.setActiveTenantId(orgId);
    setActiveOrgId(orgId);
    const chosen = tenants.find((t) => t.id === orgId);
    showTempFeedback(`تم التبديل إلى بيئة عمل: ${chosen?.name || orgId}`, 'success');
  };

  const handleSaveTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await saasService.saveTenantAsync({
        ...(editingTenantId ? { id: editingTenantId } : {}),
        name: name.trim(),
        slug: slug.trim(),
        domain: domain.trim() || null,
        contact_email: contactEmail.trim(),
        contact_phone: contactPhone.trim() || null,
        logo_url: logoUrl.trim() || '/logo-alijtimaiah.png',
        primary_color: primaryColor,
        accent_color: accentColor,
        plan,
        is_active: isActive,
      });
      setTenants(saasService.getTenants());
      setShowFormModal(false);
      resetForm();

      if (res.syncedToCloud) {
        setCloudConnected(true);
        showTempFeedback(
          editingTenantId
            ? `تم تحديث "${res.tenant.name}" ومزامنته مع Supabase بنجاح.`
            : `تم إنشاء "${res.tenant.name}" وحفظه في Supabase بنجاح.`,
          'success'
        );
      } else {
        showTempFeedback(
          `تم الحفظ محلياً فقط لـ "${res.tenant.name}" (${res.error || 'بانتظار المزامنة السحابية'}).`,
          'warning'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (t: OrganizationTenant) => {
    const res = await saasService.toggleTenantActiveAsync(t.id);
    setTenants(saasService.getTenants());
    if (!res.tenant) {
      showTempFeedback(res.error || 'تعذر تغيير حالة المنظمة', 'error');
      return;
    }
    if (res.syncedToCloud) {
      showTempFeedback(
        `تم ${res.tenant.is_active ? 'تفعيل' : 'تعطيل'} "${res.tenant.name}" ومزامنة الحالة سحابياً.`,
        'success'
      );
    } else {
      showTempFeedback(
        `تم ${res.tenant.is_active ? 'تفعيل' : 'تعطيل'} "${res.tenant.name}" محلياً (${res.error || 'بانتظار المزامنة'}).`,
        'warning'
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTenant) return;
    const target = confirmDeleteTenant;
    setConfirmDeleteTenant(null);
    const res = await saasService.deleteTenantAsync(target.id);
    setTenants(saasService.getTenants());
    if (!res.success) {
      showTempFeedback(res.error || 'تعذر حذف المنظمة', 'error');
      return;
    }
    if (res.syncedToCloud) {
      showTempFeedback(`تم حذف "${target.name}" محلياً ومن قاعدة البيانات السحابية.`, 'success');
    } else {
      showTempFeedback(
        res.error ? `تم الحذف محلياً: ${res.error}` : `تم حذف السجل المحلي "${target.name}".`,
        res.error ? 'warning' : 'success'
      );
    }
  };

  const handleMigrateLocal = async () => {
    setMigrating(true);
    try {
      const res = await saasService.migrateLocalTenantsToCloudAsync();
      setTenants(saasService.getTenants());
      if (res.failedCount === 0 && res.syncedCount > 0) {
        setCloudConnected(true);
        showTempFeedback(
          `تم ترحيل ومزامنة ${res.syncedCount} منظمة مع جدول organizations_tenants بنجاح.`,
          'success'
        );
      } else if (res.syncedCount === 0 && res.failedCount === 0) {
        showTempFeedback('كافة المنظمات المخصصة متزامنة سحابياً بالفعل.', 'success');
      } else {
        showTempFeedback(
          `تمت مزامنة ${res.syncedCount} وتعثرت ${res.failedCount}. ${res.errors[0] || ''}`,
          'warning'
        );
      }
    } finally {
      setMigrating(false);
    }
  };

  const filteredTenants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tenants.filter((t) => {
      if (planFilter !== 'all' && t.plan !== planFilter) return false;
      const activeBool = t.is_active !== false;
      if (statusFilter === 'active' && !activeBool) return false;
      if (statusFilter === 'inactive' && activeBool) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        (t.domain || '').toLowerCase().includes(q) ||
        (t.contact_email || '').toLowerCase().includes(q)
      );
    });
  }, [tenants, searchQuery, planFilter, statusFilter]);

  const syncedCount = tenants.filter((t) => t.sync_status === 'synced').length;
  const unSyncedCustomCount = tenants.filter((t) => t.id !== 'org-central' && t.sync_status !== 'synced').length;

  return (
    <div className="space-y-6 text-right">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <Building2 className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">نظام المؤسسات وتعدد المنظمات (SaaS Ready)</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            إدارة المستأجرين والمنظمات الشريكة في Supabase (`organizations_tenants`) مع تخصيص الهوية والألوان والنطاقات.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => loadTenants(false)}
            disabled={loadingCloud}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition cursor-pointer shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingCloud ? 'animate-spin' : ''}`} />
            <span>تحديث السحابة</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-xs active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة منظمة / فرع جديد</span>
          </button>
        </div>
      </div>

      {/* Cloud & Local Workspace Status Bar */}
      <div
        className={`p-4 sm:p-5 rounded-2xl border flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 ${
          cloudConnected
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-amber-50 border-amber-200'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${
              cloudConnected ? 'bg-emerald-600' : 'bg-amber-600'
            }`}
          >
            {cloudConnected ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
          </div>
          <div>
            <h4 className={`text-xs font-bold ${cloudConnected ? 'text-emerald-950' : 'text-amber-950'}`}>
              {cloudConnected
                ? `الربط السحابي نشط مع جدول organizations_tenants (${syncedCount} متزامنة)`
                : 'وضع العمل المحلي نشط (بانتظار الربط السحابي أو صلاحية مدير النظام)'}
            </h4>
            <p className={`text-[11px] mt-0.5 leading-relaxed ${cloudConnected ? 'text-emerald-800' : 'text-amber-900'}`}>
              تُحفظ إعدادات المنظمة وتفاصيل السمة (`theme_config`) في السحابة لمدير النظام وتُخزّن محلياً في المتصفح وIndexedDB لضمان العمل دون انقطاع.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
          {unSyncedCustomCount > 0 && (
            <button
              type="button"
              disabled={migrating}
              onClick={handleMigrateLocal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
            >
              <UploadCloud className={`w-3.5 h-3.5 ${migrating ? 'animate-pulse' : ''}`} />
              <span>{migrating ? 'جاري الترحيل...' : `مزامنة ${unSyncedCustomCount} محلية للسحابة`}</span>
            </button>
          )}
          <span className="text-xs font-mono font-bold text-slate-800 bg-white/95 px-3 py-1.5 rounded-xl border border-slate-200 text-center">
            النشطة: {tenants.find((t) => t.id === activeOrgId)?.name || 'المركز العام'}
          </span>
        </div>
      </div>

      {/* Action Feedback */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث باسم المنظمة أو المعرف (slug) أو النطاق..."
            className="w-full pr-9 pl-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
          />
        </div>
        <select
          value={planFilter}
          onChange={(e) => setPlanFilter(e.target.value as any)}
          className="px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-slate-50 text-slate-700"
        >
          <option value="all">جميع الخطط</option>
          <option value="federation">اتحاد عام</option>
          <option value="institutional">مؤسسة شريكة</option>
          <option value="foundation">مؤسسة تأسيسية</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-slate-50 text-slate-700"
        >
          <option value="all">كل الحالات</option>
          <option value="active">النشطة فقط</option>
          <option value="inactive">المعطّلة فقط</option>
        </select>
      </div>

      {/* Tenants Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
        {filteredTenants.map((t) => {
          const isActiveWorkspace = t.id === activeOrgId;
          const isOrgEnabled = t.is_active !== false;
          const syncBadge =
            t.sync_status === 'synced'
              ? { label: 'متزامنة سحابياً', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
              : t.sync_status === 'pending_sync'
              ? { label: 'بانتظار المزامنة', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
              : t.sync_status === 'sync_failed'
              ? { label: 'تعذر الربط', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
              : { label: 'محلية فقط', cls: 'bg-slate-100 text-slate-600 border-slate-200' };

          return (
            <div
              key={t.id}
              className={`bg-white rounded-3xl border p-5 sm:p-6 shadow-xs space-y-4 transition relative ${
                isActiveWorkspace ? 'border-blue-600 ring-2 ring-blue-600/10' : 'border-slate-200'
              } ${!isOrgEnabled ? 'opacity-80' : ''}`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${syncBadge.cls}`}>
                  {syncBadge.label}
                </span>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      isOrgEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {isOrgEnabled ? 'نشطة' : 'معطّلة'}
                  </span>
                  {isActiveWorkspace && (
                    <span className="bg-blue-50 text-blue-700 text-[10px] font-bold px-2.5 py-0.5 rounded-md">
                      النشطة حالياً
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-xs"
                  style={{ backgroundColor: t.primary_color }}
                >
                  <Building2 className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">{t.name}</h3>
                  <span className="text-[11px] text-slate-400 font-mono">slug: {t.slug}</span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">البريد:</span>
                  <span className="font-mono text-[11px] truncate max-w-[180px]" dir="ltr">
                    {t.contact_email || '—'}
                  </span>
                </div>
                {t.domain && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Globe className="w-3 h-3" /> النطاق:
                    </span>
                    <span className="font-mono text-[11px] truncate max-w-[180px]" dir="ltr">
                      {t.domain}
                    </span>
                  </div>
                )}
                {t.contact_phone && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Phone className="w-3 h-3" /> الهاتف:
                    </span>
                    <span className="font-mono text-[11px]" dir="ltr">
                      {t.contact_phone}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">الخطة:</span>
                  <span className="font-bold text-blue-700">{PLAN_LABELS[t.plan] || t.plan}</span>
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 border-t border-slate-100">
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-4 h-4 rounded-full border border-white shadow-2xs"
                    style={{ backgroundColor: t.primary_color }}
                    title="اللون الأساسي"
                  />
                  <span
                    className="w-4 h-4 rounded-full border border-white shadow-2xs"
                    style={{ backgroundColor: t.accent_color }}
                    title="اللون الثانوي"
                  />
                  <button
                    type="button"
                    onClick={() => setViewingTenant(t)}
                    title="عرض التفاصيل"
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(t)}
                    title="تعديل بيانات المنظمة"
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(t)}
                    title={isOrgEnabled ? 'تعطيل المنظمة' : 'تفعيل المنظمة'}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-amber-700 cursor-pointer"
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                  {t.id !== 'org-central' && !isActiveWorkspace && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTenant(t)}
                      title="حذف المنظمة"
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {!isActiveWorkspace ? (
                  <button
                    type="button"
                    onClick={() => handleSwitchTenant(t.id)}
                    className="w-full sm:w-auto text-center px-3.5 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded-xl transition cursor-pointer active:scale-95"
                  >
                    التبديل إلى هذه المنظمة
                  </button>
                ) : (
                  <span className="text-xs font-bold text-emerald-700 flex items-center justify-center sm:justify-start gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>جلسة العمل الحالية</span>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Add / Edit Tenant */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#05276b]/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-black text-slate-900">
                {editingTenantId ? 'تعديل بيانات المنظمة' : 'إضافة منظمة / فرع جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveTenant} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">اسم المنظمة أو الجمعية *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: جمعية التمكين والتنمية"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">المعرف الفريد (Slug) *</label>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="tamkeen-org"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">النطاق المخصص (Domain)</label>
                  <input
                    type="text"
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    placeholder="tamkeen.alijtimaiya.com"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">البريد الإلكتروني المعتمد *</label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">هاتف التواصل</label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+966 5x xxx xxxx"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">خطة المنظمة</label>
                  <select
                    value={plan}
                    onChange={(e) => setPlan(e.target.value as OrganizationTenant['plan'])}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold bg-white"
                  >
                    <option value="institutional">مؤسسة شريكة (institutional)</option>
                    <option value="federation">اتحاد عام (federation)</option>
                    <option value="foundation">مؤسسة تأسيسية (foundation)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">رابط الشعار</label>
                  <input
                    type="text"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">اللون الأساسي</label>
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="w-full h-9 rounded-lg cursor-pointer border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">اللون الثانوي</label>
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-full h-9 rounded-lg cursor-pointer border border-slate-200"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 font-bold text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>المنظمة نشطة ومفعّلة في النظام</span>
              </label>

              <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto px-5 py-2 rounded-xl text-white bg-blue-700 hover:bg-blue-800 font-bold cursor-pointer shadow-xs active:scale-95 disabled:opacity-60"
                >
                  {saving ? 'جاري الحفظ...' : editingTenantId ? 'حفظ التعديلات والمزامنة' : 'حفظ المنظمة ومزامنتها'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Details Modal */}
      {viewingTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#05276b]/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-black text-slate-900">بطاقة تفاصيل المنظمة</h3>
              <button
                type="button"
                onClick={() => setViewingTenant(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1 rounded-lg"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-400">المعرف (ID):</span>
                <span className="font-mono text-[11px]" dir="ltr">{viewingTenant.id}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-400">الاسم:</span>
                <span className="font-bold text-slate-900">{viewingTenant.name}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-400">Slug:</span>
                <span className="font-mono" dir="ltr">{viewingTenant.slug}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-400">النطاق:</span>
                <span className="font-mono" dir="ltr">{viewingTenant.domain || 'غير محدد'}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-400">حالة المزامنة:</span>
                <span className="font-bold">{viewingTenant.sync_status || 'local_only'}</span>
              </div>
              {viewingTenant.sync_error && (
                <div className="p-2.5 rounded-xl bg-amber-50 text-amber-900 text-[11px]">
                  {viewingTenant.sync_error}
                </div>
              )}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 block mb-1">إعدادات الهوية (theme_config):</span>
                <pre className="text-[10px] font-mono text-left overflow-x-auto" dir="ltr">
                  {JSON.stringify(viewingTenant.theme_config || {
                    logo_url: viewingTenant.logo_url,
                    primary_color: viewingTenant.primary_color,
                    accent_color: viewingTenant.accent_color,
                  }, null, 2)}
                </pre>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <span className="text-[11px] font-bold text-slate-700 block">
                  إعدادات المنظمة المخصصة (organization_settings · {viewingOrgSettings.length})
                </span>
                {viewingOrgSettings.length > 0 && (
                  <div className="space-y-1 max-h-24 overflow-y-auto">
                    {viewingOrgSettings.map((s) => (
                      <div key={s.id} className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-mono font-bold text-blue-700" dir="ltr">{s.setting_key}</span>
                        <span className="font-mono text-slate-500 truncate max-w-[180px]" dir="ltr">
                          {JSON.stringify(s.setting_value)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <form onSubmit={handleSaveOrgSetting} className="flex items-center gap-1.5 pt-1">
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={newOrgSettingKey}
                    onChange={(e) => setNewOrgSettingKey(e.target.value)}
                    placeholder="setting_key"
                    className="w-1/3 px-2 py-1 text-[11px] rounded-lg border border-slate-300 bg-white font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={newOrgSettingVal}
                    onChange={(e) => setNewOrgSettingVal(e.target.value)}
                    placeholder="القيمة أو JSON"
                    className="flex-1 px-2 py-1 text-[11px] rounded-lg border border-slate-300 bg-white"
                  />
                  <button
                    type="submit"
                    disabled={savingOrgSetting}
                    className="px-2.5 py-1 text-[11px] font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer shrink-0"
                  >
                    حفظ
                  </button>
                </form>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setViewingTenant(null)}
                className="px-4 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-700 cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#05276b]/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-rose-700">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-black">تأكيد حذف المنظمة</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              هل تريد حذف المنظمة <strong>{confirmDeleteTenant.name}</strong>؟ سيتم حذفها محلياً ومن قاعدة البيانات السحابية إذا كانت متزامنة.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteTenant(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-100 text-slate-700 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
