import {
  BarChart3,
  CheckCircle2,
  Download,
  Edit3,
  FolderKanban,
  Instagram,
  KeyRound,
  LogOut,
  MessageSquare,
  MonitorSmartphone,
  PackagePlus,
  QrCode,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { syncAdminCatalogToFirestore, syncAdminOrderToFirestore } from '../lib/firebase';
import type {
  AdminPublicProfile,
  AdminSecurityLog,
  AdminSessionInfo,
  Category,
  CustomerSummaryForAdmin,
  NotificationLog,
  Order,
  OrderLifecycleStatus,
  Product,
  ProductPricing,
  StoreConfig,
} from '../types/store';
import { AdminAuthView } from './AdminAuthView';

interface AdminDashboardViewProps {
  adminProfile: AdminPublicProfile | null;
  onAdminAuthenticated: (admin: AdminPublicProfile) => void;
  onAdminLoggedOut: () => void;
  onBackToStorefront: () => void;
  onCatalogUpdated: (payload: {
    categories: Category[];
    products: Product[];
    storeConfig: StoreConfig;
  }) => void;
}

interface AdminMetrics {
  totalOrders: number;
  todaysOrders: number;
  totalSales: number;
  dailyRevenue: number;
  weeklyRevenue: number;
  monthlyRevenue: number;
  pendingPayments: number;
  confirmedPayments: number;
  processingOrders: number;
  readyForDispatch: number;
  outForDelivery: number;
  deliveredOrders: number;
  cancelledOrders: number;
  lowStockProducts: number;
}

interface IntegrationsStatus {
  paymentGateway: string;
  razorpayConfigured: boolean;
  razorpayWebhookConfigured: boolean;
  cashfreeConfigured: boolean;
  whatsappConfigured: boolean;
  googleMapsConfigured: boolean;
  upiConfigured: boolean;
  emailOtpConfigured?: boolean;
}

interface TrustedDeviceItem {
  deviceId: string;
  deviceLabel: string;
  createdAt: string;
  expiresAt: string;
}

type AdminTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'categories'
  | 'customers'
  | 'delivery'
  | 'marketing'
  | 'security';

const ORDER_STATUSES: OrderLifecycleStatus[] = [
  'Order Placed',
  'Payment Confirmed',
  'Order Processing',
  'Ready for Dispatch',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Failed',
];

const ADMIN_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'ambika-admin',
};

export function AdminDashboardView({
  adminProfile,
  onAdminAuthenticated,
  onAdminLoggedOut,
  onBackToStorefront,
  onCatalogUpdated,
}: AdminDashboardViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [zipDownloading, setZipDownloading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationsStatus | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [pricingMap, setPricingMap] = useState<Record<string, ProductPricing>>({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [storeConfig, setStoreConfig] = useState<StoreConfig | null>(null);
  const [waLogs, setWaLogs] = useState<NotificationLog[]>([]);
  const [customers, setCustomers] = useState<CustomerSummaryForAdmin[]>([]);

  // Security tab state
  const [sessions, setSessions] = useState<AdminSessionInfo[]>([]);
  const [trustedDevices, setTrustedDevices] = useState<TrustedDeviceItem[]>([]);
  const [securityLogs, setSecurityLogs] = useState<AdminSecurityLog[]>([]);

  // Order filtering & search
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<string>('all');
  const [utrApprovalInput, setUtrApprovalInput] = useState<Record<string, string>>({});

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingPricing, setEditingPricing] = useState<ProductPricing | null>(null);
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Category editor state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editCategoryName, setEditCategoryName] = useState('');
  const [editCategoryDesc, setEditCategoryDesc] = useState('');

  // Store & Delivery Config state
  const [pinCodesText, setPinCodesText] = useState('');

  // Admin Account & Security forms
  const [newAdminId, setNewAdminId] = useState('');
  const [adminIdCurrentPwd, setAdminIdCurrentPwd] = useState('');

  const [pwdCurrent, setPwdCurrent] = useState('');
  const [pwdNew, setPwdNew] = useState('');
  const [pwdConfirm, setPwdConfirm] = useState('');

  const [emailChangeCurrentPwd, setEmailChangeCurrentPwd] = useState('');
  const [emailChangeTarget, setEmailChangeTarget] = useState('');
  const [emailChangeOtp, setEmailChangeOtp] = useState('');
  const [emailChangeSent, setEmailChangeSent] = useState(false);

  const [totpRotatePwd, setTotpRotatePwd] = useState('');
  const [newTotpQr, setNewTotpQr] = useState('');
  const [newTotpKey, setNewTotpKey] = useState('');
  const [newTotpConfirmCode, setNewTotpConfirmCode] = useState('');

  const loadOverview = async () => {
    if (!adminProfile) return;
    setLoading(true);
    setError('');
    try {
      const [ovRes, custRes, secRes] = await Promise.all([
        fetch('/api/admin/overview', { credentials: 'include' }),
        fetch('/api/admin/customers', { credentials: 'include' }),
        fetch('/api/admin/security', { credentials: 'include' }),
      ]);
      if (ovRes.status === 401) {
        onAdminLoggedOut();
        return;
      }
      const data = (await ovRes.json()) as {
        error?: string;
        metrics?: AdminMetrics;
        integrations?: IntegrationsStatus;
        orders?: Order[];
        products?: Product[];
        productPricing?: Record<string, ProductPricing>;
        categories?: Category[];
        storeConfig?: StoreConfig;
        notificationLogs?: NotificationLog[];
      };
      if (!ovRes.ok) {
        setError(data.error || 'Failed to load owner dashboard.');
        return;
      }
      if (data.metrics) setMetrics(data.metrics);
      if (data.integrations) setIntegrations(data.integrations);
      if (data.orders) setOrders(data.orders);
      if (data.products) setProducts(data.products);
      if (data.productPricing) setPricingMap(data.productPricing);
      if (data.categories) setCategories(data.categories);
      if (data.storeConfig) {
        setStoreConfig(data.storeConfig);
        setPinCodesText((data.storeConfig.serviceablePinCodes || []).join(', '));
      }
      if (data.notificationLogs) setWaLogs(data.notificationLogs);

      if (custRes.ok) {
        const cd = (await custRes.json()) as { customers?: CustomerSummaryForAdmin[] };
        if (cd.customers) setCustomers(cd.customers);
      }
      if (secRes.ok) {
        const sd = (await secRes.json()) as {
          sessions?: AdminSessionInfo[];
          trustedDevices?: TrustedDeviceItem[];
          securityLogs?: AdminSecurityLog[];
        };
        if (sd.sessions) setSessions(sd.sessions);
        if (sd.trustedDevices) setTrustedDevices(sd.trustedDevices);
        if (sd.securityLogs) setSecurityLogs(sd.securityLogs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach owner API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (adminProfile) {
      setNewAdminId(adminProfile.username);
      void loadOverview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminProfile?.adminId]);

  const syncAllCatalog = async (
    nextCats: Category[],
    nextProds: Product[],
    nextPricing: Record<string, ProductPricing>,
    nextCfg: StoreConfig
  ) => {
    if (!adminProfile) return;
    setError('');
    setFeedback('');
    const res = await fetch('/api/admin/catalog/sync', {
      method: 'POST',
      headers: ADMIN_HEADERS,
      credentials: 'include',
      body: JSON.stringify({
        categories: nextCats,
        products: nextProds,
        productPricing: nextPricing,
        storeConfig: nextCfg,
      }),
    });
    if (res.status === 401) {
      onAdminLoggedOut();
      return;
    }
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      throw new Error(d.error || 'Failed to sync store catalog.');
    }
    await syncAdminCatalogToFirestore({
      categories: nextCats,
      products: nextProds,
      productPricing: nextPricing,
      storeConfig: nextCfg,
    }).catch(() => {});
    onCatalogUpdated({ categories: nextCats, products: nextProds, storeConfig: nextCfg });
    setFeedback('Saved and synced to store database.');
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter === 'new' && o.orderStatus !== 'Order Placed') return false;
      if (orderFilter === 'processing' && o.orderStatus !== 'Order Processing') return false;
      if (orderFilter === 'dispatch' && o.orderStatus !== 'Ready for Dispatch') return false;
      if (orderFilter === 'transit' && o.orderStatus !== 'Out for Delivery') return false;
      if (orderFilter === 'delivered' && o.orderStatus !== 'Delivered') return false;
      if (orderFilter === 'cancelled' && o.orderStatus !== 'Cancelled') return false;
      if (orderFilter === 'failed' && o.orderStatus !== 'Failed') return false;
      if (
        orderFilter === 'payment_pending' &&
        o.paymentStatus !== 'Payment Pending' &&
        o.paymentStatus !== 'Payment Verification Required'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        o.orderId.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.mobile.toLowerCase().includes(q)
      );
    });
  }, [orders, orderFilter, orderSearch]);

  const categorySalesBreakdown = useMemo(() => {
    const catTotals: Record<string, { revenue: number; units: number }> = {};
    const productCatMap = new Map(products.map((p) => [p.id, p.category]));
    for (const o of orders) {
      if (o.paymentStatus !== 'Payment Successful') continue;
      for (const item of o.items) {
        const cat = productCatMap.get(item.productId) || 'Other Products';
        if (!catTotals[cat]) catTotals[cat] = { revenue: 0, units: 0 };
        catTotals[cat].revenue += item.lineTotal;
        catTotals[cat].units += item.quantity;
      }
    }
    return Object.entries(catTotals).sort((a, b) => b[1].revenue - a[1].revenue);
  }, [orders, products]);

  const handleVerifyUtrPayment = async (order: Order, approved: boolean) => {
    setError('');
    setFeedback('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.orderId)}/verify-payment`, {
        method: 'POST',
        headers: ADMIN_HEADERS,
        credentials: 'include',
        body: JSON.stringify({
          approved,
          verifiedTransactionId: utrApprovalInput[order.orderId] || order.utrReference,
        }),
      });
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error || 'Payment verification action failed.');
        return;
      }
      await syncAdminOrderToFirestore(data.order).catch(() => {});
      setFeedback(approved ? `Order ${order.orderId} marked Payment Confirmed.` : `Order ${order.orderId} payment rejected.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    }
  };

  const handleUpdateOrderStatus = async (order: Order, status: OrderLifecycleStatus) => {
    setError('');
    setFeedback('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.orderId)}/status`, {
        method: 'POST',
        headers: ADMIN_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error || 'Unable to update order status.');
        return;
      }
      await syncAdminOrderToFirestore(data.order).catch(() => {});
      setFeedback(`Order ${order.orderId} updated to ${status}.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleRecordRefund = async (order: Order) => {
    setError('');
    setFeedback('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.orderId)}/refund`, {
        method: 'POST',
        headers: ADMIN_HEADERS,
        credentials: 'include',
        body: JSON.stringify({ amount: order.totalAmount }),
      });
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error || 'Could not record refund.');
        return;
      }
      setFeedback(`Refund recorded for Order ${order.orderId}.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund action failed.');
    }
  };

  const handleExportCsv = async () => {
    const res = await fetch('/api/admin/orders/export', { credentials: 'include' });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ambika-store-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const startNewProduct = () => {
    const id = `prod-${Date.now()}`;
    setEditingProduct({
      id,
      name: '',
      title: '',
      description: '',
      category: categories[0]?.name || 'Cosmetics',
      subcategory: '',
      brand: '',
      dimensions: '',
      stock: 10,
      originalPrice: 0,
      sellingPrice: 100,
      imageUrl: '/assets/products/livon-hair-serum.jpg',
      images: ['/assets/products/livon-hair-serum.jpg'],
      variants: [{ label: 'Standard', sellingPrice: 100, stock: 10 }],
      active: true,
      featured: false,
      newArrival: true,
      bestSeller: false,
      updatedAt: new Date().toISOString(),
    });
    setEditingPricing({
      productId: id,
      purchaseCost: 65,
      packagingCost: 5,
      operationalExpense: 5,
      taxPercent: 18,
      profitMarginPercent: 25,
      netProfitPerUnit: 25,
      updatedAt: new Date().toISOString(),
    });
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct({ ...p, variants: p.variants ? [...p.variants] : [] });
    const existingPrice = pricingMap[p.id] || {
      productId: p.id,
      purchaseCost: Math.round(p.sellingPrice * 0.68),
      packagingCost: 5,
      operationalExpense: 5,
      taxPercent: 18,
      profitMarginPercent: 20,
      netProfitPerUnit: Math.round(p.sellingPrice * 0.2),
      updatedAt: new Date().toISOString(),
    };
    setEditingPricing({ ...existingPrice });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !editingPricing || !storeConfig) return;
    const baseCost = editingPricing.purchaseCost + editingPricing.packagingCost + editingPricing.operationalExpense;
    const netProfit = Math.round((editingProduct.sellingPrice - baseCost) * 100) / 100;
    const marginPct = editingProduct.sellingPrice > 0 ? Math.round((netProfit / editingProduct.sellingPrice) * 1000) / 10 : 0;

    const updatedProd: Product = {
      ...editingProduct,
      title: editingProduct.title || editingProduct.name,
      images: [editingProduct.imageUrl],
      variants:
        editingProduct.variants.length > 0
          ? editingProduct.variants
          : [{ label: 'Standard', sellingPrice: editingProduct.sellingPrice, originalPrice: editingProduct.originalPrice, stock: editingProduct.stock }],
      updatedAt: new Date().toISOString(),
    };
    const updatedPricing: ProductPricing = {
      ...editingPricing,
      productId: updatedProd.id,
      netProfitPerUnit: netProfit,
      profitMarginPercent: marginPct,
      updatedAt: new Date().toISOString(),
    };

    const exists = products.some((p) => p.id === updatedProd.id);
    const nextProds = exists ? products.map((p) => (p.id === updatedProd.id ? updatedProd : p)) : [updatedProd, ...products];
    const nextPricing = { ...pricingMap, [updatedProd.id]: updatedPricing };
    setProducts(nextProds);
    setPricingMap(nextPricing);
    setEditingProduct(null);
    setEditingPricing(null);
    try {
      await syncAllCatalog(categories, nextProds, nextPricing, storeConfig);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    }
  };

  const handleAdjustStock = async (productId: string, delta: number) => {
    if (!storeConfig) return;
    const nextProds = products.map((p) =>
      p.id === productId
        ? {
            ...p,
            stock: Math.max(0, p.stock + delta),
            variants: p.variants.map((v, i) => (i === 0 ? { ...v, stock: Math.max(0, v.stock + delta) } : v)),
          }
        : p
    );
    setProducts(nextProds);
    await syncAllCatalog(categories, nextProds, pricingMap, storeConfig);
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!storeConfig) return;
    const nextProds = products.filter((p) => p.id !== productId);
    const nextPricing = { ...pricingMap };
    delete nextPricing[productId];
    setProducts(nextProds);
    setPricingMap(nextPricing);
    await syncAllCatalog(categories, nextProds, nextPricing, storeConfig);
  };

  const handleDownloadHostingerZip = async () => {
    setZipDownloading(true);
    setError('');
    setFeedback('');
    try {
      const res = await fetch('/api/admin/export-hostinger-zip', {
        method: 'GET',
        credentials: 'include',
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || 'Could not download Hostinger deployment ZIP.');
        return;
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'ambika-store-hostinger.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
      setFeedback('Downloaded ambika-store-hostinger.zip for Hostinger deployment.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download Hostinger ZIP.');
    } finally {
      setZipDownloading(false);
    }
  };

  // --- Admin Security & Account Actions ---
  const handleAdminLogout = async () => {
    await fetch('/api/admin/auth/logout', {
      method: 'POST',
      headers: ADMIN_HEADERS,
      credentials: 'include',
    }).catch(() => {});
    onAdminLoggedOut();
  };

  const handleLogoutAllDevices = async () => {
    await fetch('/api/admin/auth/logout-all', {
      method: 'POST',
      headers: ADMIN_HEADERS,
      credentials: 'include',
    }).catch(() => {});
    onAdminLoggedOut();
  };

  const handleChangeAdminId = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    const res = await fetch('/api/admin/auth/change-username', {
      method: 'POST',
      headers: ADMIN_HEADERS,
      credentials: 'include',
      body: JSON.stringify({ newUsername: newAdminId.trim(), currentPassword: adminIdCurrentPwd }),
    });
    const data = (await res.json()) as { admin?: AdminPublicProfile; error?: string };
    if (!res.ok || !data.admin) {
      setError(data.error || 'Could not update Admin ID.');
      return;
    }
    setAdminIdCurrentPwd('');
    onAdminAuthenticated(data.admin);
    setFeedback(`Admin ID updated to "${data.admin.username}".`);
    await loadOverview();
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    const res = await fetch('/api/admin/auth/change-password', {
      method: 'POST',
      headers: ADMIN_HEADERS,
      credentials: 'include',
      body: JSON.stringify({ currentPassword: pwdCurrent, newPassword: pwdNew, confirmPassword: pwdConfirm }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      setError(data.error || 'Password change failed.');
      return;
    }
    setPwdCurrent('');
    setPwdNew('');
    setPwdConfirm('');
    setFeedback('Owner password updated. All other browser sessions have been logged out.');
    await loadOverview();
  };

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    const res = await fetch('/api/admin/auth/change-email/request', {
      method: 'POST',
      headers: ADMIN_HEADERS,
      credentials: 'include',
      body: JSON.stringify({ currentPassword: emailChangeCurrentPwd, newEmail: emailChangeTarget.trim() }),
    });
    const data = (await res.json()) as { sent?: boolean; maskedEmail?: string; error?: string };
    if (!res.ok) {
      setError(data.error || 'Could not send email change OTP.');
      return;
    }
    setEmailChangeSent(true);
    setFeedback(`Confirmation OTP sent to ${data.maskedEmail}.`);
  };

  const handleConfirmEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    const res = await fetch('/api/admin/auth/change-email/confirm', {
      method: 'POST',
      headers: ADMIN_HEADERS,
      credentials: 'include',
      body: JSON.stringify({ newEmail: emailChangeTarget.trim(), otp: emailChangeOtp.trim() }),
    });
    const data = (await res.json()) as { admin?: AdminPublicProfile; error?: string };
    if (!res.ok || !data.admin) {
      setError(data.error || 'Could not confirm email change.');
      return;
    }
    setEmailChangeCurrentPwd('');
    setEmailChangeTarget('');
    setEmailChangeOtp('');
    setEmailChangeSent(false);
    onAdminAuthenticated(data.admin);
    setFeedback('Registered administrator email updated and verified.');
    await loadOverview();
  };

  const handleRotateTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    const res = await fetch('/api/admin/security/totp/rotate', {
      method: 'POST',
      headers: ADMIN_HEADERS,
      credentials: 'include',
      body: JSON.stringify({ currentPassword: totpRotatePwd }),
    });
    const data = (await res.json()) as { totpQrDataUrl?: string; totpManualKey?: string; error?: string };
    if (!res.ok) {
      setError(data.error || 'Could not generate new Authenticator key.');
      return;
    }
    setNewTotpQr(data.totpQrDataUrl || '');
    setNewTotpKey(data.totpManualKey || '');
    setTotpRotatePwd('');
  };

  const handleConfirmRotateTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    const res = await fetch('/api/admin/security/totp/confirm', {
      method: 'POST',
      headers: ADMIN_HEADERS,
      credentials: 'include',
      body: JSON.stringify({ code: newTotpConfirmCode.trim() }),
    });
    const data = (await res.json()) as { admin?: AdminPublicProfile; error?: string };
    if (!res.ok || !data.admin) {
      setError(data.error || 'Invalid 6-digit Authenticator code.');
      return;
    }
    setNewTotpQr('');
    setNewTotpKey('');
    setNewTotpConfirmCode('');
    onAdminAuthenticated(data.admin);
    setFeedback('Two-Step Authenticator App key rotated successfully.');
    await loadOverview();
  };

  // Strict Owner Admin Authentication Gate
  if (!adminProfile) {
    return (
      <AdminAuthView
        onAuthenticated={onAdminAuthenticated}
        onBackToStorefront={onBackToStorefront}
      />
    );
  }

  const displayedProducts = lowStockOnly ? products.filter((p) => p.stock <= 10) : products;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#0F5A43] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>Ambika Store · Owner Administrator Dashboard ({adminProfile.username})</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-stone-950 mt-1">Store Operations &amp; Security Control</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleDownloadHostingerZip()}
            disabled={zipDownloading}
            className="px-3.5 py-2 border border-stone-300 bg-white hover:bg-stone-50 disabled:opacity-50 text-xs font-semibold text-stone-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#0F5A43]" />
            <span>{zipDownloading ? 'Preparing ZIP...' : 'Hostinger ZIP'}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="px-3.5 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {storeConfig && (
            <button
              type="button"
              onClick={() => void syncAllCatalog(categories, products, pricingMap, storeConfig)}
              className="px-4 py-2 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Save &amp; Sync Store
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleAdminLogout()}
            className="px-3.5 py-2 border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Admin Logout</span>
          </button>
        </div>
      </div>

      {/* Dashboard Navigation Tabs (Covers all 15 Owner Admin Sections) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-stone-200">
        {[
          { id: 'overview', label: 'Overview & Sales Reports' },
          { id: 'orders', label: 'Orders & Payments' },
          { id: 'products', label: 'Products & Inventory' },
          { id: 'categories', label: 'Categories' },
          { id: 'customers', label: `Customers (${customers.length})` },
          { id: 'delivery', label: 'Delivery & Website Settings' },
          { id: 'marketing', label: 'Instagram & WhatsApp Logs' },
          { id: 'security', label: 'Account & Security Settings' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as AdminTab)}
            className={`px-4 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-200/60'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#0F5A43]/10 border border-[#0F5A43]/30 text-xs text-[#0F5A43] font-medium">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
      )}

      {/* TAB 1: OVERVIEW & SALES REPORTS */}
      {tab === 'overview' && metrics && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
            {[
              { label: 'Total Orders', value: metrics.totalOrders },
              { label: "Today's Orders", value: metrics.todaysOrders },
              { label: 'Total Verified Sales', value: `₹${metrics.totalSales}` },
              { label: 'Pending Payments', value: metrics.pendingPayments },
              { label: 'Confirmed Payments', value: metrics.confirmedPayments },
              { label: 'Low Stock Items', value: metrics.lowStockProducts },
              { label: 'Processing', value: metrics.processingOrders },
              { label: 'Ready for Dispatch', value: metrics.readyForDispatch },
              { label: 'Out for Delivery', value: metrics.outForDelivery },
              { label: 'Delivered', value: metrics.deliveredOrders },
              { label: 'Cancelled / Failed', value: metrics.cancelledOrders },
              { label: 'Registered Customers', value: customers.length },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-stone-200 rounded-xl p-4">
                <div className="text-[11px] text-stone-500">{kpi.label}</div>
                <div className="font-mono tabular-nums text-xl font-bold text-stone-950 mt-1">{kpi.value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-stone-900 flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-[#0F5A43]" />
                  <span>Revenue Summary</span>
                </h2>
                <button
                  type="button"
                  onClick={() => void handleExportCsv()}
                  className="text-xs font-semibold text-[#0F5A43] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between py-2 border-b border-stone-100">
                  <span className="text-stone-600">Daily Revenue</span>
                  <span className="font-mono tabular-nums font-semibold">₹{metrics.dailyRevenue}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-stone-100">
                  <span className="text-stone-600">7-Day Revenue</span>
                  <span className="font-mono tabular-nums font-semibold">₹{metrics.weeklyRevenue}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-stone-600">30-Day Revenue</span>
                  <span className="font-mono tabular-nums font-semibold">₹{metrics.monthlyRevenue}</span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-stone-900">Category Sales Report</h2>
              {categorySalesBreakdown.length === 0 ? (
                <p className="text-xs text-stone-500">Verified sales by category will appear here as orders are confirmed.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {categorySalesBreakdown.map(([cat, stats]) => (
                    <div key={cat} className="flex items-center justify-between py-1.5 border-b border-stone-100 last:border-0">
                      <span className="font-medium text-stone-800">{cat}</span>
                      <span className="font-mono tabular-nums text-stone-900 font-semibold">
                        {stats.units} units · ₹{stats.revenue}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {integrations && (
              <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
                <h2 className="text-base font-semibold text-stone-900">Production Integration Readiness</h2>
                <div className="space-y-2 text-xs">
                  {[
                    { name: 'Official Store UPI ID', ready: integrations.upiConfigured },
                    { name: 'Admin Email OTP (SMTP / Resend)', ready: Boolean(integrations.emailOtpConfigured) },
                    { name: 'Razorpay Payment Gateway Keys', ready: integrations.razorpayConfigured },
                    { name: 'Razorpay Webhook Secret', ready: integrations.razorpayWebhookConfigured },
                    { name: 'Cashfree Payment Gateway Keys', ready: integrations.cashfreeConfigured },
                    { name: 'WhatsApp Business Cloud API', ready: integrations.whatsappConfigured },
                    { name: 'Google Maps Routes Key', ready: integrations.googleMapsConfigured },
                  ].map((item) => (
                    <div key={item.name} className="flex items-center justify-between py-1 border-b border-stone-100 last:border-0">
                      <span className="text-stone-700">{item.name}</span>
                      <span className={`font-semibold inline-flex items-center gap-1 ${item.ready ? 'text-[#0F5A43]' : 'text-amber-800'}`}>
                        {item.ready ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        {item.ready ? 'Configured' : 'Needs Credentials'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: COMPLETE ORDER HISTORY, STATUS & PAYMENT VERIFICATION */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search by Order ID, customer name, or mobile..."
                className="w-full sm:w-72 px-3.5 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F5A43]"
              />
              <select
                value={orderFilter}
                onChange={(e) => setOrderFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                <option value="all">All Orders</option>
                <option value="new">New Orders</option>
                <option value="payment_pending">Payment Pending / Verification</option>
                <option value="processing">Processing</option>
                <option value="dispatch">Ready for Dispatch</option>
                <option value="transit">Out for Delivery</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
                <option value="failed">Failed</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="px-4 py-2 bg-stone-900 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 self-start cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Orders CSV</span>
            </button>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
              No matching customer orders yet.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((o) => (
                <div key={o.orderId} className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-stone-100">
                    <div>
                      <div className="font-mono text-sm font-bold text-stone-950">{o.orderId}</div>
                      <div className="text-xs text-stone-600 mt-0.5">
                        {o.customerName} · {o.mobile} · {o.city} ({o.pinCode}) ·{' '}
                        {new Date(o.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-mono tabular-nums font-bold text-base text-stone-950">₹{o.totalAmount}</span>
                      <span className="font-semibold text-stone-800">{o.paymentStatus}</span>
                      <select
                        value={o.orderStatus}
                        onChange={(e) => void handleUpdateOrderStatus(o, e.target.value as OrderLifecycleStatus)}
                        className="px-2.5 py-1.5 border border-stone-300 rounded-lg text-xs bg-white"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      {o.paymentStatus === 'Payment Successful' && o.refundStatus !== 'Recorded' && (
                        <button
                          type="button"
                          onClick={() => void handleRecordRefund(o)}
                          className="px-2.5 py-1.5 border border-red-200 text-red-700 hover:bg-red-50 rounded-lg text-xs font-medium cursor-pointer"
                        >
                          Record Refund
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-xs text-stone-600">
                    <strong>Items:</strong>{' '}
                    {o.items.map((i) => `${i.productName} (${i.variantLabel}) × ${i.quantity}`).join(', ')}
                    <br />
                    <strong>Address:</strong> {o.deliveryAddress}, {o.area}, {o.city}, {o.state} — {o.pinCode}
                    {o.gatewayPaymentId && (
                      <>
                        <br />
                        <strong>Verified Tx ID:</strong> <span className="font-mono">{o.gatewayPaymentId}</span>
                      </>
                    )}
                  </div>

                  {o.paymentStatus !== 'Payment Successful' && o.orderStatus !== 'Cancelled' && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-amber-900">
                        <div className="font-semibold">
                          Bank / UTR Verification Required {o.utrReference ? `(Submitted UTR: ${o.utrReference})` : ''}
                        </div>
                        <p className="opacity-85">Verify credit in your store bank/UPI app before approving.</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={utrApprovalInput[o.orderId] ?? o.utrReference ?? ''}
                          onChange={(e) =>
                            setUtrApprovalInput((prev) => ({ ...prev, [o.orderId]: e.target.value }))
                          }
                          placeholder="Verified Bank Tx / UTR"
                          className="px-2.5 py-1.5 text-xs font-mono bg-white border border-amber-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => void handleVerifyUtrPayment(o, true)}
                          className="px-3 py-1.5 bg-[#0F5A43] text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Approve Payment
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleVerifyUtrPayment(o, false)}
                          className="px-3 py-1.5 bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PRODUCTS, INVENTORY & PRIVATE PROFIT MARGINS */}
      {tab === 'products' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-stone-900">Products, Inventory &amp; Private Margins</h2>
              <p className="text-xs text-stone-500">
                Purchase cost, packaging, expenses, and profit margin are visible exclusively to the verified Owner Admin.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-2 px-3 py-2 border border-stone-300 bg-white rounded-lg text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={lowStockOnly}
                  onChange={(e) => setLowStockOnly(e.target.checked)}
                />
                <span>Low Stock (&le; 10)</span>
              </label>
              <button
                type="button"
                onClick={startNewProduct}
                className="px-4 py-2 bg-[#0F5A43] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
            </div>
          </div>

          {editingProduct && editingPricing && (
            <form onSubmit={handleSaveProduct} className="bg-white border border-stone-300 rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <h3 className="text-base font-semibold text-stone-900">Edit Product &amp; Pricing</h3>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setEditingPricing(null);
                  }}
                  className="text-xs text-stone-500 hover:text-stone-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Category *</label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Brand</label>
                  <input
                    type="text"
                    value={editingProduct.brand}
                    onChange={(e) => setEditingProduct({ ...editingProduct, brand: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-stone-700 mb-1">Product Image Path / URL *</label>
                  <input
                    type="text"
                    required
                    value={editingProduct.imageUrl}
                    onChange={(e) => setEditingProduct({ ...editingProduct, imageUrl: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Stock Qty *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editingProduct.stock}
                    onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-medium text-stone-700 mb-1">Description *</label>
                  <textarea
                    rows={2}
                    required
                    value={editingProduct.description}
                    onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-4 space-y-3">
                <div className="text-xs font-semibold text-stone-900">
                  Private Owner Pricing Calculator (Hidden from Customers)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div>
                    <label className="block text-stone-600 mb-1">Purchase Cost (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingPricing.purchaseCost}
                      onChange={(e) =>
                        setEditingPricing({ ...editingPricing, purchaseCost: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-2 border border-stone-300 rounded-lg font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Packaging Cost (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingPricing.packagingCost}
                      onChange={(e) =>
                        setEditingPricing({ ...editingPricing, packagingCost: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-2 border border-stone-300 rounded-lg font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Operational Cost (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingPricing.operationalExpense}
                      onChange={(e) =>
                        setEditingPricing({ ...editingPricing, operationalExpense: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-2 border border-stone-300 rounded-lg font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Selling Price (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={editingProduct.sellingPrice}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, sellingPrice: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-2 border border-stone-300 rounded-lg font-mono bg-white font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Est. Net Profit</label>
                    <div className="px-2.5 py-2 border border-stone-200 rounded-lg font-mono bg-white font-bold text-[#0F5A43]">
                      ₹
                      {(
                        editingProduct.sellingPrice -
                        editingPricing.purchaseCost -
                        editingPricing.packagingCost -
                        editingPricing.operationalExpense
                      ).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingProduct.active}
                    onChange={(e) => setEditingProduct({ ...editingProduct, active: e.target.checked })}
                  />
                  <span>Active on Storefront</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingProduct.featured}
                    onChange={(e) => setEditingProduct({ ...editingProduct, featured: e.target.checked })}
                  />
                  <span>Featured</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingProduct.newArrival}
                    onChange={(e) => setEditingProduct({ ...editingProduct, newArrival: e.target.checked })}
                  />
                  <span>New Arrival</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingProduct.bestSeller}
                    onChange={(e) => setEditingProduct({ ...editingProduct, bestSeller: e.target.checked })}
                  />
                  <span>Best Seller</span>
                </label>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 bg-[#0F5A43] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Save Product &amp; Sync
              </button>
            </form>
          )}

          <div className="bg-white border border-stone-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] border-b border-stone-200 text-stone-600">
                <tr>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Inventory Stock</th>
                  <th className="py-3 px-4">Selling Price</th>
                  <th className="py-3 px-4">Private Cost</th>
                  <th className="py-3 px-4">Private Margin</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {displayedProducts.map((p) => {
                  const priv = pricingMap[p.id];
                  const totalCost = priv
                    ? priv.purchaseCost + priv.packagingCost + priv.operationalExpense
                    : 0;
                  return (
                    <tr key={p.id} className="hover:bg-stone-50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            className="w-10 h-10 object-contain rounded bg-[#F4F2ED] p-0.5 shrink-0"
                          />
                          <div>
                            <div className="font-semibold text-stone-900">{p.name}</div>
                            {p.verificationNote && (
                              <div className="text-[11px] text-amber-800">{p.verificationNote}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-stone-600">{p.category}</td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-2 font-mono tabular-nums">
                          <button
                            type="button"
                            onClick={() => void handleAdjustStock(p.id, -1)}
                            className="w-6 h-6 border border-stone-300 rounded text-stone-700 hover:bg-stone-100 cursor-pointer"
                          >
                            -
                          </button>
                          <span className={p.stock <= 10 ? 'text-red-700 font-bold' : 'text-stone-900 font-semibold'}>
                            {p.stock}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleAdjustStock(p.id, 1)}
                            className="w-6 h-6 border border-stone-300 rounded text-stone-700 hover:bg-stone-100 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold">₹{p.sellingPrice}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-stone-600">
                        {priv ? `₹${totalCost.toFixed(2)}` : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[#0F5A43] font-semibold">
                        {priv ? `${priv.profitMarginPercent}% (₹${priv.netProfitPerUnit})` : '—'}
                      </td>
                      <td className="py-3 px-4">{p.active ? 'Active' : 'Inactive'}</td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditProduct(p)}
                          className="p-1.5 text-stone-600 hover:text-stone-950 cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="w-4 h-4 inline" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProduct(p.id)}
                          className="p-1.5 text-stone-500 hover:text-red-700 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: CATEGORY MANAGEMENT (Add, Rename, Hide, Remove) */}
      {tab === 'categories' && storeConfig && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const clean = newCategoryName.trim();
              if (!clean) return;
              const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
              const newCat: Category = {
                id: `cat-${slug}-${Date.now().toString().slice(-4)}`,
                name: clean,
                slug: slug || `cat-${Date.now()}`,
                description: newCategoryDesc.trim(),
                sortOrder: categories.length + 1,
                active: true,
                updatedAt: new Date().toISOString(),
              };
              const nextCats = [...categories, newCat];
              setCategories(nextCats);
              setNewCategoryName('');
              setNewCategoryDesc('');
              await syncAllCatalog(nextCats, products, pricingMap, storeConfig);
            }}
            className="md:col-span-4 bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
              <FolderKanban className="w-4 h-4 text-[#0F5A43]" />
              <span>Add New Category</span>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Category Name *</label>
              <input
                type="text"
                required
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={newCategoryDesc}
                onChange={(e) => setNewCategoryDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 bg-[#0F5A43] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Add Category
            </button>
          </form>

          <div className="md:col-span-8 bg-white border border-stone-200 rounded-2xl divide-y divide-stone-100">
            {categories.map((cat) => (
              <div key={cat.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                {editingCategoryId === cat.id ? (
                  <div className="flex-1 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={editCategoryName}
                      onChange={(e) => setEditCategoryName(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={editCategoryDesc}
                      onChange={(e) => setEditCategoryDesc(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const oldName = cat.name;
                        const newName = editCategoryName.trim() || cat.name;
                        const nextCats = categories.map((c) =>
                          c.id === cat.id ? { ...c, name: newName, description: editCategoryDesc.trim() } : c
                        );
                        const nextProds = products.map((p) =>
                          p.category === oldName ? { ...p, category: newName } : p
                        );
                        setCategories(nextCats);
                        setProducts(nextProds);
                        setEditingCategoryId(null);
                        await syncAllCatalog(nextCats, nextProds, pricingMap, storeConfig);
                      }}
                      className="px-3 py-1.5 bg-[#0F5A43] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCategoryId(null)}
                      className="px-2.5 py-1.5 text-xs text-stone-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="text-sm font-semibold text-stone-900">{cat.name}</div>
                      <div className="text-xs text-stone-500">{cat.description}</div>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCategoryId(cat.id);
                          setEditCategoryName(cat.name);
                          setEditCategoryDesc(cat.description);
                        }}
                        className="text-stone-700 hover:underline cursor-pointer"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const nextCats = categories.map((c) =>
                            c.id === cat.id ? { ...c, active: !c.active } : c
                          );
                          setCategories(nextCats);
                          await syncAllCatalog(nextCats, products, pricingMap, storeConfig);
                        }}
                        className="px-3 py-1.5 border border-stone-300 rounded-lg cursor-pointer"
                      >
                        {cat.active ? 'Active' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const nextCats = categories.filter((c) => c.id !== cat.id);
                          setCategories(nextCats);
                          await syncAllCatalog(nextCats, products, pricingMap, storeConfig);
                        }}
                        className="text-red-700 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: CUSTOMER MANAGEMENT */}
      {tab === 'customers' && (
        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-stone-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0F5A43]" />
                <span>Registered Customer Accounts</span>
              </h2>
              <p className="text-xs text-stone-500">
                Customers remain strictly isolated in CUSTOMER role and cannot access Owner Admin capabilities.
              </p>
            </div>
          </div>

          {customers.length === 0 ? (
            <div className="text-xs text-stone-500 py-8 text-center">No registered customer accounts yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9F6] border-b border-stone-200 text-stone-600">
                  <tr>
                    <th className="py-2.5 px-3">Full Name</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3">Verification</th>
                    <th className="py-2.5 px-3">Mobile</th>
                    <th className="py-2.5 px-3">Orders</th>
                    <th className="py-2.5 px-3">Verified Spend</th>
                    <th className="py-2.5 px-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {customers.map((c) => (
                    <tr key={c.customerId} className="hover:bg-stone-50">
                      <td className="py-3 px-3 font-semibold text-stone-900">{c.fullName}</td>
                      <td className="py-3 px-3 text-stone-700">{c.email}</td>
                      <td className="py-3 px-3">
                        <span className={`font-semibold ${c.emailVerified ? 'text-[#0F5A43]' : 'text-amber-700'}`}>
                          {c.emailVerified ? 'Verified' : 'Unverified'}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-stone-700">{c.mobileNumber || '—'}</td>
                      <td className="py-3 px-3 font-mono">{c.orderCount}</td>
                      <td className="py-3 px-3 font-mono font-semibold text-stone-900">₹{c.totalSpent}</td>
                      <td className="py-3 px-3 text-stone-500">
                        {new Date(c.accountCreatedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: DELIVERY & WEBSITE SETTINGS */}
      {tab === 'delivery' && storeConfig && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const parsedPins = pinCodesText
              .split(',')
              .map((s) => s.trim())
              .filter((s) => /^[0-9]{6}$/.test(s));
            const nextCfg: StoreConfig = {
              ...storeConfig,
              serviceablePinCodes: parsedPins,
              updatedAt: new Date().toISOString(),
            };
            setStoreConfig(nextCfg);
            await syncAllCatalog(categories, products, pricingMap, nextCfg);
          }}
          className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-center gap-2 text-base font-semibold text-stone-900 pb-3 border-b border-stone-100">
            <Settings className="w-4 h-4 text-[#0F5A43]" />
            <span>Website Settings, UPI &amp; Delivery Rules</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Store Name</label>
              <input
                type="text"
                value={storeConfig.storeName}
                onChange={(e) => setStoreConfig({ ...storeConfig, storeName: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-stone-700 mb-1">Tagline</label>
              <input
                type="text"
                value={storeConfig.tagline}
                onChange={(e) => setStoreConfig({ ...storeConfig, tagline: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-stone-700 mb-1">Complete Shop Address</label>
              <input
                type="text"
                value={storeConfig.address}
                onChange={(e) => setStoreConfig({ ...storeConfig, address: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Store PIN Code</label>
              <input
                type="text"
                value={storeConfig.pinCode}
                onChange={(e) => setStoreConfig({ ...storeConfig, pinCode: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">City</label>
              <input
                type="text"
                value={storeConfig.city}
                onChange={(e) => setStoreConfig({ ...storeConfig, city: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">State</label>
              <input
                type="text"
                value={storeConfig.state}
                onChange={(e) => setStoreConfig({ ...storeConfig, state: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Google Maps Direction Link</label>
              <input
                type="url"
                value={storeConfig.googleMapsUrl}
                onChange={(e) => setStoreConfig({ ...storeConfig, googleMapsUrl: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Official WhatsApp Number</label>
              <input
                type="text"
                value={storeConfig.whatsappNumber}
                onChange={(e) => setStoreConfig({ ...storeConfig, whatsappNumber: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Official Instagram Handle</label>
              <input
                type="text"
                value={storeConfig.instagramHandle}
                onChange={(e) => setStoreConfig({ ...storeConfig, instagramHandle: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Homepage Banner / Store Photo URL</label>
              <input
                type="text"
                value={storeConfig.storePhotoUrl}
                onChange={(e) => setStoreConfig({ ...storeConfig, storePhotoUrl: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Official Store UPI ID</label>
              <input
                type="text"
                value={storeConfig.upiId}
                onChange={(e) => setStoreConfig({ ...storeConfig, upiId: e.target.value })}
                placeholder="e.g. ambikastore@okicici"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">UPI Payee Name</label>
              <input
                type="text"
                value={storeConfig.upiPayeeName}
                onChange={(e) => setStoreConfig({ ...storeConfig, upiPayeeName: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-stone-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Max Delivery Radius (km · 0 = All India)</label>
              <input
                type="number"
                min={0}
                value={storeConfig.maxDeliveryDistanceKm}
                onChange={(e) => setStoreConfig({ ...storeConfig, maxDeliveryDistanceKm: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Minimum Order Amount (₹)</label>
              <input
                type="number"
                value={storeConfig.minOrderAmount}
                onChange={(e) => setStoreConfig({ ...storeConfig, minOrderAmount: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Delivery Charge Below ₹100 (₹)</label>
              <input
                type="number"
                value={storeConfig.below100Charge}
                onChange={(e) => setStoreConfig({ ...storeConfig, below100Charge: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Delivery Charge ₹100+ (₹)</label>
              <input
                type="number"
                value={storeConfig.above100Charge}
                onChange={(e) => setStoreConfig({ ...storeConfig, above100Charge: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Free Delivery Threshold (₹)</label>
              <input
                type="number"
                value={storeConfig.freeDeliveryThreshold}
                onChange={(e) => setStoreConfig({ ...storeConfig, freeDeliveryThreshold: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Distant Surcharge (₹ / km)</label>
              <input
                type="number"
                value={storeConfig.distantChargePerKm}
                onChange={(e) => setStoreConfig({ ...storeConfig, distantChargePerKm: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Estimated Delivery (Days)</label>
              <input
                type="number"
                value={storeConfig.estimatedDeliveryDays}
                onChange={(e) => setStoreConfig({ ...storeConfig, estimatedDeliveryDays: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Serviceable PIN Codes (comma-separated)</label>
              <input
                type="text"
                value={pinCodesText}
                onChange={(e) => setPinCodesText(e.target.value)}
                placeholder="Leave blank for all India"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Save Store &amp; Delivery Settings
          </button>
        </form>
      )}

      {/* TAB 7: INSTAGRAM SETUP PLAN & WHATSAPP LOGS */}
      {tab === 'marketing' && storeConfig && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <Instagram className="w-5 h-5 text-[#0F5A43]" />
              <span>Instagram Business Setup Plan</span>
            </div>
            <div className="text-xs text-stone-700 space-y-3 leading-relaxed">
              <div>
                <strong>Recommended Profile Name:</strong> {storeConfig.storeName} | Cosmetics &amp; Gift Articles
              </div>
              <div>
                <strong>Handle:</strong> {storeConfig.instagramHandle}
              </div>
              <div>
                <strong>Bio Template:</strong>
                <pre className="mt-1 p-3 bg-[#FAF9F6] border border-stone-200 rounded-lg whitespace-pre-wrap font-sans text-xs">
                  {`${storeConfig.storeName}\nAuthentic Cosmetics · Novelty Finds · Devotional & Vastu Frames\nAddress: ${storeConfig.address}, ${storeConfig.city}\nWhatsApp Orders: ${storeConfig.whatsappNumber}\nShop Online & Track Orders 👇`}
                </pre>
              </div>
              <div>
                <strong>Website Link:</strong> {window.location.origin}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <MessageSquare className="w-5 h-5 text-[#0F5A43]" />
              <span>WhatsApp Business API Notification Logs</span>
            </div>
            {waLogs.length === 0 ? (
              <p className="text-xs text-stone-500 py-6">
                No order notifications triggered yet. Notifications automatically fire on payment confirmation and order status transitions.
              </p>
            ) : (
              <div className="divide-y divide-stone-100 max-h-[420px] overflow-y-auto">
                {waLogs.map((log) => (
                  <div key={log.logId} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-stone-900">
                        {log.orderId} · {log.eventStatus}
                      </span>
                      <span
                        className={`font-semibold ${
                          log.deliveryStatus === 'Sent'
                            ? 'text-[#0F5A43]'
                            : log.deliveryStatus === 'Failed'
                            ? 'text-red-700'
                            : 'text-amber-800'
                        }`}
                      >
                        {log.deliveryStatus}
                      </span>
                    </div>
                    <div className="text-stone-600">To: {log.recipientPhone}</div>
                    {log.errorMessage && <div className="text-amber-800">{log.errorMessage}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 8: ADMIN ACCOUNT SETTINGS & SECURITY SETTINGS (Sections 13 & 14) */}
      {tab === 'security' && (
        <div className="space-y-6">
          {/* Admin Identity Card */}
          <div className="bg-white border border-stone-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs space-y-1">
              <div className="font-semibold text-stone-900 text-sm">Owner Administrator Account</div>
              <div className="text-stone-600">
                Admin ID: <strong className="text-stone-900">{adminProfile.username}</strong> · Registered Email:{' '}
                <strong className="text-stone-900">{adminProfile.registeredEmail}</strong> (Verified)
              </div>
              <div className="text-stone-500">
                Created: {new Date(adminProfile.createdAt).toLocaleString()}
                {adminProfile.lastLogin && ` · Last Login: ${new Date(adminProfile.lastLogin).toLocaleString()}`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleLogoutAllDevices()}
              className="px-4 py-2.5 bg-red-700 hover:bg-red-800 text-white text-xs font-semibold rounded-xl self-start cursor-pointer"
            >
              Logout from All Devices
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Change Admin ID */}
            <form onSubmit={handleChangeAdminId} className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-stone-900">Change Admin ID / Username</h3>
              <div>
                <label className="block text-stone-600 mb-1">New Admin ID (4–32 chars)</label>
                <input
                  type="text"
                  required
                  value={newAdminId}
                  onChange={(e) => setNewAdminId(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-stone-600 mb-1">Current Admin Password</label>
                <input
                  type="password"
                  required
                  value={adminIdCurrentPwd}
                  onChange={(e) => setAdminIdCurrentPwd(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#0F5A43] text-white font-semibold rounded-lg cursor-pointer"
              >
                Update Admin ID
              </button>
            </form>

            {/* Change Admin Password */}
            <form onSubmit={handleChangeAdminPassword} className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#0F5A43]" />
                <span>Change Admin Password</span>
              </h3>
              <div>
                <label className="block text-stone-600 mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={pwdCurrent}
                  onChange={(e) => setPwdCurrent(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-stone-600 mb-1">New Strong Password (12+)</label>
                  <input
                    type="password"
                    required
                    value={pwdNew}
                    onChange={(e) => setPwdNew(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 mb-1">Confirm New Password</label>
                  <input
                    type="password"
                    required
                    value={pwdConfirm}
                    onChange={(e) => setPwdConfirm(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#0F5A43] text-white font-semibold rounded-lg cursor-pointer"
              >
                Update Password &amp; Revoke Other Sessions
              </button>
            </form>

            {/* Change Registered Email */}
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-stone-900">Change Registered Recovery Email</h3>
              {!emailChangeSent ? (
                <form onSubmit={handleRequestEmailChange} className="space-y-3">
                  <div>
                    <label className="block text-stone-600 mb-1">New Email Address</label>
                    <input
                      type="email"
                      required
                      value={emailChangeTarget}
                      onChange={(e) => setEmailChangeTarget(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 mb-1">Current Admin Password</label>
                    <input
                      type="password"
                      required
                      value={emailChangeCurrentPwd}
                      onChange={(e) => setEmailChangeCurrentPwd(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-stone-900 text-white font-semibold rounded-lg cursor-pointer"
                  >
                    Send Verification OTP to New Email
                  </button>
                </form>
              ) : (
                <form onSubmit={handleConfirmEmailChange} className="space-y-3">
                  <div>
                    <label className="block text-stone-600 mb-1">6-Digit OTP sent to {emailChangeTarget}</label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={emailChangeOtp}
                      onChange={(e) => setEmailChangeOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[#0F5A43] text-white font-semibold rounded-lg cursor-pointer"
                    >
                      Verify &amp; Save Email
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmailChangeSent(false)}
                      className="px-3 py-2 border border-stone-300 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Rotate Two-Factor Authenticator QR */}
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-[#0F5A43]" />
                <span>Rotate Two-Step Authenticator App Key</span>
              </h3>
              {!newTotpQr ? (
                <form onSubmit={handleRotateTotp} className="space-y-3">
                  <div>
                    <label className="block text-stone-600 mb-1">Confirm Current Password</label>
                    <input
                      type="password"
                      required
                      value={totpRotatePwd}
                      onChange={(e) => setTotpRotatePwd(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-stone-900 text-white font-semibold rounded-lg cursor-pointer"
                  >
                    Generate New Authenticator QR Code
                  </button>
                </form>
              ) : (
                <form onSubmit={handleConfirmRotateTotp} className="space-y-3">
                  <div className="flex items-center gap-4">
                    <img src={newTotpQr} alt="New TOTP QR" className="w-28 h-28 border rounded-lg" />
                    <div className="text-[11px] break-all space-y-1">
                      <div className="text-stone-500">Manual Key:</div>
                      <div className="font-mono bg-stone-100 p-2 rounded">{newTotpKey}</div>
                    </div>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={newTotpConfirmCode}
                    onChange={(e) => setNewTotpConfirmCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit code from new QR"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#0F5A43] text-white font-semibold rounded-lg cursor-pointer"
                  >
                    Confirm &amp; Activate New 2FA Key
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Active Sessions & Trusted Devices */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
              <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
                <MonitorSmartphone className="w-4 h-4 text-[#0F5A43]" />
                <span>Active Admin Sessions ({sessions.length})</span>
              </h3>
              <div className="divide-y divide-stone-100 text-xs">
                {sessions.map((s) => (
                  <div key={s.sessionId} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-stone-900 truncate">
                        {s.deviceInformation}{' '}
                        {s.isCurrent && (
                          <span className="ml-1 px-1.5 py-0.5 bg-[#0F5A43]/10 text-[#0F5A43] rounded text-[10px]">
                            Current
                          </span>
                        )}
                      </div>
                      <div className="text-stone-500">
                        IP: {s.ipAddress} · Active: {new Date(s.lastActiveAt).toLocaleString()}
                      </div>
                    </div>
                    {!s.isCurrent && (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/admin/security/sessions/${encodeURIComponent(s.sessionId)}/revoke`, {
                            method: 'POST',
                            headers: ADMIN_HEADERS,
                            credentials: 'include',
                          });
                          await loadOverview();
                        }}
                        className="text-red-700 hover:underline shrink-0 cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
              <h3 className="text-sm font-semibold text-stone-900">Trusted Browser Devices ({trustedDevices.length})</h3>
              {trustedDevices.length === 0 ? (
                <p className="text-xs text-stone-500">No devices currently exempted from 2FA.</p>
              ) : (
                <div className="divide-y divide-stone-100 text-xs">
                  {trustedDevices.map((d) => (
                    <div key={d.deviceId} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-stone-900 truncate">{d.deviceLabel}</div>
                        <div className="text-stone-500">Expires: {new Date(d.expiresAt).toLocaleDateString()}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/admin/security/trusted-devices/${encodeURIComponent(d.deviceId)}/revoke`, {
                            method: 'POST',
                            headers: ADMIN_HEADERS,
                            credentials: 'include',
                          });
                          await loadOverview();
                        }}
                        className="text-red-700 hover:underline shrink-0 cursor-pointer"
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Security Audit Logs */}
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-[#0F5A43]" />
              <span>Owner Security Audit Logs</span>
            </h3>
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9F6] border-b border-stone-200 text-stone-600 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Time</th>
                    <th className="py-2 px-3">Event</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">IP</th>
                    <th className="py-2 px-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {securityLogs.map((log) => (
                    <tr key={log.logId}>
                      <td className="py-2 px-3 font-mono text-[11px] text-stone-500 whitespace-nowrap">
                        {new Date(log.loginTime).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 font-semibold text-stone-900">{log.eventType}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`font-semibold ${
                            log.verificationStatus === 'SUCCESS'
                              ? 'text-[#0F5A43]'
                              : log.verificationStatus === 'FAILED' || log.verificationStatus === 'LOCKED'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {log.verificationStatus}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono text-stone-600">{log.ipAddress}</td>
                      <td className="py-2 px-3 text-stone-700">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
