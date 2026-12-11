/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * متجر وسوق الاجتماعية للأسر المنتجة المستقل (/market, /store)
 * الهوية الرسمية: الاجتماعية | #0956e8 · #04194a · #c59b27
 */

import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Store,
  Search,
  ShoppingCart,
  Heart,
  Star,
  Plus,
  Minus,
  Trash2,
  X,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Package,
} from 'lucide-react';
import { dbPhase2 } from '../../services/db_phase2';
import { authService } from '../../services/auth';
import { usePhase2Data } from '../../hooks/usePhase2Data';
import { Product, ProductCurrency } from '../../types/phase2';
import { filterMarketCatalog } from '../../utils/publicPortalsHelpers';
import { getStableShareId } from '../../utils/shareLinks';

const MARKET_CART_KEY = 'al_ijtimaiah_market_cart';
const MY_MARKET_ORDERS_KEY = 'al_ijtimaiah_my_market_order_ids';

interface CartItem {
  product_id: string;
  product_name: string;
  quantity: number;
  price: number;
  currency?: ProductCurrency;
  show_price?: boolean;
}

function getCurrencyLabel(currency?: ProductCurrency): string {
  if (currency === 'SAR') return 'ر.س';
  if (currency === 'USD') return '$';
  return 'ر.ي';
}

interface MarketStorePageProps {
  onNavigate: (path: string) => void;
}

export const MarketStorePage: React.FC<MarketStorePageProps> = ({ onNavigate }) => {
  const { isSyncing, hasCompletedInitialSync } = usePhase2Data();
  const [products, setProducts] = useState(() => dbPhase2.getProducts());
  const [families, setFamilies] = useState(() => dbPhase2.getProductiveFamilies());
  const [marketConfig, setMarketConfig] = useState(() => dbPhase2.getProductiveMarketConfig());

  const [category, setCategory] = useState('all');
  const [familyId, setFamilyId] = useState('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured');
  const [query, setQuery] = useState('');

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(MARKET_CART_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [cartToast, setCartToast] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState(() => authService.getState().user?.full_name || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutSuccess, setCheckoutSuccess] = useState<{
    orderNumber: string;
    syncedToCloud: boolean;
  } | null>(null);

  const currentUserId = authService.getState().user?.id;

  useEffect(() => {
    const syncStore = () => {
      setProducts(dbPhase2.getProducts());
      setFamilies(dbPhase2.getProductiveFamilies());
      setMarketConfig(dbPhase2.getProductiveMarketConfig());
    };
    window.addEventListener('al_ijtimaiah_p2_updated', syncStore);
    return () => window.removeEventListener('al_ijtimaiah_p2_updated', syncStore);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(MARKET_CART_KEY, JSON.stringify(cartItems));
    } catch {}
  }, [cartItems]);

  const categories = useMemo(() => {
    const configured = (marketConfig.product_categories || []).map((c) => c.name).filter(Boolean);
    const dynamic = products.map((p) => (p.category || '').trim()).filter(Boolean);
    return Array.from(new Set([...configured, ...dynamic]));
  }, [marketConfig.product_categories, products]);

  const familyNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of families) {
      map.set(f.id, f.representative_name || f.family_code);
    }
    return map;
  }, [families]);

  const catalog = useMemo(
    () =>
      filterMarketCatalog({
        products,
        families,
        category,
        familyId,
        query,
        sortBy,
      }),
    [products, families, category, familyId, query, sortBy]
  );

  const totalBagCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const totalBagAmount = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + (item.show_price === false ? 0 : item.price * item.quantity),
        0
      ),
    [cartItems]
  );

  const handleAddToCart = (product: Product) => {
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.product_id === product.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          product_id: product.id,
          product_name: product.name,
          quantity: 1,
          price: Number(product.price || 0),
          currency: product.currency || 'YER',
          show_price: product.show_price !== false,
        },
      ];
    });
    setCartToast(`تمت إضافة «${product.name}» إلى سلة المشتريات`);
    window.setTimeout(() => setCartToast(null), 3200);
  };

  const handleUpdateQty = (productId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.product_id === productId
            ? { ...item, quantity: Math.max(0, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleToggleLike = async (product: Product) => {
    if (!currentUserId) {
      onNavigate('/login');
      return;
    }
    await dbPhase2.toggleProductLikeAsync(product.id, currentUserId);
    setProducts(dbPhase2.getProducts());
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) return;
    setCheckoutLoading(true);
    setCheckoutError(null);

    try {
      const primaryCurrency = cartItems[0]?.currency || 'YER';
      const result = await dbPhase2.createProductOrderAsync({
        user_id: currentUserId,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_address: customerAddress,
        currency: primaryCurrency,
        items: cartItems.map((it) => ({
          product_id: it.product_id,
          product_name: it.product_name,
          quantity: it.quantity,
          price: it.price,
          currency: it.currency,
        })),
      });

      try {
        const existingIds: string[] = JSON.parse(
          localStorage.getItem(MY_MARKET_ORDERS_KEY) || '[]'
        );
        existingIds.unshift(result.order.id);
        localStorage.setItem(MY_MARKET_ORDERS_KEY, JSON.stringify(existingIds.slice(0, 30)));
      } catch {}

      setCheckoutSuccess({
        orderNumber: result.order.order_number,
        syncedToCloud: result.syncedToCloud,
      });
      setCartItems([]);
      setCustomerPhone('');
      setCustomerAddress('');
    } catch (err: any) {
      setCheckoutError(err?.message || 'تعذر إتمام الطلب، يرجى التحقق من البيانات.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  return (
    <main dir="rtl" className="min-h-[75vh] bg-slate-50 text-slate-900">
      {/* Storefront Masthead */}
      <section className="bg-gradient-to-br from-[#0b56e8] via-[#083494] to-[#04194a] text-white py-8 sm:py-14 border-b border-blue-400/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6">
          <div className="space-y-2.5 max-w-2xl min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#e5b842]">
              <Store className="w-4 h-4 shrink-0" />
              <span>تمكين اقتصادي ومنتجات حرفية بأعلى جودة</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight sm:leading-snug break-words [text-wrap:balance]">
              سوق الاجتماعية للأسر المنتجة
            </h1>
            <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed">
              تسوّق مباشرة من منتجات الأسر المنتجة المعتمدة في التمكين الاقتصادي والحرف التقليدية والمنتجات الغذائية.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-2xl bg-[#e5b842] hover:bg-amber-300 text-[#04194a] text-xs font-black shadow-lg cursor-pointer transition-colors"
            >
              <ShoppingCart className="w-4 h-4 shrink-0" />
              <span>سلة المشتريات</span>
              <span className="px-2 py-0.5 rounded-lg bg-[#04194a] text-white tabular-nums">
                {totalBagCount.toLocaleString('ar-SA')}
              </span>
            </button>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
        {/* Search & Filter Row */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-3.5">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث عن منتج أو أسرة..."
                aria-label="بحث في منتجات السوق"
                className="w-full pr-10 pl-9 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#0956e8]/25 focus:border-[#0956e8]"
              />
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3 pointer-events-none" />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              {families.length > 0 && (
                <select
                  value={familyId}
                  onChange={(e) => setFamilyId(e.target.value)}
                  aria-label="تصفية حسب الأسرة المنتجة"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 outline-hidden cursor-pointer"
                >
                  <option value="all">كل الأسر المنتجة</option>
                  {families.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.representative_name || f.family_code}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'featured' | 'price_asc' | 'price_desc')}
                aria-label="ترتيب المنتجات"
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 outline-hidden cursor-pointer"
              >
                <option value="featured">الأحدث</option>
                <option value="price_asc">السعر: من الأقل للأعلى</option>
                <option value="price_desc">السعر: من الأعلى للأقل</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                category === 'all'
                  ? 'bg-[#0956e8] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:text-[#0956e8]'
              }`}
            >
              جميع المنتجات ({catalog.length.toLocaleString('ar-SA')})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-[#0956e8] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:text-[#0956e8]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {cartToast && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center justify-between gap-3">
            <span>{cartToast}</span>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer shrink-0"
            >
              فتح السلة
            </button>
          </div>
        )}

        {/* 3-Column Product Catalog */}
        {isSyncing && !hasCompletedInitialSync && products.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="bg-white rounded-2xl border border-slate-200 overflow-hidden p-4 space-y-3">
                <div className="aspect-[4/3] rounded-xl skeleton-shimmer" />
                <div className="h-4 w-28 rounded-md skeleton-shimmer" />
                <div className="h-5 w-4/5 rounded-lg skeleton-shimmer" />
              </div>
            ))}
          </div>
        ) : catalog.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-12 text-center space-y-3">
            <Package className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-base font-black text-[#071433]">لا توجد منتجات متاحة حالياً</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              لم يتم العثور على منتجات مطابقة لمعايير التصفية الحالية.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
            {catalog.map((product) => {
              const famLabel =
                familyNameMap.get(product.family_id) || product.family_name || 'أسرة منتجة';
              const showPrice = product.show_price !== false;
              const likesCount = dbPhase2.getProductLikesCount(product.id);
              const isLiked = dbPhase2.isProductLikedByUser(product.id, currentUserId);
              const ratingSummary = dbPhase2.getProductRatingSummary(product.id, currentUserId);
              const productRoute = `/product/${getStableShareId(product)}`;

              return (
                <article
                  key={product.id}
                  className="group bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full bg-slate-50 overflow-hidden border-b border-slate-100">
                      {product.image_url ? (
                        <button
                          type="button"
                          onClick={() => onNavigate(productRoute)}
                          className="w-full h-full block cursor-pointer"
                        >
                          <img
                            src={product.image_url}
                            alt={product.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                          />
                        </button>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-slate-100">
                          <Store className="w-10 h-10 text-slate-300" />
                        </div>
                      )}
                    </div>

                    <div className="p-5 space-y-2.5 text-right">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-bold text-[#0956e8] truncate">
                          {product.category || 'منتجات الأسر'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{famLabel}</span>
                      </div>

                      <h2 className="text-base font-black text-[#071433] leading-snug line-clamp-1">
                        <button
                          type="button"
                          onClick={() => onNavigate(productRoute)}
                          className="hover:text-[#0956e8] transition-colors text-right cursor-pointer"
                        >
                          {product.name}
                        </button>
                      </h2>

                      {product.description && (
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {product.description}
                        </p>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-sm sm:text-base font-black text-[#071433] tabular-nums">
                          {showPrice
                            ? `${Number(product.price || 0).toLocaleString('ar-SA')} ${getCurrencyLabel(product.currency)}`
                            : 'السعر عند التواصل'}
                        </span>

                        <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                          {ratingSummary.count > 0 && (
                            <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                              <Star className="w-3.5 h-3.5 fill-[#c59b27] text-[#c59b27]" />
                              <span>{ratingSummary.average.toFixed(1)}</span>
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleLike(product)}
                            aria-label={`إعجاب بمنتج ${product.name}`}
                            className={`inline-flex items-center gap-1 font-bold cursor-pointer ${
                              isLiked ? 'text-rose-600' : 'text-slate-500 hover:text-rose-600'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-rose-500' : ''}`} />
                            <span>{likesCount.toLocaleString('ar-SA')}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleAddToCart(product)}
                      className="flex-1 min-w-[120px] py-2.5 px-4 rounded-xl bg-[#0956e8] hover:bg-[#063fb0] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5 text-[#e5b842]" />
                      <span>أضف للسلة</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate(productRoute)}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <span>التفاصيل</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Slide-Over Cart & Checkout Drawer */}
      {cartOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label="سلة المشتريات وإتمام الطلب"
            className="fixed inset-0 z-50 flex justify-end"
            onClick={() => setCartOpen(false)}
          >
            <div className="fixed inset-0 bg-[#04194a]/60 backdrop-blur-xs" aria-hidden="true" />
            <aside
              className="relative z-10 w-full max-w-md h-full bg-white shadow-2xl flex flex-col justify-between text-right"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-[#0956e8]" />
                  <h2 className="text-base font-black text-[#071433]">
                    سلة المشتريات ({totalBagCount.toLocaleString('ar-SA')})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  aria-label="إغلاق السلة"
                  className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {checkoutSuccess && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1.5">
                    <div className="flex items-center gap-2 font-black text-sm">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>تم تأكيد الطلب #{checkoutSuccess.orderNumber}</span>
                    </div>
                    <p>
                      {checkoutSuccess.syncedToCloud
                        ? 'تم توثيق الطلب في قاعدة البيانات وسيتواصل معك فريق التنسيق لتأكيد التوصيل.'
                        : 'تم حفظ الطلب محلياً وسيتم إرساله للخادم فور عودة الاتصال.'}
                    </p>
                  </div>
                )}

                {cartItems.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <ShoppingCart className="w-10 h-10 text-slate-300 mx-auto" />
                    <p className="text-xs font-bold text-slate-600">سلتك فارغة حالياً</p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-3">
                      {cartItems.map((item) => (
                        <div
                          key={item.product_id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-black text-[#071433] truncate">
                              {item.product_name}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              {item.show_price === false
                                ? 'يُحدد السعر عند التواصل'
                                : `${(item.price * item.quantity).toLocaleString('ar-SA')} ${getCurrencyLabel(item.currency)}`}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.product_id, -1)}
                              aria-label={`إنقاص كمية ${item.product_name}`}
                              className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-6 text-center text-xs font-black tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.product_id, 1)}
                              aria-label={`زيادة كمية ${item.product_name}`}
                              className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.product_id, -item.quantity)}
                              aria-label={`حذف ${item.product_name}`}
                              className="w-7 h-7 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="p-4 rounded-xl bg-slate-100 flex items-center justify-between text-sm font-black text-[#071433]">
                      <span>الإجمالي التقديري</span>
                      <span className="tabular-nums">
                        {totalBagAmount.toLocaleString('ar-SA')}{' '}
                        {getCurrencyLabel(cartItems[0]?.currency)}
                      </span>
                    </div>

                    <form onSubmit={handleSubmitOrder} className="space-y-3 border-t border-slate-200 pt-4 text-xs">
                      {checkoutError && (
                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{checkoutError}</span>
                        </div>
                      )}
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">اسم المستلم *</label>
                        <input
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="الاسم الكامل"
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">رقم الجوال *</label>
                        <input
                          type="tel"
                          required
                          dir="ltr"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="+967 ..."
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-hidden tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">عنوان التوصيل *</label>
                        <input
                          type="text"
                          required
                          value={customerAddress}
                          onChange={(e) => setCustomerAddress(e.target.value)}
                          placeholder="المحافظة / الحي / المعلم القريب"
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-[#0956e8] outline-hidden"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={checkoutLoading}
                        className="w-full py-3 rounded-xl bg-[#0956e8] hover:bg-[#063fb0] text-white font-black text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {checkoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{checkoutLoading ? 'جاري تسجيل الطلب...' : 'إرسال وتأكيد الطلب'}</span>
                      </button>
                    </form>
                  </>
                )}
              </div>
            </aside>
          </div>,
          document.body
        )}
    </main>
  );
};
