/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * نافذة البحث الموحد داخل المنصة - منصة الاجتماعية
 */

import React, { useState, useEffect } from 'react';
import { Search, X, FileText, Image, Folder, Settings, ArrowLeft, FolderKanban, Flame, Calendar, ShieldCheck, Newspaper, HeartHandshake } from 'lucide-react';
import { dbService } from '../services/db';
import { dbPhase2 } from '../services/db_phase2';

interface SearchResult {
  id: string;
  title: string;
  type: 'صفحة' | 'خبر / مقال' | 'وسائط' | 'تصنيف' | 'إعداد' | 'مشروع' | 'حملة' | 'فعالية' | 'بوابة' | 'فرصة تطوعية';
  url: string;
  description?: string;
}

interface UnifiedSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
  initialQuery?: string;
}

export const UnifiedSearchModal: React.FC<UnifiedSearchModalProps> = ({ isOpen, onClose, onNavigate, initialQuery }) => {
  const [query, setQuery] = useState(initialQuery || '');
  const [results, setResults] = useState<SearchResult[]>([]);

  useEffect(() => {
    if (isOpen && initialQuery !== undefined) {
      setQuery(initialQuery);
    }
  }, [isOpen, initialQuery]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }

    const rawQ = query.trim().toLowerCase();
    const isHashtagQuery = rawQ.startsWith('#');
    const q = isHashtagQuery ? rawQ.slice(1).trim() : rawQ;
    if (!q) {
      setResults([]);
      return;
    }
    const matches: SearchResult[] = [];

    // البحث في الأخبار والمقالات المنشورة والمرئية (تشمل البحث بالهاشتاق)
    const articles = dbPhase2.getPublicAwarenessArticles();
    articles.forEach((art) => {
      const tagsMatch = Array.isArray(art.hashtags) && art.hashtags.some((t) => t.toLowerCase().includes(q));
      const textMatch =
        art.title.toLowerCase().includes(q) ||
        (art.subtitle && art.subtitle.toLowerCase().includes(q)) ||
        (art.excerpt && art.excerpt.toLowerCase().includes(q)) ||
        (art.content && art.content.toLowerCase().includes(q)) ||
        (art.category && art.category.toLowerCase().includes(q)) ||
        (art.author && art.author.toLowerCase().includes(q)) ||
        (art.source_name && art.source_name.toLowerCase().includes(q));

      if (tagsMatch || (!isHashtagQuery && textMatch) || (isHashtagQuery && textMatch)) {
        matches.push({
          id: art.id,
          title: art.title,
          type: 'خبر / مقال',
          url: `/media/${art.share_id || art.id}`,
          description: art.subtitle || art.excerpt || art.category,
        });
      }
    });

    // البحث في بوابات المنصة الأساسية
    if (!isHashtagQuery) {
      const portals = [
        { id: 'p-volunteers', title: 'بوابة الفرص والتسجيل', type: 'بوابة' as const, url: '/volunteers', description: 'استعراض الفرص الميدانية والافتراضية والتسجيل التطوعي' },
        { id: 'p-transparency', title: 'بوابة الشفافية والتقارير المالية', type: 'بوابة' as const, url: '/transparency', description: 'لوحة الإفصاح المؤسسي والقوائم المالية' },
        { id: 'p-response', title: 'مركز الاستجابة', type: 'بوابة' as const, url: '/response', description: 'تقديم ومتابعة طلبات الدعم، البلاغات، والوساطة' },
        { id: 'p-impact', title: 'أثر تبرعك والمشاريع الميدانية', type: 'بوابة' as const, url: '/impact', description: 'توثيق العطاء والمشاريع المكتملة' },
        { id: 'p-impact-makers', title: 'صنّاع الأثر ووسام الاجتماعية', type: 'بوابة' as const, url: '/impact-makers', description: 'سجل المبادرات والشخصيات المكرّمة بوسام الاجتماعية' },
        { id: 'p-social-map', title: 'الخريطة الاجتماعية التفاعلية', type: 'بوابة' as const, url: '/map', description: 'استعراض التوزيع الجغرافي للمشاريع والمبادرات والشراكات' },
      ];
      portals.forEach((p) => {
        if (p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)) {
          matches.push(p);
        }
      });
    }

    // البحث في الفرص التطوعية المتاحة
    const vOpps = dbPhase2.getVolunteerOpportunities();
    vOpps.forEach((opp) => {
      if (opp.is_open === false) return;
      if (
        opp.title.toLowerCase().includes(q) ||
        (opp.description && opp.description.toLowerCase().includes(q)) ||
        (opp.location && opp.location.toLowerCase().includes(q))
      ) {
        matches.push({
          id: opp.id,
          title: opp.title,
          type: 'فرصة تطوعية',
          url: '/volunteers',
          description: `${opp.location} · ${opp.hours_allocated} ساعات معتمدة`,
        });
      }
    });

    // البحث في المشاريع (المرحلة 2)
    const projects = dbPhase2.getProjects();
    projects.forEach((proj) => {
      if (proj.title.toLowerCase().includes(q) || proj.description?.toLowerCase().includes(q)) {
        matches.push({
          id: proj.id,
          title: proj.title,
          type: 'مشروع',
          url: `/development/${proj.share_id || proj.id}`,
          description: `مشروع ${proj.category} - الموقع: ${proj.location}`,
        });
      }
    });

    // البحث في الحملات (المرحلة 2)
    const campaigns = dbPhase2.getCampaigns();
    campaigns.forEach((camp) => {
      if (camp.title.toLowerCase().includes(q) || camp.goal_statement?.toLowerCase().includes(q)) {
        matches.push({
          id: camp.id,
          title: camp.title,
          type: 'حملة',
          url: `/campaign/${camp.share_id || camp.id}`,
          description: camp.goal_statement,
        });
      }
    });

    // البحث في الفعاليات (المرحلة 2)
    const events = dbPhase2.getEvents();
    events.forEach((ev) => {
      if (ev.title.toLowerCase().includes(q) || (ev.objective && ev.objective.toLowerCase().includes(q)) || ev.location.toLowerCase().includes(q)) {
        matches.push({
          id: ev.id,
          title: ev.title,
          type: 'فعالية',
          url: '/#events-section',
          description: `${ev.date} - ${ev.location}`,
        });
      }
    });

    // البحث في الصفحات
    const pages = dbService.getPages();
    pages.forEach((page) => {
      if (page.title.toLowerCase().includes(q) || page.description?.toLowerCase().includes(q)) {
        matches.push({
          id: page.id,
          title: page.title,
          type: 'صفحة',
          url: page.slug === 'home' ? '/' : `/page/${page.slug}`,
          description: page.description,
        });
      }
    });

    // البحث في الوسائط
    const media = dbService.getMedia();
    media.forEach((item) => {
      if (item.title.toLowerCase().includes(q) || item.file_name.toLowerCase().includes(q)) {
        matches.push({
          id: item.id,
          title: item.title,
          type: 'وسائط',
          url: item.file_path,
          description: `${(item.file_size / 1024).toFixed(0)} كيلوبايت - ${item.mime_type}`,
        });
      }
    });

    // البحث في التصنيفات
    const categories = dbService.getCategories();
    categories.forEach((cat) => {
      if (cat.is_active !== false && cat.name.toLowerCase().includes(q)) {
        matches.push({
          id: cat.id,
          title: cat.name,
          type: 'تصنيف',
          url: `/#media-podcast-section`,
          description: `تصنيف ضمن وحدة ${cat.module}`,
        });
      }
    });

    // البحث في إعدادات المنصة
    if (!isHashtagQuery) {
      const settings = dbService.getSettings();
      if (settings.value.name?.toLowerCase().includes(q) || settings.value.motto?.toLowerCase().includes(q)) {
        matches.push({
          id: 'settings-id',
          title: 'إعدادات هوية المنصة',
          type: 'إعداد',
          url: '/admin/settings',
          description: settings.value.motto,
        });
      }
    }

    setResults(matches);
  }, [query]);

  // إغلاق بمفتاح Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 p-4 bg-[#05276b]/60 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
        <div className="p-4 border-b border-slate-100 flex items-center gap-3 bg-slate-50/50">
          <Search className="w-5 h-5 text-blue-600 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث في الأخبار، المقالات، #الوسوم، المشاريع، والصفحات..."
            className="w-full text-sm bg-transparent outline-none text-slate-800 placeholder-slate-400 font-medium"
            autoFocus
          />
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-3">
          {query.trim() === '' ? (
            <div className="py-12 text-center text-slate-400 text-xs">
              ابدأ بكتابة كلمة أو #وسم للبحث داخل محتويات المنصة الموحدة
            </div>
          ) : results.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-xs">
              لا توجد نتائج مطابقة لـ "{query}"
            </div>
          ) : (
            <div className="space-y-1.5">
              {results.map((res) => (
                <div
                  key={`${res.type}-${res.id}`}
                  onClick={() => {
                    onClose();
                    onNavigate(res.url);
                  }}
                  className="p-3 rounded-xl hover:bg-blue-50/60 flex items-center justify-between cursor-pointer border border-transparent hover:border-blue-100 transition-colors group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-100/70 text-blue-700 flex items-center justify-center shrink-0">
                      {res.type === 'خبر / مقال' && <Newspaper className="w-4 h-4 text-[#0956e8]" />}
                      {res.type === 'صفحة' && <FileText className="w-4 h-4" />}
                      {res.type === 'وسائط' && <Image className="w-4 h-4" />}
                      {res.type === 'تصنيف' && <Folder className="w-4 h-4" />}
                      {res.type === 'إعداد' && <Settings className="w-4 h-4" />}
                      {res.type === 'مشروع' && <FolderKanban className="w-4 h-4 text-emerald-700" />}
                      {res.type === 'حملة' && <Flame className="w-4 h-4 text-amber-700" />}
                      {res.type === 'فعالية' && <Calendar className="w-4 h-4 text-blue-700" />}
                      {res.type === 'فرصة تطوعية' && <HeartHandshake className="w-4 h-4 text-emerald-700" />}
                      {res.type === 'بوابة' && <ShieldCheck className="w-4 h-4 text-purple-700" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 group-hover:text-blue-700">{res.title}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-slate-100 text-slate-600 font-medium">
                          {res.type}
                        </span>
                      </div>
                      {res.description && (
                        <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{res.description}</p>
                      )}
                    </div>
                  </div>
                  <ArrowLeft className="w-4 h-4 text-slate-300 group-hover:text-blue-600 transition-transform -translate-x-1" />
                </div>
              ))}
            </div>
          )}
        </div>
        
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
          <span>اضغط ESC للإغلاق</span>
          <span>منصة الاجتماعية</span>
        </div>
      </div>
    </div>
  );
};
