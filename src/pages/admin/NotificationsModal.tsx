/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * مركز الإشعارات الفوري - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React from 'react';
import { Bell, Check, CheckCheck, X, Clock } from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { SystemNotification } from '../../types/phase2';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (url: string) => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({ isOpen, onClose, onNavigate }) => {
  const notifications = dbPhase2.getNotifications();

  if (!isOpen) return null;

  const handleMarkAllRead = () => {
    dbPhase2.markAllNotificationsRead();
  };

  const handleNotificationClick = (item: SystemNotification) => {
    dbPhase2.markNotificationRead(item.id);
    if (item.target_url) {
      onClose();
      onNavigate(item.target_url);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-[#05276b]/50 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 text-right">
        {/* Header */}
        <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-bold text-slate-900">مركز الإشعارات والتنبيهات</h3>
          </div>
          <div className="flex items-center gap-2">
            {notifications.some((n) => !n.is_read) && (
              <button
                onClick={handleMarkAllRead}
                className="text-[11px] font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>تحديد الكل كمقروء</span>
              </button>
            )}
            <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="max-h-96 overflow-y-auto p-3 divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              لا توجد إشعارات جديدة حاليًا.
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                onClick={() => handleNotificationClick(item)}
                className={`p-3 rounded-2xl cursor-pointer transition ${
                  item.is_read ? 'bg-white hover:bg-slate-50 opacity-70' : 'bg-blue-50/50 hover:bg-blue-50 font-medium'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-slate-900">{item.title}</span>
                  <span className="text-[10px] text-slate-400 font-mono" dir="ltr">
                    {new Date(item.created_at).toLocaleTimeString('ar-SA')}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{item.message}</p>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-100 text-center text-[11px] text-slate-400">
          نظام تنبيهات منصة الاجتماعية
        </div>
      </div>
    </div>
  );
};
