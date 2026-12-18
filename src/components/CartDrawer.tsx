import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { CartItem, StoreConfig } from '../types/store';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  storeConfig: StoreConfig;
  onUpdateQty: (itemId: string, delta: number) => void;
  onRemoveItem: (itemId: string) => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  open,
  onClose,
  items,
  storeConfig,
  onUpdateQty,
  onRemoveItem,
  onProceedToCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const estimatedDelivery =
    items.length === 0
      ? 0
      : subtotal >= storeConfig.freeDeliveryThreshold
      ? 0
      : subtotal < 100
      ? storeConfig.below100Charge
      : storeConfig.above100Charge;
  const estimatedTotal = subtotal + estimatedDelivery;
  const freeDeliveryRemaining = Math.max(0, storeConfig.freeDeliveryThreshold - subtotal);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-stone-950/45 backdrop-blur-xs" onClick={onClose}>
      <aside
        className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-stone-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#0F5A43]" />
            <h2 className="text-lg font-semibold text-stone-900">Your Shopping Cart</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Delivery Progress */}
        {items.length > 0 && (
          <div className="px-6 py-3 bg-[#FAF9F6] border-b border-stone-200 text-xs">
            {freeDeliveryRemaining > 0 ? (
              <p className="text-stone-700">
                Add <span className="font-mono font-semibold text-[#0F5A43]">₹{freeDeliveryRemaining}</span> more for free delivery (₹{storeConfig.freeDeliveryThreshold}+).
              </p>
            ) : (
              <p className="text-[#0F5A43] font-medium">
                Your order qualifies for free standard local delivery.
              </p>
            )}
          </div>
        )}

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-10 h-10 text-stone-300 mx-auto" />
              <p className="text-sm font-medium text-stone-800">Your cart is currently empty.</p>
              <p className="text-xs text-stone-500">Add cosmetics, novelty items, or gift frames to begin checkout.</p>
            </div>
          ) : (
            items.map((item) => (
              <div key={item.id} className="flex gap-4 pb-4 border-b border-stone-100">
                <div className="w-20 h-20 rounded-lg bg-[#F4F2ED] p-1.5 shrink-0 flex items-center justify-center">
                  <img
                    src={item.productImage}
                    alt={item.productName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-stone-900 leading-snug line-clamp-2">
                        {item.productName}
                      </h3>
                      <div className="text-xs text-stone-500 mt-0.5">{item.variantLabel}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={`Remove ${item.productName}`}
                      className="text-stone-400 hover:text-red-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-stone-200 rounded-lg">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.id, -1)}
                        className="w-7 h-7 flex items-center justify-center text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-8 text-center font-mono tabular-nums text-xs font-medium">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.id, 1)}
                        className="w-7 h-7 flex items-center justify-center text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-stone-950">
                      ₹{item.unitPrice * item.quantity}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Summary Footer */}
        {items.length > 0 && (
          <div className="px-6 py-5 border-t border-stone-200 bg-[#FAF9F6] space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">₹{subtotal}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Estimated Delivery</span>
                <span className="font-mono tabular-nums">
                  {estimatedDelivery === 0 ? 'Free' : `₹${estimatedDelivery}`}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-stone-950 pt-2 border-t border-stone-200">
                <span>Estimated Payable</span>
                <span className="font-mono tabular-nums">₹{estimatedTotal}</span>
              </div>
              <p className="text-[11px] text-stone-500">
                Final delivery charge and serviceability are verified by PIN code &amp; distance at checkout.
              </p>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full py-3 px-4 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
