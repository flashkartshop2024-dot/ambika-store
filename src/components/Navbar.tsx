import { Menu, Search, ShieldCheck, ShoppingBag, User as UserIcon, X } from 'lucide-react';
import { useState } from 'react';
import type { CustomerAuthTab } from './CustomerAuthPanel';

export type ActivePage =
  | 'home'
  | 'shop'
  | 'categories'
  | 'orders'
  | 'checkout'
  | 'payment'
  | 'support'
  | 'account'
  | 'admin';

interface NavbarProps {
  activePage: ActivePage;
  onNavigate: (page: ActivePage, authTab?: CustomerAuthTab) => void;
  cartCount: number;
  onOpenCart: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  userEmail: string | null;
  isAdminAuthenticated: boolean;
}

export function Navbar({
  activePage,
  onNavigate,
  cartCount,
  onOpenCart,
  searchQuery,
  onSearchChange,
  userEmail,
  isAdminAuthenticated,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const navItems: Array<{ id: ActivePage; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'shop', label: 'Shop' },
    { id: 'categories', label: 'Categories' },
    { id: 'orders', label: 'My Orders' },
    { id: 'support', label: 'Support' },
  ];

  const handleNav = (page: ActivePage, authTab?: CustomerAuthTab) => {
    onNavigate(page, authTab);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur border-b border-stone-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand Logo & Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5A43] rounded"
        >
          <img
            src="/src/assets/images/ambika_store_logo_1797601334402.jpg"
            alt="Ambika Store Logo"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-cover border border-amber-600/30 shrink-0"
          />
          <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-stone-900">
            Ambika Store
          </span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-stone-600">
          {navItems.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-stone-950 border-[#0F5A43]'
                    : 'border-transparent hover:text-stone-900 hover:border-stone-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {isAdminAuthenticated && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                activePage === 'admin'
                  ? 'text-[#0F5A43] border-[#0F5A43] font-semibold'
                  : 'text-stone-700 border-transparent hover:text-[#0F5A43]'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Owner Dashboard</span>
            </button>
          )}
        </nav>

        {/* Zone 3: Customer Account Controls & Cart */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label="Search products"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-stone-700 hover:bg-stone-200/60 transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          {userEmail ? (
            <button
              type="button"
              onClick={() => handleNav('account')}
              aria-label="My Account"
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-stone-800 hover:bg-stone-200/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserIcon className="w-4 h-4 text-[#0F5A43]" />
              <span>My Account</span>
            </button>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleNav('account', 'login')}
                className="px-2.5 py-2 rounded-lg text-xs font-semibold text-stone-800 hover:bg-stone-200/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Customer Login
              </button>
              <button
                type="button"
                onClick={() => handleNav('account', 'register')}
                className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-stone-800 hover:border-stone-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Register
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenCart}
            className="px-3.5 py-2 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-xs sm:text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Cart</span>
            <span className="font-mono tabular-nums text-xs bg-white/15 px-1.5 py-0.5 rounded">
              {cartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="md:hidden w-9 h-9 flex items-center justify-center rounded-lg text-stone-700 hover:bg-stone-200/60 transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Expandable Search Bar */}
      {searchOpen && (
        <div className="border-t border-stone-200 bg-white px-4 py-3">
          <div className="max-w-3xl mx-auto flex items-center gap-2">
            <Search className="w-4 h-4 text-stone-400 shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activePage !== 'shop' && activePage !== 'home') {
                  onNavigate('shop');
                }
              }}
              placeholder="Search cosmetics, Livon, Pond's, Vaseline, Bunny headband, Radha Krishna frames..."
              className="w-full text-sm text-stone-900 placeholder:text-stone-400 bg-transparent focus:outline-none"
              autoFocus
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="text-xs text-stone-500 hover:text-stone-900 px-2 py-1"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-stone-200 bg-white px-4 py-3 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
                activePage === item.id ? 'bg-[#0F5A43]/10 text-[#0F5A43]' : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-stone-100 space-y-1">
            <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              Customer Account
            </div>
            {userEmail ? (
              <button
                type="button"
                onClick={() => handleNav('account')}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-stone-800 hover:bg-stone-100"
              >
                My Account ({userEmail})
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('account', 'login')}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-stone-800 hover:bg-stone-100"
                >
                  Customer Login
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('account', 'register')}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-stone-800 hover:bg-stone-100"
                >
                  Register Customer Account
                </button>
              </>
            )}
          </div>
          {isAdminAuthenticated && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className="w-full text-left px-3 py-3 rounded-lg text-sm font-semibold text-[#0F5A43] hover:bg-[#0F5A43]/10"
            >
              Owner Dashboard
            </button>
          )}
        </div>
      )}
    </header>
  );
}
