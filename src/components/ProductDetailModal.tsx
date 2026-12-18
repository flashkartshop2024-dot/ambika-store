import { Check, Package, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import type { Product } from '../types/store';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, variantLabel: string, unitPrice: number, originalPrice?: number, qty?: number) => void;
  onBuyNow: (product: Product, variantLabel: string, unitPrice: number, originalPrice?: number, qty?: number) => void;
}

export function ProductDetailModal({ product, onClose, onAddToCart, onBuyNow }: ProductDetailModalProps) {
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [imgError, setImgError] = useState(false);

  if (!product) return null;

  const variants = product.variants && product.variants.length > 0
    ? product.variants
    : [{ label: 'Standard', sellingPrice: product.sellingPrice, originalPrice: product.originalPrice, stock: product.stock }];

  const activeVariant = variants[selectedVariantIdx] || variants[0];
  const inStock = activeVariant.stock > 0 && product.stock > 0;
  const maxQty = Math.max(1, Math.min(20, activeVariant.stock || product.stock));

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden shadow-xl border border-stone-200 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200">
          <div className="text-xs text-stone-500 flex items-center gap-1.5">
            <span>{product.category}</span>
            {product.subcategory && (
              <>
                <span aria-hidden="true">·</span>
                <span>{product.subcategory}</span>
              </>
            )}
            {product.brand && (
              <>
                <span aria-hidden="true">·</span>
                <span>{product.brand}</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Left: Product Image */}
          <div className="bg-[#F4F2ED] p-6 sm:p-8 flex items-center justify-center min-h-[300px]">
            {!imgError ? (
              <img
                src={product.imageUrl}
                alt={product.title}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="max-h-[380px] w-full object-contain rounded-lg"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-stone-400">
                <Package className="w-12 h-12" />
                <span className="text-sm">{product.name}</span>
              </div>
            )}
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-stone-900 leading-snug">
                  {product.title || product.name}
                </h2>
                <div className="mt-2 flex items-center gap-2 text-xs text-stone-500">
                  <span className={inStock ? 'text-[#0F5A43] font-semibold' : 'text-red-700 font-semibold'}>
                    {inStock ? `In Stock (${activeVariant.stock} available)` : 'Currently Out of Stock'}
                  </span>
                  {product.dimensions && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Size / Pack: {product.dimensions}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-baseline gap-3 pt-1">
                <span className="font-mono tabular-nums text-3xl font-bold text-stone-950">
                  ₹{activeVariant.sellingPrice}
                </span>
                {activeVariant.originalPrice && activeVariant.originalPrice > activeVariant.sellingPrice && (
                  <>
                    <span className="font-mono tabular-nums text-base text-stone-400 line-through">
                      ₹{activeVariant.originalPrice}
                    </span>
                    <span className="text-xs font-medium text-[#0F5A43]">
                      Save ₹{activeVariant.originalPrice - activeVariant.sellingPrice}
                    </span>
                  </>
                )}
              </div>

              <p className="text-sm text-stone-600 leading-relaxed">{product.description}</p>

              {/* Variant Selector */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-stone-800">Select Size / Variant</div>
                <div className="flex flex-wrap gap-2">
                  {variants.map((v, idx) => (
                    <button
                      key={v.label}
                      type="button"
                      onClick={() => {
                        setSelectedVariantIdx(idx);
                        setQuantity(1);
                      }}
                      className={`px-3.5 py-2 text-xs rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
                        idx === selectedVariantIdx
                          ? 'bg-stone-900 text-white border-stone-900 font-medium'
                          : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                      }`}
                    >
                      {idx === selectedVariantIdx && <Check className="w-3.5 h-3.5" />}
                      <span>{v.label}</span>
                      <span className="font-mono tabular-nums opacity-80">· ₹{v.sellingPrice}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Quantity Stepper */}
              <div className="flex items-center gap-4 pt-1">
                <span className="text-xs font-semibold text-stone-800">Quantity</span>
                <div className="inline-flex items-center border border-stone-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-9 h-9 flex items-center justify-center text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="w-10 text-center font-mono tabular-nums text-sm font-medium">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    className="w-9 h-9 flex items-center justify-center text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-stone-100">
              <button
                type="button"
                disabled={!inStock}
                onClick={() => {
                  onAddToCart(
                    product,
                    activeVariant.label,
                    activeVariant.sellingPrice,
                    activeVariant.originalPrice,
                    quantity
                  );
                  onClose();
                }}
                className="px-5 py-3 border border-stone-300 text-stone-900 hover:bg-stone-50 font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Add to Cart</span>
              </button>
              <button
                type="button"
                disabled={!inStock}
                onClick={() => {
                  onBuyNow(
                    product,
                    activeVariant.label,
                    activeVariant.sellingPrice,
                    activeVariant.originalPrice,
                    quantity
                  );
                  onClose();
                }}
                className="px-5 py-3 bg-[#0F5A43] hover:bg-[#0B4634] text-white font-medium text-sm rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
              >
                Buy Now
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
