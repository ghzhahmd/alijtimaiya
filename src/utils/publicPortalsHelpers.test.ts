import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNewsEventsFeed,
  buildUnifiedProjectsFeed,
  collectSocialPhotosGallery,
  filterMarketCatalog,
} from './publicPortalsHelpers';

describe('publicPortalsHelpers', () => {
  it('collects unique published photos prioritizing photo articles and preserving photo_credit', () => {
    const gallery = collectSocialPhotosGallery({
      articles: [
        {
          id: '1',
          share_id: 1,
          title: 'تغطية مصورة لحفل التكريم',
          slug: 'photo-report-1',
          type: 'photo',
          category: 'صور الاجتماعية',
          excerpt: 'مشاهد من الفعالية',
          content: '',
          image_url: 'https://cdn.example.com/p1.jpg',
          photo_credit: 'عدسة الفريق الإعلامي',
          published_at: '2026-12-01T10:00:00Z',
          is_published: true,
          views_count: 10,
        },
        {
          id: '2',
          share_id: 2,
          title: 'مسودة غير منشورة',
          slug: 'draft-photo',
          type: 'photo',
          category: 'صور الاجتماعية',
          excerpt: '',
          content: '',
          image_url: 'https://cdn.example.com/draft.jpg',
          published_at: '2026-12-01T10:00:00Z',
          is_published: false,
          views_count: 0,
        },
        {
          id: '3',
          share_id: 3,
          title: 'إنفوجرافيك توعوي',
          slug: 'info-1',
          type: 'infographic',
          category: 'إنفوجرافيك',
          excerpt: '',
          content: '',
          image_url: 'https://cdn.example.com/infographic.jpg',
          published_at: '2026-12-01T10:00:00Z',
          is_published: true,
          views_count: 20,
        },
      ] as any,
      events: [
        {
          id: 'ev-1',
          title: 'ملتقى الأسر',
          objective: 'دعم الأسر',
          date: '2026-12-05',
          time: '17:00',
          location: 'صنعاء',
          status: 'upcoming',
          is_published: true,
          image_url: 'https://cdn.example.com/p1.jpg',
        } as any,
      ],
    });

    assert.equal(gallery.length, 1);
    assert.equal(gallery[0].photoCredit, 'عدسة الفريق الإعلامي');
    assert.equal(gallery[0].sourceType, 'photo_article');
  });

  it('merges news ticker items and events with search and urgent prioritization', () => {
    const now = Date.parse('2026-12-06T12:00:00Z');
    const feed = buildNewsEventsFeed({
      newsItems: [
        {
          id: 'n1',
          title: 'بيان إغاثي عاجل',
          category: 'urgent',
          summary: 'إطلاق القافلة الطبية',
          is_active: true,
          is_visible: true,
          created_at: '2026-12-05T10:00:00Z',
        } as any,
        {
          id: 'n2',
          title: 'خبر منتهي',
          category: 'news',
          is_active: true,
          is_visible: false,
          created_at: '2026-12-06T10:00:00Z',
        } as any,
      ],
      events: [
        {
          id: 'e1',
          title: 'ندوة التنمية الرقمية',
          objective: 'حوار مفتوح',
          date: '2026-12-10',
          time: '16:00',
          location: 'تعز',
          status: 'upcoming',
          is_published: true,
        } as any,
      ],
      nowMs: now,
      tab: 'all',
    });

    assert.equal(feed.length, 2);
    assert.equal(feed[0].id, 'news-n1');
    assert.equal(feed[0].isUrgent, true);
    assert.equal(feed[1].kind, 'event');
  });

  it('builds unified projects/initiatives/campaigns feed filtered by tab and query', () => {
    const items = buildUnifiedProjectsFeed({
      projects: [
        {
          id: 'p1',
          title: 'سقيا الريف',
          description: 'توفير مياه نقية',
          goal: 'مياه',
          beneficiary_group: 'الأسر',
          category: 'relief',
          status: 'ongoing',
          location: 'الريف',
          budget: 1000,
          completion_rate: 60,
          created_at: '2026-12-01',
        } as any,
      ],
      initiatives: [
        {
          id: 'i1',
          name: 'مبادرة كسوة الشتاء',
          problem: 'البرد',
          goal: 'تدفئة',
          solutions: 'ملابس',
          beneficiary_group: 'الأطفال',
          location: 'المدينة',
          period: '30 يوماً',
          team: [],
          budget: 500,
          partners: [],
          success_indicators: [],
          stage: 'execution',
        } as any,
      ],
      campaigns: [
        {
          id: 'c1',
          title: 'حملة الرعاية الصحية',
          type: 'urgent',
          status: 'active',
          goal_statement: 'علاج المرضى',
          duration: '15 يوماً',
          target_amount: 10000,
          achieved_amount: 5000,
          donor_count: 10,
          created_at: '2026-12-02',
        } as any,
      ],
      tab: 'all',
      query: 'الشتاء',
    });

    assert.equal(items.length, 1);
    assert.equal(items[0].kind, 'initiative');
  });

  it('filters and sorts marketplace catalog cleanly', () => {
    const result = filterMarketCatalog({
      families: [
        {
          id: 'f1',
          representative_name: 'أسرة الخير',
          specialty: 'حرف يدوية',
          location: 'صنعاء',
          phone: '777',
          products_count: 2,
          training_status: 'graduated',
          is_active: true,
        } as any,
      ],
      products: [
        {
          id: 'pr1',
          family_id: 'f1',
          family_name: 'أسرة الخير',
          name: 'عسل سدر',
          description: 'أصلي',
          price: 200,
          stock: 5,
          category: 'أغذية وحلويات',
          is_available: true,
        } as any,
        {
          id: 'pr2',
          family_id: 'f1',
          family_name: 'أسرة الخير',
          name: 'مبخرة خشبية',
          description: 'يدوية',
          price: 80,
          stock: 3,
          category: 'حرف يدوية',
          is_available: true,
        } as any,
      ],
      sortBy: 'price_asc',
    });

    assert.equal(result.length, 2);
    assert.equal(result[0].id, 'pr2');
  });
});
