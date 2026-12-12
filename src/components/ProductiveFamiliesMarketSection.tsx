/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * سوق الاجتماعية ودعم الأسر المنتجة - القسم العام الميداني
 * الهوية الرسمية: الاجتماعية | الأزرق الملكي #0956e8 والذهبي #c59b27 والكحلي الداكن
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Store,
  ShoppingBag,
  Search,
  Tag,
  CheckCircle2,
  X,
  MapPin,
  ChevronLeft,
  ChevronRight,
  PackageCheck,
  Heart,
  Star,
  Bookmark,
  Camera,
  Share2,
  Lock,
  LogIn,
  Loader2,
  Trash2,
  Sparkles,
  Pause,
  Play,
  AlertCircle,
  Image as ImageIcon,
  ShoppingCart,
  Plus,
  Minus,
  ArrowLeft,
} from 'lucide-react';
import { dbPhase2, getCurrencyShortLabel, normalizeProductCategoryName } from '../services/db_phase2';
import { dbService } from '../services/db';
import { localDb } from '../services/local_db';
import { authService, AuthState } from '../services/auth';
import { adEngine, ADS_UPDATED_EVENT } from '../services/ad_engine';
import {
  Product,
  ProductiveFamily,
  ProductOrder,
  ProductiveMarketConfig,
} from '../types/phase2';
import { Advertisement } from '../types/phase3';
import { SocialShareButtons } from './SocialShareButtons';
import { getSafeAdTargetHref } from './AdBanner';
import { buildShortShareUrl, getStableShareId, matchesShareIdentifier } from '../utils/shareLinks';
import { resolveHomeSectionTitle } from '../utils/sectionTitleStyle';
import { usePhase2Data } from '../hooks/usePhase2Data';
import { filterPublicProducts } from '../utils/supabaseCacheValidators';
import { RichTextTokens } from './RichTextTokens';

interface ProductiveFamiliesMarketSectionProps {
  onNavigate?: (path: string) => void;
}

const PublicFamilyAvatar: React.FC<{ name: string; avatarUrl?: string }> = ({ name, avatarUrl }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const cleanUrl = avatarUrl?.trim() || '';
  const hasValidImg = cleanUrl.length > 0 && cleanUrl !== '/logo-reform.svg' && !imgError;
  const firstChar = (name || 'أ').trim().charAt(0) || 'أ';

  if (hasValidImg) {
    return (
      <img
        src={cleanUrl}
        alt={name}
        loading="lazy"
        decoding="async"
        onError={() => setImgError(true)}
        className="w-6 h-6 rounded-full object-cover border border-blue-200 shrink-0 bg-slate-100"
      />
    );
  }

  return (
    <span
      className="w-6 h-6 rounded-full bg-gradient-to-br from-[#0956e8] to-[#06328a] text-white text-[11px] font-black flex items-center justify-center border border-amber-400/70 shrink-0 select-none"
      title={name}
    >
      {firstChar}
    </span>
  );
};

const PublicProductThumbnail: React.FC<{ src?: string; alt: string; className?: string }> = ({
  src,
  alt,
  className = 'w-full h-full object-contain',
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const cleanSrc = src?.trim() || '';
  const isValid = cleanSrc.length > 0 && cleanSrc !== '/logo-reform.svg' && !imgError;

  if (!isValid) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-50 via-slate-50 to-amber-50/40">
        <ShoppingBag className="w-9 h-9 text-blue-600/80" />
      </div>
    );
  }

  return (
    <img
      src={cleanSrc}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setImgError(true)}
    />
  );
};

export const ProductiveFamiliesMarketSection: React.FC<ProductiveFamiliesMarketSectionProps> = ({ onNavigate }) => {
  const { isSyncing, hasCompletedInitialSync } = usePhase2Data();
  const [products, setProducts] = useState<Product[]>(() => dbPhase2.getProducts());
  const [families, setFamilies] = useState<ProductiveFamily[]>(() => dbPhase2.getProductiveFamilies());
  const [marketConfig, setMarketConfig] = useState<ProductiveMarketConfig>(() => dbPhase2.getProductiveMarketConfig());
  const [authState, setAuthState] = useState<AuthState>(() => authService.getState());
  const [siteSettings, setSiteSettings] = useState(() => dbService.getSettings());
  const [engagementVersion, setEngagementVersion] = useState(0);
  const [sponsoredAds, setSponsoredAds] = useState<Advertisement[]>(() => {
    const s = dbService.getSettings();
    return s?.value?.show_ads_banner !== false ? adEngine.getActiveAdsByPlacement('sponsored_market') : [];
  });
  const recordedMarketAdImpressionsRef = React.useRef<Set<string>>(new Set());

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showOrderModal, setShowOrderModal] = useState<boolean>(false);

  // معاينة الصورة داخل النافذة الحالية (رسمية أو من صور العملاء)
  const [activeModalImage, setActiveModalImage] = useState<string>('');

  // مؤثرات الإعجاب والمفضلة والتحقق من الصلاحيات والمزامنة
  const [animatingLikeId, setAnimatingLikeId] = useState<string | null>(null);
  const [animatingWishlistId, setAnimatingWishlistId] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [syncErrorNotice, setSyncErrorNotice] = useState<string | null>(null);

  // تحكمات شريط العرض الأفقي المتحرك (RTL Horizontal Animated Showcase)
  const [marketHoverPaused, setMarketHoverPaused] = useState(false);
  const [marketUserPaused, setMarketUserPaused] = useState(false);
  const marketScrollRef = useRef<HTMLDivElement>(null);
  const marketHalfRef = useRef<HTMLDivElement>(null);
  const isMarketTouchingRef = useRef(false);
  const isMarketDraggingRef = useRef(false);
  const marketDragMovedRef = useRef(false);
  const marketTouchResumeRef = useRef<number | null>(null);
  const marketPointerStartRef = useRef({ x: 0, scrollLeft: 0, moved: false });
  const virtualMarketScrollRef = useRef<number | null>(null);
  const marketRtlModeRef = useRef<'negative' | 'positive'>('negative');
  const marketPausedStateRef = useRef(false);
  marketPausedStateRef.current = marketHoverPaused || marketUserPaused || showOrderModal;

  // نموذج الطلب الحالي
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [orderQuantity, setOrderQuantity] = useState(1);
  const [orderSuccess, setOrderSuccess] = useState<ProductOrder | null>(null);
  const [orderSyncedToCloud, setOrderSyncedToCloud] = useState(true);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderErrorNotice, setOrderErrorNotice] = useState<string | null>(null);

  // التقييم الذهبي داخل النافذة الحالية
  const [ratingInput, setRatingInput] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewSavedNotice, setReviewSavedNotice] = useState<string | null>(null);
  const [reviewErrorNotice, setReviewErrorNotice] = useState<string | null>(null);

  // سلة المشتريات المجمعة وتتبع طلبات المشتري المحلية/الموثقة
  const [cartItems, setCartItems] = useState<
    Array<{
      product_id: string;
      product_name: string;
      quantity: number;
      price: number;
      currency?: 'YER' | 'SAR' | 'USD';
      show_price?: boolean;
    }>
  >(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('al_ijtimaiah_market_cart');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [cartCustomerName, setCartCustomerName] = useState('');
  const [cartCustomerPhone, setCartCustomerPhone] = useState('');
  const [cartCustomerAddress, setCartCustomerAddress] = useState('');
  const [cartSubmitting, setCartSubmitting] = useState(false);
  const [cartErrorNotice, setCartErrorNotice] = useState<string | null>(null);
  const [cartOrderSuccess, setCartOrderSuccess] = useState<{ order: ProductOrder; syncedToCloud: boolean } | null>(null);
  const [orderSyncMap, setOrderSyncMap] = useState<Record<string, 'synced' | 'pending' | 'failed'>>({});
  const [ownOrderIds, setOwnOrderIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('al_ijtimaiah_my_market_order_ids');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // رفع صور الشراء من الهاتف داخل النافذة الحالية
  const [photoCaption, setPhotoCaption] = useState<string>('');
  const [uploadingBuyerPhoto, setUploadingBuyerPhoto] = useState<boolean>(false);
  const [buyerPhotoError, setBuyerPhotoError] = useState<string | null>(null);
  const [buyerPhotoSuccess, setBuyerPhotoSuccess] = useState<string | null>(null);

  const isAuthenticated = Boolean(authState.isAuthenticated && authState.user?.id);
  const currentUserId = isAuthenticated ? authState.user?.id : undefined;
  const currentUserName = authState.user?.full_name || authState.user?.email?.split('@')[0] || 'عضو مسجل';
  const currentUserPhone = authState.user?.phone;

  const refreshOrderSyncStatuses = () => {
    localDb.sync_queue
      .where('table')
      .anyOf(['orders', 'product_orders'])
      .toArray()
      .then((rows) => {
        const nextMap: Record<string, 'synced' | 'pending' | 'failed'> = {};
        rows.forEach((row) => {
          const targetId = String(row.record_id || row.data?.id || '');
          if (!targetId) return;
          if (row.syncStatus === 'failed' || row.syncStatus === 'needs_review') {
            nextMap[targetId] = 'failed';
          } else if (row.syncStatus !== 'synced') {
            nextMap[targetId] = 'pending';
          } else if (!nextMap[targetId]) {
            nextMap[targetId] = 'synced';
          }
        });
        setOrderSyncMap(nextMap);
      })
      .catch(() => {});
  };

  const refreshMarketData = () => {
    setProducts(dbPhase2.getProducts());
    setFamilies(dbPhase2.getProductiveFamilies());
    setMarketConfig(dbPhase2.getProductiveMarketConfig());
    setEngagementVersion((v) => v + 1);
    refreshOrderSyncStatuses();
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('al_ijtimaiah_market_cart', JSON.stringify(cartItems));
    } catch {}
  }, [cartItems]);

  useEffect(() => {
    if (isAuthenticated && authState.user) {
      if (!cartCustomerName) setCartCustomerName(authState.user.full_name || '');
      if (!cartCustomerPhone && authState.user.phone) setCartCustomerPhone(authState.user.phone);
    }
  }, [isAuthenticated, authState.user]);

  const rememberOwnOrderId = (orderId: string) => {
    setOwnOrderIds((prev) => {
      const next = prev.includes(orderId) ? prev : [orderId, ...prev];
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('al_ijtimaiah_my_market_order_ids', JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  };

  const myOwnOrders = useMemo(() => {
    const allOrders = dbPhase2.getProductOrders();
    return allOrders.filter(
      (ord) =>
        (currentUserId && ord.user_id === currentUserId) ||
        ownOrderIds.includes(ord.id)
    );
  }, [currentUserId, ownOrderIds, engagementVersion]);

  // اشتراك حالة المصادقة والتحديثات الحية لقاعدة البيانات
  useEffect(() => {
    const unsubAuth = authService.subscribe((next) => {
      setAuthState(next);
      setEngagementVersion((v) => v + 1);
    });
    const refreshSponsoredAds = (settingsSnapshot?: any) => {
      const s = settingsSnapshot || dbService.getSettings();
      const allowed = s?.value?.show_ads_banner !== false;
      setSponsoredAds(allowed ? adEngine.getActiveAdsByPlacement('sponsored_market') : []);
    };
    const handleUpdate = () => refreshMarketData();
    const handleSettingsUpdate = (e: Event) => {
      const customEvt = e as CustomEvent;
      const updated = customEvt.detail || dbService.getSettings();
      setSiteSettings(updated);
      refreshSponsoredAds(updated);
    };
    const handleAdsUpdated = () => refreshSponsoredAds();

    refreshSponsoredAds();
    refreshOrderSyncStatuses();
    window.addEventListener('al_ijtimaiah_p2_updated', handleUpdate);
    window.addEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
    window.addEventListener(ADS_UPDATED_EVENT, handleAdsUpdated);
    return () => {
      if (typeof unsubAuth === 'function') unsubAuth();
      window.removeEventListener('al_ijtimaiah_p2_updated', handleUpdate);
      window.removeEventListener('al_ijtimaiah_settings_updated', handleSettingsUpdate);
      window.removeEventListener(ADS_UPDATED_EVENT, handleAdsUpdated);
    };
  }, []);

  useEffect(() => {
    sponsoredAds.forEach((ad) => {
      if (!recordedMarketAdImpressionsRef.current.has(ad.id)) {
        recordedMarketAdImpressionsRef.current.add(ad.id);
        adEngine.recordImpression(ad.id);
      }
    });
  }, [sponsoredAds]);

  // استجابة للروابط المباشرة للمنتجات (/product/:id أو ?product=:id) وتغيّر المسار/الهاش
  useEffect(() => {
    if (typeof window === 'undefined' || products.length === 0) return;

    const resolveProductDeepLink = () => {
      const pathname = window.location.pathname || '';
      const params = new URLSearchParams(window.location.search);
      let targetCode = params.get('product') || params.get('prod_id') || '';

      const parts = pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && (parts[0].toLowerCase() === 'product' || parts[0].toLowerCase() === 'pr')) {
        targetCode = parts[1];
      }

      if (!targetCode && window.location.hash.startsWith('#product-')) {
        targetCode = window.location.hash.replace(/^#product-/, '');
      }

      if (!targetCode) return;
      const matched = products.find((p) => p.is_available && matchesShareIdentifier(p, targetCode));
      if (matched) {
        handleOpenProductModal(matched);
        setTimeout(() => {
          const el = document.getElementById('productive-families-market');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 220);
      }
    };

    resolveProductDeepLink();
    window.addEventListener('popstate', resolveProductDeepLink);
    window.addEventListener('hashchange', resolveProductDeepLink);
    return () => {
      window.removeEventListener('popstate', resolveProductDeepLink);
      window.removeEventListener('hashchange', resolveProductDeepLink);
    };
  }, [products]);

  // حقن وعزل وسوم Open Graph و Twitter Cards الخاصة بالمنتج المعروض حصرياً واستعادتها عند الإغلاق
  useEffect(() => {
    if (typeof document === 'undefined' || !showOrderModal || !selectedProduct) return;

    const shareTargetUrl = buildShortShareUrl('product', selectedProduct);
    const stableId = getStableShareId(selectedProduct);
    const origin = 'https://alijtimaiya.com';
    const rawImg = (selectedProduct.image_url || '').trim();
    const resolvedOgImage =
      !rawImg || rawImg === '/logo-reform.svg'
        ? `${origin}/og-default.png`
        : rawImg.startsWith('data:image/')
          ? `${origin}/api/og-image?t=product&id=${encodeURIComponent(stableId)}`
          : rawImg.startsWith('http://') || rawImg.startsWith('https://')
            ? rawImg
            : `${origin}${rawImg.startsWith('/') ? rawImg : `/${rawImg}`}`;

    const prodDesc = (
      selectedProduct.description ||
      selectedProduct.name ||
      'منتج معتمد من سوق الاجتماعية والأسر المنتجة'
    ).trim();
    const prodTitle = `${selectedProduct.name} | الاجتماعية`;

    const originalTitle = document.title;
    const snapshots: Array<{ el: HTMLMetaElement; existed: boolean; prevContent: string | null }> = [];

    const setIsolatedMeta = (attr: 'property' | 'name', key: string, content: string) => {
      if (!content) return;
      let meta = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      const existed = Boolean(meta);
      const prevContent = meta ? meta.getAttribute('content') : null;
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute(attr, key);
        document.head.appendChild(meta);
      }
      snapshots.push({ el: meta, existed, prevContent });
      meta.setAttribute('content', content);
    };

    document.title = prodTitle;
    setIsolatedMeta('name', 'description', prodDesc);
    setIsolatedMeta('property', 'og:type', 'product');
    setIsolatedMeta('property', 'og:title', prodTitle);
    setIsolatedMeta('property', 'og:description', prodDesc);
    setIsolatedMeta('property', 'og:image', resolvedOgImage);
    setIsolatedMeta('property', 'og:image:secure_url', resolvedOgImage);
    setIsolatedMeta('property', 'og:url', shareTargetUrl);
    setIsolatedMeta('name', 'twitter:card', 'summary_large_image');
    setIsolatedMeta('name', 'twitter:title', prodTitle);
    setIsolatedMeta('name', 'twitter:description', prodDesc);
    setIsolatedMeta('name', 'twitter:image', resolvedOgImage);
    setIsolatedMeta('name', 'twitter:url', shareTargetUrl);

    const canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    const canonicalExisted = Boolean(canonicalEl);
    const prevCanonicalHref = canonicalEl ? canonicalEl.getAttribute('href') : null;
    let activeCanonical = canonicalEl;
    if (!activeCanonical) {
      activeCanonical = document.createElement('link');
      activeCanonical.setAttribute('rel', 'canonical');
      document.head.appendChild(activeCanonical);
    }
    activeCanonical.setAttribute('href', shareTargetUrl);

    return () => {
      document.title = originalTitle;
      for (const snap of snapshots) {
        if (!snap.existed) {
          snap.el.remove();
        } else if (snap.prevContent !== null) {
          snap.el.setAttribute('content', snap.prevContent);
        }
      }
      if (activeCanonical) {
        if (!canonicalExisted) {
          activeCanonical.remove();
        } else if (prevCanonicalHref !== null) {
          activeCanonical.setAttribute('href', prevCanonicalHref);
        }
      }
    };
  }, [showOrderModal, selectedProduct]);

  const handleGoToLogin = () => {
    setShowOrderModal(false);
    setAuthNotice(null);
    if (onNavigate) {
      onNavigate('/login');
    } else if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/login');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  // خريطة الأسر المنتجة (مع استبعاد الأسر الموقوفة أو المحذوفة مرناً)
  const familyMap = useMemo(() => {
    const map = new Map<string, { brandName: string; city: string; isVerified: boolean; avatarUrl: string }>();
    families.forEach((f) => {
      const fAny = f as ProductiveFamily & { status?: string; deleted_at?: string | null };
      map.set(f.id, {
        brandName: f.representative_name,
        city: f.location || 'الجمهورية اليمنية',
        isVerified: f.is_active !== false && fAny.status !== 'suspended' && !fAny.deleted_at,
        avatarUrl: f.avatar_url || '',
      });
    });
    return map;
  }, [families]);

  // قائمة معرفات المفضلة الحالية
  const wishlistProductIds = useMemo(() => {
    return dbPhase2.getWishlistProductIds(currentUserId);
  }, [currentUserId, engagementVersion]);

  // المنتجات المنشورة والنشطة فعلياً (معتمدة للعرض العام)
  const publishedProducts = useMemo(() => {
    return filterPublicProducts(products).filter((p) => {
      const fam = familyMap.get(p.family_id);
      if (fam && !fam.isVerified) return false;
      return true;
    });
  }, [products, familyMap]);

  // تصنيفات المنتجات المنشورة فقط (إخفاء أي تصنيف فارغ تلقائياً، مع دمج مفروشات ومجالس عربي)
  const categories = useMemo(() => {
    const list: { id: string; label: string; isWishlist?: boolean; count?: number }[] = [
      { id: 'all', label: 'كافة المنتجات' },
      { id: 'wishlist', label: 'المفضلة', isWishlist: true, count: wishlistProductIds.length },
    ];

    const publishedCatKeys = new Set<string>();
    const publishedCatLabels = new Map<string, string>();
    publishedProducts.forEach((p) => {
      const cat = normalizeProductCategoryName(p.category);
      const key = cat.toLowerCase();
      if (cat && !publishedCatKeys.has(key)) {
        publishedCatKeys.add(key);
        publishedCatLabels.set(key, cat);
      }
    });

    const added = new Set<string>();
    (marketConfig.product_categories || []).forEach((c) => {
      const normalizedName = normalizeProductCategoryName(c.name);
      const key = normalizedName.toLowerCase();
      if (normalizedName && publishedCatKeys.has(key) && !added.has(key)) {
        added.add(key);
        list.push({ id: normalizedName, label: normalizedName });
      }
    });

    publishedCatLabels.forEach((label, key) => {
      if (!added.has(key)) {
        added.add(key);
        list.push({ id: label, label });
      }
    });

    return list;
  }, [marketConfig.product_categories, publishedProducts, wishlistProductIds.length]);

  useEffect(() => {
    if (
      selectedCategory !== 'all' &&
      selectedCategory !== 'wishlist' &&
      !categories.some((c) => c.id === selectedCategory)
    ) {
      setSelectedCategory('all');
    }
  }, [categories, selectedCategory]);

  // المنتجات المتاحة والمصفاة
  const filteredProducts = useMemo(() => {
    return publishedProducts.filter((p) => {
      const cat = normalizeProductCategoryName(p.category);

      if (selectedCategory === 'wishlist') {
        if (!wishlistProductIds.includes(p.id)) return false;
      } else if (selectedCategory !== 'all') {
        const target = normalizeProductCategoryName(selectedCategory).toLowerCase();
        if (cat.toLowerCase() !== target) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const fam = familyMap.get(p.family_id);
        const matchName = p.name.toLowerCase().includes(q);
        const matchDesc = (p.description || '').toLowerCase().includes(q);
        const matchFam = (fam?.brandName || p.family_name || '').toLowerCase().includes(q);
        const matchCat = cat.toLowerCase().includes(q);
        return matchName || matchDesc || matchFam || matchCat;
      }
      return true;
    });
  }, [publishedProducts, familyMap, selectedCategory, searchQuery, wishlistProductIds]);

  const handleOpenProductModal = (prod: Product) => {
    setSelectedProduct(prod);
    setActiveModalImage(prod.image_url && prod.image_url !== '/logo-reform.svg' ? prod.image_url : '');
    setOrderQuantity(1);
    setOrderSuccess(null);
    setOrderErrorNotice(null);
    setOrderSyncedToCloud(true);
    setReviewSavedNotice(null);
    setReviewErrorNotice(null);
    setBuyerPhotoError(null);
    setBuyerPhotoSuccess(null);
    setPhotoCaption('');

    const summary = dbPhase2.getProductRatingSummary(prod.id, currentUserId);
    setRatingInput(summary.userReview?.rating || 5);
    setReviewComment(summary.userReview?.comment || '');
    setHoverRating(0);

    if (isAuthenticated && authState.user) {
      if (!customerName) setCustomerName(authState.user.full_name || '');
      if (!customerPhone && authState.user.phone) setCustomerPhone(authState.user.phone);
    }
    setShowOrderModal(true);
  };

  // تبديل الإعجاب (محمي للمستخدمين المسجلين + تحديث لحظي + مزامنة موثقة مع Supabase)
  const handleToggleLike = async (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    if (!isAuthenticated || !currentUserId) {
      setAuthNotice('ميزة الإعجاب بالمنتجات متاحة للأعضاء المسجلين فقط لمنع التلاعب. يرجى تسجيل الدخول أولاً.');
      return;
    }
    setAuthNotice(null);
    setSyncErrorNotice(null);

    const pendingPromise = dbPhase2.toggleProductLikeAsync(product.id, currentUserId);
    const optimisticLiked = dbPhase2.isProductLikedByUser(product.id, currentUserId);
    if (optimisticLiked) {
      setAnimatingLikeId(product.id);
      setTimeout(() => {
        setAnimatingLikeId((curr) => (curr === product.id ? null : curr));
      }, 650);
    }
    refreshMarketData();

    const res = await pendingPromise;
    if (!res.synced) {
      setSyncErrorNotice(res.error || 'تعذر حفظ الإعجاب في قاعدة البيانات السحابية.');
    }
    refreshMarketData();
  };

  // تبديل المفضلة (تحديث فوري + مزامنة موثقة مع Supabase للمستخدمين المسجلين)
  const handleToggleWishlist = async (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    setSyncErrorNotice(null);

    const pendingPromise = dbPhase2.toggleProductWishlistAsync(product.id, currentUserId);
    setAnimatingWishlistId(product.id);
    setTimeout(() => {
      setAnimatingWishlistId((curr) => (curr === product.id ? null : curr));
    }, 450);
    refreshMarketData();

    const res = await pendingPromise;
    if (!res.synced && currentUserId) {
      setSyncErrorNotice(res.error || 'تعذر مزامنة قائمة المفضلة مع قاعدة البيانات السحابية.');
    }
    refreshMarketData();
  };

  // حفظ التقييم الذهبي (محمي للأعضاء المسجلين فقط)
  const handleSaveGoldenRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setReviewErrorNotice(null);
    setReviewSavedNotice(null);
    if (!isAuthenticated || !currentUserId) {
      setAuthNotice('وضع التقييم الذهبي مخصص للأعضاء المسجلين فقط.');
      return;
    }
    const res = await dbPhase2.saveProductReviewAsync({
      product_id: selectedProduct.id,
      user_id: currentUserId,
      user_name: currentUserName,
      rating: ratingInput,
      comment: reviewComment,
    });
    if (res.synced && !res.error) {
      setReviewSavedNotice('تم اعتماد تقييمك الذهبي وحفظه في قاعدة البيانات بنجاح!');
      refreshMarketData();
      setTimeout(() => setReviewSavedNotice(null), 3500);
    } else {
      setReviewErrorNotice(res.error || 'تعذر حفظ التقييم الذهبي في قاعدة البيانات.');
      refreshMarketData();
    }
  };

  // رفع صورة الشراء من هاتف المشتري (محمي للمسجلين الذين أتموا الشراء)
  const handleUploadBuyerPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedProduct) return;
    setBuyerPhotoError(null);
    setBuyerPhotoSuccess(null);

    if (!isAuthenticated || !currentUserId) {
      setBuyerPhotoError('يرجى تسجيل الدخول بحسابك لرفع صور الشراء الحقيقية.');
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setBuyerPhotoError('حجم الصورة يجب ألا يتجاوز 5 ميجابايت.');
      e.target.value = '';
      return;
    }
    if (!file.type.startsWith('image/')) {
      setBuyerPhotoError('يرجى اختيار ملف صورة صالح.');
      e.target.value = '';
      return;
    }

    const purchaseInfo = dbPhase2.hasUserPurchasedProduct(
      selectedProduct.id,
      currentUserId,
      currentUserPhone
    );
    const linkedOrderId = orderSuccess?.id || purchaseInfo.matchingOrder?.id;
    if (!linkedOrderId) {
      setBuyerPhotoError('رفع الصور متاح بعد إتمام طلب شراء لهذا المنتج لتوثيق المصداقية.');
      e.target.value = '';
      return;
    }

    setUploadingBuyerPhoto(true);
    try {
      const uploadRes = await dbPhase2.uploadMediaFile(file);
      if (uploadRes.success && uploadRes.url) {
        const added = await dbPhase2.addProductCustomerPhotoAsync({
          product_id: selectedProduct.id,
          user_id: currentUserId,
          user_name: currentUserName,
          order_id: linkedOrderId,
          image_url: uploadRes.url,
          caption: photoCaption.trim(),
        });
        if (added.synced && added.photo) {
          setActiveModalImage(added.photo.image_url);
          setPhotoCaption('');
          setBuyerPhotoSuccess('تم إرفاق صورة تجربتك وحفظها في قاعدة البيانات بنجاح!');
          refreshMarketData();
        } else {
          setBuyerPhotoError(added.error || 'تعذر حفظ الصورة في قاعدة البيانات.');
        }
      } else {
        setBuyerPhotoError(uploadRes.message || 'تعذر رفع الصورة.');
      }
    } catch {
      setBuyerPhotoError('حدث خطأ أثناء رفع الصورة.');
    } finally {
      setUploadingBuyerPhoto(false);
      e.target.value = '';
    }
  };

  const handleDeleteOwnBuyerPhoto = async (photoId: string) => {
    if (!currentUserId) return;
    setBuyerPhotoError(null);
    const removed = await dbPhase2.deleteProductCustomerPhotoAsync(photoId, currentUserId);
    if (removed.deleted && removed.synced) {
      if (selectedProduct) {
        setActiveModalImage(selectedProduct.image_url && selectedProduct.image_url !== '/logo-reform.svg' ? selectedProduct.image_url : '');
      }
      refreshMarketData();
    } else {
      setBuyerPhotoError(removed.error || 'تعذر حذف الصورة من قاعدة البيانات.');
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct || !customerName.trim() || !customerPhone.trim() || orderSubmitting) return;
    setOrderErrorNotice(null);

    if (!selectedProduct.is_available || (selectedProduct.show_stock !== false && Number(selectedProduct.stock) <= 0)) {
      setOrderErrorNotice('عذراً، هذا المنتج نفد من المخزون حالياً ولا يمكن طلب شرائه.');
      return;
    }

    const maxStock = selectedProduct.show_stock !== false && Number(selectedProduct.stock) > 0
      ? Number(selectedProduct.stock)
      : 50;
    const boundedQty = Math.max(1, Math.min(maxStock, Number(orderQuantity) || 1));

    setOrderSubmitting(true);
    try {
      const prodCurrency = selectedProduct.currency || 'SAR';
      const effectivePrice = selectedProduct.show_price === false ? 0 : selectedProduct.price;
      const { order, syncedToCloud } = await dbPhase2.createProductOrderAsync({
        user_id: currentUserId,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_address: customerAddress.trim() || 'المركز الرئيسي',
        currency: prodCurrency,
        items: [
          {
            product_id: selectedProduct.id,
            product_name: selectedProduct.name,
            quantity: boundedQty,
            price: effectivePrice,
            currency: prodCurrency,
          },
        ],
      });

      rememberOwnOrderId(order.id);
      setOrderSyncedToCloud(syncedToCloud);
      setOrderSuccess(order);
      if (!syncedToCloud) {
        setSyncErrorNotice(`تم تسجيل الطلب (${order.order_number}) محلياً وسيتم إرساله للخادم فور استعادة الاتصال.`);
      }
      refreshMarketData();
    } catch (err: any) {
      setOrderErrorNotice(err?.message || 'تعذر تسجيل الطلب حالياً. يرجى التحقق من البيانات والمحاولة مرة أخرى.');
    } finally {
      setOrderSubmitting(false);
    }
  };

  const handleAddToCart = (prod: Product, qty = 1, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setCartErrorNotice(null);
    if (!prod.is_available || (prod.show_stock !== false && Number(prod.stock) <= 0)) {
      setCartErrorNotice(`عذراً، المنتج «${prod.name}» غير متاح في المخزون حالياً.`);
      return;
    }

    const safeQty = Math.max(1, Number(qty) || 1);
    const hasStockCap = prod.show_stock !== false && Number(prod.stock) > 0;
    const stockCap = hasStockCap ? Number(prod.stock) : 50;
    const effectivePrice = prod.show_price === false ? 0 : prod.price;
    setCartOrderSuccess(null);
    let cappedOut = false;
    setCartItems((prev) => {
      const existing = prev.find((it) => it.product_id === prod.id);
      if (existing) {
        const nextQty = Math.min(stockCap, existing.quantity + safeQty);
        if (nextQty <= existing.quantity && hasStockCap) cappedOut = true;
        return prev.map((it) =>
          it.product_id === prod.id ? { ...it, quantity: nextQty } : it
        );
      }
      return [
        ...prev,
        {
          product_id: prod.id,
          product_name: prod.name,
          quantity: Math.min(stockCap, safeQty),
          price: effectivePrice,
          currency: prod.currency || 'SAR',
          show_price: prod.show_price,
        },
      ];
    });
    if (cappedOut) {
      setCartErrorNotice(`الحد الأقصى المتوفر في المخزون من «${prod.name}» هو ${stockCap}.`);
      return;
    }
    setCartNotice(`تمت إضافة «${prod.name}» إلى سلة المشتريات.`);
    window.setTimeout(() => setCartNotice((curr) => (curr?.includes(prod.name) ? null : curr)), 4000);
  };

  const handleUpdateCartQty = (productId: string, delta: number) => {
    setCartErrorNotice(null);
    const prod = products.find((p) => p.id === productId);
    const hasStockCap = prod && prod.show_stock !== false && Number(prod.stock) > 0;
    const stockCap = hasStockCap ? Number(prod!.stock) : 50;
    setCartItems((prev) =>
      prev
        .map((it) => {
          if (it.product_id !== productId) return it;
          const nextQty = it.quantity + delta;
          if (delta > 0 && nextQty > stockCap) {
            setCartErrorNotice(`الكمية المتاحة في المخزون لـ «${it.product_name}» هي ${stockCap} فقط.`);
            return { ...it, quantity: stockCap };
          }
          return { ...it, quantity: nextQty };
        })
        .filter((it) => it.quantity > 0)
    );
  };

  const handleRemoveFromCart = (productId: string) => {
    setCartItems((prev) => prev.filter((it) => it.product_id !== productId));
  };

  const handleCheckoutCart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0 || !cartCustomerName.trim() || !cartCustomerPhone.trim() || cartSubmitting) return;
    setCartErrorNotice(null);

    for (const item of cartItems) {
      const prod = products.find((p) => p.id === item.product_id);
      if (prod && (!prod.is_available || (prod.show_stock !== false && Number(prod.stock) <= 0))) {
        setCartErrorNotice(`عذراً، المنتج «${item.product_name}» لم يعد متوفراً في المخزون. يرجى إزالته من السلة.`);
        return;
      }
      if (prod && prod.show_stock !== false && Number(prod.stock) > 0 && item.quantity > Number(prod.stock)) {
        setCartErrorNotice(`الكمية المطلوبة من «${item.product_name}» تتجاوز المخزون المتاح (${prod.stock}).`);
        return;
      }
    }

    setCartSubmitting(true);
    try {
      const { order, syncedToCloud } = await dbPhase2.createProductOrderAsync({
        user_id: currentUserId,
        customer_name: cartCustomerName.trim(),
        customer_phone: cartCustomerPhone.trim(),
        customer_address: cartCustomerAddress.trim() || 'المركز الرئيسي',
        currency: cartItems[0]?.currency || 'SAR',
        items: cartItems.map((it) => ({
          product_id: it.product_id,
          product_name: it.product_name,
          quantity: it.quantity,
          price: it.price,
          currency: it.currency || 'SAR',
        })),
      });
      rememberOwnOrderId(order.id);
      setCartOrderSuccess({ order, syncedToCloud });
      setCartItems([]);
      setCartNotice(null);
      refreshMarketData();
    } catch (err: any) {
      setCartErrorNotice(err?.message || 'تعذر إرسال طلب السلة حالياً. بقيت محتويات السلة محفوظة للمحاولة لاحقاً.');
    } finally {
      setCartSubmitting(false);
    }
  };

  // بيانات التفاعل للمنتج المفتوح حالياً داخل النافذة
  const modalProductReviews = useMemo(() => {
    if (!selectedProduct) return [];
    return dbPhase2.getProductReviews(selectedProduct.id);
  }, [selectedProduct, engagementVersion]);

  const modalRatingSummary = useMemo(() => {
    if (!selectedProduct) return { average: 0, count: 0, userReview: undefined };
    return dbPhase2.getProductRatingSummary(selectedProduct.id, currentUserId);
  }, [selectedProduct, currentUserId, engagementVersion]);

  const modalBuyerPhotos = useMemo(() => {
    if (!selectedProduct) return [];
    return dbPhase2.getProductCustomerPhotos(selectedProduct.id);
  }, [selectedProduct, engagementVersion]);

  const modalCanUploadBuyerPhoto = useMemo(() => {
    if (!selectedProduct || !isAuthenticated || !currentUserId) return false;
    if (orderSuccess) return true;
    return dbPhase2.hasUserPurchasedProduct(selectedProduct.id, currentUserId, currentUserPhone).purchased;
  }, [selectedProduct, isAuthenticated, currentUserId, currentUserPhone, orderSuccess, engagementVersion]);

  type MarketDisplayItem =
    | { kind: 'ad'; key: string; ad: Advertisement }
    | { kind: 'product'; key: string; product: Product };

  const visibleMarketAds = useMemo(
    () => (selectedCategory === 'all' && !searchQuery.trim() ? sponsoredAds : []),
    [selectedCategory, searchQuery, sponsoredAds]
  );

  const marketDisplayItems = useMemo<MarketDisplayItem[]>(() => {
    const items: MarketDisplayItem[] = [];
    visibleMarketAds.forEach((ad) => {
      items.push({ kind: 'ad', key: `ad-${ad.id}`, ad });
    });
    filteredProducts.forEach((product) => {
      items.push({ kind: 'product', key: `prod-${product.id}`, product });
    });
    return items;
  }, [visibleMarketAds, filteredProducts]);

  const marketHalfTrack = useMemo(() => {
    if (marketDisplayItems.length === 0) return [];
    if (marketDisplayItems.length === 1) return marketDisplayItems;
    const repeatTimes = Math.max(1, Math.ceil(6 / marketDisplayItems.length));
    return Array.from({ length: repeatTimes }, () => marketDisplayItems).flat();
  }, [marketDisplayItems]);

  // محرك الحركة الأفقية التلقائية المتوافق مع RTL ودعم اللمس والسحب وتقليل الحركة
  useEffect(() => {
    if (marketDisplayItems.length <= 1) return;
    const el = marketScrollRef.current;
    const halfEl = marketHalfRef.current;
    if (!el || !halfEl) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();

    const initPos = () => {
      const halfW = halfEl.offsetWidth;
      if (halfW > el.clientWidth + 20) {
        el.scrollLeft = -halfW;
        if (el.scrollLeft < 0) {
          marketRtlModeRef.current = 'negative';
          virtualMarketScrollRef.current = el.scrollLeft;
        } else {
          el.scrollLeft = halfW;
          marketRtlModeRef.current = 'positive';
          virtualMarketScrollRef.current = el.scrollLeft;
        }
      } else {
        virtualMarketScrollRef.current = el.scrollLeft;
      }
    };

    initPos();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const halfW = halfEl.offsetWidth;
      const canLoop = halfW > el.clientWidth + 20;
      const paused =
        prefersReducedMotion ||
        marketPausedStateRef.current ||
        isMarketTouchingRef.current ||
        isMarketDraggingRef.current;

      if (!paused && canLoop) {
        if (
          virtualMarketScrollRef.current === null ||
          Math.abs(el.scrollLeft - virtualMarketScrollRef.current) > 3
        ) {
          virtualMarketScrollRef.current = el.scrollLeft;
        }
        let next = virtualMarketScrollRef.current - 30 * dt;
        if (marketRtlModeRef.current === 'negative') {
          const minScroll = -(2 * halfW - el.clientWidth - 40);
          if (next <= minScroll) next += halfW;
          else if (next >= -40) next -= halfW;
        } else {
          const maxScroll = 2 * halfW - el.clientWidth - 40;
          if (next <= 40) next += halfW;
          else if (next >= maxScroll) next -= halfW;
        }
        virtualMarketScrollRef.current = next;
        el.scrollLeft = next;
      } else {
        virtualMarketScrollRef.current = el.scrollLeft;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (marketTouchResumeRef.current !== null) {
        window.clearTimeout(marketTouchResumeRef.current);
      }
    };
  }, [marketDisplayItems.length, selectedCategory, searchQuery]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!isMarketDraggingRef.current) return;
      const el = marketScrollRef.current;
      if (!el) return;
      const dx = e.clientX - marketPointerStartRef.current.x;
      if (!marketPointerStartRef.current.moved && Math.abs(dx) > 6) {
        marketPointerStartRef.current.moved = true;
        marketDragMovedRef.current = true;
      }
      if (marketPointerStartRef.current.moved) {
        el.scrollLeft = marketPointerStartRef.current.scrollLeft - dx;
        virtualMarketScrollRef.current = el.scrollLeft;
      }
    };
    const onUp = () => {
      if (!isMarketDraggingRef.current) return;
      isMarketDraggingRef.current = false;
      if (marketScrollRef.current) {
        virtualMarketScrollRef.current = marketScrollRef.current.scrollLeft;
      }
      window.setTimeout(() => {
        marketDragMovedRef.current = false;
      }, 80);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const handleStepMarketCarousel = (direction: 'prev' | 'next') => {
    const el = marketScrollRef.current;
    if (!el) return;
    const step = Math.min(340, Math.max(260, Math.round(el.clientWidth * 0.72)));
    // في RTL: 'next' يتقدم لليسار (-step)، و 'prev' يعود لليمين (+step)
    const delta = direction === 'next' ? -step : step;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  // عرض هيكل تحميل أنيق أثناء التزامن الأولي قبل توفر البيانات
  if (publishedProducts.length === 0 && sponsoredAds.length === 0) {
    if (isSyncing && !hasCompletedInitialSync) {
      return (
        <section
          id="productive-families-market"
          dir="rtl"
          aria-label="جاري تحميل سوق الأسر المنتجة"
          className="py-12 sm:py-16 bg-[#faf9f6] border-t border-slate-200/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div className="h-7 w-64 max-w-full rounded-xl skeleton-shimmer" />
              <div className="h-10 w-60 rounded-xl skeleton-shimmer hidden sm:block" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs"
                >
                  <div className="w-full aspect-[4/3] skeleton-shimmer" />
                  <div className="p-4 space-y-3">
                    <div className="h-4 w-28 rounded-md skeleton-shimmer" />
                    <div className="h-5 w-4/5 rounded-lg skeleton-shimmer" />
                    <div className="h-3.5 w-full rounded-md skeleton-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }
    return null;
  }

  const renderSponsoredAdCard = (ad: Advertisement, cardKey: string, isClone = false) => {
    const safeHref = getSafeAdTargetHref(ad.target_url);
    const isInternal = Boolean(safeHref && (safeHref.startsWith('/') || safeHref.startsWith('#')));

    const handleMarketAdClick = (e: React.MouseEvent) => {
      if (marketDragMovedRef.current) {
        e.preventDefault();
        return;
      }
      adEngine.recordClick(ad.id);
      if (isInternal && safeHref && onNavigate) {
        e.preventDefault();
        if (safeHref.startsWith('#')) {
          document.getElementById(safeHref.slice(1))?.scrollIntoView({ behavior: 'smooth' });
        } else {
          onNavigate(safeHref);
        }
      }
    };

    const cardMedia = (
      <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden flex-1 ad-sheen-overlay">
        {ad.image_url ? (
          <img
            src={ad.image_url}
            alt={ad.title}
            draggable={false}
            decoding="async"
            className="w-full h-full object-cover object-center ad-ken-burns-soft group-hover/card:scale-105 transition-transform duration-700 block"
            loading="lazy"
            onError={(e) => {
              (e.target as HTMLImageElement).src = '/logo-reform.svg';
            }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] text-white p-4 text-center text-xs font-bold">
            {ad.title}
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#05276b]/70 via-[#06328a]/25 to-transparent" />
        <div className="absolute top-2.5 right-2.5 z-10">
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-amber-50/95 text-amber-900 shadow-xs backdrop-blur-xs border border-amber-200 ad-badge-glow inline-block">
            إعلان ممول
          </span>
        </div>
        <div className="absolute bottom-3 right-3 left-3 z-10">
          <p className="text-xs font-bold text-white line-clamp-2 drop-shadow-xs">{ad.title}</p>
        </div>
      </div>
    );

    return (
      <article
        key={cardKey}
        aria-hidden={isClone || undefined}
        className="w-[282px] sm:w-[302px] lg:w-[316px] shrink-0 bg-white rounded-2xl border border-amber-200/90 overflow-hidden shadow-xs hover:shadow-xl hover:shadow-amber-900/10 hover:-translate-y-1.5 hover:border-amber-300 transition-all duration-300 flex flex-col group/card ad-animate-entrance ad-glow-frame select-none"
      >
        <div className="h-1 w-full bg-gradient-to-l from-[#c59b27] via-amber-400 to-[#0956e8] shrink-0" />
        {ad.type === 'html_sandbox' && ad.sandbox_html ? (
          <div className="relative flex-1 min-h-[280px]">
            <div className="absolute top-2.5 right-2.5 z-10">
              <span className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-amber-50/95 text-amber-900 shadow-xs border border-amber-200">
                إعلان ممول
              </span>
            </div>
            <iframe
              srcDoc={ad.sandbox_html}
              sandbox="allow-scripts"
              title={ad.title}
              tabIndex={isClone ? -1 : undefined}
              className="w-full h-full min-h-[280px] border-0 block"
            />
          </div>
        ) : safeHref ? (
          <a
            href={safeHref}
            target={isInternal ? undefined : '_blank'}
            rel={isInternal ? undefined : 'noopener noreferrer'}
            tabIndex={isClone ? -1 : undefined}
            onClick={handleMarketAdClick}
            aria-label={ad.title}
            className="flex-1 flex flex-col cursor-pointer"
          >
            {cardMedia}
          </a>
        ) : (
          cardMedia
        )}
      </article>
    );
  };

  const renderPublicProductCard = (product: Product, cardKey: string, isClone = false) => {
    const fam = familyMap.get(product.family_id);
    const brand = fam?.brandName || product.family_name || 'أسرة منتجة معتمدة';
    const city = fam?.city || 'الجمهورية اليمنية';
    const avatarUrl = fam?.avatarUrl || '';
    const showPrice = product.show_price !== false;
    const showStock = product.show_stock !== false;
    const currencyLabel = getCurrencyShortLabel(product.currency);

    const likesCount = dbPhase2.getProductLikesCount(product.id);
    const isLiked = dbPhase2.isProductLikedByUser(product.id, currentUserId);
    const isJustLiked = animatingLikeId === product.id;
    const isWishlisted = wishlistProductIds.includes(product.id);
    const isJustWishlisted = animatingWishlistId === product.id;
    const ratingSummary = dbPhase2.getProductRatingSummary(product.id, currentUserId);
    const buyerPhotosCount = dbPhase2.getProductCustomerPhotos(product.id).length;

    const handleCardOpen = () => {
      if (marketDragMovedRef.current) return;
      handleOpenProductModal(product);
    };

    return (
      <article
        key={cardKey}
        aria-hidden={isClone || undefined}
        className="w-[282px] sm:w-[302px] lg:w-[316px] shrink-0 bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs hover:shadow-xl hover:shadow-[#04194a]/10 hover:-translate-y-1 hover:border-[#c59b27]/60 transition-all duration-300 flex flex-col justify-between group/card select-none"
      >
        <div>
          {/* شريط الهوية العلوي الفاخر */}
          <div className="h-1 w-full bg-gradient-to-l from-[#06328a] via-[#0956e8] to-[#c59b27]" />

          {/* إطار الصورة الرئيسي */}
          <div
            onClick={handleCardOpen}
            className="relative aspect-[4/3] w-full bg-slate-100 border-b border-slate-100 overflow-hidden cursor-pointer market-card-sheen"
          >
            <PublicProductThumbnail
              src={product.image_url}
              alt={product.name}
              className="w-full h-full object-cover object-center group-hover/card:scale-105 transition-transform duration-500"
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#05276b]/25 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#05276b]/20 to-transparent" />

            {/* شارة التصنيف */}
            <div className="absolute top-2.5 right-2.5 z-10">
              <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white/95 text-[#071433] shadow-xs backdrop-blur-xs flex items-center gap-1 max-w-[165px] truncate border border-slate-200/80">
                <Tag className="w-3 h-3 text-[#c59b27] shrink-0" />
                <span className="truncate">{normalizeProductCategoryName(product.category)}</span>
              </span>
            </div>

            {/* زر الحفظ في المفضلة */}
            <button
              type="button"
              tabIndex={isClone ? -1 : undefined}
              onClick={(e) => handleToggleWishlist(e, product)}
              title={isWishlisted ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
              aria-label={isWishlisted ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
              className={`absolute top-2.5 left-2.5 z-10 w-9 h-9 rounded-xl flex items-center justify-center shadow-xs backdrop-blur-xs border transition cursor-pointer ${
                isWishlisted
                  ? 'bg-[#c59b27] text-white border-[#a07c1b] shadow-amber-900/20'
                  : 'bg-white/95 text-slate-500 border-slate-200/90 hover:text-[#c59b27] hover:border-amber-300'
              } ${isJustWishlisted ? 'animate-pop' : ''}`}
            >
              <Bookmark className={`w-4 h-4 ${isWishlisted ? 'fill-white' : ''}`} />
            </button>

            {/* مؤشرات المخزون المنخفض وصور تجارب العملاء */}
            {(showStock && product.stock <= 3 && product.stock > 0) || buyerPhotosCount > 0 ? (
              <div className="absolute bottom-2.5 right-2.5 left-2.5 z-10 flex items-center justify-between gap-1.5 pointer-events-none">
                {showStock && product.stock <= 3 && product.stock > 0 ? (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/95 text-white shadow-xs">
                    متبقي {product.stock} فقط
                  </span>
                ) : (
                  <span />
                )}

                {buyerPhotosCount > 0 && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#06328a]/85 text-white shadow-xs backdrop-blur-xs inline-flex items-center gap-1 tabular-nums">
                    <Camera className="w-3 h-3 text-amber-300" />
                    <span>{buyerPhotosCount}</span>
                  </span>
                )}
              </div>
            ) : null}
          </div>
        </div>

        {/* محتوى البطاقة وبيانات التفاعل والطلب */}
        <div className="p-4 flex-1 flex flex-col justify-between gap-3 bg-white">
          <div>
            {/* هوية الأسرة المنتجة والمدينة */}
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <PublicFamilyAvatar name={brand} avatarUrl={avatarUrl} />
                <span className="font-bold text-[#0956e8] truncate">{brand}</span>
              </div>
              <span className="flex items-center gap-1 text-slate-400 shrink-0 max-w-[105px]">
                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="truncate">{city}</span>
              </span>
            </div>

            {/* اسم المنتج */}
            <h3
              onClick={handleCardOpen}
              className="text-[15px] font-extrabold text-[#071433] group-hover/card:text-[#0956e8] transition-colors line-clamp-1 cursor-pointer leading-snug"
            >
              {product.name}
            </h3>

            {/* وصف موجز */}
            <p
              onClick={handleCardOpen}
              className="text-xs text-slate-500 line-clamp-2 min-h-[38px] mt-1 leading-relaxed cursor-pointer"
            >
              <RichTextTokens
                text={product.description || 'منتج ريادي تم إعداده بجودة وحرفية عالية لدعم الدخل الأسري المستقل.'}
                onNavigate={onNavigate}
              />
            </p>
          </div>

          <div className="space-y-2.5">
            {/* شريط التقييم الذهبي والإعجاب التفاعلي */}
            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                tabIndex={isClone ? -1 : undefined}
                onClick={handleCardOpen}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-[#a07c1b] transition cursor-pointer shrink-0 tabular-nums"
                title="عرض وإضافة التقييم الذهبي"
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    ratingSummary.count > 0 ? 'fill-[#c59b27] text-[#c59b27]' : 'text-amber-400'
                  }`}
                />
                {ratingSummary.count > 0 ? (
                  <>
                    <span className="font-black text-[#071433]">{ratingSummary.average.toFixed(1)}</span>
                    <span className="text-[10px] text-slate-400 font-normal">({ratingSummary.count})</span>
                  </>
                ) : (
                  <span className="text-[10px] text-slate-500 font-semibold">قيّم المنتج</span>
                )}
              </button>

              <button
                type="button"
                tabIndex={isClone ? -1 : undefined}
                onClick={(e) => handleToggleLike(e, product)}
                title={isLiked ? 'إلغاء الإعجاب' : 'إعجاب بالمنتج'}
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer select-none shrink-0 tabular-nums ${
                  isLiked
                    ? 'bg-rose-50 border-rose-200 text-rose-600 shadow-2xs'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-rose-50/70 hover:border-rose-200 hover:text-rose-600'
                }`}
              >
                {isJustLiked && (
                  <span className="absolute inset-0 rounded-full border-2 border-rose-400 animate-heart-ring pointer-events-none" />
                )}
                <Heart
                  className={`w-3.5 h-3.5 transition-colors ${
                    isLiked ? 'fill-rose-500 text-rose-500' : 'text-slate-400'
                  } ${isJustLiked ? 'animate-heart-pop' : ''}`}
                />
                <span>{likesCount}</span>
                {isJustLiked && (
                  <Sparkles className="w-3 h-3 text-rose-500 animate-ping pointer-events-none" />
                )}
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <section
      id="productive-families-market"
      dir="rtl"
      className="py-12 sm:py-16 bg-[#faf9f6] border-t border-slate-200/80 relative overflow-hidden"
    >
      {/* لمسات إضاءة خلفية ناعمة متناسقة مع الهوية */}
      <div className="pointer-events-none absolute inset-0 editorial-light-grid opacity-70" />
      <div className="pointer-events-none absolute -top-24 right-1/4 w-72 h-72 rounded-full bg-[#0956e8]/[0.03] blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 left-1/4 w-72 h-72 rounded-full bg-[#c59b27]/[0.05] blur-3xl" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* رأس القسم وشريط البحث */}
        <div className="mb-6 space-y-5">
          <div className="pb-4 border-b border-slate-200/80 flex items-center justify-between gap-3">
            <div className="min-w-0 text-right flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#04194a] text-[#e5b842] flex items-center justify-center shadow-sm border border-[#c59b27]/40 shrink-0">
                <Store className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  {(() => {
                    const heading = resolveHomeSectionTitle(
                      siteSettings?.value,
                      'productive_families',
                      'سوق الاجتماعية'
                    );
                    return (
                      <h2
                        className="text-lg sm:text-2xl font-black text-[#071433] tracking-tight"
                        style={heading.style}
                      >
                        {heading.text}
                      </h2>
                    );
                  })()}
                </div>
                <div className="flex items-center gap-1 mt-1.5">
                  <span className="w-8 h-0.5 rounded-full bg-[#0956e8]" />
                  <span className="w-3.5 h-0.5 rounded-full bg-[#c59b27]" />
                </div>
              </div>
            </div>

            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/market')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[#071433] hover:text-white bg-white hover:bg-[#0956e8] border border-slate-200 hover:border-[#0956e8] shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>المزيد</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* شريط البحث المستقل بدون أزرار أسفله */}
          <div className="relative w-full sm:w-80 lg:w-96">
            <input
              type="text"
              placeholder="ابحث عن منتج، حرفة، أو أسرة..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-10 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 rounded-xl border border-slate-200 bg-white shadow-xs focus:outline-hidden focus:ring-2 focus:ring-[#0956e8]/25 focus:border-[#0956e8] transition"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3 pointer-events-none" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="مسح البحث"
                className="absolute left-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {cartNotice && (
          <div className="mb-4 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
            <span>{cartNotice}</span>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="px-3 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
            >
              عرض السلة وإتمام الطلب
            </button>
          </div>
        )}

        {/* لوحة سلة المشتريات المجمعة وطلباتي الخاصة (داخل نفس القسم دون نوافذ أو صفحات إضافية) */}
        {isCartOpen && (
          <div className="mb-6 p-4 sm:p-6 rounded-2xl bg-white border-2 border-blue-200 shadow-sm space-y-5 text-right">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-[#0956e8]" />
                <h3 className="text-sm sm:text-base font-black text-slate-900">
                  سلة المشتريات ({cartItems.reduce((s, it) => s + it.quantity, 0)} منتج)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {cartErrorNotice && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-center justify-between gap-2">
                <span>{cartErrorNotice}</span>
                <button
                  type="button"
                  onClick={() => setCartErrorNotice(null)}
                  className="p-1 text-rose-600 hover:bg-rose-100 rounded-lg cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {cartOrderSuccess && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                <strong className="block text-sm font-black">
                  تم استلام طلبك المجمع برقم ({cartOrderSuccess.order.order_number})
                </strong>
                <p>
                  {cartOrderSuccess.syncedToCloud
                    ? 'تم توثيق الطلب وبنوده في قاعدة البيانات بنجاح.'
                    : 'تم حفظ الطلب محلياً لعدم توفر اتصال حالياً وسيُرسل تلقائياً عند عودة الشبكة.'}
                </p>
              </div>
            )}

            {cartItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                سلتك فارغة حالياً. اضغط على زر «للسلة» في أي منتج لإضافته وتجميع عدة منتجات في طلب واحد.
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-2.5">
                  {cartItems.map((item) => (
                    <div
                      key={item.product_id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 truncate">{item.product_name}</p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {item.show_price === false
                            ? 'يُحدد السعر عند التواصل'
                            : `${(item.price * item.quantity).toLocaleString('ar-SA')} ${getCurrencyShortLabel(item.currency)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUpdateCartQty(item.product_id, -1)}
                          className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                          aria-label="إنقاص الكمية"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center text-xs tabular-nums font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateCartQty(item.product_id, 1)}
                          className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                          aria-label="زيادة الكمية"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveFromCart(item.product_id)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="إزالة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-between text-xs font-black text-blue-950">
                    <span>الإجمالي الكلي للسلة:</span>
                    <span className="tabular-nums">
                      {cartItems.reduce((s, it) => s + it.price * it.quantity, 0).toLocaleString('ar-SA')}{' '}
                      {getCurrencyShortLabel(cartItems[0]?.currency)}
                    </span>
                  </div>
                </div>

                <form onSubmit={handleCheckoutCart} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <h4 className="text-xs font-black text-slate-900">إتمام الطلب المجمع</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="الاسم الكامل *"
                      value={cartCustomerName}
                      onChange={(e) => setCartCustomerName(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                    />
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      placeholder="رقم الجوال / واتساب *"
                      value={cartCustomerPhone}
                      onChange={(e) => setCartCustomerPhone(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white text-left tabular-nums"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="المحافظة وعنوان الاستلام..."
                    value={cartCustomerAddress}
                    onChange={(e) => setCartCustomerAddress(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setCartItems([])}
                      className="min-h-[44px] px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
                    >
                      تفريغ السلة
                    </button>
                    <button
                      type="submit"
                      disabled={cartSubmitting}
                      className="min-h-[44px] px-5 py-2.5 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] border border-[#c59b27]/35 rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      {cartSubmitting ? 'جاري إرسال الطلب...' : 'تأكيد وإرسال طلب السلة'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {myOwnOrders.length > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <h4 className="text-xs font-black text-slate-800">طلباتي المسجلة على هذا الجهاز/الحساب ({myOwnOrders.length})</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {myOwnOrders.slice(0, 6).map((ord) => {
                    const syncState = orderSyncMap[ord.id] || 'synced';
                    return (
                      <div key={ord.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-1.5">
                        <div className="flex items-center justify-between gap-2 font-bold">
                          <span className="tabular-nums text-blue-700">{ord.order_number}</span>
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                            {ord.status === 'delivered'
                              ? 'تم التسليم'
                              : ord.status === 'preparing'
                                ? 'قيد التجهيز'
                                : ord.status === 'cancelled'
                                  ? 'ملغي'
                                  : 'قيد المراجعة'}
                          </span>
                        </div>
                        <p className="text-slate-600">
                          {ord.items?.length || 1} منتجات · الإجمالي {Number(ord.total_amount || 0).toLocaleString('ar-SA')}{' '}
                          {getCurrencyShortLabel(ord.currency)}
                        </p>
                        <div>
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              syncState === 'failed'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : syncState === 'pending'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {syncState === 'failed'
                              ? 'فشل المزامنة'
                              : syncState === 'pending'
                                ? 'بانتظار المزامنة'
                                : 'تمت مزامنته سحابياً'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* تنبيه حماية التفاعل للزوار (توجيه أنيق لتسجيل الدخول) */}
        {authNotice && (
          <div className="mb-4 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-pop">
            <div className="flex items-center gap-2.5 text-xs font-bold text-amber-900">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <span>{authNotice}</span>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
              <button
                type="button"
                onClick={handleGoToLogin}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>تسجيل الدخول</span>
              </button>
              <button
                type="button"
                onClick={() => setAuthNotice(null)}
                className="p-1.5 text-amber-700 hover:bg-amber-100 rounded-lg transition cursor-pointer"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* تنبيه تشخيصي إذا تعذرت مزامنة الإعجاب أو المفضلة مع السحابة */}
        {syncErrorNotice && (
          <div className="mb-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 animate-pop">
            <div className="flex items-center gap-2.5 text-xs font-bold text-rose-900">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{syncErrorNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncErrorNotice(null)}
              className="p-1 text-rose-700 hover:bg-rose-100 rounded-lg transition cursor-pointer shrink-0"
              title="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* شريط التصنيفات والمفضلة + أزرار التحكم بالعرض الأفقي */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2 overflow-x-auto pb-1.5 sm:pb-0 no-scrollbar">
            {categories.map((cat) => {
              const isActive = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
                    cat.isWishlist
                      ? isActive
                        ? 'bg-[#c59b27] text-white shadow-xs shadow-amber-900/15'
                        : 'bg-amber-50/90 text-amber-900 border border-amber-200 hover:bg-amber-100/80'
                      : isActive
                        ? 'bg-gradient-to-l from-[#0956e8] to-[#063fb0] text-white shadow-xs shadow-blue-900/15'
                        : 'bg-white text-slate-700 border border-slate-200/90 hover:bg-slate-50 hover:border-blue-200'
                  }`}
                >
                  {cat.isWishlist && (
                    <Bookmark
                      className={`w-3.5 h-3.5 ${
                        isActive ? 'fill-white text-white' : 'fill-[#c59b27] text-[#c59b27]'
                      }`}
                    />
                  )}
                  <span>{cat.label}</span>
                  {cat.isWishlist && typeof cat.count === 'number' && cat.count > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-md text-[10px] tabular-nums ${
                        isActive ? 'bg-white/25 text-white' : 'bg-amber-200/80 text-amber-950'
                      }`}
                    >
                      {cat.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* شريط العرض الأفقي المتحرك أو حالة عدم وجود نتائج */}
        {marketDisplayItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-12 text-center shadow-xs">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 text-[#0956e8] flex items-center justify-center mb-4">
              {selectedCategory === 'wishlist' ? (
                <Bookmark className="w-7 h-7 text-[#c59b27]" />
              ) : (
                <ShoppingBag className="w-7 h-7" />
              )}
            </div>
            <h3 className="text-base font-bold text-[#071433] mb-1">
              {selectedCategory === 'wishlist'
                ? 'قائمة المفضلة فارغة حالياً'
                : searchQuery
                  ? 'لا توجد منتجات تطابق بحثك'
                  : 'لا توجد منتجات معروضة حالياً في هذا القسم'}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto mb-6 leading-relaxed">
              {selectedCategory === 'wishlist'
                ? 'اضغط على أيقونة الحفظ الموجودة أعلى أي منتج لإضافته إلى مفضلتك والرجوع إليه سريعاً.'
                : 'تخضع منتجات الأسر المنتجة لمعايير الجودة والتدقيق قبل إدراجها رسمياً في سوق المنصة لضمان سلامة وجودة المعروض.'}
            </p>
            {selectedCategory === 'wishlist' ? (
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl shadow-xs transition cursor-pointer"
              >
                <span>استعراض كافة المنتجات</span>
              </button>
            ) : (
              onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('/page/contact')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-[#0956e8] hover:bg-[#063fb0] rounded-xl shadow-xs transition cursor-pointer"
                >
                  <span>تسجيل أسرة منتجة في الحاضنة</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )
            )}
          </div>
        ) : marketDisplayItems.length === 1 ? (
          <div className="flex justify-start sm:justify-center overflow-x-auto no-scrollbar py-2 -mx-2 px-2">
            {marketDisplayItems[0].kind === 'ad'
              ? renderSponsoredAdCard(marketDisplayItems[0].ad, `single-${marketDisplayItems[0].key}`)
              : renderPublicProductCard(marketDisplayItems[0].product, `single-${marketDisplayItems[0].key}`)}
          </div>
        ) : (
          <div
            className="relative"
            onMouseEnter={() => setMarketHoverPaused(true)}
            onMouseLeave={() => setMarketHoverPaused(false)}
          >
            {/* تدرجات حواف ناعمة على الشاشات الأكبر */}
            <div className="hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#faf9f6] to-transparent z-10" />
            <div className="hidden sm:block pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#faf9f6] to-transparent z-10" />

            <div
              ref={marketScrollRef}
              dir="rtl"
              onTouchStart={() => {
                if (marketTouchResumeRef.current !== null) {
                  window.clearTimeout(marketTouchResumeRef.current);
                }
                isMarketTouchingRef.current = true;
              }}
              onTouchEnd={() => {
                if (marketTouchResumeRef.current !== null) {
                  window.clearTimeout(marketTouchResumeRef.current);
                }
                marketTouchResumeRef.current = window.setTimeout(() => {
                  isMarketTouchingRef.current = false;
                  if (marketScrollRef.current) {
                    virtualMarketScrollRef.current = marketScrollRef.current.scrollLeft;
                  }
                }, 550);
              }}
              onTouchCancel={() => {
                isMarketTouchingRef.current = false;
              }}
              onPointerDown={(e) => {
                if (e.pointerType !== 'mouse' || e.button !== 0 || marketDisplayItems.length <= 1) return;
                const target = e.target as HTMLElement;
                if (target.closest('button, a, input')) return;
                const el = marketScrollRef.current;
                if (!el) return;
                isMarketDraggingRef.current = true;
                marketDragMovedRef.current = false;
                marketPointerStartRef.current = {
                  x: e.clientX,
                  scrollLeft: el.scrollLeft,
                  moved: false,
                };
              }}
              onScroll={() => {
                if (marketScrollRef.current) {
                  virtualMarketScrollRef.current = marketScrollRef.current.scrollLeft;
                }
              }}
              className="flex overflow-x-auto no-scrollbar py-3 -mx-2 px-2 cursor-grab active:cursor-grabbing select-none"
              style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' }}
            >
              <div className="flex shrink-0 w-max">
                <div ref={marketHalfRef} className="flex shrink-0 items-stretch gap-4 sm:gap-5 pl-4 sm:pl-5">
                  {marketHalfTrack.map((item, idx) =>
                    item.kind === 'ad'
                      ? renderSponsoredAdCard(item.ad, `mh1-${item.key}-${idx}`, false)
                      : renderPublicProductCard(item.product, `mh1-${item.key}-${idx}`, false)
                  )}
                </div>
                <div className="flex shrink-0 items-stretch gap-4 sm:gap-5 pl-4 sm:pl-5" aria-hidden="true">
                  {marketHalfTrack.map((item, idx) =>
                    item.kind === 'ad'
                      ? renderSponsoredAdCard(item.ad, `mh2-${item.key}-${idx}`, true)
                      : renderPublicProductCard(item.product, `mh2-${item.key}-${idx}`, true)
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal القائمة الوحيدة: تفاصيل المنتج + المعرض الكامل + التقييم الذهبي + صور الشراء + نموذج الطلب */}
        {showOrderModal && selectedProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#05276b]/60 backdrop-blur-xs">
            <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 animate-scaleUp">
              {/* Header */}
              <div className="bg-gradient-to-r from-[#0956e8] via-[#0742b5] to-[#06328a] p-4 sm:p-5 text-white flex items-center justify-between sticky top-0 z-10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-white/10 shrink-0">
                    <ShoppingBag className="w-5 h-5 text-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold truncate">{selectedProduct.name}</h3>
                    <p className="text-[11px] text-slate-300 truncate">
                      {familyMap.get(selectedProduct.family_id)?.brandName || selectedProduct.family_name || 'أسرة منتجة معتمدة'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOrderModal(false)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 sm:p-6 space-y-5 text-right">
                {/* 1. عارض الصورة الكامل بدون قص (object-contain) + معرض صور العملاء المصغر */}
                <div className="space-y-2.5">
                  <div className="relative h-56 sm:h-72 bg-gradient-to-b from-slate-50 to-slate-100 rounded-2xl border border-slate-200 p-2 flex items-center justify-center overflow-hidden">
                    <PublicProductThumbnail
                      src={activeModalImage || selectedProduct.image_url}
                      alt={selectedProduct.name}
                      className="w-full h-full object-contain"
                    />

                    {/* أزرار سريعة على العارض: المفضلة + الإعجاب */}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => handleToggleWishlist(e, selectedProduct)}
                        title={wishlistProductIds.includes(selectedProduct.id) ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                        className={`w-8 h-8 rounded-xl flex items-center justify-center border shadow-xs transition cursor-pointer ${
                          wishlistProductIds.includes(selectedProduct.id)
                            ? 'bg-[#c59b27] text-white border-[#b0881c]'
                            : 'bg-white/95 text-slate-600 border-slate-200 hover:text-[#c59b27]'
                        }`}
                      >
                        <Bookmark
                          className={`w-4 h-4 ${
                            wishlistProductIds.includes(selectedProduct.id) ? 'fill-white' : ''
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleToggleLike(e, selectedProduct)}
                        className={`relative inline-flex items-center gap-1.5 px-2.5 h-8 rounded-xl text-xs font-bold border shadow-xs transition cursor-pointer ${
                          dbPhase2.isProductLikedByUser(selectedProduct.id, currentUserId)
                            ? 'bg-rose-50 border-rose-200 text-rose-600'
                            : 'bg-white/95 border-slate-200 text-slate-600 hover:text-rose-600'
                        }`}
                      >
                        {animatingLikeId === selectedProduct.id && (
                          <span className="absolute inset-0 rounded-xl border-2 border-rose-400 animate-heart-ring pointer-events-none" />
                        )}
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            dbPhase2.isProductLikedByUser(selectedProduct.id, currentUserId)
                              ? 'fill-rose-500 text-rose-500'
                              : 'text-slate-400'
                          } ${animatingLikeId === selectedProduct.id ? 'animate-heart-pop' : ''}`}
                        />
                        <span className="tabular-nums">{dbPhase2.getProductLikesCount(selectedProduct.id)}</span>
                      </button>
                    </div>
                  </div>

                  {/* شريط الصور المصغرة: الصورة الرسمية + صور الشراء المرفوعة من العملاء */}
                  {modalBuyerPhotos.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                      {selectedProduct.image_url && selectedProduct.image_url !== '/logo-reform.svg' && (
                        <button
                          type="button"
                          onClick={() => setActiveModalImage(selectedProduct.image_url)}
                          className={`w-14 h-14 rounded-xl border-2 p-0.5 bg-slate-50 shrink-0 overflow-hidden cursor-pointer transition ${
                            (activeModalImage || selectedProduct.image_url) === selectedProduct.image_url
                              ? 'border-blue-600 ring-2 ring-blue-100'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                          title="صورة المنتج الرسمية"
                        >
                          <img
                            src={selectedProduct.image_url}
                            alt={selectedProduct.name}
                            className="w-full h-full object-contain rounded-lg"
                          />
                        </button>
                      )}
                      {modalBuyerPhotos.map((ph) => (
                        <div key={ph.id} className="relative shrink-0 group/thumb">
                          <button
                            type="button"
                            onClick={() => setActiveModalImage(ph.image_url)}
                            className={`w-14 h-14 rounded-xl border-2 p-0.5 bg-slate-50 overflow-hidden cursor-pointer transition block ${
                              activeModalImage === ph.image_url
                                ? 'border-[#c59b27] ring-2 ring-amber-100'
                                : 'border-slate-200 hover:border-amber-300'
                            }`}
                            title={ph.caption || `صورة من ${ph.user_name}`}
                          >
                            <img
                              src={ph.image_url}
                              alt={ph.caption || ph.user_name}
                              className="w-full h-full object-contain rounded-lg"
                            />
                          </button>
                          {currentUserId && ph.user_id === currentUserId && (
                            <button
                              type="button"
                              onClick={() => handleDeleteOwnBuyerPhoto(ph.id)}
                              title="حذف صورتك"
                              className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-xs hover:bg-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* تفاصيل المنتج + السعر + المشاركة الاجتماعية */}
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-blue-50 border border-blue-100 text-[11px] font-bold text-blue-800">
                        <Tag className="w-3 h-3 text-amber-500" />
                        <span>{selectedProduct.category || 'منتج يدوي'}</span>
                      </span>
                      <span className="font-black text-base text-slate-900 tabular-nums">
                        {selectedProduct.show_price !== false
                          ? `${selectedProduct.price.toLocaleString('ar-SA')} ${getCurrencyShortLabel(selectedProduct.currency)}`
                          : 'السعر عند الطلب'}
                      </span>
                    </div>

                    {selectedProduct.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        <RichTextTokens text={selectedProduct.description} onNavigate={onNavigate} />
                      </p>
                    )}

                    {selectedProduct.show_social_share !== false && (
                      <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-500 inline-flex items-center gap-1 shrink-0">
                          <Share2 className="w-3 h-3 text-blue-600" />
                          <span>مشاركة:</span>
                        </span>
                        <SocialShareButtons
                          size="sm"
                          title={selectedProduct.name}
                          summary={selectedProduct.description || selectedProduct.family_name}
                          url={buildShortShareUrl('product', selectedProduct)}
                          imageUrl={selectedProduct.image_url || undefined}
                          categoryLabel={`سوق الاجتماعية | ${selectedProduct.category || 'منتج أسرة منتجة'}`}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. شاشة نجاح الطلب + رفع صور الشراء من الهاتف مباشرة */}
                {orderSuccess ? (
                  <div
                    className={`text-center py-4 px-3 rounded-2xl space-y-3 border ${
                      orderSyncedToCloud
                        ? 'bg-emerald-50/60 border-emerald-200'
                        : 'bg-amber-50/70 border-amber-200'
                    }`}
                  >
                    <div
                      className={`w-12 h-12 mx-auto rounded-full flex items-center justify-center ${
                        orderSyncedToCloud ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      <CheckCircle2 className="w-7 h-7" />
                    </div>
                    <h4 className="text-base font-bold text-slate-900">
                      {orderSyncedToCloud ? 'تم تسجيل طلبك وتوثيقه في الخادم بنجاح!' : 'تم حفظ طلبك محلياً بانتظار المزامنة'}
                    </h4>
                    <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                      رقم الطلب المرجعي:{' '}
                      <span className="tabular-nums font-bold text-blue-700">{orderSuccess.order_number}</span>
                      <br />
                      {orderSyncedToCloud
                        ? 'سيقوم منسق سوق الاجتماعية بالتواصل معك هاتفياً لتأكيد العنوان وموعد التسليم.'
                        : 'تعذر الوصول للخادم حالياً، وتم حفظ طلبك في قائمة المزامنة لإرساله فور عودة الاتصال.'}
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitOrder} className="space-y-3.5 p-3.5 rounded-2xl border border-slate-200 bg-white">
                    <h4 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <PackageCheck className="w-4 h-4 text-blue-700" />
                      <span>نموذج طلب شراء المنتج</span>
                    </h4>

                    {orderErrorNotice && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-800">
                        {orderErrorNotice}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          اسم المستلم أو المشتري *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="الاسم الثلاثي..."
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          رقم الهاتف / واتساب للتوصيل *
                        </label>
                        <input
                          type="tel"
                          required
                          dir="ltr"
                          placeholder="770000000"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-600 text-left tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        المحافظة وعنوان الاستلام / ملاحظات التوصيل
                      </label>
                      <input
                        type="text"
                        placeholder="المحافظة، الحي، أقرب معلم..."
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">الكمية المطلوبة</label>
                        <input
                          type="number"
                          min={1}
                          max={
                            selectedProduct.show_stock !== false && selectedProduct.stock > 0
                              ? selectedProduct.stock
                              : 50
                          }
                          value={orderQuantity}
                          onChange={(e) => {
                            const maxStock = selectedProduct.show_stock !== false && selectedProduct.stock > 0 ? selectedProduct.stock : 50;
                            setOrderQuantity(Math.max(1, Math.min(maxStock, parseInt(e.target.value, 10) || 1)));
                          }}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 text-center tabular-nums font-bold"
                        />
                      </div>
                      <div className="bg-blue-50 p-2 rounded-xl border border-blue-100 flex flex-col justify-center text-center min-w-0">
                        <span className="text-[10px] text-blue-700 font-bold">الإجمالي التقديري</span>
                        <span className="text-sm font-black text-blue-900 tabular-nums break-words">
                          {selectedProduct.show_price !== false
                            ? `${(selectedProduct.price * orderQuantity).toLocaleString('ar-SA')} ${getCurrencyShortLabel(selectedProduct.currency)}`
                            : 'يُحدد عند التواصل'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center justify-end gap-2">
                      {(cartItems.length > 0 || myOwnOrders.length > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowOrderModal(false);
                            setIsCartOpen(true);
                          }}
                          className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <ShoppingCart className="w-4 h-4 text-[#c59b27]" />
                          <span>عرض السلة وطلباتي ({cartItems.reduce((s, it) => s + it.quantity, 0)})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!selectedProduct.is_available || (selectedProduct.show_stock !== false && Number(selectedProduct.stock) <= 0)}
                        onClick={() => {
                          handleAddToCart(selectedProduct, orderQuantity);
                          setShowOrderModal(false);
                          setIsCartOpen(true);
                        }}
                        className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-xs font-bold text-[#0956e8] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <ShoppingCart className="w-4 h-4" />
                        <span>إضافة للسلة</span>
                      </button>
                      <button
                        type="submit"
                        disabled={orderSubmitting || !selectedProduct.is_available || (selectedProduct.show_stock !== false && Number(selectedProduct.stock) <= 0)}
                        className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50"
                      >
                        <PackageCheck className="w-4 h-4" />
                        <span>
                          {!selectedProduct.is_available || (selectedProduct.show_stock !== false && Number(selectedProduct.stock) <= 0)
                            ? 'نفد من المخزون'
                            : orderSubmitting
                              ? 'جاري التأكيد...'
                              : 'تأكيد طلب الشراء'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {/* 3. صور وتجارب العملاء بعد الشراء (الرفع المباشر من الهاتف + المعرض) */}
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-blue-700" />
                      <span>صور العملاء بعد الشراء ({modalBuyerPhotos.length})</span>
                    </h4>
                  </div>

                  {buyerPhotoError && (
                    <p className="text-[11px] font-bold text-rose-700 bg-rose-50 px-3 py-2 rounded-xl border border-rose-200">
                      {buyerPhotoError}
                    </p>
                  )}
                  {buyerPhotoSuccess && (
                    <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200">
                      {buyerPhotoSuccess}
                    </p>
                  )}

                  {!isAuthenticated ? (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                      <span className="text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>سجّل دخولك بعد الشراء لرفع صور المنتج من هاتفك ومشاركة تجربتك.</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleGoToLogin}
                        className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <LogIn className="w-3 h-3" />
                        <span>تسجيل الدخول</span>
                      </button>
                    </div>
                  ) : modalCanUploadBuyerPhoto ? (
                    <div className="p-3 rounded-xl bg-white border border-blue-200/80 space-y-2.5">
                      <input
                        type="text"
                        value={photoCaption}
                        onChange={(e) => setPhotoCaption(e.target.value)}
                        placeholder="أضف تعليقاً قصيراً عن الصورة (اختياري)..."
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                      />
                      <label className="flex items-center justify-center gap-2 p-2.5 rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/50 hover:bg-blue-50 text-blue-800 text-xs font-bold transition cursor-pointer">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadBuyerPhoto}
                          disabled={uploadingBuyerPhoto}
                          className="hidden"
                        />
                        {uploadingBuyerPhoto ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>جاري رفع الصورة من هاتفك...</span>
                          </>
                        ) : (
                          <>
                            <ImageIcon className="w-4 h-4" />
                            <span>رفع صورة حقيقية للمنتج من الهاتف</span>
                          </>
                        )}
                      </label>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      ميزة رفع الصور متاحة تلقائياً فور إتمامك لطلب شراء هذا المنتج لتوثيق تجارب العملاء الحقيقية.
                    </p>
                  )}

                  {modalBuyerPhotos.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                      {modalBuyerPhotos.map((ph) => (
                        <div
                          key={ph.id}
                          onClick={() => setActiveModalImage(ph.image_url)}
                          className="bg-white rounded-xl border border-slate-200 overflow-hidden cursor-pointer hover:border-[#c59b27] transition group/card"
                        >
                          <div className="h-24 bg-slate-50 p-1 flex items-center justify-center">
                            <img
                              src={ph.image_url}
                              alt={ph.caption || ph.user_name}
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="p-2 border-t border-slate-100 text-[10px]">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-slate-800 truncate">{ph.user_name}</span>
                              {currentUserId && ph.user_id === currentUserId && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteOwnBuyerPhoto(ph.id);
                                  }}
                                  className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                  title="حذف"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                            {ph.caption && (
                              <p className="text-slate-500 truncate mt-0.5">
                                <RichTextTokens text={ph.caption} onNavigate={onNavigate} />
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 4. نظام التقييم الذهبي التفاعلي (#c59b27) - محمي للأعضاء المسجلين */}
                <div className="p-3.5 rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/60 to-white space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <Star className="w-4 h-4 fill-[#c59b27] text-[#c59b27]" />
                      <span>التقييم الذهبي للمنتج</span>
                    </h4>
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <span className="tabular-nums font-black text-slate-900">
                        {modalRatingSummary.average > 0 ? modalRatingSummary.average.toFixed(1) : '0.0'}
                      </span>
                      <span className="text-[11px] text-slate-500">({modalRatingSummary.count} تقييم)</span>
                    </div>
                  </div>

                  {reviewErrorNotice && (
                    <p className="text-[11px] font-bold text-rose-700 bg-rose-50 px-3 py-2 rounded-xl border border-rose-200">
                      {reviewErrorNotice}
                    </p>
                  )}
                  {reviewSavedNotice && (
                    <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200">
                      {reviewSavedNotice}
                    </p>
                  )}

                  {isAuthenticated ? (
                    <form onSubmit={handleSaveGoldenRating} className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-amber-200/70">
                        <span className="text-[11px] font-bold text-slate-700">اختر تقييمك الذهبي:</span>
                        <div className="flex items-center gap-1" dir="ltr">
                          {[1, 2, 3, 4, 5].map((starVal) => {
                            const active = (hoverRating || ratingInput) >= starVal;
                            return (
                              <button
                                key={starVal}
                                type="button"
                                onMouseEnter={() => setHoverRating(starVal)}
                                onMouseLeave={() => setHoverRating(0)}
                                onClick={() => setRatingInput(starVal)}
                                className="p-0.5 transition-transform hover:scale-115 cursor-pointer"
                                aria-label={`تقييم ${starVal} نجوم`}
                              >
                                <Star
                                  className={`w-5 h-5 transition-colors ${
                                    active
                                      ? 'fill-[#c59b27] text-[#c59b27] animate-gold-star'
                                      : 'text-slate-300'
                                  }`}
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="اكتب رأيك وتجربتك باختصار (اختياري)..."
                          className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#c59b27] hover:bg-[#b0881c] transition cursor-pointer shrink-0 shadow-xs"
                        >
                          {modalRatingSummary.userReview ? 'تحديث التقييم' : 'اعتماد التقييم'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="p-3 rounded-xl bg-white border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                      <span className="text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>لضمان مصداقية التقييمات، يرجى تسجيل الدخول لإضافة تقييمك الذهبي.</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleGoToLogin}
                        className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <LogIn className="w-3 h-3" />
                        <span>تسجيل الدخول</span>
                      </button>
                    </div>
                  )}

                  {modalProductReviews.length > 0 && (
                    <div className="space-y-2 max-h-40 overflow-y-auto pt-1">
                      {modalProductReviews.map((rev) => (
                        <div key={rev.id} className="p-2.5 rounded-xl bg-white border border-slate-200/80 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-800">{rev.user_name}</span>
                            <div className="flex items-center gap-0.5" dir="ltr">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3 h-3 ${
                                    s <= rev.rating ? 'fill-[#c59b27] text-[#c59b27]' : 'text-slate-200'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          {rev.comment && (
                            <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                              <RichTextTokens text={rev.comment} onNavigate={onNavigate} />
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* زر إغلاق أسفل النافذة */}
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setShowOrderModal(false)}
                    className="px-5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                  >
                    إغلاق ومتابعة التصفح
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
