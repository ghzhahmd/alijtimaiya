/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * إدارة الفعاليات والتقويم - منصة الاجتماعية (المرحلة الثالثة)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import {
  Plus,
  Calendar,
  MapPin,
  Clock,
  Trash2,
  Edit2,
  Eye,
  EyeOff,
  Upload,
  Loader2,
  X,
  Image as ImageIcon,
  Users,
  CheckCircle2,
  UserCheck,
  UserX,
  AlertCircle,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { dbService, resolvePlatformLogo } from '../../services/db';
import { EventItem, EventStatus, EventType } from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';

const EVENT_TYPE_LABELS: Record<EventType, string> = {
  symposium: 'ندوة حوارية',
  workshop: 'ورشة عمل',
  field_activity: 'نشاط ميداني',
  training: 'برنامج تدريبي',
  forum: 'ملتقى مجتمعي',
};

const EVENT_STATUS_META: Record<EventStatus, { label: string; badgeClass: string }> = {
  upcoming: { label: 'قادمة', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
  ongoing: { label: 'جارية الآن', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  completed: { label: 'منتهية', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  cancelled: { label: 'ملغاة', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const EventsAdminView: React.FC = () => {
  const [events, setEvents] = useState<EventItem[]>(() => dbPhase2.getEvents());
  const [settings, setSettings] = useState(() => dbService.getSettings());
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Action state & notices
  const [isSaving, setIsSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState('4:00 عصراً');
  const [location, setLocation] = useState('المقر الاجتماعي الرئيسي');
  const [objective, setObjective] = useState('');
  const [eventType, setEventType] = useState<EventType>('forum');
  const [eventStatus, setEventStatus] = useState<EventStatus>('upcoming');
  const [seatsLimit, setSeatsLimit] = useState<number>(0);
  const [imageUrl, setImageUrl] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  // Registrations & Attendance drawer state
  const [regModalEvent, setRegModalEvent] = useState<EventItem | null>(null);
  const [regModalTab, setRegModalTab] = useState<'registrations' | 'tasks' | 'media'>('registrations');
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [eventTasks, setEventTasks] = useState<any[]>([]);
  const [eventMedia, setEventMedia] = useState<any[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('');
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaCaption, setNewMediaCaption] = useState('');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regSuccess, setRegSuccess] = useState<string | null>(null);
  const [updatingRegId, setUpdatingRegId] = useState<string | null>(null);

  const canManage =
    authService.hasRole('super_admin') ||
    authService.hasRole('platform_manager') ||
    authService.hasRole('department_head');

  const refreshState = () => {
    const latestEvents = dbPhase2.getEvents();
    setEvents(latestEvents);
    setSettings(dbService.getSettings());
    setRegModalEvent((curr) => {
      if (!curr) return null;
      setRegistrations(dbPhase2.getEventRegistrations(curr.id));
      setEventTasks(dbPhase2.getEventTasks(curr.id));
      setEventMedia(dbPhase2.getEventMedia(curr.id));
      return latestEvents.find((ev) => ev.id === curr.id) || curr;
    });
  };

  useEffect(() => {
    window.addEventListener('al_ijtimaiah_p2_updated', refreshState);
    window.addEventListener('al_ijtimaiah_settings_updated', refreshState);
    dbPhase2.syncAllFromSupabase().catch(() => {});
    return () => {
      window.removeEventListener('al_ijtimaiah_p2_updated', refreshState);
      window.removeEventListener('al_ijtimaiah_settings_updated', refreshState);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const officialLogoUrl = resolvePlatformLogo(settings?.value?.logo_url);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDate(new Date().toISOString().split('T')[0]);
    setTime('4:00 عصراً');
    setLocation('المقر الاجتماعي الرئيسي');
    setObjective('');
    setEventType('forum');
    setEventStatus('upcoming');
    setSeatsLimit(0);
    setImageUrl('');
    setIsPublished(true);
    setImageError(null);
    setFormError(null);
  };

  const openCreateModal = () => {
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (evt: EventItem) => {
    const existingImg = evt.image_url || evt.cover_image || '';
    setEditingId(evt.id);
    setTitle(evt.title);
    setDate(evt.date || new Date().toISOString().split('T')[0]);
    setTime(evt.time || '4:00 عصراً');
    setLocation(evt.location || 'المقر الاجتماعي الرئيسي');
    setObjective(evt.objective || evt.description || '');
    setEventType((evt.type as EventType) || 'forum');
    setEventStatus((evt.status as EventStatus) || 'upcoming');
    setSeatsLimit(Number(evt.seats_limit) || 0);
    setImageUrl(existingImg === '/logo-reform.svg' ? '' : existingImg);
    setIsPublished(evt.is_published !== false);
    setImageError(null);
    setFormError(null);
    setShowModal(true);
  };

  const openRegistrationsModal = (evt: EventItem) => {
    setRegModalEvent(evt);
    setRegModalTab('registrations');
    setRegistrations(dbPhase2.getEventRegistrations(evt.id));
    setEventTasks(dbPhase2.getEventTasks(evt.id));
    setEventMedia(dbPhase2.getEventMedia(evt.id));
    setNewTaskTitle('');
    setNewTaskAssignee('');
    setNewMediaUrl('');
    setNewMediaCaption('');
    setRegName('');
    setRegPhone('');
    setRegEmail('');
    setRegError(null);
    setRegSuccess(null);
  };

  const handleAddEventTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regModalEvent || !newTaskTitle.trim()) return;
    await dbPhase2.saveEventTaskAsync({
      event_id: regModalEvent.id,
      task_title: newTaskTitle.trim(),
      assigned_to: newTaskAssignee.trim() || undefined,
    });
    setEventTasks(dbPhase2.getEventTasks(regModalEvent.id));
    setNewTaskTitle('');
    setNewTaskAssignee('');
  };

  const handleToggleEventTask = async (id: string) => {
    if (!regModalEvent) return;
    await dbPhase2.toggleEventTaskAsync(id);
    setEventTasks(dbPhase2.getEventTasks(regModalEvent.id));
  };

  const handleDeleteEventTask = async (id: string) => {
    if (!regModalEvent) return;
    await dbPhase2.deleteEventTaskAsync(id);
    setEventTasks(dbPhase2.getEventTasks(regModalEvent.id));
  };

  const handleAddEventMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regModalEvent || !newMediaUrl.trim()) return;
    await dbPhase2.saveEventMediaAsync({
      event_id: regModalEvent.id,
      media_url: newMediaUrl.trim(),
      media_type: 'image',
      caption: newMediaCaption.trim() || undefined,
    });
    setEventMedia(dbPhase2.getEventMedia(regModalEvent.id));
    setNewMediaUrl('');
    setNewMediaCaption('');
  };

  const handleDeleteEventMedia = async (id: string) => {
    if (!regModalEvent) return;
    await dbPhase2.deleteEventMediaAsync(id);
    setEventMedia(dbPhase2.getEventMedia(regModalEvent.id));
  };

  const handleUploadEventMediaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !regModalEvent) return;
    const res = await dbPhase2.uploadMediaFile(file, {
      offlineContext: { linkedTable: 'event_media', linkedEntityId: regModalEvent.id },
    });
    if (res.success && res.url) {
      await dbPhase2.saveEventMediaAsync({
        event_id: regModalEvent.id,
        media_url: res.url,
        media_type: file.type.startsWith('video/') ? 'video' : 'image',
        caption: file.name,
      });
      setEventMedia(dbPhase2.getEventMedia(regModalEvent.id));
    }
    e.target.value = '';
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError(null);
    if (file.size > 5 * 1024 * 1024) {
      setImageError('حجم الصورة يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setImageError('يرجى اختيار ملف صورة صالح.');
      return;
    }
    setUploadingImage(true);
    try {
      const res = await dbPhase2.uploadMediaFile(file);
      if (res.success && res.url) {
        setImageUrl(res.url);
      } else {
        setImageError(res.message || 'تعذر رفع الصورة.');
      }
    } catch {
      setImageError('حدث خطأ أثناء معالجة الصورة.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setFormError(null);
    if (!title.trim()) {
      setFormError('يرجى إدخال عنوان الفعالية.');
      return;
    }
    if (!date) {
      setFormError('يرجى تحديد تاريخ الفعالية.');
      return;
    }

    setIsSaving(true);
    try {
      const cleanImg = imageUrl.trim() === '/logo-reform.svg' ? '' : imageUrl.trim();
      const res = await dbPhase2.saveEventAsync({
        ...(editingId ? { id: editingId } : {}),
        title: title.trim(),
        date,
        time: time.trim() || '10:00 صباحاً',
        location: location.trim() || 'المقر الاجتماعي الرئيسي',
        objective: objective.trim(),
        description: objective.trim(),
        type: eventType,
        status: eventStatus,
        seats_limit: Math.max(0, Number(seatsLimit) || 0),
        image_url: cleanImg,
        cover_image: cleanImg,
        is_published: isPublished,
      });

      refreshState();
      setShowModal(false);
      resetForm();
      setNotice({
        type: res.syncedToCloud ? 'success' : 'error',
        text: res.syncedToCloud
          ? `تم حفظ الفعالية «${res.event.title}» ومزامنتها مع Supabase بنجاح.`
          : res.error || `تم حفظ الفعالية «${res.event.title}» محلياً في قائمة الانتظار بانتظار المزامنة السحابية.`,
      });
    } catch (err: any) {
      setFormError(err?.message || 'حدث خطأ غير متوقع أثناء حفظ الفعالية.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleVisibility = async (id: string) => {
    if (togglingId) return;
    setTogglingId(id);
    try {
      const res = await dbPhase2.toggleEventPublishedAsync(id);
      refreshState();
      if (res.event) {
        setNotice({
          type: res.syncedToCloud ? 'success' : 'error',
          text: res.syncedToCloud
            ? res.event.is_published
              ? `تم إظهار الفعالية «${res.event.title}» للجمهور ومزامنتها.`
              : `تم إخفاء الفعالية «${res.event.title}» بنجاح.`
            : res.error || 'تم تغيير حالة الظهور محلياً، وتعذرت المزامنة السحابية الفورية.',
        });
      } else {
        setNotice({ type: 'error', text: res.error || 'تعذر تحديث حالة الفعالية.' });
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    try {
      const res = await dbPhase2.deleteEventAsync(id);
      setConfirmDeleteId(null);
      refreshState();
      setNotice({
        type: res.deleted && res.syncedToCloud ? 'success' : 'error',
        text: res.deleted
          ? res.syncedToCloud
            ? 'تم حذف الفعالية ومزامنة الحذف مع Supabase.'
            : res.error || 'تم حذف الفعالية محلياً، وتعذر الحذف السحابي الفوري.'
          : res.error || 'تعذر حذف الفعالية.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleRegisterAttendee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regModalEvent || regSubmitting) return;
    setRegError(null);
    setRegSuccess(null);

    if (!regName.trim() || !regPhone.trim()) {
      setRegError('يرجى إدخال اسم المشارك ورقم الجوال.');
      return;
    }

    setRegSubmitting(true);
    try {
      const res = await dbPhase2.registerForEventAsync({
        event_id: regModalEvent.id,
        attendee_name: regName.trim(),
        phone: regPhone.trim(),
        email: regEmail.trim() || undefined,
      });
      refreshState();
      setRegName('');
      setRegPhone('');
      setRegEmail('');
      setRegSuccess(
        res.syncedToCloud
          ? 'تم تسجيل المشارك في الفعالية ومزامنته مع السحابة.'
          : 'تم تسجيل المشارك محلياً وأُدرج في طابور المزامنة السحابية.'
      );
    } catch (err: any) {
      setRegError(err?.message || 'تعذر تسجيل المشارك.');
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleUpdateRegStatus = async (regId: string, nextStatus: 'confirmed' | 'attended' | 'cancelled') => {
    if (updatingRegId) return;
    setRegError(null);
    setRegSuccess(null);
    setUpdatingRegId(regId);
    try {
      const res = await dbPhase2.updateEventRegistrationStatusAsync(regId, nextStatus);
      refreshState();
      if (res.success) {
        const label = nextStatus === 'attended' ? 'تم تسجيل الحضور' : nextStatus === 'cancelled' ? 'تم إلغاء التسجيل' : 'تم تأكيد التسجيل';
        setRegSuccess(res.syncedToCloud ? `${label} ومزامنته سحابياً.` : `${label} محلياً بانتظار المزامنة.`);
      } else {
        setRegError(res.error || 'تعذر تحديث حالة التسجيل.');
      }
    } finally {
      setUpdatingRegId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">إدارة الفعاليات والبرامج الاجتماعية</h2>
          <p className="text-xs text-slate-500 mt-1">
            جدولة الفعاليات، متابعة البرامج التنفيذية، وإدارة التسجيلات والحضور الفعلي.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة فعالية جديدة</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Events List */}
      {events.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="لا توجد فعاليات مجدولة حاليًا"
          description="يمكن لإدارة البرامج إضافة أول فعالية أو ملتقى وتحديد الوقت والمكان وبرنامج العمل."
          actionText={canManage ? 'إضافة فعالية الآن' : undefined}
          onAction={openCreateModal}
          className="bg-white py-16"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {events.map((evt) => {
            const rawImg = evt.image_url || evt.cover_image || '';
            const hasCustomImg = Boolean(rawImg && rawImg !== '/logo-reform.svg');
            const isVisible = evt.is_published !== false;
            const isConfirmingDelete = confirmDeleteId === evt.id;
            const statusMeta = EVENT_STATUS_META[(evt.status as EventStatus) || 'upcoming'] || EVENT_STATUS_META.upcoming;
            const regCount = dbPhase2.getEventRegistrations(evt.id).filter((r) => r.status !== 'cancelled').length;
            const effectiveReg = Math.max(Number(evt.registered_seats) || 0, regCount);

            return (
              <div
                key={evt.id}
                className={`bg-white rounded-2xl border overflow-hidden shadow-xs flex flex-col justify-between transition ${
                  isVisible ? 'border-slate-200' : 'border-amber-300/80 bg-slate-50/60 opacity-90'
                }`}
              >
                <div>
                  <div className="relative h-36 w-full overflow-hidden border-b border-slate-100">
                    {hasCustomImg ? (
                      <img
                        src={rawImg}
                        alt={evt.title}
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] flex items-center justify-center relative">
                        <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-xs border border-amber-300/40 p-2 flex items-center justify-center shadow-lg">
                          <img
                            src={officialLogoUrl}
                            alt="شعار المنصة"
                            className="w-full h-full object-contain rounded-xl"
                          />
                        </div>
                        <span className="absolute bottom-2 left-2.5 text-[10px] font-bold text-amber-200/90 bg-[#05276b]/70 px-2 py-0.5 rounded-md border border-white/10">
                          الشعار الرسمي الافتراضي
                        </span>
                      </div>
                    )}

                    {/* Visibility & Status Pills */}
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold backdrop-blur-xs shadow-xs ${
                          isVisible
                            ? 'bg-emerald-600/90 text-white'
                            : 'bg-[#06328a]/90 text-amber-200 border border-amber-400/30'
                        }`}
                      >
                        {isVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        <span>{isVisible ? 'ظاهرة للجمهور' : 'مسودة / مخفية'}</span>
                      </span>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-blue-700 font-bold">
                      <span className="flex items-center gap-1.5 bg-blue-50 px-2.5 py-1 rounded-lg">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{evt.date}</span>
                      </span>
                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${statusMeta.badgeClass}`}>
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mb-2 text-[11px] text-slate-500">
                      <span className="font-bold text-slate-700">
                        {EVENT_TYPE_LABELS[(evt.type as EventType) || 'forum'] || 'فعالية'}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{evt.time}</span>
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 mb-2">{evt.title}</h3>
                    {evt.objective && (
                      <p className="text-xs text-slate-500 mb-3 leading-relaxed line-clamp-2">{evt.objective}</p>
                    )}

                    <div className="pt-2 text-xs text-slate-600 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{evt.location}</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {evt.seats_limit && evt.seats_limit > 0
                          ? `${effectiveReg}/${evt.seats_limit} مقعد`
                          : `${effectiveReg} مسجل`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Admin Controls Bar */}
                {canManage && (
                  <div className="px-4 py-3 bg-slate-50/80 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    {isConfirmingDelete ? (
                      <div className="w-full flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-rose-700">تأكيد حذف الفعالية؟</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === evt.id}
                            onClick={() => handleDelete(evt.id)}
                            className="px-2.5 py-1 text-[11px] font-bold bg-rose-600 text-white hover:bg-rose-700 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === evt.id ? 'جاري...' : 'نعم، حذف'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 text-[11px] font-bold bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={togglingId === evt.id}
                            onClick={() => handleToggleVisibility(evt.id)}
                            title={isVisible ? 'إخفاء عن الصفحة الرئيسية' : 'إظهار في الصفحة الرئيسية'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer disabled:opacity-50 ${
                              isVisible
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                            }`}
                          >
                            {togglingId === evt.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : isVisible ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                            <span>{isVisible ? 'إخفاء' : 'نشر'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openRegistrationsModal(evt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition cursor-pointer"
                            title="عرض التسجيلات وإدارة الحضور"
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>الحضور ({effectiveReg})</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(evt)}
                            title="تعديل الفعالية والصورة"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-xl transition cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(evt.id)}
                            title="حذف الفعالية"
                            className="p-1.5 text-rose-500 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-xl transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Add / Edit Event */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4 border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'تعديل بيانات الفعالية' : 'إضافة فعالية جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false);
                  resetForm();
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">عنوان الفعالية *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: ملتقى التكافل الاجتماعي الأول"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نوع الفعالية</label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as EventType)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                  >
                    {(Object.entries(EVENT_TYPE_LABELS) as [EventType, string][]).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">حالة التنفيذ</label>
                  <select
                    value={eventStatus}
                    onChange={(e) => setEventStatus(e.target.value as EventStatus)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                  >
                    {(Object.entries(EVENT_STATUS_META) as [EventStatus, { label: string }][]).map(([k, meta]) => (
                      <option key={k} value={k}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ *</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">التوقيت</label>
                  <input
                    type="text"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    placeholder="4:00 عصراً"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">الموقع أو المكان</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">سعة المقاعد (0=مفتوح)</label>
                  <input
                    type="number"
                    min={0}
                    value={seatsLimit}
                    onChange={(e) => setSeatsLimit(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الهدف العام والبرنامج</label>
                <textarea
                  rows={2}
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                />
              </div>

              {/* رفع صورة الفعالية من الهاتف */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  صورة الفعالية (اختياري - من الهاتف)
                </label>

                {imageError && (
                  <p className="text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-1.5 mb-2">
                    {imageError}
                  </p>
                )}

                {imageUrl ? (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={imageUrl}
                        alt="معاينة صورة الفعالية"
                        className="w-14 h-14 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-emerald-700 block">تم إرفاق صورة الفعالية</span>
                        <span className="text-[10px] text-slate-400 font-mono truncate block max-w-[150px]" dir="ltr">
                          {imageUrl.startsWith('data:') ? 'صورة مرفوعة من الهاتف' : imageUrl}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="px-2.5 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl cursor-pointer inline-flex items-center gap-1">
                        <Upload className="w-3 h-3" />
                        <span>تغيير</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          disabled={uploadingImage}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setImageUrl('')}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer"
                        title="إزالة الصورة"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center p-3.5 border-2 border-dashed border-slate-200 hover:border-blue-400 bg-slate-50/80 hover:bg-blue-50/30 rounded-2xl transition cursor-pointer text-center">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      disabled={uploadingImage}
                      className="hidden"
                    />
                    {uploadingImage ? (
                      <div className="flex items-center gap-2 text-xs font-bold text-blue-700 py-1.5">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري رفع صورة الفعالية...</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2.5 text-xs font-bold text-slate-700 py-1">
                        <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                        <div className="text-right">
                          <span className="block">اضغط لرفع صورة الفعالية من الهاتف</span>
                          <span className="block text-[10px] font-normal text-slate-400">
                            عند تركها فارغة يظهر شعار المنصة الرسمي تلقائياً
                          </span>
                        </div>
                      </div>
                    )}
                  </label>
                )}
              </div>

              {/* خيار الإظهار / الإخفاء */}
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div className="flex items-center gap-2">
                  {isPublished ? (
                    <Eye className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <EyeOff className="w-4 h-4 text-slate-400" />
                  )}
                  <span className="text-xs font-bold text-slate-700">
                    {isPublished ? 'إظهار الفعالية في الصفحة الرئيسية' : 'حفظ كمسودة (مخفية)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPublished((v) => !v)}
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                    isPublished ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-all ${
                      isPublished ? 'right-0.5' : 'right-[22px]'
                    }`}
                  />
                </button>
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="submit"
                  disabled={uploadingImage || isSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-xl transition cursor-pointer"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSaving ? 'جاري الحفظ...' : editingId ? 'حفظ التعديلات' : 'حفظ الفعالية'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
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

      {/* Modal: Event Registrations, Tasks & Media */}
      {regModalEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-5 sm:p-6 shadow-2xl text-right max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">التسجيلات والمهام التنظيمية والوسائط</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {regModalEvent.title} · {regModalEvent.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRegModalEvent(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-1.5 p-1 bg-slate-100 rounded-xl w-fit text-xs">
              <button
                type="button"
                onClick={() => setRegModalTab('registrations')}
                className={`px-3 py-1.5 font-bold rounded-lg cursor-pointer ${
                  regModalTab === 'registrations' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                الحضور والتسجيلات ({registrations.length})
              </button>
              <button
                type="button"
                onClick={() => setRegModalTab('tasks')}
                className={`px-3 py-1.5 font-bold rounded-lg cursor-pointer ${
                  regModalTab === 'tasks' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                المهام التنظيمية ({eventTasks.length})
              </button>
              <button
                type="button"
                onClick={() => setRegModalTab('media')}
                className={`px-3 py-1.5 font-bold rounded-lg cursor-pointer ${
                  regModalTab === 'media' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                معرض الوسائط ({eventMedia.length})
              </button>
            </div>

            {regModalTab === 'tasks' ? (
              <div className="space-y-4 text-xs">
                {canManage && (
                  <form onSubmit={handleAddEventTask} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      required
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="عنوان المهمة التنظيمية..."
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                    />
                    <input
                      type="text"
                      value={newTaskAssignee}
                      onChange={(e) => setNewTaskAssignee(e.target.value)}
                      placeholder="المكلف بالتنفيذ"
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl cursor-pointer shrink-0"
                    >
                      إضافة مهمة
                    </button>
                  </form>
                )}
                {eventTasks.length === 0 ? (
                  <p className="text-center text-slate-500 py-6">لا توجد مهام تنظيمية مسجلة لهذه الفعالية.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl">
                    {eventTasks.map((t) => (
                      <div key={t.id} className="p-3 flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(t.is_completed)}
                            onChange={() => handleToggleEventTask(t.id)}
                            className="w-4 h-4 rounded text-emerald-600"
                          />
                          <span className={t.is_completed ? 'line-through text-slate-400' : 'font-bold text-slate-800'}>
                            {t.task_title}
                          </span>
                          {t.assigned_to && <span className="text-[11px] text-slate-500">({t.assigned_to})</span>}
                        </label>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => handleDeleteEventTask(t.id)}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : regModalTab === 'media' ? (
              <div className="space-y-4 text-xs">
                {canManage && (
                  <form onSubmit={handleAddEventMedia} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="url"
                        required
                        dir="ltr"
                        value={newMediaUrl}
                        onChange={(e) => setNewMediaUrl(e.target.value)}
                        placeholder="https://... رابط الصورة أو الفيديو"
                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-left"
                      />
                      <input
                        type="text"
                        value={newMediaCaption}
                        onChange={(e) => setNewMediaCaption(e.target.value)}
                        placeholder="وصف اللقطة (اختياري)"
                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-xl cursor-pointer font-bold text-slate-700 hover:bg-slate-100">
                        <Upload className="w-3.5 h-3.5" />
                        <span>رفع من الجهاز</span>
                        <input type="file" accept="image/*,video/*" onChange={handleUploadEventMediaFile} className="hidden" />
                      </label>
                      <button
                        type="submit"
                        className="px-4 py-1.5 font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl cursor-pointer"
                      >
                        إضافة للمعرض
                      </button>
                    </div>
                  </form>
                )}
                {eventMedia.length === 0 ? (
                  <p className="text-center text-slate-500 py-6">لا توجد وسائط مرفقة لهذه الفعالية بعد.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {eventMedia.map((m) => (
                      <div key={m.id} className="p-2.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <img src={m.media_url} alt={m.caption || ''} className="w-12 h-12 rounded-xl object-cover bg-slate-100 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 truncate">{m.caption || 'وسيط فعالية'}</p>
                            <p className="text-[10px] text-slate-400 font-mono truncate" dir="ltr">{m.media_url}</p>
                          </div>
                        </div>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => handleDeleteEventMedia(m.id)}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-3 text-center text-xs">
              <div className="p-3 rounded-2xl bg-blue-50 border border-blue-100">
                <span className="text-[11px] text-blue-700 block">مؤكدون</span>
                <strong className="text-lg font-black text-blue-900 font-mono">
                  {registrations.filter((r) => r.status === 'confirmed').length}
                </strong>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-100">
                <span className="text-[11px] text-emerald-700 block">حضروا فعلياً</span>
                <strong className="text-lg font-black text-emerald-900 font-mono">
                  {registrations.filter((r) => r.status === 'attended').length}
                </strong>
              </div>
              <div className="p-3 rounded-2xl bg-slate-100 border border-slate-200">
                <span className="text-[11px] text-slate-600 block">ملغون</span>
                <strong className="text-lg font-black text-slate-800 font-mono">
                  {registrations.filter((r) => r.status === 'cancelled').length}
                </strong>
              </div>
            </div>

            {regError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
                {regError}
              </div>
            )}
            {regSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                {regSuccess}
              </div>
            )}

            {/* Quick Register Form */}
            {canManage && (
              <form onSubmit={handleRegisterAttendee} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="text-xs font-bold text-slate-800">إضافة تسجيل مشارك جديد</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <input
                    type="text"
                    required
                    placeholder="اسم المشارك *"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                  />
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    placeholder="رقم الجوال *"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-left font-mono"
                  />
                  <input
                    type="email"
                    dir="ltr"
                    placeholder="البريد الإلكتروني (اختياري)"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-left font-mono"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={regSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-50"
                  >
                    {regSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{regSubmitting ? 'جاري التسجيل...' : 'تثبيت التسجيل'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Registrations list */}
            {registrations.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">لا توجد تسجيلات لهذه الفعالية حتى الآن.</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                    <tr>
                      <th className="py-2.5 px-3">المشارك</th>
                      <th className="py-2.5 px-3">الجوال</th>
                      <th className="py-2.5 px-3">الحالة</th>
                      <th className="py-2.5 px-3 text-center">إجراء الحضور</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {registrations.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          {r.attendee_name}
                          {r.email && <span className="block text-[10px] font-normal text-slate-400 font-mono">{r.email}</span>}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600" dir="ltr">
                          {r.phone}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              r.status === 'attended'
                                ? 'bg-emerald-50 text-emerald-700'
                                : r.status === 'cancelled'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {r.status === 'attended' ? 'حاضر' : r.status === 'cancelled' ? 'ملغي' : 'مؤكد'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap items-center justify-center gap-1">
                            <button
                              type="button"
                              disabled={updatingRegId === r.id || r.status === 'attended'}
                              onClick={() => handleUpdateRegStatus(r.id, 'attended')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer disabled:opacity-40"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>حضر</span>
                            </button>
                            <button
                              type="button"
                              disabled={updatingRegId === r.id || r.status === 'confirmed'}
                              onClick={() => handleUpdateRegStatus(r.id, 'confirmed')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer disabled:opacity-40"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>تأكيد</span>
                            </button>
                            <button
                              type="button"
                              disabled={updatingRegId === r.id || r.status === 'cancelled'}
                              onClick={() => handleUpdateRegStatus(r.id, 'cancelled')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg cursor-pointer disabled:opacity-40"
                            >
                              <UserX className="w-3 h-3" />
                              <span>إلغاء</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
