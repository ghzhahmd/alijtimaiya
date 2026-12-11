/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * إدارة القوائم والروابط (Menu Manager) - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Eye, EyeOff, ChevronUp, ChevronDown, Check, FolderTree } from 'lucide-react';
import { dbService } from '../../services/db';
import { Menu, MenuItem } from '../../types/database';
import { authService } from '../../services/auth';
import { ConfirmationModal } from '../../components/ConfirmationModal';

function makeMenuItemUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const MenuManager: React.FC = () => {
  const [menus, setMenus] = useState<Menu[]>(dbService.getMenus());
  const [activeMenuId, setActiveMenuId] = useState<string>(menus[0]?.id || 'menu-header');

  // نافذة إضافة / تعديل رابط
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemTitle, setItemTitle] = useState('');
  const [itemUrl, setItemUrl] = useState('');
  const [itemTarget, setItemTarget] = useState<'_self' | '_blank'>('_self');
  const [itemToDelete, setItemToDelete] = useState<MenuItem | null>(null);

  useEffect(() => {
    dbService.syncAllFromSupabase?.().catch(() => {});
    const onUpdate = () => setMenus(dbService.getMenus());
    if (typeof window !== 'undefined') {
      window.addEventListener('al_ijtimaiah_db_updated', onUpdate);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('al_ijtimaiah_db_updated', onUpdate);
      }
    };
  }, []);

  const canManage = authService.hasPermission('menus:manage');
  const currentMenu = menus.find((m) => m.id === activeMenuId) || menus[0];

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMenu) return;

    const currentItems = currentMenu.items || [];
    let updatedItems: MenuItem[];

    if (editingItem) {
      updatedItems = currentItems.map((item) =>
        item.id === editingItem.id
          ? {
              ...item,
              title: itemTitle,
              url: itemUrl,
              target: itemTarget,
              updated_at: new Date().toISOString(),
            }
          : item
      );
    } else {
      const newItem: MenuItem = {
        id: makeMenuItemUuid(),
        menu_id: currentMenu.id,
        title: itemTitle,
        url: itemUrl,
        target: itemTarget,
        sort_order: currentItems.length + 1,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      updatedItems = [...currentItems, newItem];
    }

    dbService.saveMenu({
      ...currentMenu,
      items: updatedItems,
    });

    setMenus(dbService.getMenus());
    setShowItemModal(false);
    setEditingItem(null);
    setItemTitle('');
    setItemUrl('');
  };

  const handleConfirmDeleteItem = () => {
    if (!currentMenu || !itemToDelete) return;
    const updatedItems = (currentMenu.items || []).filter((i) => i.id !== itemToDelete.id);
    dbService.saveMenu({
      ...currentMenu,
      items: updatedItems,
    });
    setMenus(dbService.getMenus());
    setItemToDelete(null);
  };

  const handleToggleActive = (itemId: string) => {
    if (!currentMenu) return;
    const updatedItems = (currentMenu.items || []).map((i) =>
      i.id === itemId ? { ...i, is_active: !i.is_active } : i
    );
    dbService.saveMenu({
      ...currentMenu,
      items: updatedItems,
    });
    setMenus(dbService.getMenus());
  };

  const handleMoveItem = (index: number, direction: 'up' | 'down') => {
    if (!currentMenu) return;
    const items = [...(currentMenu.items || [])];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= items.length) return;

    const temp = items[index];
    items[index] = items[targetIdx];
    items[targetIdx] = temp;

    dbService.saveMenu({
      ...currentMenu,
      items,
    });
    setMenus(dbService.getMenus());
  };

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setItemTitle(item.title);
    setItemUrl(item.url);
    setItemTarget(item.target);
    setShowItemModal(true);
  };

  const openAddModal = () => {
    setEditingItem(null);
    setItemTitle('');
    setItemUrl('/');
    setItemTarget('_self');
    setShowItemModal(true);
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900">إدارة القوائم والروابط</h2>
          <p className="text-xs text-slate-500 mt-1">
            التحكم في هيكل الروابط بالقائمة العلوية والتذييل وإعادة ترتيبها بحرية كاملة دون تعديل الكود.
          </p>
        </div>

        {canManage && (
          <button
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة رابط جديد</span>
          </button>
        )}
      </div>

      {/* Menu Switcher Tabs */}
      <div className="flex gap-2 p-1 bg-slate-200/70 rounded-xl w-fit">
        {menus.map((m) => (
          <button
            key={m.id}
            onClick={() => setActiveMenuId(m.id)}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition ${
              activeMenuId === m.id ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {m.name}
          </button>
        ))}
      </div>

      {/* Menu Items Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-bold text-slate-800">{currentMenu?.name}</h3>
          </div>
          <span className="text-[11px] text-slate-400 font-mono">
            موضع الظهور: {currentMenu?.location}
          </span>
        </div>

        {(!currentMenu?.items || currentMenu.items.length === 0) ? (
          <div className="py-12 text-center text-xs text-slate-400">
            لا توجد روابط مضافة في هذه القائمة حالياً.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {currentMenu.items.map((item, idx) => (
              <div
                key={item.id}
                className={`p-4 flex items-center justify-between text-xs transition-colors ${
                  item.is_active ? 'bg-white hover:bg-slate-50/60' : 'bg-slate-50/70 opacity-60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 text-center font-mono text-[11px] text-slate-400">{idx + 1}</span>
                  <div>
                    <span className="font-bold text-slate-900 block">{item.title}</span>
                    <span className="text-[11px] text-slate-500 font-mono" dir="ltr">
                      {item.url}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleToggleActive(item.id)}
                    title={item.is_active ? 'إخفاء الرابط' : 'إظهار الرابط'}
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
                  >
                    {item.is_active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>

                  <button
                    disabled={idx === 0}
                    onClick={() => handleMoveItem(idx, 'up')}
                    className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>

                  <button
                    disabled={idx === (currentMenu.items?.length || 0) - 1}
                    onClick={() => handleMoveItem(idx, 'down')}
                    className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>

                  {canManage && (
                    <button
                      onClick={() => openEditModal(item)}
                      className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-md"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  )}

                  {canManage && (
                    <button
                      onClick={() => setItemToDelete(item)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Add / Edit Link */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl text-right">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              {editingItem ? 'تعديل رابط القائمة' : 'إضافة رابط جديد'}
            </h3>

            <form onSubmit={handleSaveItem} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">نص الرابط *</label>
                <input
                  type="text"
                  required
                  value={itemTitle}
                  onChange={(e) => setItemTitle(e.target.value)}
                  placeholder="مثال: عن المنصة"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الرابط الموجه (URL) *</label>
                <input
                  type="text"
                  required
                  value={itemUrl}
                  onChange={(e) => setItemUrl(e.target.value)}
                  placeholder="/page/about أو https://..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600 font-mono"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">طريقة الفتح</label>
                <select
                  value={itemTarget}
                  onChange={(e) => setItemTarget(e.target.value as '_self' | '_blank')}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600"
                >
                  <option value="_self">في نفس الصفحة (_self)</option>
                  <option value="_blank">في نافذة جديدة (_blank)</option>
                </select>
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t pt-4">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition"
                >
                  حفظ الرابط
                </button>
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={Boolean(itemToDelete)}
        title="تأكيد حذف رابط القائمة"
        message={
          itemToDelete
            ? `هل أنت متأكد من حذف الرابط "${itemToDelete.title}" من ${currentMenu?.name || 'القائمة'}؟`
            : ''
        }
        confirmLabel="تأكيد الحذف"
        variant="danger"
        onConfirm={handleConfirmDeleteItem}
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
};
