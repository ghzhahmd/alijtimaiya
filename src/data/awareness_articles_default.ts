/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * المواد الإعلامية وأنواع المحتوى - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 * 
 * سياسة البيانات الصارمة: صفر بيانات وهمية (Zero Mock Data)
 */

export interface AwarenessArticleData {
  id: string;
  title: string;
  slug: string;
  type: 'article' | 'video' | 'podcast' | 'infographic' | 'livestream' | string;
  category: string;
  excerpt: string;
  content: string;
  hashtags?: string[];
  source_name?: string;
  photo_credit?: string;
  media_url?: string;
  image_url?: string;
  thumbnail_url?: string;
  author?: string;
  author_name?: string;
  author_avatar?: string;
  author_role?: string;
  published_at: string;
  is_published: boolean;
  is_visible?: boolean;
  is_featured?: boolean;
  show_in_ticker?: boolean;
  show_in_featured?: boolean;
  views_count: number;
}

export interface ContentTypeItemData {
  id: string;
  key: string;
  name: string;
  icon: string;
  color?: string;
  badgeBg?: string;
  isVisible: boolean;
  orderIndex: number;
}

// أنواع المحتوى المعتمدة رسمياً (كتابات - فيديو - بودكاست - إنفوجرافيك)
export const DEFAULT_CONTENT_TYPES: ContentTypeItemData[] = [
  {
    id: 'ct-article',
    key: 'article',
    name: 'كتابات',
    icon: 'BookOpen',
    color: 'from-blue-600 to-indigo-700',
    badgeBg: 'bg-blue-500/15 text-blue-300 border-blue-500/40',
    isVisible: true,
    orderIndex: 1,
  },
  {
    id: 'ct-video',
    key: 'video',
    name: 'فيديو',
    icon: 'Video',
    color: 'from-emerald-600 to-teal-700',
    badgeBg: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    isVisible: true,
    orderIndex: 2,
  },
  {
    id: 'ct-podcast',
    key: 'podcast',
    name: 'بودكاست',
    icon: 'Mic',
    color: 'from-amber-500 to-amber-700',
    badgeBg: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    isVisible: true,
    orderIndex: 3,
  },
  {
    id: 'ct-infographic',
    key: 'infographic',
    name: 'إنفوجرافيك',
    icon: 'Image',
    color: 'from-purple-600 to-violet-700',
    badgeBg: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
    isVisible: true,
    orderIndex: 4,
  },
];

// مصفوفة المواد الإعلامية فارغة تماماً - استئصال كامل للبيانات الوهمية والاعتماد حصرياً على Supabase
export const DEFAULT_AWARENESS_ARTICLES: AwarenessArticleData[] = [];
