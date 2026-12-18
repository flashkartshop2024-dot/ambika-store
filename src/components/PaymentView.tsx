import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import type { Order, PaymentLifecycleStatus, PaymentSession, StoreConfig } from '../types/store';

interface PaymentViewProps {
  user: User | null;
  order: Order;
  paymentSession: PaymentSession;
  gatewayPublicKey: string | null;
  upiConfigured: boolean;
  storeConfig: StoreConfig;
  onOrderUpdated: (order: Order) => void;
  onSessionReplaced: (session: PaymentSession, order: Order) => void;
  onViewMyOrders: () => void;
  onClearCartAfterSuccess: () => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export function PaymentView({
  user,
  order,
  paymentSession,
  gatewayPublicKey,
  upiConfigured,
  storeConfig,
  onOrderUpdated,
  onSessionReplaced,
  onViewMyOrders,
  onClearCartAfterSuccess,
}: PaymentViewProps) {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    Math.max(0, Math.ceil((paymentSession.expiresAt - Date.now()) / 1000))
  );
  const [liveStatus, setLiveStatus] = useState<PaymentLifecycleStatus>(order.paymentStatus);
  const [utrInput, setUtrInput] = useState('');
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [recreating, setRecreating] = useState(false);
  const [launchingGateway, setLaunchingGateway] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'info' | 'error' | 'success'; message: string } | null>(null);

  // 1-second UI countdown timer
  useEffect(() => {
    const tick = () => {
      const secs = Math.max(0, Math.ceil((paymentSession.expiresAt - Date.now()) / 1000));
      setRemainingSeconds(secs);
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [paymentSession.expiresAt]);

  // Poll server payment status every 4 seconds (captures delayed webhooks even after expiry)
  useEffect(() => {
    if (!user) return;
    const poll = async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch(`/api/payments/status/${encodeURIComponent(paymentSession.paymentSessionId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          paymentSession?: PaymentSession;
          order?: Order;
        };
        if (data.order) {
          setLiveStatus(data.order.paymentStatus);
          onOrderUpdated(data.order);
          if (data.order.paymentStatus === 'Payment Successful') {
            onClearCartAfterSuccess();
          }
        }
      } catch {
        // Ignore transient polling failures
      }
    };
    const id = window.setInterval(() => {
      void poll();
    }, 4000);
    return () => window.clearInterval(id);
  }, [user, paymentSession.paymentSessionId, onOrderUpdated, onClearCartAfterSuccess]);

  const isExpired = remainingSeconds <= 0 && liveStatus === 'Payment Pending';
  const effectiveStatus: PaymentLifecycleStatus = isExpired ? 'Payment Expired' : liveStatus;

  const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const secs = String(remainingSeconds % 60).padStart(2, '0');

  const handleCopyUpi = () => {
    if (!storeConfig.upiId) return;
    void navigator.clipboard?.writeText(storeConfig.upiId);
    setCopiedUpi(true);
    window.setTimeout(() => setCopiedUpi(false), 1500);
  };

  const handleRecreateSession = async () => {
    if (!user) return;
    setRecreating(true);
    setFeedback(null);
    try {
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
        error?: string;
        order?: Order;
        paymentSession?: PaymentSession;
      };
      if (!res.ok || !data.order || !data.paymentSession) {
        setFeedback({ type: 'error', message: data.error || 'Could not start a new payment session.' });
        return;
      }
      setLiveStatus(data.order.paymentStatus);
      onSessionReplaced(data.paymentSession, data.order);
      setFeedback({ type: 'info', message: 'New 90-second payment session started.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Network error.' });
    } finally {
      setRecreating(false);
    }
  };

  const handleRazorpayCheckout = async () => {
    if (!user || !gatewayPublicKey || !paymentSession.gatewayOrderId) return;
    setLaunchingGateway(true);
    setFeedback(null);
    try {
      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Razorpay Checkout SDK'));
          document.body.appendChild(script);
        });
      }
      if (!window.Razorpay) throw new Error('Payment gateway script unavailable.');

      const rzp = new window.Razorpay({
        key: gatewayPublicKey,
        amount: paymentSession.amountPaise,
        currency: 'INR',
        name: storeConfig.storeName,
        description: `Order ${order.orderId}`,
        order_id: paymentSession.gatewayOrderId,
        prefill: {
          name: order.customerName,
          contact: order.mobile,
          email: user.email || '',
        },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          setLiveStatus('Payment Processing');
          const token = await user.getIdToken();
          const verifyRes = await fetch('/api/payments/verify-gateway', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              orderId: order.orderId,
              paymentSessionId: paymentSession.paymentSessionId,
              gatewayOrderId: response.razorpay_order_id,
              gatewayPaymentId: response.razorpay_payment_id,
              gatewaySignature: response.razorpay_signature,
            }),
          });
          const verifyData = (await verifyRes.json()) as { verified?: boolean; order?: Order; error?: string };
          if (verifyRes.ok && verifyData.verified && verifyData.order) {
            setLiveStatus('Payment Successful');
            onOrderUpdated(verifyData.order);
            onClearCartAfterSuccess();
            setFeedback({ type: 'success', message: 'Payment verified by server! Your order is confirmed.' });
          } else {
            setLiveStatus('Payment Failed');
            setFeedback({ type: 'error', message: verifyData.error || 'Server payment verification failed.' });
          }
        },
      });
      rzp.open();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Unable to open payment gateway.' });
    } finally {
      setLaunchingGateway(false);
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmittingUtr(true);
    setFeedback(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/payments/submit-utr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderId: order.orderId,
          paymentSessionId: paymentSession.paymentSessionId,
          utr: utrInput.trim(),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        order?: Order;
        paymentStatus?: PaymentLifecycleStatus;
      };
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'UTR submission rejected.' });
        return;
      }
      if (data.order) {
        setLiveStatus(data.order.paymentStatus);
        onOrderUpdated(data.order);
      }
      setUtrInput('');
      setFeedback({
        type: 'info',
        message:
          data.message ||
          'UTR recorded for verification. Your order remains pending until bank or gateway confirmation.',
      });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Network error.' });
    } finally {
      setSubmittingUtr(false);
    }
  };

  const statusVisual = (() => {
    switch (effectiveStatus) {
      case 'Payment Successful':
        return {
          icon: <CheckCircle2 className="w-5 h-5 text-[#0F5A43]" />,
          box: 'bg-[#0F5A43]/10 border-[#0F5A43]/30 text-[#0F5A43]',
        };
      case 'Payment Failed':
      case 'Payment Expired':
        return {
          icon: <XCircle className="w-5 h-5 text-red-700" />,
          box: 'bg-red-50 border-red-200 text-red-800',
        };
      case 'Payment Verification Required':
        return {
          icon: <ShieldAlert className="w-5 h-5 text-amber-800" />,
          box: 'bg-amber-50 border-amber-200 text-amber-900',
        };
      default:
        return {
          icon: <Clock className="w-5 h-5 text-stone-700" />,
          box: 'bg-stone-100 border-stone-300 text-stone-900',
        };
    }
  })();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-stone-500 font-mono">
            Order {order.orderId} · Session {paymentSession.paymentSessionId}
          </div>
          <h1 className="font-display text-3xl font-bold text-stone-950 mt-1">
            Secure UPI Payment
          </h1>
        </div>

        {/* 90-Second Countdown Timer */}
        <div className="bg-white border border-stone-200 rounded-xl px-4 py-3 flex items-center gap-3 self-start">
          <Clock className={`w-5 h-5 ${remainingSeconds <= 15 ? 'text-red-600' : 'text-[#0F5A43]'}`} />
          <div>
            <div className="text-[11px] text-stone-500">Payment Session Timer</div>
            <div className="font-mono tabular-nums text-xl font-bold text-stone-950">
              {effectiveStatus === 'Payment Successful' ? 'Verified' : `${mins}:${secs}`}
            </div>
          </div>
        </div>
      </div>

      {/* Authoritative Payment Status Banner */}
      <div className={`border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${statusVisual.box}`}>
        <div className="flex items-center gap-3">
          {statusVisual.icon}
          <div>
            <div className="text-sm font-semibold">Status: {effectiveStatus}</div>
            <div className="text-xs opacity-90 mt-0.5">
              {effectiveStatus === 'Payment Successful'
                ? 'Server verification completed. Your order is confirmed and scheduled for dispatch.'
                : effectiveStatus === 'Payment Verification Required'
                ? 'UTR reference recorded. Order will confirm only after gateway webhook or owner bank statement verification.'
                : effectiveStatus === 'Payment Expired'
                ? 'This 90-second payment session expired. Start a fresh session below to pay securely.'
                : 'Complete payment using an official UPI app or payment gateway. Order confirms strictly after backend verification.'}
            </div>
          </div>
        </div>

        {effectiveStatus === 'Payment Successful' && (
          <button
            type="button"
            onClick={onViewMyOrders}
            className="px-4 py-2 bg-[#0F5A43] text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Track Order in My Orders
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-start gap-2.5 ${
            feedback.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : feedback.type === 'success'
              ? 'bg-[#0F5A43]/10 border-[#0F5A43]/30 text-[#0F5A43]'
              : 'bg-stone-100 border-stone-200 text-stone-800'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{feedback.message}</span>
        </div>
      )}

      {effectiveStatus !== 'Payment Successful' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Left: UPI QR & Gateway Options */}
          <div className="md:col-span-7 bg-white border border-stone-200 rounded-2xl p-6 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100">
              <div>
                <div className="text-xs text-stone-500">Payable Amount</div>
                <div className="font-mono tabular-nums text-3xl font-bold text-stone-950">
                  ₹{order.totalAmount}
                </div>
              </div>
              <div className="text-right text-xs text-stone-500">
                <div>Payee: {storeConfig.upiPayeeName}</div>
                <div>Provider: {paymentSession.provider.toUpperCase()}</div>
              </div>
            </div>

            {effectiveStatus === 'Payment Expired' ? (
              <div className="py-8 text-center space-y-4">
                <p className="text-sm text-stone-700">
                  The 90-second timer ended. If you already completed payment in your UPI app, our server will still reconcile delayed gateway webhooks automatically—or start a fresh payment session below.
                </p>
                <button
                  type="button"
                  disabled={recreating}
                  onClick={() => void handleRecreateSession()}
                  className="px-5 py-3 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-sm font-medium rounded-xl inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${recreating ? 'animate-spin' : ''}`} />
                  <span>{recreating ? 'Starting New Session...' : 'Start New 90s Payment Session'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Supported Payment Gateway Button (Razorpay) */}
                {paymentSession.provider === 'razorpay' && gatewayPublicKey && (
                  <div className="p-4 bg-[#FAF9F6] border border-stone-200 rounded-xl space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                      <CreditCard className="w-4 h-4 text-[#0F5A43]" />
                      <span>Instant Gateway UPI Verification (Razorpay)</span>
                    </div>
                    <p className="text-xs text-stone-600">
                      Pay via GPay, PhonePe, Paytm, BHIM, or any UPI app with automatic server-side HMAC verification.
                    </p>
                    <button
                      type="button"
                      disabled={launchingGateway}
                      onClick={() => void handleRazorpayCheckout()}
                      className="w-full py-3 px-4 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-sm font-semibold rounded-lg cursor-pointer"
                    >
                      {launchingGateway ? 'Opening Razorpay UPI...' : `Pay ₹${order.totalAmount} with Verified UPI Gateway`}
                    </button>
                  </div>
                )}

                {/* Official Store UPI QR & Direct App Link */}
                {upiConfigured && paymentSession.qrCodeDataUrl ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
                    <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col items-center">
                      <img
                        src={paymentSession.qrCodeDataUrl}
                        alt="Official Ambika Store UPI QR Code"
                        className="w-48 h-48 object-contain"
                      />
                      <span className="text-[11px] text-stone-500 mt-2">Scan with any BHIM / UPI App</span>
                    </div>
                    <div className="space-y-4">
                      <div>
                        <div className="text-xs font-medium text-stone-500">Official Store UPI ID</div>
                        <div className="mt-1 flex items-center gap-2">
                          <code className="font-mono text-xs bg-stone-100 px-2.5 py-1.5 rounded border border-stone-200 text-stone-900 break-all">
                            {storeConfig.upiId}
                          </code>
                          <button
                            type="button"
                            onClick={handleCopyUpi}
                            className="p-2 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700 cursor-pointer"
                            title="Copy UPI ID"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {copiedUpi && <div className="text-[11px] text-[#0F5A43] mt-1">UPI ID copied</div>}
                      </div>

                      {paymentSession.upiUri && (
                        <a
                          href={paymentSession.upiUri}
                          className="w-full py-2.5 px-4 bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2"
                        >
                          <Smartphone className="w-4 h-4" />
                          <span>Open UPI App Directly</span>
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                    <div className="font-semibold">Merchant UPI / Gateway Configuration Pending</div>
                    <p>
                      The store owner has not configured an official Store UPI ID or Razorpay/Cashfree merchant credentials yet. Configure these in Owner Dashboard &rarr; Store Settings or environment secrets before accepting live payments.
                    </p>
                  </div>
                )}

                {/* Manual UTR Reference Submission (Strictly Unconfirmed Until Verified) */}
                <form onSubmit={handleSubmitUtr} className="pt-5 border-t border-stone-200 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-stone-900">
                    <ShieldCheck className="w-4 h-4 text-[#0F5A43]" />
                    <span>Already paid via UPI? Submit UTR for Verification</span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Security notice: Entering a UTR does <strong>not</strong> automatically confirm your order. Our backend rejects duplicate UTRs and keeps the order in <em>Payment Verification Required</em> until verified by the payment gateway or store owner.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      required
                      minLength={10}
                      maxLength={24}
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      placeholder="12-digit UPI UTR / Reference No."
                      className="flex-1 px-3.5 py-2.5 text-sm font-mono uppercase border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F5A43]"
                    />
                    <button
                      type="submit"
                      disabled={submittingUtr}
                      className="px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      {submittingUtr ? 'Submitting...' : 'Submit UTR for Check'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* Right: Security Rules & Order Breakdown */}
          <aside className="md:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-stone-900">Order &amp; Security Summary</h2>
            <div className="text-xs text-stone-600 space-y-2 pb-4 border-b border-stone-100">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">₹{order.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery ({order.distanceKm} km)</span>
                <span className="font-mono tabular-nums">
                  {order.deliveryCharge === 0 ? 'Free' : `₹${order.deliveryCharge}`}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-stone-950 pt-2 border-t border-stone-100">
                <span>Total Amount</span>
                <span className="font-mono tabular-nums">₹{order.totalAmount}</span>
              </div>
            </div>

            <div className="text-xs text-stone-600 space-y-2">
              <div className="font-semibold text-stone-800">Delivering To</div>
              <p className="leading-relaxed">
                {order.customerName} · {order.mobile}
                <br />
                {order.deliveryAddress}, {order.area}, {order.city}, {order.state} — {order.pinCode}
              </p>
              <div className="text-[11px] text-stone-500">Expected Delivery: {order.expectedDeliveryDate}</div>
            </div>

            <button
              type="button"
              onClick={onViewMyOrders}
              className="w-full py-2.5 border border-stone-300 text-stone-800 hover:bg-stone-50 text-xs font-medium rounded-lg cursor-pointer"
            >
              View in My Orders
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
