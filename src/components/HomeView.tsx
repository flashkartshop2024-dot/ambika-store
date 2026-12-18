import { ArrowRight, ExternalLink, Instagram, MapPin, MessageCircle, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Category, Product, StoreConfig } from '../types/store';
import { ProductCard } from './ProductCard';

interface HomeViewProps {
  mode: 'home' | 'shop' | 'categories';
  products: Product[];
  categories: Category[];
  storeConfig: StoreConfig;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, variantLabel: string, unitPrice: number, originalPrice?: number) => void;
  onNavigateShop: () => void;
  onNavigateSupport: () => void;
}

export function HomeView({
  mode,
  products,
  categories,
  storeConfig,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  onSelectProduct,
  onAddToCart,
  onNavigateShop,
  onNavigateSupport,
}: HomeViewProps) {
  const [promoVisible, setPromoVisible] = useState(true);
  const [collectionTab, setCollectionTab] = useState<'all' | 'featured' | 'new' | 'bestsellers'>('all');

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.active) return false;
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (collectionTab === 'featured' && !p.featured) return false;
      if (collectionTab === 'new' && !p.newArrival) return false;
      if (collectionTab === 'bestsellers' && !p.bestSeller) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, collectionTab, searchQuery]);

  const whatsappDigits = storeConfig.whatsappNumber.replace(/\D/g, '');
  const whatsappLink = whatsappDigits.length >= 10 ? `https://wa.me/${whatsappDigits}` : undefined;

  return (
    <div className="space-y-12 pb-16">
      {/* Slim Promotional Banner (<= 40px) */}
      {promoVisible && mode === 'home' && (
        <div className="bg-[#18181B] text-stone-100 text-xs px-4 py-2 flex items-center justify-center gap-4 relative">
          <p className="text-center truncate">
            {storeConfig.maxDeliveryDistanceKm <= 0
              ? 'Pan-India delivery available across all states & PIN codes'
              : `Local delivery up to ${storeConfig.maxDeliveryDistanceKm} km`}
            <span className="mx-2 text-stone-500">·</span>
            Free delivery on orders ₹{storeConfig.freeDeliveryThreshold}+
            <span className="mx-2 text-stone-500">·</span>
            Server-verified UPI checkout
          </p>
          <button
            type="button"
            onClick={() => setPromoVisible(false)}
            aria-label="Dismiss announcement"
            className="text-stone-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Hero Section (Home Mode Only) */}
      {mode === 'home' && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
          {/* Featured Full-Width Store Banner (Full Aspect, Uncropped) */}
          <div className="rounded-2xl overflow-hidden border border-stone-200 shadow-sm bg-[#7F1D1D]">
            <img
              src={storeConfig.storePhotoUrl || '/src/assets/images/ambika_store_banner_1797601334011.jpg'}
              alt="Ambika Novelty And Cosmetics Store & Gift Article Banner"
              referrerPolicy="no-referrer"
              onError={(e) => {
                const target = e.currentTarget;
                if (!target.src.includes('ambika_store_banner_1797601334011.jpg')) {
                  target.src = '/src/assets/images/ambika_store_banner_1797601334011.jpg';
                }
              }}
              className="w-full h-auto block object-contain"
            />
          </div>

          {/* Editorial Storefront Introduction, Search & Store Quick Info */}
          <div className="flex flex-col justify-between bg-white border border-stone-200/90 rounded-2xl p-6 sm:p-10">
            <div className="space-y-5">
              <div className="text-xs font-medium text-[#0F5A43] tracking-wide">
                {storeConfig.tagline}
              </div>

              <h1 className="font-display text-3xl sm:text-5xl font-bold text-stone-950 leading-[1.1] text-balance max-w-4xl">
                Perfect picks for every happy moment from Ambika Store.
              </h1>

              <p className="text-base text-stone-600 max-w-2xl leading-relaxed">
                Shop gifts, toys, genuine cosmetics, novelty essentials, and devotional wall frames—with Pan-India delivery across every state and server-verified UPI checkout.
              </p>

              {/* Storefront Search Bar */}
              <div className="pt-2 max-w-3xl">
                <div className="flex items-center gap-2 bg-[#FAF9F6] border border-stone-300 rounded-xl px-4 py-2.5 focus-within:border-[#0F5A43] focus-within:ring-2 focus-within:ring-[#0F5A43]/15 transition-all">
                  <Search className="w-4 h-4 text-stone-400 shrink-0" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search Livon, Pond's BB+, Vaseline, Bunny Headband, Radha Krishna frame..."
                    className="w-full text-sm bg-transparent text-stone-900 placeholder:text-stone-400 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      className="text-xs text-stone-500 hover:text-stone-900 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onNavigateShop}
                  className="px-6 py-3 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <span>Browse Full Catalogue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href={storeConfig.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-3 border border-stone-300 hover:border-stone-500 text-stone-800 text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
                >
                  <MapPin className="w-4 h-4 text-[#0F5A43]" />
                  <span>Google Maps Directions</span>
                </a>
              </div>
            </div>

            {/* Clean Store Info Footer Strip inside Hero */}
            <div className="mt-8 pt-6 border-t border-stone-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-stone-600">
              <div>
                <div className="font-semibold text-stone-900 mb-0.5">Store Address</div>
                <div className="leading-relaxed">
                  {storeConfig.address}, {storeConfig.city}, {storeConfig.state} — {storeConfig.pinCode}
                </div>
              </div>
              <div>
                <div className="font-semibold text-stone-900 mb-0.5">Mobile &amp; WhatsApp</div>
                {whatsappLink ? (
                  <a
                    href={whatsappLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#0F5A43] hover:underline font-medium inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{storeConfig.whatsappNumber}</span>
                  </a>
                ) : (
                  <span>{storeConfig.whatsappNumber}</span>
                )}
              </div>
              <div>
                <div className="font-semibold text-stone-900 mb-0.5">Instagram</div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <a
                    href="https://www.instagram.com/choti_jaiswal5558/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-stone-800 hover:text-[#0F5A43] inline-flex items-center gap-1"
                  >
                    <Instagram className="w-3.5 h-3.5 shrink-0" />
                    <span>@choti_jaiswal5558</span>
                  </a>
                  <span aria-hidden="true">·</span>
                  <a
                    href="https://www.instagram.com/suraj.jaysawal/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-stone-800 hover:text-[#0F5A43] inline-flex items-center gap-1"
                  >
                    <span>@suraj.jaysawal</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Categories Directory Banner (Categories Mode) */}
      {mode === 'categories' && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8">
          <div className="mb-6">
            <h1 className="font-display text-3xl font-bold text-stone-950">Shop by Category</h1>
            <p className="text-sm text-stone-600 mt-1">
              Explore all {categories.length} departments curated at {storeConfig.storeName}.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-10">
            {categories.map((cat) => {
              const count = products.filter((p) => p.active && p.category === cat.name).length;
              const isSelected = selectedCategory === cat.name;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategory(cat.name)}
                  className={`text-left p-5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F5A43] text-white border-[#0F5A43]'
                      : 'bg-white border-stone-200 hover:border-stone-400 text-stone-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-base">{cat.name}</span>
                    <span className={`font-mono tabular-nums text-xs ${isSelected ? 'text-white/80' : 'text-stone-500'}`}>
                      {count} items
                    </span>
                  </div>
                  <p className={`text-xs mt-1.5 leading-relaxed ${isSelected ? 'text-white/85' : 'text-stone-500'}`}>
                    {cat.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Product Catalogue Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-950">
              {mode === 'shop' ? 'Complete Store Catalogue' : selectedCategory === 'All' ? 'Featured & Essential Picks' : selectedCategory}
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Showing <span className="font-mono tabular-nums font-medium text-stone-900">{filteredProducts.length}</span> products with verified stock and transparent pricing.
            </p>
          </div>

          {/* Collection Filter Tabs */}
          <div className="inline-flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg self-start">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'featured', label: 'Featured' },
                { id: 'new', label: 'New Arrivals' },
                { id: 'bestsellers', label: 'Best Sellers' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCollectionTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  collectionTab === tab.id
                    ? 'bg-white text-stone-950 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6">
          <button
            type="button"
            onClick={() => onSelectCategory('All')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-stone-900 text-white border-stone-900'
                : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.name)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === cat.name
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelectProduct={onSelectProduct}
                onAddToCart={onAddToCart}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white border border-stone-200 rounded-xl p-10 text-center space-y-3">
            <p className="text-base font-medium text-stone-900">
              No products match your current filter.
            </p>
            <p className="text-sm text-stone-500">
              Try clearing your search query or switching to All Categories.
            </p>
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onSelectCategory('All');
                setCollectionTab('all');
              }}
              className="px-4 py-2 bg-[#0F5A43] text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}
      </section>

      {/* Store Info & Trust Section (Home Mode) */}
      {mode === 'home' && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-10 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#0F5A43]">Payment Security</div>
              <h3 className="text-lg font-semibold text-stone-900">Server-Verified UPI Checkout</h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Every UPI payment is protected by a 90-second session timer and backend verification. Orders confirm only after genuine gateway or bank verification.
              </p>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#0F5A43]">Local Delivery</div>
              <h3 className="text-lg font-semibold text-stone-900">Transparent Distance Rules</h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Delivery charges are calculated automatically from our store based on order value (₹{storeConfig.below100Charge} below ₹100, ₹{storeConfig.above100Charge} for ₹100+, free over ₹{storeConfig.freeDeliveryThreshold}).
              </p>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#0F5A43]">Customer Care</div>
              <h3 className="text-lg font-semibold text-stone-900">Policies &amp; Support</h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Review our return, refund, cancellation, and delivery policies or reach us directly on WhatsApp for order assistance.
              </p>
              <button
                type="button"
                onClick={onNavigateSupport}
                className="text-xs font-semibold text-[#0F5A43] inline-flex items-center gap-1 hover:underline pt-1 cursor-pointer"
              >
                <span>Open Support &amp; Policies</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
