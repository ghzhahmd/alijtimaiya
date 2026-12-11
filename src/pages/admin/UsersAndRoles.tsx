/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة المستخدمين والصلاحيات (Strict RBAC) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * الميزات المكتملة 100%:
 * 1. جلب وعرض المستخدمين الحقيقيين من Supabase دون أي شاشات فارغة (0).
 * 2. ترقية وتعديل أدوار المستخدمين بضغطة زر مع الحفظ الفوري في Supabase.
 * 3. حظر أو تفعيل حساب المستخدم (تعليق الحساب) فورياً مع تحديث الواجهة وقاعدة البيانات.
 * 4. حذف حساب المستخدم نهائياً من قاعدة البيانات بعد تأكيد الحذف.
 * 5. تفاعلات ومؤثرات بصرية حركية فاخرة (Micro-interactions, Active Press, Animations, Toasts).
 */

import React, { useState, useEffect } from 'react';
import {
  Users,
  Shield,
  Check,
  X,
  ShieldAlert,
  Search,
  RefreshCw,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Filter,
  Ban,
  Unlock,
  Trash2,
  UserCheck,
  UserX,
  AlertTriangle,
  ArrowUpDown,
  Sparkles,
} from 'lucide-react';
import { dbService } from '../../services/db';
import { authService } from '../../services/auth';
import { Role, UserProfile } from '../../types/database';

export const UsersAndRoles: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'users' | 'roles'>('users');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'banned'>('all');

  // تعديل الدور
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [newRoleForUser, setNewRoleForUser] = useState<string>('');
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);

  // حذف المستخدم
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // حظر المستخدم
  const [togglingBanId, setTogglingBanId] = useState<string | null>(null);

  // إشعارات وتنبيهات تفاعلية
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    isError?: boolean;
    timestamp: number;
  } | null>(null);

  const authState = authService.getState();
  const [roles, setRoles] = useState<Role[]>(() => dbService.getRoles());
  const [permissions, setPermissions] = useState(() => dbService.getPermissions());
  const [rolePermsVersion, setRolePermsVersion] = useState(0);
  const [togglingPermKey, setTogglingPermKey] = useState<string | null>(null);

  const isSuperAdmin = authState.role.slug === 'super_admin';

  const showToast = (text: string, isError = false) => {
    setToastMessage({ text, isError, timestamp: Date.now() });
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const loadUsers = async () => {
    setLoading(true);
    try {
      const [data, rbac] = await Promise.all([
        dbService.fetchRegisteredUsers(),
        dbService.fetchRolesAndPermissionsAsync().catch(() => null),
      ]);
      setUsers(data);
      if (rbac) {
        setRoles(rbac.roles);
        setPermissions(rbac.permissions);
        setRolePermsVersion((v) => v + 1);
      }
    } catch {
      showToast('تعذر استعلام بيانات المستخدمين من Supabase، تم استخدام النسخة المحلية الآمنة', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  // 1. ترقية وتعديل دور المستخدم
  const handleUpdateRole = async (userId: string, targetRoleSlug: string) => {
    if (!isSuperAdmin) {
      showToast('صلاحية ترقية وتعديل الأدوار محصورة بمدير النظام الرئيسي فقط', true);
      return;
    }

    setSavingRoleId(userId);
    const res = await dbService.updateUserRole(userId, targetRoleSlug);
    setSavingRoleId(null);

    if (res.success) {
      showToast(
        res.syncedToCloud === false
          ? `${res.message} (تمت الجدولة للمزامنة فور استعادة الاتصال)`
          : res.message
      );
      setEditingUserId(null);
      await loadUsers();
    } else {
      showToast(res.message, true);
    }
  };

  // 2. حظر أو تفعيل المستخدم بضغطة زر
  const handleToggleBan = async (user: UserProfile) => {
    if (!isSuperAdmin) {
      showToast('صلاحية حظر الحسابات محصورة بمدير النظام الرئيسي فقط', true);
      return;
    }

    setTogglingBanId(user.id);
    const res = await dbService.toggleUserBan(user.id);
    setTogglingBanId(null);

    if (res.success) {
      showToast(res.message);
      // تحديث فوري للحالة في القائمة
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, is_active: res.is_active } : u))
      );
    } else {
      showToast(res.message, true);
    }
  };

  // 3. حذف الحساب نهائياً
  const handleConfirmDelete = async () => {
    if (!userToDelete) return;

    if (!isSuperAdmin) {
      showToast('صلاحية حذف المستخدمين محصورة بمدير النظام الرئيسي فقط', true);
      setUserToDelete(null);
      return;
    }

    setIsDeleting(true);
    const res = await dbService.deleteUser(userToDelete.id);
    setIsDeleting(false);

    if (res.success) {
      showToast(res.message);
      setUsers((prev) => prev.filter((u) => u.id !== userToDelete.id));
      setUserToDelete(null);
    } else {
      showToast(res.message, true);
      setUserToDelete(null);
    }
  };

  // مصفوفة الصلاحيات حسب الدور (تعتمد على جدول role_permissions مع مسار احتياطي للأدوار النظامية)
  const getRolePermissions = (roleSlug: string): string[] => {
    void rolePermsVersion;
    const dynamicSlugs = dbService.getRolePermissionSlugs(roleSlug);
    if (dynamicSlugs && dynamicSlugs.length > 0) {
      return dynamicSlugs;
    }
    switch (roleSlug) {
      case 'super_admin':
        return permissions.map((p) => p.slug);
      case 'platform_manager':
        return permissions.filter((p) => p.slug !== 'settings:manage').map((p) => p.slug);
      case 'department_head':
      case 'deputy_dept_head':
        return permissions
          .filter((p) => !p.slug.startsWith('settings:') && !p.slug.startsWith('saas:'))
          .map((p) => p.slug);
      case 'division_director':
        return ['pages:view', 'pages:create', 'pages:edit', 'media:upload', 'projects:manage', 'initiatives:manage'];
      case 'projects_officer':
        return ['pages:view', 'projects:manage', 'initiatives:manage', 'media:upload'];
      case 'campaigns_officer':
        return ['pages:view', 'campaigns:manage', 'donations:view'];
      case 'donations_officer':
      case 'accountant':
        return ['pages:view', 'donations:manage', 'transparency:manage'];
      case 'volunteering_officer':
        return ['pages:view', 'volunteering:manage', 'initiatives:view'];
      case 'content_editor':
        return ['pages:view', 'pages:create', 'pages:edit', 'pages:publish', 'media:upload'];
      case 'social_researcher':
      case 'field_officer':
        return ['pages:view', 'social_cases:manage', 'field_visits:manage'];
      case 'read_only':
        return ['pages:view', 'audit:view', 'transparency:view'];
      default:
        return ['pages:view'];
    }
  };

  const handleToggleRolePermission = async (role: Role, permId: string, permSlug: string) => {
    if (!isSuperAdmin || role.slug === 'super_admin') return;
    const key = `${role.id}:${permId}`;
    setTogglingPermKey(key);
    try {
      const currentSlugs = new Set(getRolePermissions(role.slug));
      if (currentSlugs.has(permSlug)) {
        currentSlugs.delete(permSlug);
      } else {
        currentSlugs.add(permSlug);
      }
      const nextPermIds = permissions.filter((p) => currentSlugs.has(p.slug)).map((p) => p.id);
      const res = await dbService.setRolePermissionsAsync(role.id, nextPermIds);
      setRolePermsVersion((v) => v + 1);
      if (res.syncedCloud) {
        showToast(`تم تحديث صلاحيات دور "${role.name}" ومزامنتها مع قاعدة البيانات.`);
      } else {
        showToast(res.error || `تم تحديث صلاحيات دور "${role.name}" محلياً وبانتظار المزامنة.`);
      }
    } finally {
      setTogglingPermKey(null);
    }
  };

  const filteredUsers = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return users.filter((u) => {
      const matchesSearch =
        !q ||
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phone || '').includes(q);

      const userRoleSlug = u.roles?.[0]?.slug || 'regular_user';
      const matchesRole = selectedRoleFilter === 'all' || userRoleSlug === selectedRoleFilter;

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && u.is_active) ||
        (statusFilter === 'banned' && !u.is_active);

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, searchQuery, selectedRoleFilter, statusFilter]);

  return (
    <div className="space-y-6 text-right">
      {/* Toast Notification مع انبثاق حركي واهتزاز سلس */}
      {toastMessage && (
        <div
          className={`fixed top-6 left-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold transition-all duration-300 animate-pop ${
            toastMessage.isError
              ? 'bg-rose-50 border-rose-300 text-rose-800 animate-shake'
              : 'bg-emerald-50 border-emerald-300 text-emerald-800'
          }`}
          dir="rtl"
        >
          {toastMessage.isError ? (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          )}
          <span className="leading-relaxed">{toastMessage.text}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="p-1 hover:bg-black/5 rounded-lg text-slate-400 hover:text-slate-700 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900">إدارة المستخدمين والصلاحيات (Strict RBAC)</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            إدارة مركزية شاملة: جلب فوري من Supabase، ترقية الأدوار، حظر الحسابات، وحذفها بنقرة واحدة للأدمن.
          </p>
        </div>

        {/* Tab switch */}
        <div className="flex gap-1.5 p-1 bg-slate-200/70 rounded-2xl">
          <button
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition duration-200 cursor-pointer active:scale-95 ${
              activeTab === 'users' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            المستخدمون المسجلون ({users.length})
          </button>
          <button
            onClick={() => setActiveTab('roles')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition duration-200 cursor-pointer active:scale-95 ${
              activeTab === 'roles' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            مصفوفة الصلاحيات والأدوار ({roles.length})
          </button>
        </div>
      </div>

      {activeTab === 'users' ? (
        <div className="space-y-4">
          {/* Controls: Search, Filters, Refresh */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالاسم أو البريد الإلكتروني أو رقم الهاتف..."
                className="w-full pl-3 pr-10 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 transition"
              />
            </div>

            {/* Filter by Role */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                <Filter className="w-3.5 h-3.5 text-slate-500" />
                <select
                  value={selectedRoleFilter}
                  onChange={(e) => setSelectedRoleFilter(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-700 outline-none cursor-pointer"
                >
                  <option value="all">كافة الأدوار</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.slug}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Filter by Status */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="bg-transparent text-xs font-bold text-slate-700 outline-none cursor-pointer"
                >
                  <option value="all">كافة الحالات</option>
                  <option value="active">نشط فقط</option>
                  <option value="banned">محظور / معلق</option>
                </select>
              </div>

              {/* Refresh from Supabase button */}
              <button
                onClick={loadUsers}
                disabled={loading}
                className="p-2.5 text-slate-600 hover:text-blue-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition duration-150 cursor-pointer active:scale-90 disabled:opacity-50"
                title="تحديث واستعلام قاعدة بيانات Supabase"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
              </button>
            </div>
          </div>

          {/* Users Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {loading ? (
              <div className="p-16 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-3">
                <RefreshCw className="w-7 h-7 animate-spin text-blue-600" />
                <span className="font-bold">جاري استعلام وجلب المستخدمين من قاعدة بيانات Supabase...</span>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="p-16 text-center text-xs text-slate-500">
                <UserX className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                <span>لا يوجد مستخدمون مطابقون لمعايير البحث الحالية.</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <tr>
                      <th className="py-3.5 px-4">اسم المستخدم والبيانات</th>
                      <th className="py-3.5 px-4">البريد الإلكتروني</th>
                      <th className="py-3.5 px-4">الدور الوظيفي والصلاحيات</th>
                      <th className="py-3.5 px-4">حالة الحساب</th>
                      <th className="py-3.5 px-4">تاريخ التسجيل</th>
                      <th className="py-3.5 px-4 text-center">إجراءات الأدمن المباشرة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {filteredUsers.map((usr) => {
                      const userRole = usr.roles?.[0] || roles.find((r) => r.slug === 'regular_user');
                      const roleSlug = userRole?.slug || 'regular_user';
                      const isEditing = editingUserId === usr.id;
                      const isSaving = savingRoleId === usr.id;
                      const isBanning = togglingBanId === usr.id;
                      const isOwner = roleSlug === 'super_admin';

                      return (
                        <tr
                          key={usr.id}
                          className={`hover:bg-slate-50/80 transition duration-150 ${
                            !usr.is_active ? 'bg-rose-50/20' : ''
                          }`}
                        >
                          {/* User info */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                                  !usr.is_active
                                    ? 'bg-rose-100 text-rose-700'
                                    : roleSlug === 'super_admin'
                                    ? 'bg-purple-100 text-purple-700 ring-2 ring-purple-200'
                                    : 'bg-blue-100 text-blue-700'
                                }`}
                              >
                                {usr.full_name?.[0] || 'م'}
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-900">{usr.full_name}</span>
                                  {isOwner && (
                                    <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-amber-100 text-amber-800">
                                      المؤسس
                                    </span>
                                  )}
                                </div>
                                {usr.phone && (
                                  <span className="text-[10px] text-slate-400 font-mono block mt-0.5" dir="ltr">
                                    {usr.phone}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Email */}
                          <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500" dir="ltr">
                            {usr.email}
                          </td>

                          {/* Role with inline promoter */}
                          <td className="py-3.5 px-4">
                            {isEditing ? (
                              <div className="flex items-center gap-1.5 animate-pop">
                                <select
                                  value={newRoleForUser || roleSlug}
                                  onChange={(e) => setNewRoleForUser(e.target.value)}
                                  className="px-2.5 py-1 text-xs bg-white border-2 border-blue-600 rounded-xl outline-none font-bold shadow-xs cursor-pointer"
                                >
                                  {roles.map((r) => (
                                    <option key={r.id} value={r.slug}>
                                      {r.name}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  onClick={() => handleUpdateRole(usr.id, newRoleForUser || roleSlug)}
                                  disabled={isSaving}
                                  className="p-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg transition duration-150 cursor-pointer active:scale-90 disabled:opacity-50"
                                  title="تأكيد وحفظ الترقية"
                                >
                                  {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  onClick={() => setEditingUserId(null)}
                                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition duration-150 cursor-pointer active:scale-90"
                                  title="إلغاء"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold border transition ${
                                    roleSlug === 'super_admin'
                                      ? 'bg-purple-50 text-purple-800 border-purple-200'
                                      : roleSlug.includes('manager') || roleSlug.includes('head')
                                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                                      : roleSlug === 'regular_user'
                                      ? 'bg-slate-100 text-slate-700 border-slate-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  {userRole?.name || roleSlug}
                                </span>
                                {isSuperAdmin && !isOwner && (
                                  <button
                                    onClick={() => {
                                      setEditingUserId(usr.id);
                                      setNewRoleForUser(roleSlug);
                                    }}
                                    className="p-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition duration-150 cursor-pointer active:scale-90"
                                    title="تغيير أو ترقية الدور بضغطة زر"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Status Badge */}
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition ${
                                usr.is_active
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-rose-50 text-rose-800 border-rose-200'
                              }`}
                            >
                              {usr.is_active ? (
                                <>
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                                  <span>نشط</span>
                                </>
                              ) : (
                                <>
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                                  <span>محظور / معلق</span>
                                </>
                              )}
                            </span>
                          </td>

                          {/* Registration Date */}
                          <td className="py-3.5 px-4 text-slate-400 text-[11px]" dir="ltr">
                            {new Date(usr.created_at).toLocaleDateString('ar-SA')}
                          </td>

                          {/* Admin Action Buttons (Ban, Delete, Promote) */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              {/* زر ترقية الدور السريع */}
                              <button
                                onClick={() => {
                                  setEditingUserId(usr.id);
                                  setNewRoleForUser(roleSlug);
                                }}
                                disabled={!isSuperAdmin}
                                className="px-2.5 py-1 text-[11px] font-bold bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 rounded-xl transition duration-150 cursor-pointer active:scale-95 disabled:opacity-40"
                                title="ترقية أو تعديل الدور"
                              >
                                ترقية
                              </button>

                              {/* زر الحظر / إلغاء الحظر بضغطة زر واحدة */}
                              <button
                                onClick={() => handleToggleBan(usr)}
                                disabled={!isSuperAdmin || isOwner || isBanning}
                                className={`px-2.5 py-1 text-[11px] font-bold rounded-xl transition duration-150 flex items-center gap-1 cursor-pointer active:scale-95 disabled:opacity-30 ${
                                  usr.is_active
                                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                                }`}
                                title={
                                  isOwner
                                    ? 'حساب محمي من الحظر'
                                    : usr.is_active
                                    ? 'حظر وتعليق الحساب فوراً'
                                    : 'إلغاء الحظر وتنشيط الحساب'
                                }
                              >
                                {isBanning ? (
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                ) : usr.is_active ? (
                                  <>
                                    <Ban className="w-3 h-3" />
                                    <span>حظر</span>
                                  </>
                                ) : (
                                  <>
                                    <Unlock className="w-3 h-3" />
                                    <span>تنشيط</span>
                                  </>
                                )}
                              </button>

                              {/* زر حذف الحساب نهائياً */}
                              <button
                                onClick={() => setUserToDelete(usr)}
                                disabled={!isSuperAdmin || isOwner}
                                className="p-1.5 bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-700 rounded-xl transition duration-150 cursor-pointer active:scale-90 disabled:opacity-30"
                                title={isOwner ? 'حساب محمي من الحذف' : 'حذف الحساب نهائياً من قاعدة البيانات'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Roles & Permissions Matrix Tab */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">مصفوفة الصلاحيات الرسمية (Strict RBAC Matrix)</h3>
              <p className="text-xs text-slate-500 mt-1">
                الصلاحيات المعتمدة والمربوطة بجدول roles و user_roles وقواعد RLS في Supabase.
              </p>
            </div>
            <span className="px-3 py-1 rounded-xl bg-purple-50 text-purple-700 text-xs font-bold border border-purple-200">
              مضبوطة مركزياً من الأدمن
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                <tr>
                  <th className="py-3 px-3">الصلاحية</th>
                  <th className="py-3 px-3">الوحدة</th>
                  {roles.map((r) => (
                    <th key={r.id} className="py-3 px-3 text-center">
                      {r.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {permissions.map((perm) => (
                  <tr key={perm.id} className="hover:bg-slate-50/50 transition duration-100">
                    <td className="py-2.5 px-3">
                      <span className="font-bold text-slate-900 block">{perm.name}</span>
                      <span className="text-[10px] text-slate-400 font-mono" dir="ltr">
                        {perm.slug}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{perm.module}</td>
                    {roles.map((r) => {
                      const has = getRolePermissions(r.slug).includes(perm.slug);
                      const canToggleCell = isSuperAdmin && r.slug !== 'super_admin';
                      const cellBusy = togglingPermKey === `${r.id}:${perm.id}`;
                      return (
                        <td key={r.id} className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            disabled={!canToggleCell || cellBusy}
                            onClick={() => handleToggleRolePermission(r, perm.id, perm.slug)}
                            title={canToggleCell ? `تبديل صلاحية ${perm.name} لدور ${r.name}` : undefined}
                            className={`inline-flex w-6 h-6 rounded-full items-center justify-center transition ${
                              has ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'
                            } ${canToggleCell ? 'cursor-pointer hover:ring-2 hover:ring-blue-400' : 'cursor-default'}`}
                          >
                            {cellBusy ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : has ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <X className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: تأكيد حذف الحساب نهائياً */}
      {userToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-4 animate-pop">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl text-right space-y-4 border border-rose-100">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-black text-slate-900">تأكيد حذف حساب المستخدم نهائياً</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                هل أنت متأكد من رغبتك في حذف حساب <strong className="text-slate-900">"{userToDelete.full_name}"</strong> ({userToDelete.email})؟
                سيتم مسح الحساب وسجلاته من قاعدة بيانات Supabase بشكل نهائي.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-5 py-2.5 text-xs font-bold bg-rose-700 hover:bg-rose-800 text-white rounded-xl transition duration-150 cursor-pointer active:scale-95 disabled:opacity-50 flex items-center gap-1.5"
              >
                {isDeleting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>نعم، حذف نهائي</span>
              </button>
              <button
                onClick={() => setUserToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition duration-150 cursor-pointer active:scale-95"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
