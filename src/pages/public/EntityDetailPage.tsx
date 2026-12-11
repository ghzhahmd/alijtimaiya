/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * صفحة عرض التفاصيل الموحدة للروابط العامة والمشاركة المباشرة (Entity Detail Page)
 * تطابق مسارات vercel.json:
 * /initiative/:id, /i/:id
 * /campaign/:id, /c/:id
 * /development/:id, /p/:id
 * /media/:id, /m/:id, /article/:id
 * /product/:id, /pr/:id
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Eye,
  HeartHandshake,
  Lightbulb,
  MapPin,
  Newspaper,
  Package,
  ShoppingBag,
  Sparkles,
  Target,
  User,
  Users,
  Video,
  Mic,
  Image as ImageIcon,
  BookOpenText,
  Clock,
  Quote,
  Play,
  Smartphone,
} from 'lucide-react';
import {
  AwarenessArticle,
  Campaign,
  Initiative,
  Product,
  Project,
} from '../../types/phase2';
import {
  dbPhase2,
  extractYouTubeId,
  getCurrencyShortLabel,
  getVideoThumbnail,
} from '../../services/db_phase2';
import { dbService } from '../../services/db';
import { getSupabaseClient } from '../../services/supabase';
import { InteractiveVideoPlayer } from '../../components/InteractiveVideoPlayer';
import {
  ShareEntityType,
  assignSequentialShareIds,
  buildShortSharePath,
  buildShortShareUrl,
  matchesShareIdentifier,
} from '../../utils/shareLinks';
import {
  estimateEditorialReadingMinutes,
  normalizeEditorialHashtags,
  normalizePlainExcerpt,
  parseEditorialContent,
} from '../../utils/editorialContent';
import { isExplicitReelArticle, resolveReelVideos } from '../../utils/reelsHelpers';
import { ReelsPlayerModal } from '../../components/ReelsPlayerModal';
import { SocialShareButtons } from '../../components/SocialShareButtons';
import { RichTextTokens } from '../../components/RichTextTokens';
import { EmptyState } from '../../components/EmptyState';

interface EntityDetailPageProps {
  entityType: ShareEntityType;
  identifier: string;
  onNavigate: (path: string) => void;
}

type ResolvedEntity =
  | { type: 'campaign'; item: Campaign }
  | { type: 'initiative'; item: Initiative }
  | { type: 'development'; item: Project }
  | { type: 'media'; item: AwarenessArticle }
  | { type: 'product'; item: Product };

const TABLE_BY_ENTITY: Record<ShareEntityType, string> = {
  campaign: 'campaigns',
  initiative: 'initiatives',
  development: 'projects',
  media: 'awareness_articles',
  product: 'products',
};

const ENTITY_TYPE_LABEL: Record<ShareEntityType, string> = {
  campaign: 'حملة مجتمعية',
  initiative: 'مبادرة نوعية',
  development: 'مشروع تنموي',
  media: 'مادة إعلامية وتوعوية',
  product: 'منتج الأسر المنتجة',
};

const INITIATIVE_STAGE_LABELS: Record<string, string> = {
  idea: 'فكرة قيد التطوير',
  study: 'قيد الدراسة والتصميم',
  approved: 'معتمدة للتنفيذ',
  execution: 'قيد التنفيذ الميداني',
  followup: 'المتابعة والتشغيل',
  evaluation: 'قيد التقييم',
  closed: 'مكتملة',
  impact_measured: 'تم قياس الأثر',
};

function sanitizeVisualUrl(url?: string | null): string {
  const clean = String(url || '').trim();
  if (!clean || clean === '/logo-reform.svg') return '';
  return clean;
}

function formatArabicDate(iso?: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleDateString('ar-SA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function lookupLocalEntity(
  entityType: ShareEntityType,
  identifier: string
): ResolvedEntity | null {
  const cleanTarget = decodeURIComponent(identifier || '').trim();
  if (!cleanTarget) return null;

  if (entityType === 'campaign') {
    const cleanCode = cleanTarget.replace(/^camp-/, '');
    const list = dbPhase2.getCampaigns();
    const match =
      list.find((c) => matchesShareIdentifier(c, cleanTarget)) ||
      list.find((c) => matchesShareIdentifier(c, cleanCode));
    return match ? { type: 'campaign', item: match } : null;
  }

  if (entityType === 'initiative') {
    const cleanCode = cleanTarget.replace(/^init-/, '');
    const list = dbPhase2.getInitiatives();
    const match =
      list.find((i) => matchesShareIdentifier(i, cleanTarget)) ||
      list.find((i) => matchesShareIdentifier(i, cleanCode));
    return match ? { type: 'initiative', item: match } : null;
  }

  if (entityType === 'development') {
    const cleanCode = cleanTarget.replace(/^proj-/, '');
    const list = dbPhase2.getProjects();
    const match =
      list.find((p) => matchesShareIdentifier(p, cleanTarget)) ||
      list.find((p) => matchesShareIdentifier(p, cleanCode));
    return match ? { type: 'development', item: match } : null;
  }

  if (entityType === 'media') {
    const cleanCode = cleanTarget.replace(/^media-/, '');
    const list = dbPhase2.getAwarenessArticles();
    const match =
      list.find((a) => matchesShareIdentifier(a, cleanCode)) ||
      list.find((a) => matchesShareIdentifier(a, `art-${cleanCode}`));
    return match ? { type: 'media', item: match } : null;
  }

  if (entityType === 'product') {
    const cleanCode = cleanTarget.replace(/^prod-/, '');
    const list = dbPhase2.getProducts();
    const match =
      list.find((pr) => matchesShareIdentifier(pr, cleanTarget)) ||
      list.find((pr) => matchesShareIdentifier(pr, cleanCode));
    return match ? { type: 'product', item: match } : null;
  }

  return null;
}

export const EntityDetailPage: React.FC<EntityDetailPageProps> = ({
  entityType,
  identifier,
  onNavigate,
}) => {
  const [resolved, setResolved] = useState<ResolvedEntity | null>(() =>
    lookupLocalEntity(entityType, identifier)
  );
  const [loading, setLoading] = useState<boolean>(() =>
    lookupLocalEntity(entityType, identifier) === null
  );
  const [imgFailed, setImgFailed] = useState(false);
  const [reelsModalIndex, setReelsModalIndex] = useState<number | null>(null);
  const incrementedViewIdRef = useRef<string | null>(null);

  const allPublishedReels = useMemo(
    () => resolveReelVideos(dbPhase2.getAwarenessArticles()),
    [resolved]
  );

  const platformName = dbService.getSettings()?.value?.name || 'الاجتماعية';

  useEffect(() => {
    let active = true;
    setImgFailed(false);

    const localMatch = lookupLocalEntity(entityType, identifier);
    if (localMatch) {
      setResolved(localMatch);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setResolved(null);
    setLoading(true);

    const fetchRemote = async () => {
      const table = TABLE_BY_ENTITY[entityType];
      const cleanTarget = decodeURIComponent(identifier || '').trim();
      let rows: any[] = [];

      const client = getSupabaseClient();
      if (client) {
        try {
          const { data, error } = await client.from(table).select('*').limit(500);
          if (!error && Array.isArray(data)) {
            rows = data;
          }
        } catch {}
      }

      if (rows.length === 0) {
        try {
          const res = await fetch(`/api/content/${encodeURIComponent(table)}`);
          if (res.ok) {
            const json = await res.json().catch(() => null);
            if (Array.isArray(json?.data)) rows = json.data;
          }
        } catch {}
      }

      if (!active) return;

      if (rows.length > 0) {
        const indexed = assignSequentialShareIds(rows as any[]);
        const stripped = cleanTarget.replace(/^(camp-|init-|proj-|media-|prod-)/, '');
        const found =
          indexed.find((r) => matchesShareIdentifier(r, cleanTarget)) ||
          indexed.find((r) => matchesShareIdentifier(r, stripped)) ||
          (entityType === 'media'
            ? indexed.find((r) => matchesShareIdentifier(r, `art-${stripped}`))
            : undefined);

        if (found) {
          if (entityType === 'product') {
            const mappedProd: Product = {
              id: found.id,
              share_id: found.share_id,
              family_id: found.family_id || '',
              family_name: found.family_name || 'أسرة منتجة معتمدة',
              name: found.name || 'منتج مجتمعي',
              description: found.description || '',
              category: found.category || 'منتجات الأسر المنتجة',
              price: Number(found.price ?? 0),
              currency: found.currency || 'SAR',
              show_price: found.show_price !== false,
              show_stock: found.show_stock !== false,
              show_social_share: found.show_social_share !== false,
              likes_count: Number(found.likes_count ?? 0),
              rating_average: Number(found.rating_average ?? 0),
              rating_count: Number(found.rating_count ?? 0),
              image_url: sanitizeVisualUrl(
                Array.isArray(found.images) && found.images.length > 0 ? found.images[0] : found.image_url
              ),
              stock: Number(found.stock_quantity ?? found.stock ?? 0),
              is_available: found.is_available !== false,
              created_at: found.created_at || new Date().toISOString(),
            };
            setResolved({ type: 'product', item: mappedProd });
          } else {
            setResolved({ type: entityType, item: found } as ResolvedEntity);
          }
        }
      }

      setLoading(false);
    };

    void fetchRemote();

    return () => {
      active = false;
    };
  }, [entityType, identifier]);

  // زيادة عدد المشاهدات مرة واحدة للمادة الإعلامية
  useEffect(() => {
    if (resolved?.type === 'media' && resolved.item.id !== incrementedViewIdRef.current) {
      incrementedViewIdRef.current = resolved.item.id;
      dbPhase2.incrementArticleViews(resolved.item.id);
    }
  }, [resolved]);

  // تحديث عنوان الصفحة عند تحميل العنصر
  useEffect(() => {
    if (!resolved || typeof document === 'undefined') return;
    const title =
      resolved.type === 'initiative' || resolved.type === 'product'
        ? resolved.item.name
        : resolved.item.title;
    if (title) {
      document.title = `${title} | ${platformName}`;
    }
  }, [resolved, platformName]);

  const parsedMediaBlocks = useMemo(() => {
    if (resolved?.type !== 'media') return [];
    return parseEditorialContent(resolved.item.content);
  }, [resolved]);

  const cleanMediaExcerpt = useMemo(() => {
    if (resolved?.type !== 'media') return '';
    return normalizePlainExcerpt(resolved.item.excerpt);
  }, [resolved]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-pulse" dir="rtl">
        <div className="h-8 w-36 bg-slate-200 rounded-xl" />
        <div className="h-64 sm:h-80 w-full bg-slate-200 rounded-3xl" />
        <div className="space-y-3 bg-white p-6 rounded-3xl border border-slate-200">
          <div className="h-6 w-2/3 bg-slate-200 rounded-lg" />
          <div className="h-4 w-full bg-slate-100 rounded" />
          <div className="h-4 w-5/6 bg-slate-100 rounded" />
        </div>
      </div>
    );
  }

  if (!resolved) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16" dir="rtl">
        <EmptyState
          title="المحتوى غير متاح حالياً"
          description={`لم نتمكن من العثور على سجل ${ENTITY_TYPE_LABEL[entityType]} المطلوب، قد يكون تم حذفه أو أن الرابط غير صحيح.`}
          actionText="العودة إلى الرئيسية"
          onAction={() => onNavigate('/')}
          className="bg-white py-14"
        />
      </div>
    );
  }

  const shareTargetUrl = buildShortShareUrl(entityType, resolved.item);

  // استخراج الصورة الأساسية لكل نوع
  const primaryImage = (() => {
    if (resolved.type === 'campaign') {
      return sanitizeVisualUrl(resolved.item.cover_image || resolved.item.image_url);
    }
    if (resolved.type === 'initiative') {
      return sanitizeVisualUrl(resolved.item.cover_image || resolved.item.image_url);
    }
    if (resolved.type === 'development') {
      return sanitizeVisualUrl(
        resolved.item.image_url || (Array.isArray(resolved.item.images) ? resolved.item.images[0] : '')
      );
    }
    if (resolved.type === 'media') {
      return sanitizeVisualUrl(
        getVideoThumbnail(resolved.item.media_url, resolved.item.image_url) ||
          resolved.item.image_url ||
          resolved.item.thumbnail_url
      );
    }
    return sanitizeVisualUrl(
      resolved.item.image_url || (Array.isArray(resolved.item.images) ? resolved.item.images[0] : '')
    );
  })();

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6" dir="rtl">
      {/* شريط التنقل والعودة */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-extrabold text-[#06328a] shadow-2xs transition cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة للرئيسية</span>
        </button>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-[#0956e8] text-xs font-extrabold">
          <Sparkles className="w-3.5 h-3.5 text-[#c59b27]" />
          <span>{ENTITY_TYPE_LABEL[entityType]}</span>
        </span>
      </div>

      {/* بطاقة العرض الرئيسية */}
      <article className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
        {/* الغلاف البصري أو الفيديو / الريلز الجاهز للتشغيل */}
        {resolved.type === 'media' &&
        (resolved.item.type === 'video' || resolved.item.type === 'livestream') &&
        resolved.item.media_url ? (
          (() => {
            const ytId = extractYouTubeId(resolved.item.media_url);
            const isReelVideo = isExplicitReelArticle(resolved.item);
            const reelsListForModal =
              allPublishedReels.some((r) => r.id === resolved.item.id)
                ? allPublishedReels
                : [resolved.item as AwarenessArticle];
            const reelIdxInList = Math.max(
              0,
              reelsListForModal.findIndex((r) => r.id === resolved.item.id)
            );

            return (
              <div className="bg-slate-950 w-full">
                {ytId ? (
                  <div
                    className={
                      isReelVideo
                        ? 'relative max-w-sm aspect-[9/16] mx-auto bg-black overflow-hidden'
                        : 'relative aspect-video w-full bg-slate-950'
                    }
                  >
                    <iframe
                      src={`https://www.youtube.com/embed/${ytId}?autoplay=1&playsinline=1&rel=0`}
                      title={resolved.item.title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <div
                    className={
                      isReelVideo
                        ? 'relative max-w-sm aspect-[9/16] mx-auto bg-[#041438] overflow-hidden'
                        : 'relative aspect-video w-full max-h-[520px] mx-auto bg-[#041438] overflow-hidden'
                    }
                  >
                    <InteractiveVideoPlayer
                      src={resolved.item.media_url || ''}
                      poster={primaryImage || undefined}
                      title={resolved.item.title}
                      mediaUrlForFallback={resolved.item.media_url}
                      autoPlay
                      objectFit={isReelVideo ? 'cover' : 'contain'}
                      className="w-full h-full"
                    />
                  </div>
                )}

                {isReelVideo && (
                  <div className="bg-[#04194a] border-t border-white/10 px-4 py-3 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => setReelsModalIndex(reelIdxInList)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#0956e8] to-sky-500 hover:opacity-95 text-white text-xs font-black shadow-lg cursor-pointer transition"
                    >
                      <Smartphone className="w-4 h-4 text-[#e5b842]" />
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>تشغيل بوضع الريلز التفاعلي (9:16)</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })()
        ) : primaryImage && !imgFailed ? (
          <div className="relative w-full bg-slate-100 overflow-hidden max-h-[420px] flex items-center justify-center">
            <img
              src={primaryImage}
              alt={
                resolved.type === 'initiative' || resolved.type === 'product'
                  ? resolved.item.name
                  : resolved.item.title
              }
              onError={() => setImgFailed(true)}
              className="w-full h-full max-h-[420px] object-cover"
            />
          </div>
        ) : null}

        <div className="p-5 sm:p-8 space-y-6">
          {/* العنوان والتفاصيل الوصفية */}
          <div className="space-y-3 border-b border-slate-100 pb-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-semibold">
                {resolved.type === 'media' ? (
                  <>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold">
                      {resolved.item.type === 'video' ? (
                        <Video className="w-3.5 h-3.5 text-emerald-600" />
                      ) : resolved.item.type === 'podcast' ? (
                        <Mic className="w-3.5 h-3.5 text-amber-600" />
                      ) : resolved.item.type === 'infographic' ? (
                        <ImageIcon className="w-3.5 h-3.5 text-purple-600" />
                      ) : (
                        <Newspaper className="w-3.5 h-3.5 text-blue-600" />
                      )}
                      <span>{resolved.item.category || 'توعية مجتمعية'}</span>
                    </span>
                    {resolved.item.published_at && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-[#c59b27]" />
                        <span>{formatArabicDate(resolved.item.published_at)}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Eye className="w-3.5 h-3.5 text-blue-600" />
                      <span>{Number(resolved.item.views_count || 0)} مشاهدة</span>
                    </span>
                  </>
                ) : (
                  resolved.item.created_at && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-[#c59b27]" />
                      <span>{formatArabicDate(resolved.item.created_at)}</span>
                    </span>
                  )
                )}
              </div>

              {(resolved.item as any).show_social_share !== false && (
                <SocialShareButtons
                  title={
                    resolved.type === 'initiative' || resolved.type === 'product'
                      ? resolved.item.name
                      : resolved.item.title
                  }
                  url={shareTargetUrl}
                  categoryLabel={ENTITY_TYPE_LABEL[entityType]}
                  size="sm"
                  showShareLabel
                />
              )}
            </div>

            <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 leading-snug">
              {resolved.type === 'initiative' || resolved.type === 'product'
                ? resolved.item.name
                : resolved.item.title}
            </h1>
          </div>

          {/* محتوى الحملة */}
          {resolved.type === 'campaign' && (() => {
            const camp = resolved.item;
            const progress = dbPhase2.getCampaignProgress(camp);
            return (
              <div className="space-y-6">
                {camp.goal_statement && (
                  <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
                    {camp.goal_statement}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200">
                  <div>
                    <div className="text-xs font-bold text-slate-500">المستهدف</div>
                    <div className="text-lg font-black text-slate-900 tabular-nums mt-1">
                      {Number(progress.target || 0).toLocaleString('ar-SA')} ر.س
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-500">المتحقق الفعلي</div>
                    <div className="text-lg font-black text-emerald-700 tabular-nums mt-1">
                      {Number(progress.totalContributions || 0).toLocaleString('ar-SA')} ر.س
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-500">المساهمون</div>
                    <div className="text-lg font-black text-[#0956e8] tabular-nums mt-1">
                      {Number(progress.donorCount || 0).toLocaleString('ar-SA')} مساهم
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-600 tabular-nums">
                    <span>نسبة الإنجاز</span>
                    <span>{progress.rate}%</span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-l from-[#0956e8] to-[#06328a] rounded-full transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, progress.rate))}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('/impact')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0956e8] hover:bg-[#06328a] text-white text-sm font-black shadow-sm transition cursor-pointer"
                  >
                    <HeartHandshake className="w-4 h-4 text-[#f5d060]" />
                    <span>ساهم الآن في هذه الحملة</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* محتوى المبادرة */}
          {resolved.type === 'initiative' && (() => {
            const init = resolved.item;
            const progress = dbPhase2.getInitiativeProgress(init);
            return (
              <div className="space-y-6">
                <div className="flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>{INITIATIVE_STAGE_LABELS[init.stage] || init.stage}</span>
                  </span>
                  {init.beneficiary_group && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                      <Users className="w-3.5 h-3.5" />
                      <span>المستفيدون: {init.beneficiary_group}</span>
                    </span>
                  )}
                  {init.location && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                      <MapPin className="w-3.5 h-3.5 text-rose-600" />
                      <span>{init.location}</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {init.goal && (
                    <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-100 space-y-1.5">
                      <div className="text-xs font-black text-[#06328a] flex items-center gap-1.5">
                        <Target className="w-4 h-4 text-[#0956e8]" />
                        <span>هدف المبادرة</span>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">{init.goal}</p>
                    </div>
                  )}
                  {init.problem && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="text-xs font-black text-slate-800">الاحتياج والمشكلة المعالجة</div>
                      <p className="text-sm text-slate-700 leading-relaxed">{init.problem}</p>
                    </div>
                  )}
                </div>

                {init.solutions && (
                  <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-100 space-y-1.5">
                    <div className="text-xs font-black text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>الحلول والآليات التنفيذية</span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {init.solutions}
                    </p>
                  </div>
                )}

                {progress.budget > 0 && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700 tabular-nums">
                      <span>المساهمات: {progress.totalContributions.toLocaleString('ar-SA')} / {progress.budget.toLocaleString('ar-SA')} ر.س</span>
                      <span>{progress.rate}%</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-[#0956e8] rounded-full"
                        style={{ width: `${Math.min(100, Math.max(0, progress.rate))}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('/volunteers')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0956e8] hover:bg-[#06328a] text-white text-sm font-black shadow-sm transition cursor-pointer"
                  >
                    <Award className="w-4 h-4 text-[#f5d060]" />
                    <span>تطوع وشارك في المبادرات</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/impact')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-extrabold transition cursor-pointer"
                  >
                    <HeartHandshake className="w-4 h-4 text-rose-600" />
                    <span>ادعم المبادرة</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* محتوى المشروع التنموي */}
          {resolved.type === 'development' && (() => {
            const proj = resolved.item;
            const progress = dbPhase2.getProjectProgress(proj);
            const effectiveRate = progress.budget > 0 ? progress.rate : Number(proj.completion_rate || 0);
            return (
              <div className="space-y-6">
                <div className="flex flex-wrap gap-2">
                  {proj.location && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                      <MapPin className="w-3.5 h-3.5 text-rose-600" />
                      <span>{proj.location}</span>
                    </span>
                  )}
                  {proj.beneficiary_group && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                      <Users className="w-3.5 h-3.5 text-[#0956e8]" />
                      <span>المستفيدون: {proj.beneficiary_group}</span>
                    </span>
                  )}
                  {proj.duration && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                      <Calendar className="w-3.5 h-3.5 text-[#c59b27]" />
                      <span>المدة: {proj.duration}</span>
                    </span>
                  )}
                </div>

                {(proj.goal || proj.description) && (
                  <div className="space-y-3">
                    {proj.goal && (
                      <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100">
                        <div className="text-xs font-black text-[#06328a] mb-1">الهدف التنموي</div>
                        <p className="text-sm text-slate-800 leading-relaxed">{proj.goal}</p>
                      </div>
                    )}
                    {proj.description && (
                      <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
                        {proj.description}
                      </p>
                    )}
                  </div>
                )}

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700 tabular-nums">
                    <span>نسبة التنفيذ / التمويل</span>
                    <span>{effectiveRate}%</span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${Math.min(100, Math.max(0, effectiveRate))}%` }}
                    />
                  </div>
                  {proj.budget > 0 && (
                    <div className="text-xs text-slate-600 font-semibold tabular-nums">
                      الموازنة المقدرة: {Number(proj.budget).toLocaleString('ar-SA')} ر.س
                    </div>
                  )}
                </div>

                {Array.isArray(proj.metrics) && proj.metrics.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {proj.metrics.map((m, idx) => (
                      <div key={idx} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                        <div className="text-[11px] font-bold text-slate-500">{m.label}</div>
                        <div className="text-base font-black text-slate-900 tabular-nums mt-1">
                          {m.value} {m.unit || ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/impact')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0956e8] hover:bg-[#06328a] text-white text-sm font-black shadow-sm transition cursor-pointer"
                  >
                    <HeartHandshake className="w-4 h-4 text-[#f5d060]" />
                    <span>ساهم في تمويل المشروع</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* محتوى المادة الإعلامية */}
          {resolved.type === 'media' && (() => {
            const art = resolved.item;
            const authorName = (art.author || art.author_name || '').trim();
            const hashtags = normalizeEditorialHashtags(art.hashtags);
            return (
              <div className="space-y-6">
                {art.type === 'podcast' && art.media_url && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                    <audio src={art.media_url} controls className="w-full" />
                  </div>
                )}

                {authorName && (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <button
                      type="button"
                      onClick={() =>
                        window.dispatchEvent(
                          new CustomEvent('open_author_profile', { detail: { authorName } })
                        )
                      }
                      className="flex items-center gap-3 text-right hover:opacity-90 cursor-pointer"
                    >
                      {art.author_avatar ? (
                        <img
                          src={art.author_avatar}
                          alt={authorName}
                          className="w-10 h-10 rounded-full object-cover border border-blue-200"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-blue-100 text-[#0956e8] flex items-center justify-center">
                          <User className="w-5 h-5" />
                        </div>
                      )}
                      <div>
                        <div className="text-xs font-black text-slate-900">{authorName}</div>
                        {art.author_role && (
                          <div className="text-[11px] font-semibold text-slate-500">{art.author_role}</div>
                        )}
                      </div>
                    </button>
                    {art.source_name && (
                      <span className="text-[11px] font-bold text-slate-500">
                        المصدر: {art.source_name}
                      </span>
                    )}
                  </div>
                )}

                {(() => {
                  const est = estimateEditorialReadingMinutes(art.content, art.excerpt);
                  return (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#06328a]">
                        <Clock className="w-3.5 h-3.5 text-[#c59b27]" />
                        <span>{est.label}</span>
                      </span>
                    </div>
                  );
                })()}

                {cleanMediaExcerpt && (
                  <section
                    aria-label="موجز المقال"
                    className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-slate-900 via-[#073287] to-[#052360] text-white border border-blue-200/30 shadow-md pr-5 pl-4 py-4 sm:pr-7 sm:pl-6 sm:py-5"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute top-0 right-0 bottom-0 w-1.5 bg-gradient-to-b from-[#f5d060] via-[#e5b842] to-amber-500/65"
                    />
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#f5d060] mb-2">
                      <BookOpenText className="w-3.5 h-3.5 shrink-0" />
                      <span>موجز المقال</span>
                    </div>
                    <p className="text-[15.5px] sm:text-lg font-semibold leading-[1.9] text-white/95 whitespace-pre-line">
                      <RichTextTokens text={cleanMediaExcerpt} variant="dark" />
                    </p>
                  </section>
                )}

                {parsedMediaBlocks.length > 0 && (
                  <div className="space-y-5 text-[15px] sm:text-[16.5px] text-slate-800 leading-[1.95]">
                    {parsedMediaBlocks.map((block, idx) => {
                      if (block.kind === 'divider') {
                        return (
                          <div key={idx} className="py-2 flex items-center justify-center gap-3" aria-hidden="true">
                            <span className="h-px flex-1 bg-slate-200" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[#c59b27]" />
                            <span className="h-px flex-1 bg-slate-200" />
                          </div>
                        );
                      }
                      if (block.kind === 'heading') {
                        return (
                          <h2 key={idx} className="flex items-stretch gap-3 text-lg sm:text-xl font-black text-slate-900 pt-3">
                            <span
                              aria-hidden="true"
                              className="w-1 rounded-full bg-gradient-to-b from-[#c59b27] to-[#0956e8] shrink-0 my-1"
                            />
                            <span>
                              <RichTextTokens text={block.text} />
                            </span>
                          </h2>
                        );
                      }
                      if (block.kind === 'quote') {
                        return (
                          <blockquote
                            key={idx}
                            className="relative overflow-hidden my-4 rounded-2xl bg-gradient-to-l from-amber-50/90 via-slate-50 to-blue-50/40 border border-amber-300/60 pr-5 pl-4 py-4 sm:pr-7 sm:pl-6 sm:py-5 text-slate-900 font-bold leading-[1.95]"
                          >
                            <span
                              aria-hidden="true"
                              className="absolute top-0 right-0 bottom-0 w-1.5 bg-gradient-to-b from-[#e5b842] to-[#c59b27]"
                            />
                            <Quote
                              aria-hidden="true"
                              className="absolute top-3 left-3 w-8 h-8 text-[#c59b27]/20 pointer-events-none"
                            />
                            <div className="relative z-10 pl-6">
                              <RichTextTokens text={block.text} />
                            </div>
                          </blockquote>
                        );
                      }
                      if (block.kind === 'list' && block.items && block.items.length > 0) {
                        return (
                          <ul key={idx} className="space-y-2 pr-1">
                            {block.items.map((item, liIdx) => (
                              <li key={liIdx} className="flex items-start gap-2.5">
                                <span aria-hidden="true" className="mt-3 w-1.5 h-1.5 rounded-full bg-[#c59b27] shrink-0" />
                                <span>
                                  <RichTextTokens text={item} />
                                </span>
                              </li>
                            ))}
                          </ul>
                        );
                      }
                      return (
                        <p key={idx} className="whitespace-pre-line">
                          <RichTextTokens text={block.text} />
                        </p>
                      );
                    })}
                  </div>
                )}

                {hashtags.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {hashtags.map((tag, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* محتوى منتج الأسر المنتجة */}
          {resolved.type === 'product' && (() => {
            const prod = resolved.item;
            const currencyShort = getCurrencyShortLabel(prod.currency);
            return (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                    <Package className="w-3.5 h-3.5 text-[#0956e8]" />
                    <span>{prod.category}</span>
                  </span>
                  {prod.family_name && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-blue-50 text-[#06328a] text-xs font-bold">
                      <span>الأسرة المنتجة: {prod.family_name}</span>
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold ${
                      prod.is_available
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    <span>{prod.is_available ? 'متاح للطلب' : 'غير متوفر حالياً'}</span>
                  </span>
                </div>

                {prod.description && (
                  <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
                    {prod.description}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  {prod.show_price !== false && (
                    <div>
                      <div className="text-xs font-bold text-slate-500">السعر</div>
                      <div className="text-xl font-black text-[#06328a] tabular-nums mt-1">
                        {Number(prod.price || 0).toLocaleString('ar-SA')} {currencyShort}
                      </div>
                    </div>
                  )}
                  {prod.show_stock !== false && (
                    <div>
                      <div className="text-xs font-bold text-slate-500">الكمية المتوفرة</div>
                      <div className="text-xl font-black text-slate-900 tabular-nums mt-1">
                        {Number(prod.stock || 0).toLocaleString('ar-SA')} قطعة
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/#productive-families-market')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0956e8] hover:bg-[#06328a] text-white text-sm font-black shadow-sm transition cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4 text-[#f5d060]" />
                    <span>تصفح واطلب من سوق الأسر المنتجة</span>
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      </article>

      {resolved.type === 'media' && (
        <ReelsPlayerModal
          reels={
            allPublishedReels.some((r) => r.id === resolved.item.id)
              ? allPublishedReels
              : [resolved.item]
          }
          initialIndex={reelsModalIndex ?? 0}
          isOpen={reelsModalIndex !== null}
          onClose={() => setReelsModalIndex(null)}
          onIncrementView={(id) => void dbPhase2.incrementArticleViews(id)}
          onOpenDetails={(art) => {
            setReelsModalIndex(null);
            onNavigate(buildShortSharePath('media', art));
          }}
        />
      )}
    </main>
  );
};
