/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * سوق الاجتماعية والأسر المنتجة - منصة الاجتماعية (المرحلة الثانية)
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

import React, { useState } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  ShoppingBag,
  Store,
  Eye,
  EyeOff,
  Package,
  CheckCircle2,
  Clock,
  XCircle,
  Phone,
  MapPin,
  Upload,
  Loader2,
  Settings2,
  Check,
  X,
  Image as ImageIcon,
  Heart,
  Star,
  Share2,
  Camera,
} from 'lucide-react';
import { ConfirmationModal } from '../../components/ConfirmationModal';
import {
  dbPhase2,
  PRODUCT_CURRENCIES,
  getCurrencyShortLabel,
  normalizeProductCategoryName,
} from '../../services/db_phase2';
import {
  ProductiveFamily,
  Product,
  ProductOrder,
  ProductCurrency,
  ProductiveMarketConfig,
} from '../../types/phase2';
import { EmptyState } from '../../components/EmptyState';
import { authService } from '../../services/auth';

const TRAINING_STATUS_LABELS: Record<ProductiveFamily['training_status'], { label: string; color: string }> = {
  enrolled: { label: 'في مرحلة التأهيل', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  graduated: { label: 'مؤهلة ومعتمدة', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  advanced: { label: 'متقدمة واحترافية', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  under_review: { label: 'قيد المراجعة', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  suspended: { label: 'موقوفة مؤقتاً', color: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const ORDER_STATUS_LABELS: Record<ProductOrder['status'], { label: string; color: string; icon: React.ElementType }> = {
  pending: { label: 'معلق', color: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock },
  preparing: { label: 'قيد التجهيز', color: 'bg-blue-50 text-blue-700 border-blue-200', icon: Package },
  delivered: { label: 'تم التسليم', color: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 },
  cancelled: { label: 'ملغى', color: 'bg-rose-50 text-rose-700 border-rose-200', icon: XCircle },
};

const FamilyAvatarBadge: React.FC<{
  name: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ name, avatarUrl, size = 'md' }) => {
  const [imgError, setImgError] = useState(false);

  React.useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 text-sm'
      : size === 'lg'
      ? 'w-16 h-16 text-2xl'
      : 'w-11 h-11 text-base';

  const cleanUrl = avatarUrl?.trim() || '';
  const hasValidImg = cleanUrl.length > 0 && cleanUrl !== '/logo-reform.svg' && !imgError;
  const firstChar = (name || 'أ').trim().charAt(0) || 'أ';

  if (hasValidImg) {
    return (
      <div className={`${sizeClass} rounded-2xl overflow-hidden shrink-0 border-2 border-blue-100 bg-slate-100 shadow-xs`}>
        <img
          src={cleanUrl}
          alt={name}
          className="w-full h-full object-cover"
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-2xl shrink-0 bg-gradient-to-br from-[#0956e8] via-[#0742b5] to-[#06328a] text-white font-black flex items-center justify-center shadow-xs border-2 border-amber-400/70 select-none`}
      title={name}
    >
      {firstChar}
    </div>
  );
};

export const ProductiveFamiliesAdminView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'families' | 'products' | 'orders'>('families');
  const [families, setFamilies] = useState<ProductiveFamily[]>(() => dbPhase2.getProductiveFamilies());
  const [products, setProducts] = useState<Product[]>(() => dbPhase2.getProducts());
  const [orders, setOrders] = useState<ProductOrder[]>(() => dbPhase2.getProductOrders());
  const [marketConfig, setMarketConfig] = useState<ProductiveMarketConfig>(() => dbPhase2.getProductiveMarketConfig());

  // Modals
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [editingFamily, setEditingFamily] = useState<ProductiveFamily | null>(null);
  const [selectedFamily, setSelectedFamily] = useState<ProductiveFamily | null>(null);

  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<ProductOrder | null>(null);

  // Family Form State
  const [repName, setRepName] = useState('');
  const [specialty, setSpecialty] = useState('حرف يدوية وخياطة');
  const [familyPhone, setFamilyPhone] = useState('');
  const [familyLocation, setFamilyLocation] = useState('أمانة العاصمة (صنعاء)');
  const [familyAvatarUrl, setFamilyAvatarUrl] = useState('');
  const [uploadingFamilyAvatar, setUploadingFamilyAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [trainingStatus, setTrainingStatus] = useState<ProductiveFamily['training_status']>('enrolled');

  // Inline Config Managers inside Family Modal
  const [showSpecialtiesMgr, setShowSpecialtiesMgr] = useState(false);
  const [newSpecialtyName, setNewSpecialtyName] = useState('');
  const [editingSpecId, setEditingSpecId] = useState<string | null>(null);
  const [editingSpecText, setEditingSpecText] = useState('');

  const [showGovsMgr, setShowGovsMgr] = useState(false);
  const [newGovName, setNewGovName] = useState('');
  const [editingGovId, setEditingGovId] = useState<string | null>(null);
  const [editingGovText, setEditingGovText] = useState('');

  // Product Form State
  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodPrice, setProdPrice] = useState<number>(50);
  const [prodCurrency, setProdCurrency] = useState<ProductCurrency>('SAR');
  const [prodShowPrice, setProdShowPrice] = useState<boolean>(true);
  const [prodStock, setProdStock] = useState<number>(10);
  const [prodShowStock, setProdShowStock] = useState<boolean>(true);
  const [prodShowShare, setProdShowShare] = useState<boolean>(true);
  const [prodCategory, setProdCategory] = useState('أغذية وحلويات');
  const [prodFamilyId, setProdFamilyId] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodExtraImages, setProdExtraImages] = useState<string[]>([]);
  const [newExtraImageUrl, setNewExtraImageUrl] = useState('');
  const [uploadingProdImg, setUploadingProdImg] = useState(false);
  const [prodImgError, setProdImgError] = useState<string | null>(null);

  // Inline Category Manager inside Product Modal
  const [showCategoriesMgr, setShowCategoriesMgr] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatText, setEditingCatText] = useState('');
  const [isSavingFamily, setIsSavingFamily] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [statusToast, setStatusToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const showToast = (text: string, isError = false) => {
    setStatusToast({ text, isError });
    window.setTimeout(() => {
      setStatusToast((prev) => (prev?.text === text ? null : prev));
    }, 6500);
  };

  const canManage =
    authService.hasRole('super_admin') ||
    authService.hasRole('platform_manager') ||
    authService.hasRole('division_director');

  const refreshAll = () => {
    setFamilies(dbPhase2.getProductiveFamilies());
    setProducts(dbPhase2.getProducts());
    setOrders(dbPhase2.getProductOrders());
    setMarketConfig(dbPhase2.getProductiveMarketConfig());
  };

  React.useEffect(() => {
    const handleUpdate = () => {
      refreshAll();
    };
    window.addEventListener('al_ijtimaiah_p2_updated', handleUpdate);
    dbPhase2.syncAllFromSupabase().then(() => refreshAll());
    return () => window.removeEventListener('al_ijtimaiah_p2_updated', handleUpdate);
  }, []);

  const visibleGovernorates = React.useMemo(
    () => marketConfig.governorates.filter((g) => g.is_visible),
    [marketConfig.governorates]
  );

  // --- إدارة التخصصات ---
  const handleAddSpecialty = () => {
    const clean = normalizeProductCategoryName(newSpecialtyName);
    if (!clean) return;
    if (marketConfig.specialties.some((s) => s.name === clean)) {
      setSpecialty(clean);
      setNewSpecialtyName('');
      return;
    }
    const next = [...marketConfig.specialties, { id: `sp-${Date.now()}`, name: clean }];
    const updated = dbPhase2.saveProductiveMarketConfig({ specialties: next });
    setMarketConfig(updated);
    setSpecialty(clean);
    setNewSpecialtyName('');
  };

  const handleSaveEditSpecialty = (id: string) => {
    const clean = normalizeProductCategoryName(editingSpecText);
    if (!clean) return;
    const oldItem = marketConfig.specialties.find((s) => s.id === id);
    const next = marketConfig.specialties.map((s) => (s.id === id ? { ...s, name: clean } : s));
    const updated = dbPhase2.saveProductiveMarketConfig({ specialties: next });
    setMarketConfig(updated);
    if (oldItem && specialty === oldItem.name) setSpecialty(clean);
    setEditingSpecId(null);
    setEditingSpecText('');
  };

  const handleDeleteSpecialty = (id: string) => {
    if (marketConfig.specialties.length <= 1) return;
    const target = marketConfig.specialties.find((s) => s.id === id);
    const next = marketConfig.specialties.filter((s) => s.id !== id);
    const updated = dbPhase2.saveProductiveMarketConfig({ specialties: next });
    setMarketConfig(updated);
    if (target && specialty === target.name) {
      setSpecialty(next[0]?.name || '');
    }
  };

  // --- إدارة المحافظات اليمنية ---
  const handleAddGovernorate = () => {
    const clean = newGovName.trim();
    if (!clean) return;
    const exists = marketConfig.governorates.find((g) => g.name === clean);
    if (exists) {
      if (!exists.is_visible) {
        handleToggleGovernorateVisibility(exists.id);
      }
      setFamilyLocation(clean);
      setNewGovName('');
      return;
    }
    const next = [...marketConfig.governorates, { id: `gov-${Date.now()}`, name: clean, is_visible: true }];
    const updated = dbPhase2.saveProductiveMarketConfig({ governorates: next });
    setMarketConfig(updated);
    setFamilyLocation(clean);
    setNewGovName('');
  };

  const handleToggleGovernorateVisibility = (id: string) => {
    const next = marketConfig.governorates.map((g) =>
      g.id === id ? { ...g, is_visible: !g.is_visible } : g
    );
    const updated = dbPhase2.saveProductiveMarketConfig({ governorates: next });
    setMarketConfig(updated);
  };

  const handleSaveEditGovernorate = (id: string) => {
    const clean = editingGovText.trim();
    if (!clean) return;
    const oldItem = marketConfig.governorates.find((g) => g.id === id);
    const next = marketConfig.governorates.map((g) => (g.id === id ? { ...g, name: clean } : g));
    const updated = dbPhase2.saveProductiveMarketConfig({ governorates: next });
    setMarketConfig(updated);
    if (oldItem && familyLocation === oldItem.name) setFamilyLocation(clean);
    setEditingGovId(null);
    setEditingGovText('');
  };

  const handleDeleteGovernorate = (id: string) => {
    if (marketConfig.governorates.length <= 1) return;
    const target = marketConfig.governorates.find((g) => g.id === id);
    const next = marketConfig.governorates.filter((g) => g.id !== id);
    const updated = dbPhase2.saveProductiveMarketConfig({ governorates: next });
    setMarketConfig(updated);
    if (target && familyLocation === target.name) {
      const firstVis = next.find((g) => g.is_visible) || next[0];
      setFamilyLocation(firstVis?.name || '');
    }
  };

  // --- إدارة تصنيفات المنتجات ---
  const handleAddCategory = () => {
    const clean = normalizeProductCategoryName(newCategoryName);
    if (!clean) return;
    if (marketConfig.product_categories.some((c) => c.name === clean)) {
      setProdCategory(clean);
      setNewCategoryName('');
      return;
    }
    const next = [...marketConfig.product_categories, { id: `cat-${Date.now()}`, name: clean }];
    const updated = dbPhase2.saveProductiveMarketConfig({ product_categories: next });
    setMarketConfig(updated);
    setProdCategory(clean);
    setNewCategoryName('');
  };

  const handleSaveEditCategory = (id: string) => {
    const clean = normalizeProductCategoryName(editingCatText);
    if (!clean) return;
    const oldItem = marketConfig.product_categories.find((c) => c.id === id);
    const next = marketConfig.product_categories.map((c) => (c.id === id ? { ...c, name: clean } : c));
    const updated = dbPhase2.saveProductiveMarketConfig({ product_categories: next });
    setMarketConfig(updated);
    if (oldItem && prodCategory === oldItem.name) setProdCategory(clean);
    setEditingCatId(null);
    setEditingCatText('');
  };

  const handleDeleteCategory = (id: string) => {
    if (marketConfig.product_categories.length <= 1) return;
    const target = marketConfig.product_categories.find((c) => c.id === id);
    const next = marketConfig.product_categories.filter((c) => c.id !== id);
    const updated = dbPhase2.saveProductiveMarketConfig({ product_categories: next });
    setMarketConfig(updated);
    if (target && prodCategory === target.name) {
      setProdCategory(next[0]?.name || '');
    }
  };

  // --- رفع صورة الأسرة من الهاتف ---
  const handleFamilyAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarError(null);
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('حجم الصورة يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setAvatarError('يرجى اختيار ملف صورة صالح.');
      return;
    }
    setUploadingFamilyAvatar(true);
    try {
      const res = await dbPhase2.uploadMediaFile(file);
      if (res.success && res.url) {
        setFamilyAvatarUrl(res.url);
      } else {
        setAvatarError(res.message || 'تعذر رفع الصورة.');
      }
    } catch {
      setAvatarError('حدث خطأ أثناء معالجة الصورة.');
    } finally {
      setUploadingFamilyAvatar(false);
      e.target.value = '';
    }
  };

  // --- رفع صورة المنتج من الهاتف ---
  const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProdImgError(null);
    if (file.size > 5 * 1024 * 1024) {
      setProdImgError('حجم الصورة يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setProdImgError('يرجى اختيار ملف صورة صالح.');
      return;
    }
    setUploadingProdImg(true);
    try {
      const res = await dbPhase2.uploadMediaFile(file);
      if (res.success && res.url) {
        setProdImageUrl(res.url);
      } else {
        setProdImgError(res.message || 'تعذر رفع صورة المنتج.');
      }
    } catch {
      setProdImgError('حدث خطأ أثناء رفع صورة المنتج.');
    } finally {
      setUploadingProdImg(false);
      e.target.value = '';
    }
  };

  const handleExtraProductImagesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setProdImgError(null);
    setUploadingProdImg(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        if (file.size > 5 * 1024 * 1024 || !file.type.startsWith('image/')) continue;
        const res = await dbPhase2.uploadMediaFile(file);
        if (res.success && res.url) {
          uploadedUrls.push(res.url);
        }
      }
      if (uploadedUrls.length > 0) {
        if (!prodImageUrl.trim()) {
          const [first, ...rest] = uploadedUrls;
          setProdImageUrl(first);
          if (rest.length > 0) {
            setProdExtraImages((prev) => Array.from(new Set([...prev, ...rest].filter((u) => u !== first))));
          }
        } else {
          setProdExtraImages((prev) =>
            Array.from(new Set([...prev, ...uploadedUrls].filter((u) => u !== prodImageUrl.trim())))
          );
        }
      } else {
        setProdImgError('يرجى اختيار ملفات صور صالحة بحد أقصى 5 ميجابايت لكل صورة.');
      }
    } catch {
      setProdImgError('حدث خطأ أثناء رفع الصور الإضافية.');
    } finally {
      setUploadingProdImg(false);
      e.target.value = '';
    }
  };

  const handleOpenFamilyModal = (family?: ProductiveFamily) => {
    setShowSpecialtiesMgr(false);
    setShowGovsMgr(false);
    setAvatarError(null);
    if (family) {
      setEditingFamily(family);
      setRepName(family.representative_name);
      setSpecialty(family.specialty || marketConfig.specialties[0]?.name || 'حرف يدوية وخياطة');
      setFamilyPhone(family.phone);
      setFamilyLocation(family.location || visibleGovernorates[0]?.name || 'أمانة العاصمة (صنعاء)');
      setFamilyAvatarUrl(family.avatar_url && family.avatar_url !== '/logo-reform.svg' ? family.avatar_url : '');
      setTrainingStatus(family.training_status);
    } else {
      setEditingFamily(null);
      setRepName('');
      setSpecialty(marketConfig.specialties[0]?.name || 'حرف يدوية وخياطة');
      setFamilyPhone('');
      setFamilyLocation(visibleGovernorates[0]?.name || 'أمانة العاصمة (صنعاء)');
      setFamilyAvatarUrl('');
      setTrainingStatus('enrolled');
    }
    setShowFamilyModal(true);
  };

  const handleSaveFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRepName = repName.trim();
    if (!cleanRepName || isSavingFamily) return;

    const isEdit = Boolean(editingFamily);
    setIsSavingFamily(true);
    try {
      const result = await dbPhase2.saveProductiveFamilyAsync({
        id: editingFamily ? editingFamily.id : undefined,
        representative_name: cleanRepName,
        specialty: specialty.trim(),
        phone: familyPhone.trim(),
        location: familyLocation.trim(),
        avatar_url: familyAvatarUrl.trim(),
        training_status: trainingStatus,
      });

      refreshAll();
      setShowFamilyModal(false);
      setEditingFamily(null);

      if (result.syncedToCloud) {
        showToast(
          isEdit
            ? `تم تحديث بيانات الأسرة "${cleanRepName}" وحفظها في قاعدة البيانات بنجاح.`
            : `تم تسجيل الأسرة "${cleanRepName}" (${result.family.family_code}) وحفظها في قاعدة البيانات بنجاح.`
        );
      } else {
        showToast(
          `تم حفظ الأسرة "${cleanRepName}" محلياً، وسيكتمل الرفع للسحابة فور توفر الاتصال${result.error ? ` (${result.error})` : ''}.`,
          true
        );
      }
    } catch (err: any) {
      showToast(err?.message || 'حدث خطأ أثناء حفظ بيانات الأسرة.', true);
    } finally {
      setIsSavingFamily(false);
    }
  };

  const handleToggleFamilyActive = async (fam: ProductiveFamily) => {
    const res = await dbPhase2.toggleFamilyActiveAsync(fam.id);
    refreshAll();
    if (selectedFamily?.id === fam.id) {
      setSelectedFamily((prev) => (prev ? { ...prev, is_active: res.is_active } : null));
    }
    if (res.syncedToCloud) {
      showToast(res.is_active ? `تم تفعيل حساب "${fam.representative_name}" في قاعدة البيانات.` : `تم إيقاف حساب "${fam.representative_name}" في قاعدة البيانات.`);
    } else if (res.error) {
      showToast(`تم تحديث حالة "${fam.representative_name}" محلياً (${res.error}).`, true);
    }
  };

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => Promise<void> | void;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {} });

  const handleDeleteFamily = (fam: ProductiveFamily) => {
    setConfirmDialog({
      isOpen: true,
      title: 'حذف ملف الأسرة المنتجة',
      message: `هل أنت متأكد من حذف ملف الأسرة "${fam.representative_name}"؟ لا يمكن التراجع عن هذا الإجراء.`,
      onConfirm: async () => {
        const res = await dbPhase2.deleteProductiveFamilyAsync(fam.id);
        refreshAll();
        if (selectedFamily?.id === fam.id) setSelectedFamily(null);
        setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        if (res.syncedToCloud) {
          showToast(`تم حذف ملف الأسرة "${fam.representative_name}" من قاعدة البيانات.`);
        } else if (res.error) {
          showToast(`تم حذف "${fam.representative_name}" محلياً بانتظار المزامنة (${res.error}).`, true);
        }
      },
    });
  };

  const handleOpenProductModal = (prod?: Product) => {
    setShowCategoriesMgr(false);
    setProdImgError(null);
    if (prod) {
      setEditingProduct(prod);
      setProdName(prod.name);
      setProdDesc(prod.description);
      setProdPrice(prod.price);
      setProdCurrency(prod.currency || 'SAR');
      setProdShowPrice(prod.show_price !== false);
      setProdStock(prod.stock);
      setProdShowStock(prod.show_stock !== false);
      setProdShowShare(prod.show_social_share !== false);
      setProdCategory(prod.category || marketConfig.product_categories[0]?.name || 'أغذية وحلويات');
      setProdFamilyId(prod.family_id);
      const primaryUrl = prod.image_url && prod.image_url !== '/logo-reform.svg' ? prod.image_url : '';
      const extras = Array.isArray(prod.images)
        ? prod.images.filter((u) => typeof u === 'string' && u.trim() && u !== '/logo-reform.svg' && u !== primaryUrl)
        : [];
      setProdImageUrl(primaryUrl);
      setProdExtraImages(extras);
      setNewExtraImageUrl('');
    } else {
      setEditingProduct(null);
      setProdName('');
      setProdDesc('');
      setProdPrice(50);
      setProdCurrency('SAR');
      setProdShowPrice(true);
      setProdStock(10);
      setProdShowStock(true);
      setProdShowShare(true);
      setProdCategory(marketConfig.product_categories[0]?.name || 'أغذية وحلويات');
      setProdFamilyId(families[0]?.id || '');
      setProdImageUrl('');
      setProdExtraImages([]);
      setNewExtraImageUrl('');
    }
    setShowProductModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProduct) return;
    const family = families.find((f) => f.id === prodFamilyId) || families[0];
    if (!family) {
      showToast('يرجى تسجيل أسرة أولاً قبل إضافة المنتجات.', true);
      return;
    }

    const cleanProdName = prodName.trim();
    if (!cleanProdName) return;
    const isEdit = Boolean(editingProduct);

    const allProductImages = Array.from(
      new Set(
        [prodImageUrl.trim(), ...prodExtraImages].filter(
          (u) => Boolean(u) && u !== '/logo-reform.svg'
        )
      )
    );

    setIsSavingProduct(true);
    try {
      const result = await dbPhase2.saveProductAsync({
        id: editingProduct ? editingProduct.id : undefined,
        family_id: family.id,
        family_name: family.representative_name,
        name: cleanProdName,
        description: prodDesc.trim(),
        price: Number(prodPrice) || 0,
        currency: prodCurrency,
        show_price: prodShowPrice,
        show_stock: prodShowStock,
        show_social_share: prodShowShare,
        stock: Number(prodStock) || 0,
        category: prodCategory.trim(),
        image_url: allProductImages[0] || '',
        images: allProductImages,
      });

      refreshAll();
      setShowProductModal(false);
      setEditingProduct(null);

      if (result.syncedToCloud) {
        showToast(
          isEdit
            ? `تم تعديل المنتج "${cleanProdName}" وحفظه في قاعدة البيانات بنجاح.`
            : `تمت إضافة المنتج "${cleanProdName}" وحفظه في قاعدة البيانات بنجاح.`
        );
      } else {
        showToast(
          `تم حفظ المنتج "${cleanProdName}" محلياً، وسيكتمل الرفع للسحابة فور توفر الاتصال${result.error ? ` (${result.error})` : ''}.`,
          true
        );
      }
    } catch (err: any) {
      showToast(err?.message || 'حدث خطأ أثناء حفظ المنتج.', true);
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleToggleProductAvailability = async (prod: Product) => {
    const res = await dbPhase2.toggleProductAvailabilityAsync(prod.id);
    refreshAll();
    if (res.syncedToCloud) {
      showToast(res.is_available ? `تم إظهار "${prod.name}" في السوق.` : `تم إخفاء "${prod.name}" من العرض العام.`);
    } else if (res.error) {
      showToast(`تم تحديث عرض "${prod.name}" محلياً (${res.error}).`, true);
    }
  };

  const handleDeleteProduct = (prod: Product) => {
    setConfirmDialog({
      isOpen: true,
      title: 'حذف المنتج',
      message: `هل أنت متأكد من حذف المنتج "${prod.name}" من سوق الاجتماعية؟`,
      onConfirm: async () => {
        const res = await dbPhase2.deleteProductAsync(prod.id);
        refreshAll();
        setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        if (res.syncedToCloud) {
          showToast(`تم حذف المنتج "${prod.name}" من قاعدة البيانات.`);
        } else if (res.error) {
          showToast(`تم حذف "${prod.name}" محلياً بانتظار المزامنة (${res.error}).`, true);
        }
      },
    });
  };

  const handleUpdateOrderStatus = async (orderId: string, newStatus: ProductOrder['status']) => {
    const res = await dbPhase2.updateProductOrderStatusAsync(orderId, newStatus);
    refreshAll();
    if (selectedOrder && selectedOrder.id === orderId) {
      setSelectedOrder((prev) => (prev ? { ...prev, status: newStatus } : null));
    }
    if (res.syncedToCloud) {
      showToast(`تم تحديث حالة الطلب إلى "${ORDER_STATUS_LABELS[newStatus].label}" ومزامنتها في قاعدة البيانات.`);
    } else {
      showToast(`تم تحديث حالة الطلب محلياً إلى "${ORDER_STATUS_LABELS[newStatus].label}"، وبانتظار تأكيد الخادم.`, true);
    }
  };

  return (
    <div className="space-y-6 text-right">
      {statusToast && (
        <div
          className={`flex items-center justify-between gap-2 px-4 py-3 rounded-2xl border text-xs font-bold shadow-xs ${
            statusToast.isError
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{statusToast.text}</span>
          <button type="button" onClick={() => setStatusToast(null)} className="p-1 opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-black text-slate-900">سوق الاجتماعية</h2>
          <p className="text-xs text-slate-500 mt-1">
            تمكين الأسر، التدريب والتأهيل، وتسويق المنتجات الحرفية والمنزلية المعتمدة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {canManage && (
            <>
              <button
                onClick={() => handleOpenFamilyModal()}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>تسجيل أسرة منتجة</span>
              </button>
              <button
                onClick={() => handleOpenProductModal()}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>إضافة منتج للسوق</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 sm:gap-2 p-1 bg-slate-200/70 rounded-xl w-full sm:w-fit overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab('families')}
          className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap ${
            activeTab === 'families' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          ملفات الأسر المسجلة ({families.length})
        </button>
        <button
          onClick={() => setActiveTab('products')}
          className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap ${
            activeTab === 'products' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          المنتجات المعروضة ({products.length})
        </button>
        <button
          onClick={() => setActiveTab('orders')}
          className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap ${
            activeTab === 'orders' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          الطلبات والمبيعات ({orders.length})
        </button>
      </div>

      {/* TAB 1: Families */}
      {activeTab === 'families' && (
        families.length === 0 ? (
          <EmptyState
            icon={Store}
            title="لا توجد أسر منتجة مسجلة حاليًا"
            description="يمكن لإدارة التمكين الاجتماعي تسجيل ملفات الأسر لبدء برامج التدريب والتأهيل وعرض المنتجات."
            actionText={canManage ? 'تسجيل أول أسرة' : undefined}
            onAction={() => handleOpenFamilyModal()}
            className="bg-white py-16"
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {families.map((fam) => {
              const famProducts = products.filter((p) => p.family_id === fam.id);
              const statusInfo = TRAINING_STATUS_LABELS[fam.training_status] || TRAINING_STATUS_LABELS.enrolled;

              return (
                <div
                  key={fam.id}
                  className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-xs transition hover:shadow-md flex flex-col justify-between ${
                    fam.is_active ? 'border-slate-200' : 'border-rose-200 bg-rose-50/20'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md" dir="ltr">
                        {fam.family_code}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap justify-end">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusInfo.color}`}>
                          {statusInfo.label}
                        </span>
                        {!fam.is_active && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-700">
                            معطلة
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 mb-3">
                      <FamilyAvatarBadge name={fam.representative_name} avatarUrl={fam.avatar_url} size="md" />
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-bold text-slate-900 truncate">{fam.representative_name}</h3>
                        <p className="text-xs text-slate-500 truncate mt-0.5">{fam.specialty}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 my-3 p-2.5 bg-slate-50 rounded-xl text-[11px]">
                      <div>
                        <span className="text-slate-400 block text-[10px]">المنتجات المعروضة</span>
                        <span className="font-bold text-slate-800">{famProducts.length} منتج</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">المبيعات المحققة</span>
                        <span className="font-bold text-emerald-700 font-mono">
                          {(fam.sales_total || 0).toLocaleString('ar-SA')}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 text-[11px] text-slate-500 flex items-center justify-between gap-2 flex-wrap">
                      <span className="flex items-center gap-1 min-w-0 truncate">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{fam.location}</span>
                      </span>
                      {fam.phone && (
                        <span className="font-mono flex items-center gap-1 shrink-0" dir="ltr">
                          <Phone className="w-3 h-3 text-slate-400" />
                          {fam.phone}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t mt-4 flex items-center justify-between gap-1 text-xs">
                    <button
                      onClick={() => setSelectedFamily(fam)}
                      className="px-2.5 py-1.5 text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>عرض وتفاصيل</span>
                    </button>

                    {canManage && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleToggleFamilyActive(fam)}
                          title={fam.is_active ? 'تعطيل الأسرة' : 'تفعيل الأسرة'}
                          className={`p-1.5 rounded-lg transition cursor-pointer ${
                            fam.is_active ? 'text-amber-600 hover:bg-amber-50' : 'text-emerald-600 hover:bg-emerald-50'
                          }`}
                        >
                          {fam.is_active ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => handleOpenFamilyModal(fam)}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                          title="تعديل بيانات الأسرة"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteFamily(fam)}
                          className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* TAB 2: Products */}
      {activeTab === 'products' && (
        products.length === 0 ? (
          <EmptyState
            icon={Package}
            title="لا توجد منتجات معروضة في سوق الاجتماعية"
            description="يمكن إضافة المنتجات الحرفية والغذائية التابعة للأسر المنتجة للترويج لها وبيعها."
            actionText={canManage ? 'إضافة منتج الآن' : undefined}
            onAction={() => handleOpenProductModal()}
            className="bg-white py-16"
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {products.map((p) => {
              const currLabel = getCurrencyShortLabel(p.currency);
              const priceVisible = p.show_price !== false;
              const stockVisible = p.show_stock !== false;

              return (
                <div
                  key={p.id}
                  className={`bg-white rounded-2xl border overflow-hidden shadow-xs flex flex-col justify-between ${
                    p.is_available ? 'border-slate-200' : 'border-rose-200 opacity-85'
                  }`}
                >
                  <div>
                    <div className="aspect-[16/10] bg-slate-100 border-b border-slate-100 flex items-center justify-center relative overflow-hidden">
                      {p.image_url && p.image_url !== '/logo-reform.svg' ? (
                        <img src={p.image_url} alt={p.name} className="w-full h-full object-cover object-center" />
                      ) : (
                        <ShoppingBag className="w-10 h-10 text-blue-600" />
                      )}
                      <span
                        className={`absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          p.is_available
                            ? p.stock > 0
                              ? 'bg-emerald-500 text-white'
                              : 'bg-amber-500 text-white'
                            : 'bg-rose-500 text-white'
                        }`}
                      >
                        {p.is_available ? (p.stock > 0 ? 'معروض ومتاح' : 'نفد المخزون') : 'مخفي عن السوق'}
                      </span>
                    </div>

                    <div className="p-4">
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-[10px] font-bold text-slate-500 truncate">{p.category}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {!priceVisible && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              السعر مخفي
                            </span>
                          )}
                          {!stockVisible && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              المخزون مخفي
                            </span>
                          )}
                        </div>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 mb-1 line-clamp-1">{p.name}</h4>
                      {p.description && (
                        <p className="text-[11px] text-slate-500 line-clamp-2 mb-2">{p.description}</p>
                      )}
                      <p className="text-[11px] text-blue-700 font-semibold mb-2 truncate">الأسرة: {p.family_name}</p>

                      {/* مؤشرات التفاعل في السوق */}
                      <div className="flex items-center gap-2.5 text-[10px] font-bold text-slate-500 mb-2">
                        <span className="inline-flex items-center gap-1 text-rose-600">
                          <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                          <span>{dbPhase2.getProductLikesCount(p.id)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <Star className="w-3 h-3 fill-[#c59b27] text-[#c59b27]" />
                          <span>{dbPhase2.getProductRatingSummary(p.id).average.toFixed(1)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Camera className="w-3 h-3 text-blue-600" />
                          <span>{dbPhase2.getProductCustomerPhotos(p.id).length}</span>
                        </span>
                      </div>

                      <div className="flex justify-between items-center pt-2 border-t text-xs">
                        <span className="font-mono font-bold text-emerald-700">
                          {p.price.toLocaleString('ar-SA')} {currLabel}
                        </span>
                        <span className="text-[10px] text-slate-400">المخزون: {p.stock} قطعة</span>
                      </div>
                    </div>
                  </div>

                  {canManage && (
                    <div className="p-3 bg-slate-50 border-t flex items-center justify-between gap-2 text-xs">
                      <button
                        onClick={() => handleToggleProductAvailability(p)}
                        className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                          p.is_available
                            ? 'text-amber-700 bg-amber-100/70 hover:bg-amber-100'
                            : 'text-emerald-700 bg-emerald-100/70 hover:bg-emerald-100'
                        }`}
                      >
                        {p.is_available ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{p.is_available ? 'إخفاء العرض' : 'إظهار بالسوق'}</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenProductModal(p)}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-white rounded-lg transition cursor-pointer"
                          title="تعديل المنتج"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p)}
                          className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      )}

      {/* TAB 3: Orders */}
      {activeTab === 'orders' && (
        orders.length === 0 ? (
          <EmptyState
            icon={Package}
            title="لا توجد طلبات شراء مسجلة حاليًا"
            description="ستظهر هنا طلبات الشراء الواردة من سوق الاجتماعية لمتابعة التوصيل والمبيعات."
            className="bg-white py-16"
          />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {/* Mobile Cards View */}
            <div className="md:hidden divide-y divide-slate-100">
              {orders.map((ord) => {
                const st = ORDER_STATUS_LABELS[ord.status] || ORDER_STATUS_LABELS.pending;
                const StatusIcon = st.icon;
                const ordCurr = getCurrencyShortLabel(ord.currency || ord.items?.[0]?.currency);

                return (
                  <div key={ord.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-blue-700" dir="ltr">
                        {ord.order_number}
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${st.color}`}>
                        <StatusIcon className="w-3 h-3" />
                        {st.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{ord.customer_name}</span>
                      <span className="font-mono font-bold text-emerald-700">
                        {ord.total_amount.toLocaleString('ar-SA')} {ordCurr}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                      <span className="truncate">
                        {ord.items && ord.items.length > 0
                          ? `${ord.items[0].product_name}${ord.items.length > 1 ? ` (+${ord.items.length - 1})` : ''}`
                          : 'منتج سوق'}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        {new Date(ord.created_at).toLocaleDateString('ar-SA')}
                      </span>
                    </div>
                    <button
                      onClick={() => setSelectedOrder(ord)}
                      className="w-full py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition cursor-pointer"
                    >
                      تفاصيل وتحديث الطلب
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                  <tr>
                    <th className="py-3.5 px-4">رقم الطلب</th>
                    <th className="py-3.5 px-4">العميل</th>
                    <th className="py-3.5 px-4">المنتجات المطلوبة</th>
                    <th className="py-3.5 px-4">إجمالي القيمة</th>
                    <th className="py-3.5 px-4">الحالة</th>
                    <th className="py-3.5 px-4">التاريخ</th>
                    <th className="py-3.5 px-4 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {orders.map((ord) => {
                    const st = ORDER_STATUS_LABELS[ord.status] || ORDER_STATUS_LABELS.pending;
                    const StatusIcon = st.icon;
                    const ordCurr = getCurrencyShortLabel(ord.currency || ord.items?.[0]?.currency);

                    return (
                      <tr key={ord.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono font-bold text-blue-700" dir="ltr">
                          {ord.order_number}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">{ord.customer_name}</td>
                        <td className="py-3 px-4 text-slate-600">
                          {ord.items && ord.items.length > 0 ? (
                            <span>
                              {ord.items[0].product_name}
                              {ord.items.length > 1 && ` (+${ord.items.length - 1} أخرى)`}
                            </span>
                          ) : (
                            'منتج سوق'
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-emerald-700">
                          {ord.total_amount.toLocaleString('ar-SA')} {ordCurr}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border ${st.color}`}>
                            <StatusIcon className="w-3 h-3" />
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-400">
                          {new Date(ord.created_at).toLocaleDateString('ar-SA')}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => setSelectedOrder(ord)}
                            className="px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"
                          >
                            تفاصيل وتحديث
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* Modal: Register / Edit Family */}
      {showFamilyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-3 sm:p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-4 sm:p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4 border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingFamily ? 'تعديل بيانات الأسرة المنتجة' : 'تسجيل أسرة منتجة جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => setShowFamilyModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveFamily} className="space-y-3.5">
              {/* صورة شخصية للأسرة + معاينة الحرف الأول */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FamilyAvatarBadge
                      name={repName || 'أسرة'}
                      avatarUrl={familyAvatarUrl}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-slate-800">
                        الصورة الشخصية أو شعار الأسرة
                      </span>
                      <span className="block text-[10px] text-slate-500 mt-0.5 leading-relaxed">
                        {familyAvatarUrl
                          ? 'صورة مخصصة للأسرة معروضة في البطاقات'
                          : 'عند عدم إرفاق صورة، يظهر الحرف الأول من الاسم تلقائياً'}
                      </span>
                    </div>
                  </div>
                </div>

                {avatarError && (
                  <p className="text-[11px] font-bold text-rose-600 bg-rose-50 px-2.5 py-1.5 rounded-xl border border-rose-200">
                    {avatarError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-xl transition cursor-pointer">
                    {uploadingFamilyAvatar ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>جاري الرفع...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        <span>{familyAvatarUrl ? 'تغيير من الهاتف' : 'رفع صورة من الهاتف'}</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFamilyAvatarUpload}
                      disabled={uploadingFamilyAvatar}
                      className="hidden"
                    />
                  </label>

                  {familyAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => setFamilyAvatarUrl('')}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>إزالة الصورة</span>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم ممثل الأسرة *</label>
                <input
                  type="text"
                  required
                  value={repName}
                  onChange={(e) => setRepName(e.target.value)}
                  placeholder="الاسم أو اسم الأسرة المنتجة..."
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>

              {/* المجالات التخصصية مع الإدارة المرنة */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">المجال الحرفي أو التخصص *</label>
                  <button
                    type="button"
                    onClick={() => setShowSpecialtiesMgr((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:text-blue-800 cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>{showSpecialtiesMgr ? 'إغلاق الإدارة' : 'إدارة التخصصات'}</span>
                  </button>
                </div>
                <select
                  required
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                >
                  {marketConfig.specialties.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                  {specialty && !marketConfig.specialties.some((s) => s.name === specialty) && (
                    <option value={specialty}>{specialty}</option>
                  )}
                </select>

                {showSpecialtiesMgr && (
                  <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newSpecialtyName}
                        onChange={(e) => setNewSpecialtyName(e.target.value)}
                        placeholder="أضف مجالاً تخصصياً جديداً..."
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddSpecialty}
                        className="px-3 py-1.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shrink-0 cursor-pointer"
                      >
                        إضافة
                      </button>
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-1.5">
                      {marketConfig.specialties.map((s) => (
                        <div key={s.id} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">
                          {editingSpecId === s.id ? (
                            <div className="flex items-center gap-1.5 flex-1 min-w-0">
                              <input
                                type="text"
                                value={editingSpecText}
                                onChange={(e) => setEditingSpecText(e.target.value)}
                                className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg border border-blue-400"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEditSpecialty(s.id)}
                                className="p-1 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSpecId(null)}
                                className="p-1 text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="font-semibold text-slate-800 truncate">{s.name}</span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSpecId(s.id);
                                    setEditingSpecText(s.name);
                                  }}
                                  className="p-1 text-slate-500 hover:text-blue-700 rounded-lg cursor-pointer"
                                  title="تعديل"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSpecialty(s.id)}
                                  disabled={marketConfig.specialties.length <= 1}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer disabled:opacity-40"
                                  title="حذف"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={familyPhone}
                    onChange={(e) => setFamilyPhone(e.target.value)}
                    placeholder="+9677xxxxxxxx"
                    className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-mono text-left"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">المحافظة / المقر</label>
                    <button
                      type="button"
                      onClick={() => setShowGovsMgr((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:text-blue-800 cursor-pointer"
                    >
                      <Settings2 className="w-3 h-3" />
                      <span>{showGovsMgr ? 'إغلاق' : 'إدارة المحافظات'}</span>
                    </button>
                  </div>
                  <select
                    value={familyLocation}
                    onChange={(e) => setFamilyLocation(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                  >
                    {visibleGovernorates.map((g) => (
                      <option key={g.id} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                    {familyLocation && !visibleGovernorates.some((g) => g.name === familyLocation) && (
                      <option value={familyLocation}>{familyLocation}</option>
                    )}
                  </select>
                </div>
              </div>

              {showGovsMgr && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-600 font-bold">
                    <span>إدارة المحافظات اليمنية ({marketConfig.governorates.length})</span>
                    <span className="text-[10px] text-slate-400">ظاهرة: {visibleGovernorates.length}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newGovName}
                      onChange={(e) => setNewGovName(e.target.value)}
                      placeholder="إضافة محافظة أو منطقة جديدة..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddGovernorate}
                      className="px-3 py-1.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shrink-0 cursor-pointer"
                    >
                      إضافة
                    </button>
                  </div>
                  <div className="max-h-44 overflow-y-auto space-y-1.5">
                    {marketConfig.governorates.map((g) => (
                      <div
                        key={g.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-xs ${
                          g.is_visible ? 'bg-white border-slate-200' : 'bg-slate-100/80 border-slate-200 opacity-70'
                        }`}
                      >
                        {editingGovId === g.id ? (
                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            <input
                              type="text"
                              value={editingGovText}
                              onChange={(e) => setEditingGovText(e.target.value)}
                              className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg border border-blue-400"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveEditGovernorate(g.id)}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingGovId(null)}
                              className="p-1 text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="font-semibold text-slate-800 truncate">{g.name}</span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleGovernorateVisibility(g.id)}
                                title={g.is_visible ? 'إخفاء عن القائمة' : 'إظهار في القائمة'}
                                className={`p-1 rounded-lg cursor-pointer ${
                                  g.is_visible
                                    ? 'text-emerald-600 hover:bg-emerald-50'
                                    : 'text-slate-400 hover:bg-slate-200'
                                }`}
                              >
                                {g.is_visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGovId(g.id);
                                  setEditingGovText(g.name);
                                }}
                                className="p-1 text-slate-500 hover:text-blue-700 rounded-lg cursor-pointer"
                                title="تعديل"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteGovernorate(g.id)}
                                disabled={marketConfig.governorates.length <= 1}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer disabled:opacity-40"
                                title="حذف"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">حالة التأهيل والاعتماد</label>
                <select
                  value={trainingStatus}
                  onChange={(e) => setTrainingStatus(e.target.value as ProductiveFamily['training_status'])}
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                >
                  <option value="enrolled">في مرحلة التأهيل</option>
                  <option value="graduated">مؤهلة ومعتمدة</option>
                  <option value="advanced">متقدمة واحترافية</option>
                  <option value="under_review">قيد المراجعة</option>
                  <option value="suspended">موقوفة مؤقتاً</option>
                </select>
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="submit"
                  disabled={isSavingFamily}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-60"
                >
                  {isSavingFamily && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSavingFamily ? 'جاري الحفظ...' : editingFamily ? 'حفظ التعديلات' : 'تسجيل الأسرة'}</span>
                </button>
                <button
                  type="button"
                  disabled={isSavingFamily}
                  onClick={() => setShowFamilyModal(false)}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Family Details */}
      {selectedFamily && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-3 sm:p-4">
          <div className="w-full max-w-xl bg-white rounded-3xl p-4 sm:p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b mb-4 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <FamilyAvatarBadge
                  name={selectedFamily.representative_name}
                  avatarUrl={selectedFamily.avatar_url}
                  size="md"
                />
                <div className="min-w-0">
                  <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md" dir="ltr">
                    {selectedFamily.family_code}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 mt-1 truncate">
                    {selectedFamily.representative_name}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setSelectedFamily(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1 cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">المجال والتخصص</span>
                <span className="font-bold text-slate-800">{selectedFamily.specialty}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">حالة التأهيل</span>
                <span className="font-bold text-blue-700">
                  {TRAINING_STATUS_LABELS[selectedFamily.training_status]?.label}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">الموقع / المحافظة</span>
                <span className="font-bold text-slate-800">{selectedFamily.location}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">رقم الهاتف</span>
                <span className="font-mono font-bold text-slate-800" dir="ltr">{selectedFamily.phone || 'غير مسجل'}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">إجمالي المبيعات المحققة</span>
                <span className="font-mono font-bold text-emerald-700">
                  {(selectedFamily.sales_total || 0).toLocaleString('ar-SA')}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">حالة الحساب</span>
                <span className={`font-bold ${selectedFamily.is_active ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {selectedFamily.is_active ? 'مفعل ونشط' : 'معطل'}
                </span>
              </div>
            </div>

            {/* Family Products */}
            <div className="mt-4 pt-4 border-t">
              <h4 className="text-xs font-bold text-slate-900 mb-3 flex items-center justify-between">
                <span>المنتجات المسجلة لهذه الأسرة</span>
                <span className="text-[11px] text-slate-400">
                  ({products.filter((p) => p.family_id === selectedFamily.id).length})
                </span>
              </h4>

              {products.filter((p) => p.family_id === selectedFamily.id).length === 0 ? (
                <p className="text-xs text-slate-400 p-4 bg-slate-50 rounded-xl text-center">
                  لا توجد منتجات مسجلة لهذه الأسرة حالياً.
                </p>
              ) : (
                <div className="space-y-2">
                  {products
                    .filter((p) => p.family_id === selectedFamily.id)
                    .map((prod) => (
                      <div key={prod.id} className="p-3 bg-slate-50 rounded-xl flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{prod.name}</p>
                          <p className="text-[10px] text-slate-500">{prod.category} • المخزون: {prod.stock}</p>
                        </div>
                        <div className="text-left font-mono font-bold text-emerald-700 shrink-0">
                          {prod.price.toLocaleString('ar-SA')} {getCurrencyShortLabel(prod.currency)}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t pt-3">
              <button
                onClick={() => {
                  setSelectedFamily(null);
                  handleOpenFamilyModal(selectedFamily);
                }}
                className="px-4 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition cursor-pointer"
              >
                تعديل البيانات
              </button>
              <button
                onClick={() => setSelectedFamily(null)}
                className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: New / Edit Product */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-3 sm:p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-4 sm:p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4 border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingProduct ? 'تعديل منتج في سوق الاجتماعية' : 'إضافة منتج لسوق الاجتماعية'}
              </h3>
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الأسرة المنتجة التابعة لها *</label>
                <select
                  value={prodFamilyId}
                  onChange={(e) => setProdFamilyId(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                  required
                >
                  <option value="">اختر الأسرة...</option>
                  {families.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.representative_name} ({f.family_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">عنوان المنتج (الاسم الظاهر بالبطاقة) *</label>
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="مثال: مجلس عربي فاخر، عطر عود ملكي، شال مطرز..."
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-bold"
                />
              </div>

              {/* السعر ونوع العملة والمخزون */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">السعر *</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={prodPrice}
                    onChange={(e) => setProdPrice(Number(e.target.value))}
                    className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نوع العملة</label>
                  <select
                    value={prodCurrency}
                    onChange={(e) => setProdCurrency(e.target.value as ProductCurrency)}
                    className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                  >
                    {(Object.keys(PRODUCT_CURRENCIES) as ProductCurrency[]).map((code) => (
                      <option key={code} value={code}>
                        {PRODUCT_CURRENCIES[code].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المخزون المتاح</label>
                  <input
                    type="number"
                    min="0"
                    value={prodStock}
                    onChange={(e) => setProdStock(Number(e.target.value))}
                    className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              {/* خيارات إظهار / إخفاء السعر والمخزون والمشاركة */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setProdShowPrice((v) => !v)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    prodShowPrice
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <span>السعر</span>
                  <span className="inline-flex items-center gap-1">
                    {prodShowPrice ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>ظاهر</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>مخفي</span>
                      </>
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setProdShowStock((v) => !v)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    prodShowStock
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <span>المخزون</span>
                  <span className="inline-flex items-center gap-1">
                    {prodShowStock ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>ظاهر</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>مخفي</span>
                      </>
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setProdShowShare((v) => !v)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    prodShowShare
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <Share2 className="w-3 h-3" />
                    <span>المشاركة</span>
                  </span>
                  <span>{prodShowShare ? 'ظاهر' : 'مخفي'}</span>
                </button>
              </div>

              {/* تصنيفات المنتجات مع الإدارة المرنة */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">التصنيف</label>
                  <button
                    type="button"
                    onClick={() => setShowCategoriesMgr((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:text-blue-800 cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>{showCategoriesMgr ? 'إغلاق الإدارة' : 'إدارة التصنيفات'}</span>
                  </button>
                </div>
                <select
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-300 bg-white font-bold"
                >
                  {marketConfig.product_categories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                  {prodCategory && !marketConfig.product_categories.some((c) => c.name === prodCategory) && (
                    <option value={prodCategory}>{prodCategory}</option>
                  )}
                </select>

                {showCategoriesMgr && (
                  <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="أضف تصنيفاً جديداً (عطور، شيلان، مفروشات...)"
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddCategory}
                        className="px-3 py-1.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shrink-0 cursor-pointer"
                      >
                        إضافة
                      </button>
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-1.5">
                      {marketConfig.product_categories.map((cat) => (
                        <div key={cat.id} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">
                          {editingCatId === cat.id ? (
                            <div className="flex items-center gap-1.5 flex-1 min-w-0">
                              <input
                                type="text"
                                value={editingCatText}
                                onChange={(e) => setEditingCatText(e.target.value)}
                                className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg border border-blue-400"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEditCategory(cat.id)}
                                className="p-1 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCatId(null)}
                                className="p-1 text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="font-semibold text-slate-800 truncate">{cat.name}</span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCatId(cat.id);
                                    setEditingCatText(cat.name);
                                  }}
                                  className="p-1 text-slate-500 hover:text-blue-700 rounded-lg cursor-pointer"
                                  title="تعديل"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCategory(cat.id)}
                                  disabled={marketConfig.product_categories.length <= 1}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer disabled:opacity-40"
                                  title="حذف"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* رفع صورة المنتج مباشرة من الهاتف مع دعم الرابط */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">صورة المنتج (رفع من الهاتف أو رابط)</label>

                {prodImgError && (
                  <p className="text-[11px] font-bold text-rose-600 bg-rose-50 px-2.5 py-1.5 rounded-xl border border-rose-200">
                    {prodImgError}
                  </p>
                )}

                {prodImageUrl ? (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={prodImageUrl}
                        alt="معاينة المنتج"
                        className="w-14 h-14 rounded-xl object-contain border border-slate-200 bg-white p-0.5 shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-emerald-700 block">تم إرفاق صورة المنتج</span>
                        <span className="text-[10px] text-slate-400 font-mono truncate block max-w-[160px]" dir="ltr">
                          {prodImageUrl.startsWith('data:') ? 'صورة مرفوعة محلياً' : prodImageUrl}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="px-2.5 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl cursor-pointer">
                        <span>تغيير</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleProductImageUpload}
                          disabled={uploadingProdImg}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setProdImageUrl('')}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer"
                        title="حذف الصورة"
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
                      onChange={handleProductImageUpload}
                      disabled={uploadingProdImg}
                      className="hidden"
                    />
                    {uploadingProdImg ? (
                      <div className="flex items-center gap-2 text-xs font-bold text-blue-700 py-1.5">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري رفع صورة المنتج...</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2.5 text-xs font-bold text-slate-700 py-1">
                        <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                        <div className="text-right">
                          <span className="block">اضغط لاختيار صورة المنتج من الهاتف</span>
                          <span className="block text-[10px] font-normal text-slate-400">JPG, PNG, WebP (حد أقصى 5MB)</span>
                        </div>
                      </div>
                    )}
                  </label>
                )}

                <input
                  type="text"
                  value={prodImageUrl}
                  onChange={(e) => setProdImageUrl(e.target.value)}
                  placeholder="أو ألصق رابط صورة مباشرة: https://..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-mono text-left"
                  dir="ltr"
                />

                {/* معرض الصور الإضافية للمنتج (public.products.images) */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-600">
                      صور إضافية للمنتج ({prodExtraImages.length})
                    </span>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer transition">
                      <Plus className="w-3 h-3" />
                      <span>إضافة صور من الهاتف</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleExtraProductImagesUpload}
                        disabled={uploadingProdImg}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {prodExtraImages.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                      {prodExtraImages.map((imgUrl, idx) => (
                        <div key={`${imgUrl}-${idx}`} className="relative w-14 h-14 rounded-xl border border-slate-200 overflow-hidden shrink-0 bg-slate-100">
                          <img src={imgUrl} alt={`صورة إضافية ${idx + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setProdExtraImages((prev) => prev.filter((_, i) => i !== idx))}
                            title="إزالة الصورة"
                            className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-xs hover:bg-rose-700 cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newExtraImageUrl}
                      onChange={(e) => setNewExtraImageUrl(e.target.value)}
                      placeholder="رابط صورة إضافية: https://..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] rounded-xl border border-slate-200 font-mono text-left"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const url = newExtraImageUrl.trim();
                        if (!url || url === prodImageUrl.trim()) return;
                        setProdExtraImages((prev) => Array.from(new Set([...prev, url])));
                        setNewExtraImageUrl('');
                      }}
                      className="px-3 py-1.5 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl shrink-0 cursor-pointer"
                    >
                      إدراج
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">وصف المنتج</label>
                <textarea
                  rows={2}
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 resize-none"
                  placeholder="مكونات المنتج، طريقة الصنع، المقاسات..."
                />
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t pt-3">
                <button
                  type="submit"
                  disabled={isSavingProduct}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer disabled:opacity-60"
                >
                  {isSavingProduct && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSavingProduct ? 'جاري الحفظ...' : editingProduct ? 'حفظ التعديلات' : 'إضافة المنتج'}</span>
                </button>
                <button
                  type="button"
                  disabled={isSavingProduct}
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Order Details & Status Workflow */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05276b]/60 p-3 sm:p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl p-4 sm:p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <div>
                <span className="font-mono text-xs font-bold text-blue-700" dir="ltr">
                  {selectedOrder.order_number}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">تفاصيل طلب الشراء</h3>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Customer Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">اسم العميل</span>
                <span className="font-bold text-slate-800">{selectedOrder.customer_name}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">رقم الهاتف</span>
                <span className="font-mono font-bold text-slate-800" dir="ltr">{selectedOrder.customer_phone}</span>
              </div>
              <div className="sm:col-span-2 p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 block text-[10px]">عنوان التسليم</span>
                <span className="font-bold text-slate-800">{selectedOrder.customer_address}</span>
              </div>
            </div>

            {/* Items */}
            <div className="mb-4">
              <h4 className="text-xs font-bold text-slate-900 mb-2">العناصر المطلوبة</h4>
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b text-slate-500 font-bold">
                    <tr>
                      <th className="py-2 px-3">المنتج</th>
                      <th className="py-2 px-3 text-center">الكمية</th>
                      <th className="py-2 px-3 text-left">السعر</th>
                      <th className="py-2 px-3 text-left">المجموع</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedOrder.items && selectedOrder.items.length > 0 ? (
                      selectedOrder.items.map((item, idx) => {
                        const itemCurr = getCurrencyShortLabel(item.currency || selectedOrder.currency);
                        return (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-bold text-slate-800">{item.product_name}</td>
                            <td className="py-2 px-3 text-center font-mono">{item.quantity}</td>
                            <td className="py-2 px-3 text-left font-mono whitespace-nowrap">
                              {item.price.toLocaleString('ar-SA')} {itemCurr}
                            </td>
                            <td className="py-2 px-3 text-left font-mono font-bold text-emerald-700 whitespace-nowrap">
                              {(item.price * item.quantity).toLocaleString('ar-SA')} {itemCurr}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-3 px-3 text-center text-slate-400">
                          بيانات المنتجات مضمنة في الطلب
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot className="bg-slate-50 font-bold border-t">
                    <tr>
                      <td colSpan={3} className="py-2.5 px-3">الإجمالي النهائي:</td>
                      <td className="py-2.5 px-3 text-left font-mono text-emerald-700 whitespace-nowrap">
                        {selectedOrder.total_amount.toLocaleString('ar-SA')}{' '}
                        {getCurrencyShortLabel(selectedOrder.currency || selectedOrder.items?.[0]?.currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Status Workflow */}
            <div className="p-3 bg-slate-50 rounded-xl mb-4">
              <span className="text-[11px] font-bold text-slate-700 block mb-2">تحديث حالة الطلب وتأثيرها على المبيعات:</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(['pending', 'preparing', 'delivered', 'cancelled'] as ProductOrder['status'][]).map((stKey) => {
                  const meta = ORDER_STATUS_LABELS[stKey];
                  const isActive = selectedOrder.status === stKey;
                  return (
                    <button
                      key={stKey}
                      onClick={() => handleUpdateOrderStatus(selectedOrder.id, stKey)}
                      className={`px-2 py-1.5 text-xs font-bold rounded-lg border transition cursor-pointer text-center ${
                        isActive
                          ? `${meta.color} font-black shadow-xs ring-2 ring-blue-400`
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-400 mt-2">
                * عند اختيار "تم التسليم"، يتم احتساب القيمة آلياً ضمن المبيعات المحققة للأسرة المنتجة.
              </p>
            </div>

            <div className="flex justify-end pt-3 border-t">
              <button
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel="تأكيد الحذف"
        cancelLabel="إلغاء"
        variant="danger"
        onConfirm={() => {
          void confirmDialog.onConfirm();
        }}
        onCancel={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
