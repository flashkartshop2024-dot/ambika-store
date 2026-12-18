import {
  CheckCircle2,
  ChevronRight,
  Clock,
  MessageCircle,
  Package,
  RefreshCw,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import type { Order, OrderLifecycleStatus, StoreConfig } from '../types/store';
import { CustomerAuthPanel } from './CustomerAuthPanel';

interface MyOrdersViewProps {
  user: User | null;
  storeConfig: StoreConfig;
  onResumePayment: (order: Order) => Promise<void>;
}

const TRACKING_STEPS: OrderLifecycleStatus[] = [
  'Order Placed',
  'Payment Confirmed',
  'Order Processing',
  'Ready for Dispatch',
  'Out for Delivery',
  'Delivered',
];

export function MyOrdersView({ user, storeConfig, onResumePayment }: MyOrdersViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<string>('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');

  const fetchOrders = async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/orders/my', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { orders?: Order[]; error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not load orders.');
        return;
      }
      const list = data.orders || [];
      setOrders(list);
      if (selectedOrder) {
        const refreshed = list.find((o) => o.orderId === selectedOrder.orderId);
        if (refreshed) setSelectedOrder(refreshed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch order history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      void fetchOrders();
    } else {
      setOrders([]);
      setSelectedOrder(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filter === 'all') return true;
      if (filter === 'processing')
        return ['Order Placed', 'Payment Confirmed', 'Order Processing', 'Ready for Dispatch'].includes(o.orderStatus);
      if (filter === 'transit') return o.orderStatus === 'Out for Delivery';
      if (filter === 'delivered') return o.orderStatus === 'Delivered';
      if (filter === 'cancelled') return o.orderStatus === 'Cancelled' || o.orderStatus === 'Failed';
      return true;
    });
  }, [orders, filter]);

  const handleCancelOrder = async (orderId: string) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        await fetchOrders();
      } else {
        const d = (await res.json()) as { error?: string };
        setError(d.error || 'Could not cancel order.');
      }
    } catch {
      setError('Failed to cancel order.');
    }
  };

  const whatsappDigits = storeConfig.whatsappNumber.replace(/\D/g, '');

  if (!user || !user.emailVerified) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10">
        <CustomerAuthPanel
          user={user}
          title="Sign in to view My Orders"
          subtitle="Your order history, UPI receipts, and live delivery timeline are private to your verified customer account."
        />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-stone-950">My Orders</h1>
          <p className="text-sm text-stone-600 mt-1">
            Track deliveries, payment verification, and order history for {user.email}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchOrders()}
          className="px-4 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium rounded-lg inline-flex items-center gap-2 self-start cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Orders</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2">
        {[
          { id: 'all', label: 'All Orders' },
          { id: 'processing', label: 'Processing & Dispatch' },
          { id: 'transit', label: 'Out for Delivery' },
          { id: 'delivered', label: 'Delivered' },
          { id: 'cancelled', label: 'Cancelled / Failed' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
              filter === tab.id
                ? 'bg-stone-900 text-white border-stone-900'
                : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
      )}

      {/* Selected Order Detail View */}
      {selectedOrder ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-stone-200">
            <div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="text-xs font-medium text-[#0F5A43] hover:underline mb-2 inline-block cursor-pointer"
              >
                &larr; Back to All Orders
              </button>
              <h2 className="font-mono text-xl font-bold text-stone-950">Order {selectedOrder.orderId}</h2>
              <div className="text-xs text-stone-500 mt-1">
                Placed on {new Date(selectedOrder.createdAt).toLocaleString()} · Expected Delivery:{' '}
                <span className="font-medium text-stone-800">{selectedOrder.expectedDeliveryDate}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedOrder.paymentStatus !== 'Payment Successful' &&
                selectedOrder.orderStatus !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => void onResumePayment(selectedOrder)}
                    className="px-4 py-2 bg-[#0F5A43] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Complete UPI Payment
                  </button>
                )}
              {selectedOrder.orderStatus === 'Order Placed' &&
                selectedOrder.paymentStatus !== 'Payment Successful' && (
                  <button
                    type="button"
                    onClick={() => void handleCancelOrder(selectedOrder.orderId)}
                    className="px-4 py-2 border border-red-300 text-red-700 hover:bg-red-50 text-xs font-medium rounded-lg cursor-pointer"
                  >
                    Cancel Order
                  </button>
                )}
              {whatsappDigits.length >= 10 && (
                <a
                  href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
                    `Hello Ambika Store, I need assistance with Order ${selectedOrder.orderId}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 border border-stone-300 text-stone-800 hover:bg-stone-50 text-xs font-medium rounded-lg inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#0F5A43]" />
                  <span>Contact Support</span>
                </a>
              )}
            </div>
          </div>

          {/* Amazon-Style Visual Tracking Timeline */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-900">Live Order Tracking</h3>
              <span className="text-xs font-semibold text-[#0F5A43]">{selectedOrder.orderStatus}</span>
            </div>

            {selectedOrder.orderStatus === 'Cancelled' || selectedOrder.orderStatus === 'Failed' ? (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center gap-3 text-xs text-red-900">
                <XCircle className="w-5 h-5 text-red-700 shrink-0" />
                <div>
                  <div className="font-semibold">Order {selectedOrder.orderStatus}</div>
                  <div>Payment Status: {selectedOrder.paymentStatus}</div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                {TRACKING_STEPS.map((step, idx) => {
                  const currentIdx = TRACKING_STEPS.indexOf(selectedOrder.orderStatus);
                  const completed = idx <= currentIdx;
                  const isCurrent = idx === currentIdx;
                  const matchedHistory = [...selectedOrder.statusHistory]
                    .reverse()
                    .find((h) => h.status === step);
                  return (
                    <div
                      key={step}
                      className={`p-3 rounded-xl border text-xs ${
                        isCurrent
                          ? 'bg-[#0F5A43]/10 border-[#0F5A43] text-stone-950'
                          : completed
                          ? 'bg-stone-50 border-stone-300 text-stone-900'
                          : 'bg-white border-stone-200 text-stone-400'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold mb-1">
                        {completed ? (
                          <CheckCircle2 className="w-4 h-4 text-[#0F5A43] shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 text-stone-300 shrink-0" />
                        )}
                        <span className="leading-tight">{step}</span>
                      </div>
                      <div className="text-[10px] opacity-80 font-mono">
                        {matchedHistory ? new Date(matchedHistory.timestamp).toLocaleString() : 'Upcoming'}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Detailed Timestamped Audit Log */}
            <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-stone-800">Status Update Log</div>
              <div className="space-y-2">
                {selectedOrder.statusHistory.map((h) => (
                  <div key={h.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs border-b border-stone-200/60 last:border-0 pb-1.5 last:pb-0">
                    <div>
                      <span className="font-semibold text-stone-900">{h.status}</span>
                      {h.note && <span className="text-stone-600"> — {h.note}</span>}
                    </div>
                    <span className="font-mono text-[11px] text-stone-500 shrink-0">
                      {new Date(h.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Items & Price + Address Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2">
            <div className="md:col-span-7 space-y-3">
              <h3 className="text-sm font-semibold text-stone-900">Items Ordered</h3>
              <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl">
                {selectedOrder.items.map((item, idx) => (
                  <div key={`${item.productId}-${idx}`} className="p-4 flex items-center gap-4">
                    <div className="w-16 h-16 bg-[#F4F2ED] rounded-lg p-1.5 shrink-0 flex items-center justify-center">
                      <img
                        src={item.productImage}
                        alt={item.productName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-stone-900">{item.productName}</div>
                      <div className="text-xs text-stone-500 mt-0.5">
                        Variant: {item.variantLabel} · Qty: {item.quantity} · ₹{item.unitPrice} each
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-stone-950">
                      ₹{item.lineTotal}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="md:col-span-5 space-y-4">
              <div className="border border-stone-200 rounded-xl p-4 space-y-2 text-xs">
                <div className="font-semibold text-stone-900 text-sm">Payment Breakdown</div>
                <div className="flex justify-between text-stone-600">
                  <span>Payment Status</span>
                  <span className="font-semibold text-stone-900">{selectedOrder.paymentStatus}</span>
                </div>
                {selectedOrder.gatewayPaymentId && (
                  <div className="flex justify-between text-stone-600">
                    <span>Verified Tx ID</span>
                    <span className="font-mono">{selectedOrder.gatewayPaymentId}</span>
                  </div>
                )}
                {selectedOrder.utrReference && (
                  <div className="flex justify-between text-stone-600">
                    <span>Submitted UTR</span>
                    <span className="font-mono">{selectedOrder.utrReference}</span>
                  </div>
                )}
                <div className="flex justify-between text-stone-600 pt-2 border-t border-stone-100">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">₹{selectedOrder.subtotal}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>Delivery Charges</span>
                  <span className="font-mono tabular-nums">₹{selectedOrder.deliveryCharge}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-stone-950 pt-2 border-t border-stone-100">
                  <span>Total Paid / Payable</span>
                  <span className="font-mono tabular-nums">₹{selectedOrder.totalAmount}</span>
                </div>
              </div>

              <div className="border border-stone-200 rounded-xl p-4 space-y-1.5 text-xs text-stone-600">
                <div className="font-semibold text-stone-900 text-sm flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-[#0F5A43]" />
                  <span>Delivery Address</span>
                </div>
                <p className="leading-relaxed">
                  {selectedOrder.customerName}
                  <br />
                  {selectedOrder.deliveryAddress}, {selectedOrder.area}
                  <br />
                  {selectedOrder.city}, {selectedOrder.state} — {selectedOrder.pinCode}
                  <br />
                  Mobile: {selectedOrder.mobile}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-2">
          <Package className="w-10 h-10 text-stone-300 mx-auto" />
          <div className="text-base font-medium text-stone-900">No orders found in this view</div>
          <p className="text-xs text-stone-500">
            Once you place an order, you can track payment verification and delivery milestones right here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((o) => {
            const firstItem = o.items[0];
            const isPaid = o.paymentStatus === 'Payment Successful';
            return (
              <div
                key={o.orderId}
                onClick={() => setSelectedOrder(o)}
                className="bg-white border border-stone-200 rounded-xl p-5 hover:border-stone-400 transition-colors cursor-pointer"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-stone-100 text-xs text-stone-500">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-stone-900">{o.orderId}</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(o.createdAt).toLocaleDateString()}</span>
                    <span aria-hidden="true">·</span>
                    <span>Expected Delivery: {o.expectedDeliveryDate}</span>
                  </div>
                  <div className="flex items-center gap-2 font-medium">
                    {isPaid ? (
                      <span className="inline-flex items-center gap-1 text-[#0F5A43]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {o.paymentStatus}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-800">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        {o.paymentStatus}
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="text-stone-900">{o.orderStatus}</span>
                  </div>
                </div>

                <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    {firstItem && (
                      <div className="w-16 h-16 bg-[#F4F2ED] rounded-lg p-1.5 shrink-0 flex items-center justify-center">
                        <img
                          src={firstItem.productImage}
                          alt={firstItem.productName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-semibold text-stone-900">
                        {firstItem?.productName}
                        {o.items.length > 1 && ` + ${o.items.length - 1} more item(s)`}
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5">
                        {firstItem?.variantLabel} · Qty {o.items.reduce((s, i) => s + i.quantity, 0)} · Delivery ₹
                        {o.deliveryCharge}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="text-right">
                      <div className="text-[11px] text-stone-500">Total</div>
                      <div className="font-mono tabular-nums text-base font-bold text-stone-950">
                        ₹{o.totalAmount}
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-stone-400" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
