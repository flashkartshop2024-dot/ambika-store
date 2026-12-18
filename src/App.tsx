import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { AccountView } from './components/AccountView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutView } from './components/CheckoutView';
import type { CustomerAuthTab } from './components/CustomerAuthPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { MyOrdersView } from './components/MyOrdersView';
import { Navbar, type ActivePage } from './components/Navbar';
import { PaymentView } from './components/PaymentView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SupportAndPoliciesView, type PolicyTab } from './components/SupportAndPoliciesView';
import { DEFAULT_CATEGORIES, DEFAULT_STORE_CONFIG, INITIAL_PRODUCTS } from './data/initialCatalog';
import {
  logoutUser,
  saveInitialOrderToFirestore,
  subscribeToAuth,
  syncCustomerBackendSession,
} from './lib/firebase';
import type {
  AdminPublicProfile,
  CartItem,
  Category,
  Order,
  PaymentSession,
  Product,
  StoreConfig,
} from './types/store';

const CART_STORAGE_KEY = 'ambika_store_cart_v1';

function loadSavedCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function resolveInitialRoute(): { page: ActivePage; authTab: CustomerAuthTab } {
  if (typeof window === 'undefined') return { page: 'home', authTab: 'login' };
  const path = window.location.pathname.toLowerCase();
  if (path === '/admin' || path === '/admin/login' || path === '/owner') {
    return { page: 'admin', authTab: 'login' };
  }
  if (path === '/login') return { page: 'account', authTab: 'login' };
  if (path === '/register') return { page: 'account', authTab: 'register' };
  if (path === '/account') return { page: 'account', authTab: 'login' };
  if (path === '/orders') return { page: 'orders', authTab: 'login' };
  if (path === '/shop') return { page: 'shop', authTab: 'login' };
  if (path === '/categories') return { page: 'categories', authTab: 'login' };
  if (path === '/support') return { page: 'support', authTab: 'login' };
  return { page: 'home', authTab: 'login' };
}

function pageToPath(page: ActivePage, authTab?: CustomerAuthTab): string {
  switch (page) {
    case 'home':
      return '/';
    case 'shop':
      return '/shop';
    case 'categories':
      return '/categories';
    case 'orders':
      return '/orders';
    case 'support':
      return '/support';
    case 'account':
      return authTab === 'register' ? '/register' : '/account';
    case 'admin':
      return '/admin';
    case 'checkout':
      return '/checkout';
    case 'payment':
      return '/payment';
  }
}

function StorefrontApp() {
  const initial = resolveInitialRoute();
  const [user, setUser] = useState<User | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminPublicProfile | null>(null);

  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(DEFAULT_STORE_CONFIG);

  const [activePage, setActivePage] = useState<ActivePage>(initial.page);
  const [customerAuthTab, setCustomerAuthTab] = useState<CustomerAuthTab>(initial.authTab);
  const [policyTab, setPolicyTab] = useState<PolicyTab>('about');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [cartOpen, setCartOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>(loadSavedCart);

  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [activePaymentSession, setActivePaymentSession] = useState<PaymentSession | null>(null);
  const [gatewayPublicKey, setGatewayPublicKey] = useState<string | null>(null);
  const [upiConfigured, setUpiConfigured] = useState(false);

  const navigateTo = useCallback((page: ActivePage, authTab?: CustomerAuthTab) => {
    setActivePage(page);
    if (authTab) setCustomerAuthTab(authTab);
    const targetPath = pageToPath(page, authTab);
    if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Browser Back / Forward sync
  useEffect(() => {
    const onPopState = () => {
      const next = resolveInitialRoute();
      setActivePage(next.page);
      setCustomerAuthTab(next.authTab);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Separate Customer Firebase Auth Subscription
  useEffect(() => {
    const unsub = subscribeToAuth(async (u) => {
      setUser(u);
      if (u && u.emailVerified) {
        await syncCustomerBackendSession(u);
      }
    });
    return unsub;
  }, []);

  // Independent Owner Admin HttpOnly Cookie Session Check
  useEffect(() => {
    fetch('/api/admin/auth/me', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated?: boolean; admin?: AdminPublicProfile | null } | null) => {
        if (data?.authenticated && data.admin) {
          setAdminProfile(data.admin);
        } else {
          setAdminProfile(null);
        }
      })
      .catch(() => setAdminProfile(null));
  }, []);

  useEffect(() => {
    fetch('/api/catalog')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { categories?: Category[]; products?: Product[]; storeConfig?: StoreConfig } | null) => {
        if (!data) return;
        if (Array.isArray(data.categories) && data.categories.length) setCategories(data.categories);
        if (Array.isArray(data.products) && data.products.length) setProducts(data.products);
        if (data.storeConfig) setStoreConfig(data.storeConfig);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [cartItems]);

  const handleCustomerSignOut = async () => {
    await logoutUser();
    navigateTo('home');
  };

  const handleAddToCart = (
    product: Product,
    variantLabel: string,
    unitPrice: number,
    originalPrice?: number,
    qty = 1
  ) => {
    const itemId = `${product.id}__${variantLabel}`;
    setCartItems((prev) => {
      const existing = prev.find((i) => i.id === itemId);
      if (existing) {
        return prev.map((i) =>
          i.id === itemId ? { ...i, quantity: Math.min(50, i.quantity + qty) } : i
        );
      }
      return [
        ...prev,
        {
          id: itemId,
          productId: product.id,
          productName: product.name,
          productImage: product.imageUrl,
          variantLabel,
          unitPrice,
          originalPrice,
          quantity: qty,
        },
      ];
    });
  };

  const handleBuyNow = (
    product: Product,
    variantLabel: string,
    unitPrice: number,
    originalPrice?: number,
    qty = 1
  ) => {
    handleAddToCart(product, variantLabel, unitPrice, originalPrice, qty);
    setCartOpen(false);
    navigateTo('checkout');
  };

  const handleUpdateCartQty = (itemId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) => (item.id === itemId ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (itemId: string) => {
    setCartItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleClearCartAfterSuccess = useCallback(() => {
    setCartItems([]);
  }, []);

  const handleOrderUpdated = useCallback((updated: Order) => {
    setActiveOrder(updated);
  }, []);

  const handleResumePayment = async (order: Order) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/payments/recreate-session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ orderId: order.orderId }),
    });
    const data = (await res.json()) as {
      order?: Order;
      paymentSession?: PaymentSession;
      gatewayPublicKey?: string | null;
      upiConfigured?: boolean;
    };
    if (res.ok && data.order && data.paymentSession) {
      setActiveOrder(data.order);
      setActivePaymentSession(data.paymentSession);
      setGatewayPublicKey(data.gatewayPublicKey ?? null);
      setUpiConfigured(Boolean(data.upiConfigured));
      navigateTo('payment');
    }
  };

  const totalCartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-stone-900">
      <Navbar
        activePage={activePage}
        onNavigate={navigateTo}
        cartCount={totalCartCount}
        onOpenCart={() => setCartOpen(true)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        userEmail={user?.emailVerified ? user.email : null}
        isAdminAuthenticated={Boolean(adminProfile)}
      />

      <main className="flex-1">
        {(activePage === 'home' || activePage === 'shop' || activePage === 'categories') && (
          <HomeView
            mode={activePage}
            products={products}
            categories={categories}
            storeConfig={storeConfig}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedCategory={selectedCategory}
            onSelectCategory={(cat) => setSelectedCategory(cat)}
            onSelectProduct={(p) => setSelectedProduct(p)}
            onAddToCart={(p, v, price, mrp) => handleAddToCart(p, v, price, mrp, 1)}
            onNavigateShop={() => navigateTo('shop')}
            onNavigateSupport={() => {
              setPolicyTab('about');
              navigateTo('support');
            }}
          />
        )}

        {activePage === 'checkout' && (
          <CheckoutView
            user={user}
            items={cartItems}
            storeConfig={storeConfig}
            onBackToShop={() => navigateTo('shop')}
            onSessionCreated={(payload) => {
              setActiveOrder(payload.order);
              setActivePaymentSession(payload.paymentSession);
              setGatewayPublicKey(payload.gatewayPublicKey);
              setUpiConfigured(payload.upiConfigured);
              void saveInitialOrderToFirestore(payload.order).catch(() => {});
              navigateTo('payment');
            }}
          />
        )}

        {activePage === 'payment' && activeOrder && activePaymentSession && (
          <PaymentView
            user={user}
            order={activeOrder}
            paymentSession={activePaymentSession}
            gatewayPublicKey={gatewayPublicKey}
            upiConfigured={upiConfigured}
            storeConfig={storeConfig}
            onOrderUpdated={handleOrderUpdated}
            onSessionReplaced={(sess, ord) => {
              setActivePaymentSession(sess);
              setActiveOrder(ord);
            }}
            onViewMyOrders={() => navigateTo('orders')}
            onClearCartAfterSuccess={handleClearCartAfterSuccess}
          />
        )}

        {activePage === 'orders' && (
          <MyOrdersView
            user={user}
            storeConfig={storeConfig}
            onResumePayment={handleResumePayment}
          />
        )}

        {activePage === 'account' && (
          <AccountView
            user={user}
            storeConfig={storeConfig}
            initialAuthTab={customerAuthTab}
            onSignOut={handleCustomerSignOut}
            onOpenAdminLogin={() => navigateTo('admin')}
            onResumePayment={handleResumePayment}
          />
        )}

        {activePage === 'support' && (
          <SupportAndPoliciesView
            storeConfig={storeConfig}
            initialTab={policyTab}
            isAdminAuthenticated={Boolean(adminProfile)}
            onOpenAdminLogin={() => navigateTo('admin')}
          />
        )}

        {activePage === 'admin' && (
          <AdminDashboardView
            adminProfile={adminProfile}
            onAdminAuthenticated={(admin) => setAdminProfile(admin)}
            onAdminLoggedOut={() => setAdminProfile(null)}
            onBackToStorefront={() => navigateTo('home')}
            onCatalogUpdated={(payload) => {
              setCategories(payload.categories);
              setProducts(payload.products);
              setStoreConfig(payload.storeConfig);
            }}
          />
        )}
      </main>

      {/* Clean Footer with Clearly Separated Customer Account & Owner Administration */}
      <footer className="bg-white border-t border-stone-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 text-xs text-stone-600">
          <div className="space-y-2.5 lg:col-span-1">
            <div className="flex items-center gap-2.5">
              <img
                src="/src/assets/images/ambika_store_logo_1797601334402.jpg"
                alt="Ambika Store Logo"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-amber-600/30"
              />
              <span className="font-display text-lg font-bold text-stone-950">{storeConfig.storeName}</span>
            </div>
            <p className="leading-relaxed">{storeConfig.tagline}</p>
            <p className="leading-relaxed">
              {storeConfig.address}, {storeConfig.city}, {storeConfig.state} — {storeConfig.pinCode}
            </p>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-stone-900">Customer Account</div>
            <ul className="space-y-1.5">
              <li>
                <button type="button" onClick={() => navigateTo('account')} className="hover:text-stone-950 cursor-pointer">
                  My Account
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('account', 'login')}
                  className="hover:text-stone-950 cursor-pointer"
                >
                  Customer Login
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('account', 'register')}
                  className="hover:text-stone-950 cursor-pointer"
                >
                  Register
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigateTo('orders')} className="hover:text-stone-950 cursor-pointer">
                  My Orders
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-stone-900">Shopping &amp; Policies</div>
            <ul className="space-y-1.5">
              <li>
                <button type="button" onClick={() => navigateTo('shop')} className="hover:text-stone-950 cursor-pointer">
                  All Products
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setPolicyTab('delivery');
                    navigateTo('support');
                  }}
                  className="hover:text-stone-950 cursor-pointer"
                >
                  Delivery &amp; Cancellation Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setPolicyTab('returns');
                    navigateTo('support');
                  }}
                  className="hover:text-stone-950 cursor-pointer"
                >
                  Return &amp; Refund Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setPolicyTab('privacy');
                    navigateTo('support');
                  }}
                  className="hover:text-stone-950 cursor-pointer"
                >
                  Privacy Policy &amp; Terms
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-stone-900">Owner Administration</div>
            <ul className="space-y-1.5">
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('admin')}
                  className="hover:text-[#0F5A43] font-medium cursor-pointer"
                >
                  Admin Login
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('admin')}
                  className="hover:text-[#0F5A43] font-medium cursor-pointer"
                >
                  Owner Dashboard
                </button>
              </li>
            </ul>
            <p className="text-[11px] text-stone-400 pt-1">
              Protected by independent admin credentials and mandatory Two-Step Verification.
            </p>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-stone-900">Connect</div>
            <p>Mobile / WhatsApp: {storeConfig.whatsappNumber}</p>
            <p className="space-x-2">
              <span>Instagram:</span>
              <a
                href="https://www.instagram.com/choti_jaiswal5558/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-stone-800 hover:text-[#0F5A43] underline"
              >
                @choti_jaiswal5558
              </a>
              <span>·</span>
              <a
                href="https://www.instagram.com/suraj.jaysawal/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-stone-800 hover:text-[#0F5A43] underline"
              >
                @suraj.jaysawal
              </a>
            </p>
            <a
              href={storeConfig.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block font-semibold text-[#0F5A43] hover:underline pt-1"
            >
              Google Maps Directions &rarr;
            </a>
          </div>
        </div>
        <div className="border-t border-stone-100 py-4 px-4 text-center text-xs text-stone-500">
          &copy; {new Date().getFullYear()} {storeConfig.storeName}. All rights reserved.
        </div>
      </footer>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        storeConfig={storeConfig}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onProceedToCheckout={() => {
          setCartOpen(false);
          navigateTo('checkout');
        }}
      />

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StorefrontApp />
    </ErrorBoundary>
  );
}
