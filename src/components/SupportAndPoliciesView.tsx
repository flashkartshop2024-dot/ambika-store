import { Instagram, Lock, MapPin, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import type { StoreConfig } from '../types/store';

interface SupportAndPoliciesViewProps {
  storeConfig: StoreConfig;
  initialTab?: PolicyTab;
  isAdminAuthenticated?: boolean;
  onOpenAdminLogin?: () => void;
}

export type PolicyTab = 'about' | 'contact' | 'faq' | 'delivery' | 'returns' | 'privacy' | 'terms';

export function SupportAndPoliciesView({
  storeConfig,
  initialTab = 'about',
  isAdminAuthenticated = false,
  onOpenAdminLogin,
}: SupportAndPoliciesViewProps) {
  const [tab, setTab] = useState<PolicyTab>(initialTab);
  const whatsappDigits = storeConfig.whatsappNumber.replace(/\D/g, '');
  const whatsappHref = whatsappDigits.length >= 10 ? `https://wa.me/${whatsappDigits}` : undefined;

  const tabs: Array<{ id: PolicyTab; label: string }> = [
    { id: 'about', label: 'About Us' },
    { id: 'contact', label: 'Contact & Store' },
    { id: 'faq', label: 'FAQs' },
    { id: 'delivery', label: 'Delivery & Cancellation' },
    { id: 'returns', label: 'Return & Refund Policy' },
    { id: 'privacy', label: 'Privacy Policy' },
    { id: 'terms', label: 'Terms & Conditions' },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-stone-950">Customer Support &amp; Store Policies</h1>
        <p className="text-sm text-stone-600 mt-1">
          Verified business details, delivery terms, refunds, and WhatsApp customer support for {storeConfig.storeName}.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
              tab === t.id
                ? 'bg-stone-900 text-white border-stone-900'
                : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 text-sm text-stone-700 leading-relaxed space-y-4">
        {tab === 'about' && (
          <>
            <h2 className="font-display text-2xl font-bold text-stone-950">About {storeConfig.storeName}</h2>
            <p>
              {storeConfig.storeName} is a curated neighbourhood retail store specializing in daily cosmetics, skincare essentials, playful novelty items, and devotional &amp; Vastu framed gift articles.
            </p>
            <p>
              Every product listed in our online store is stocked and dispatched directly by our physical store team with transparent pricing, real stock verification, and server-verified UPI checkout.
            </p>
          </>
        )}

        {tab === 'contact' && (
          <>
            <h2 className="font-display text-2xl font-bold text-stone-950">Contact Us &amp; Store Location</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
              <div className="space-y-2 border border-stone-200 rounded-xl p-5">
                <div className="font-semibold text-stone-900 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#0F5A43]" />
                  <span>Physical Store Address</span>
                </div>
                <p className="text-xs text-stone-600">
                  {storeConfig.address}
                  <br />
                  {storeConfig.city}, {storeConfig.state} — {storeConfig.pinCode}
                </p>
                <a
                  href={storeConfig.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs font-semibold text-[#0F5A43] hover:underline pt-1"
                >
                  Open in Google Maps &rarr;
                </a>
              </div>

              <div className="space-y-3 border border-stone-200 rounded-xl p-5">
                <div className="font-semibold text-stone-900 flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-[#0F5A43]" />
                  <span>WhatsApp Support &amp; Social</span>
                </div>
                <p className="text-xs text-stone-600">WhatsApp: {storeConfig.whatsappNumber}</p>
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F5A43] text-white text-xs font-medium rounded-lg"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Message on WhatsApp</span>
                  </a>
                )}
                <div className="pt-2 text-xs text-stone-600 flex flex-wrap items-center gap-2">
                  <Instagram className="w-4 h-4 shrink-0" />
                  <a
                    href="https://www.instagram.com/choti_jaiswal5558/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline text-stone-800 font-medium"
                  >
                    @choti_jaiswal5558
                  </a>
                  <span aria-hidden="true">·</span>
                  <a
                    href="https://www.instagram.com/suraj.jaysawal/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline text-stone-800 font-medium"
                  >
                    @suraj.jaysawal
                  </a>
                </div>
              </div>
            </div>

            {onOpenAdminLogin && (
              <div className="mt-4 pt-4 border-t border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-stone-600">
                  <div className="font-semibold text-stone-900">Owner Administration</div>
                  <p>Authorized shop owner access for catalog, inventory, order fulfillment, and security management.</p>
                </div>
                <button
                  type="button"
                  onClick={onOpenAdminLogin}
                  className="px-4 py-2 border border-stone-300 bg-[#FAF9F6] hover:bg-stone-100 text-stone-900 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 self-start cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{isAdminAuthenticated ? 'Owner Dashboard' : 'Admin Login'}</span>
                </button>
              </div>
            )}
          </>
        )}

        {tab === 'faq' && (
          <>
            <h2 className="font-display text-2xl font-bold text-stone-950">Frequently Asked Questions</h2>
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold text-stone-900">Why is my order not confirmed immediately after entering a UTR?</h3>
                <p className="text-xs text-stone-600 mt-1">
                  To protect customers and the store against failed or duplicate transactions, orders confirm only after automated payment gateway verification (Razorpay/Cashfree webhook) or manual verification against the store’s bank statement.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-stone-900">What happens if the 90-second UPI timer expires?</h3>
                <p className="text-xs text-stone-600 mt-1">
                  The payment session expires safely without creating duplicate orders. You can start a new 90-second payment session immediately. If your UPI app already debited funds, delayed gateway webhooks will still reconcile and confirm your order.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-stone-900">How are delivery charges calculated?</h3>
                <p className="text-xs text-stone-600 mt-1">
                  Orders below ₹100 incur ₹{storeConfig.below100Charge}; orders from ₹100 to ₹{storeConfig.freeDeliveryThreshold - 1} incur ₹{storeConfig.above100Charge}; orders ₹{storeConfig.freeDeliveryThreshold} and above qualify for free standard delivery across India.
                </p>
              </div>
            </div>
          </>
        )}

        {tab === 'delivery' && (
          <>
            <h2 className="font-display text-2xl font-bold text-stone-950">Delivery &amp; Cancellation Policy</h2>
            <p>
              {storeConfig.maxDeliveryDistanceKm <= 0
                ? `Pan-India delivery is currently enabled for all areas, cities, states, and 6-digit PIN codes across India from ${storeConfig.storeName} (Bhestan, Surat).`
                : `Deliveries are fulfilled within ${storeConfig.maxDeliveryDistanceKm} km of ${storeConfig.storeName} or listed serviceable PIN codes.`}{' '}
              Estimated delivery time is typically {storeConfig.estimatedDeliveryDays} day(s) after payment confirmation.
            </p>
            <p>
              Customers may cancel unpaid orders directly from the <strong>My Orders</strong> page prior to payment confirmation. Once an order is confirmed and packed for dispatch, cancellations must be requested through WhatsApp Support before dispatch.
            </p>
          </>
        )}

        {tab === 'returns' && (
          <>
            <h2 className="font-display text-2xl font-bold text-stone-950">Return &amp; Refund Policy</h2>
            <p>
              Damaged frames, defective novelty mechanisms, or incorrect items delivered are eligible for replacement or full refund within 48 hours of delivery. Sealed cosmetics and personal care items are returnable only if unopened and unused.
            </p>
            <p>
              All approved refunds are recorded against the original verified payment transaction ID and credited back to the customer’s original UPI source account within 3–5 business days.
            </p>
          </>
        )}

        {tab === 'privacy' && (
          <>
            <h2 className="font-display text-2xl font-bold text-stone-950">Privacy Policy</h2>
            <p>
              {storeConfig.storeName} collects only the personal information needed to authenticate your account, calculate delivery serviceability, process verified payments, and send order status updates. Customer addresses and phone numbers are stored in isolated private records accessible only to you and authorized store administrators.
            </p>
          </>
        )}

        {tab === 'terms' && (
          <>
            <h2 className="font-display text-2xl font-bold text-stone-950">Terms &amp; Conditions</h2>
            <p>
              All prices are listed in Indian Rupees (INR). Orders become binding only upon verified server-side payment confirmation. {storeConfig.storeName} reserves the right to cancel and refund any order where stock becomes unavailable or delivery lies outside the active service radius.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
