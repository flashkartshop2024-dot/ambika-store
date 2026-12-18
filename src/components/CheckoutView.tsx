import { AlertCircle, ArrowLeft, CheckCircle2, Lock, MapPin, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { loadCustomerProfile, saveCustomerProfile } from '../lib/firebase';
import type { CartItem, CustomerAddress, DeliveryEstimate, Order, PaymentSession, StoreConfig } from '../types/store';
import { CustomerAuthPanel } from './CustomerAuthPanel';

interface CheckoutViewProps {
  user: User | null;
  items: CartItem[];
  storeConfig: StoreConfig;
  onBackToShop: () => void;
  onSessionCreated: (payload: {
    order: Order;
    paymentSession: PaymentSession;
    gatewayPublicKey: string | null;
    upiConfigured: boolean;
  }) => void;
}

export function CheckoutView({
  user,
  items,
  storeConfig,
  onBackToShop,
  onSessionCreated,
}: CheckoutViewProps) {
  const [fullName, setFullName] = useState(user?.displayName || '');
  const [mobile, setMobile] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [sameWhatsapp, setSameWhatsapp] = useState(true);
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [instructions, setInstructions] = useState('');

  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [estimate, setEstimate] = useState<DeliveryEstimate | null>(null);
  const [checkingDelivery, setCheckingDelivery] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  const applyAddress = (addr: CustomerAddress) => {
    setFullName(addr.fullName || fullName);
    setMobile(addr.mobile || mobile);
    if (addr.whatsapp) {
      setWhatsapp(addr.whatsapp);
      setSameWhatsapp(addr.whatsapp === addr.mobile);
    }
    setAddress(addr.address);
    setArea(addr.area || '');
    setCity(addr.city);
    setStateName(addr.state);
    setPinCode(addr.pinCode);
  };

  useEffect(() => {
    if (!user || !user.emailVerified) return;
    setFullName((prev) => prev || user.displayName || '');
    user
      .getIdToken()
      .then((token) =>
        fetch('/api/customer/profile', {
          headers: { Authorization: `Bearer ${token}` },
        })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            customer?: {
              fullName?: string;
              mobileNumber?: string;
              whatsappNumber?: string;
              addresses?: CustomerAddress[];
            };
          } | null
        ) => {
          const c = data?.customer;
          if (!c) return;
          if (c.fullName) setFullName(c.fullName);
          if (c.mobileNumber) setMobile(c.mobileNumber);
          if (c.whatsappNumber) setWhatsapp(c.whatsappNumber);
          if (Array.isArray(c.addresses) && c.addresses.length > 0) {
            setSavedAddresses(c.addresses);
            const def = c.addresses.find((a) => a.isDefault) || c.addresses[0];
            if (def) applyAddress(def);
          }
        }
      )
      .catch(() => {});

    loadCustomerProfile(user.uid)
      .then((profile) => {
        if (!profile) return;
        setFullName((prev) => prev || profile.fullName || user.displayName || '');
        setMobile((prev) => prev || profile.mobile || '');
        setWhatsapp((prev) => prev || profile.whatsapp || '');
        setAddress((prev) => prev || profile.address || '');
        setArea((prev) => prev || profile.area || '');
        setCity((prev) => prev || profile.city || '');
        setStateName((prev) => prev || profile.state || '');
        setPinCode((prev) => prev || profile.pinCode || '');
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, user?.emailVerified]);

  useEffect(() => {
    if (!/^[0-9]{6}$/.test(pinCode)) {
      setEstimate(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      setCheckingDelivery(true);
      try {
        const res = await fetch('/api/delivery/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address, area, city, state: stateName, pinCode, subtotal }),
        });
        const data = (await res.json()) as DeliveryEstimate & { error?: string };
        if (res.ok) {
          setEstimate(data);
        }
      } catch {
        // Ignore transient network errors during typing
      } finally {
        setCheckingDelivery(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [address, area, city, stateName, pinCode, subtotal]);

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user || !user.emailVerified) {
      setError('Please sign in and verify your email address first so your order can be securely linked to your account.');
      return;
    }
    if (items.length === 0) {
      setError('Your cart is empty.');
      return;
    }
    if (!/^[0-9]{10}$/.test(mobile.replace(/\D/g, '').slice(-10))) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!/^[0-9]{6}$/.test(pinCode)) {
      setError('Please enter a valid 6-digit PIN code.');
      return;
    }
    if (estimate && !estimate.serviceable) {
      setError(estimate.reason);
      return;
    }

    setSubmitting(true);
    try {
      const effectiveWhatsapp = sameWhatsapp ? mobile : whatsapp || mobile;
      const idToken = await user.getIdToken();
      await saveCustomerProfile(user.uid, {
        fullName: fullName.trim(),
        email: user.email || '',
        mobile: mobile.trim(),
        whatsapp: effectiveWhatsapp.trim(),
        address: address.trim(),
        area: area.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pinCode: pinCode.trim(),
      }).catch(() => {});

      if (savedAddresses.length === 0) {
        void fetch('/api/customer/addresses', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            label: 'Home',
            fullName: fullName.trim(),
            mobile: mobile.trim(),
            whatsapp: effectiveWhatsapp.trim(),
            address: address.trim(),
            area: area.trim(),
            city: city.trim(),
            state: stateName.trim(),
            pinCode: pinCode.trim(),
            isDefault: true,
          }),
        }).catch(() => {});
      }

      const res = await fetch('/api/payments/create-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          items: items.map((i) => ({
            productId: i.productId,
            variantLabel: i.variantLabel,
            quantity: i.quantity,
          })),
          customerName: fullName.trim(),
          mobile: mobile.trim(),
          whatsapp: effectiveWhatsapp.trim(),
          deliveryAddress: address.trim(),
          area: area.trim(),
          city: city.trim(),
          state: stateName.trim(),
          pinCode: pinCode.trim(),
          deliveryInstructions: instructions.trim(),
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        order?: Order;
        paymentSession?: PaymentSession;
        gatewayPublicKey?: string | null;
        upiConfigured?: boolean;
      };

      if (!res.ok || !data.order || !data.paymentSession) {
        setError(data.error || 'Could not initiate secure payment session.');
        return;
      }

      onSessionCreated({
        order: data.order,
        paymentSession: data.paymentSession,
        gatewayPublicKey: data.gatewayPublicKey ?? null,
        upiConfigured: Boolean(data.upiConfigured),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-stone-900">Your cart is empty</h1>
        <p className="text-sm text-stone-600">Add products before proceeding to checkout.</p>
        <button
          type="button"
          onClick={onBackToShop}
          className="px-5 py-2.5 bg-[#0F5A43] text-white text-sm font-medium rounded-lg cursor-pointer"
        >
          Return to Shop
        </button>
      </div>
    );
  }

  const deliveryFee = estimate
    ? estimate.deliveryCharge
    : subtotal >= storeConfig.freeDeliveryThreshold
    ? 0
    : subtotal < 100
    ? storeConfig.below100Charge
    : storeConfig.above100Charge;

  const totalPayable = subtotal + deliveryFee;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <button
        type="button"
        onClick={onBackToShop}
        className="text-xs font-medium text-stone-600 hover:text-stone-950 inline-flex items-center gap-1.5 mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Shopping</span>
      </button>

      <h1 className="font-display text-3xl font-bold text-stone-950 mb-8">Checkout &amp; Delivery Details</h1>

      {(!user || !user.emailVerified) && (
        <div className="mb-8">
          <CustomerAuthPanel
            user={user}
            title="Customer Sign In or Register to Checkout"
            subtitle="Orders are protected and linked exclusively to your verified customer account."
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Customer & Address Form */}
        <form onSubmit={handleCheckoutSubmit} className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 pb-3 border-b border-stone-100">
            <MapPin className="w-4 h-4 text-[#0F5A43]" />
            <span>Delivery Information</span>
          </div>

          {savedAddresses.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-stone-700">Choose Saved Address</div>
              <div className="flex flex-wrap gap-2">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => applyAddress(addr)}
                    className="px-3 py-2 text-left text-xs border border-stone-300 hover:border-[#0F5A43] rounded-xl bg-[#FAF9F6] cursor-pointer"
                  >
                    <div className="font-semibold text-stone-900">
                      {addr.label} {addr.isDefault ? '· Default' : ''}
                    </div>
                    <div className="text-stone-600 truncate max-w-[220px]">
                      {addr.address}, {addr.city} ({addr.pinCode})
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700 mb-1.5">Customer Full Name *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Priya Sharma"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F5A43]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">Mobile Number *</label>
              <input
                type="tel"
                required
                maxLength={16}
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F5A43]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">WhatsApp Number *</label>
              <input
                type="tel"
                required={!sameWhatsapp}
                disabled={sameWhatsapp}
                maxLength={16}
                value={sameWhatsapp ? mobile : whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="For order updates"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F5A43] disabled:bg-stone-50 disabled:text-stone-500"
              />
              <label className="inline-flex items-center gap-2 mt-1.5 text-xs text-stone-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sameWhatsapp}
                  onChange={(e) => setSameWhatsapp(e.target.checked)}
                  className="rounded border-stone-300 text-[#0F5A43]"
                />
                <span>Same as mobile number</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">Complete Delivery Address *</label>
            <textarea
              required
              rows={2}
              maxLength={300}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House/Flat No., Building, Street, Landmark"
              className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F5A43]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">Area / Locality *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g. Market Road"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F5A43]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">PIN Code *</label>
              <input
                type="text"
                required
                maxLength={6}
                pattern="[0-9]{6}"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit PIN code"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F5A43]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">City *</label>
              <input
                type="text"
                required
                maxLength={100}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F5A43]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">State *</label>
              <input
                type="text"
                required
                maxLength={100}
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="State"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F5A43]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">Delivery Instructions (Optional)</label>
            <input
              type="text"
              maxLength={300}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Gate code, preferred call timing, etc."
              className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F5A43]"
            />
          </div>

          {/* Live Serviceability Feedback */}
          {checkingDelivery && (
            <div className="text-xs text-stone-500">Checking delivery distance &amp; serviceability...</div>
          )}

          {estimate && (
            <div
              className={`p-4 rounded-xl border text-xs space-y-1 ${
                estimate.serviceable
                  ? 'bg-[#0F5A43]/5 border-[#0F5A43]/25 text-stone-800'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {estimate.serviceable ? (
                  <CheckCircle2 className="w-4 h-4 text-[#0F5A43] shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                )}
                <span>{estimate.serviceable ? 'Delivery Available' : 'Outside Delivery Service Area'}</span>
              </div>
              <p>{estimate.reason}</p>
              <div className="text-[11px] text-stone-500">
                Source: {estimate.calculationSource} · Expected delivery by {estimate.estimatedDeliveryDate}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !user || !user.emailVerified || (estimate !== null && !estimate.serviceable)}
            className="w-full py-3.5 px-5 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>{submitting ? 'Creating Verified Payment Session...' : `Proceed to UPI Payment (₹${totalPayable})`}</span>
          </button>
        </form>

        {/* Right: Complete Order Summary */}
        <aside className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <h2 className="text-base font-semibold text-stone-900">Order Summary</h2>
            <span className="font-mono tabular-nums text-xs text-stone-500">{items.length} item(s)</span>
          </div>

          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {items.map((item) => (
              <div key={item.id} className="flex items-center gap-3 text-sm">
                <div className="w-12 h-12 rounded-lg bg-[#F4F2ED] p-1 shrink-0 flex items-center justify-center">
                  <img
                    src={item.productImage}
                    alt={item.productName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-stone-900 truncate">{item.productName}</div>
                  <div className="text-xs text-stone-500">
                    {item.variantLabel} · Qty {item.quantity}
                  </div>
                </div>
                <div className="font-mono tabular-nums font-semibold text-stone-900">
                  ₹{item.unitPrice * item.quantity}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2 pt-4 border-t border-stone-200 text-sm">
            <div className="flex justify-between text-stone-600">
              <span>Items Subtotal</span>
              <span className="font-mono tabular-nums">₹{subtotal}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5" />
                <span>Delivery Charges</span>
              </span>
              <span className="font-mono tabular-nums">
                {deliveryFee === 0 ? 'Free' : `₹${deliveryFee}`}
              </span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Discount</span>
              <span className="font-mono tabular-nums">₹0</span>
            </div>
            <div className="flex justify-between text-lg font-bold text-stone-950 pt-3 border-t border-stone-200">
              <span>Total Payable</span>
              <span className="font-mono tabular-nums">₹{totalPayable}</span>
            </div>
          </div>

          <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-3.5 text-xs text-stone-600 space-y-1">
            <div className="font-semibold text-stone-800">Delivery Pricing Rules</div>
            <div>Below ₹100: ₹{storeConfig.below100Charge}</div>
            <div>₹100 to ₹{storeConfig.freeDeliveryThreshold - 1}: ₹{storeConfig.above100Charge}</div>
            <div>₹{storeConfig.freeDeliveryThreshold} and above: Free Delivery (within standard radius)</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
