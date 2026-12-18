import { Check, Package, Plus } from 'lucide-react';
import { useState } from 'react';
import type { Product } from '../types/store';

interface ProductCardProps {
  product: Product;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, variantLabel: string, unitPrice: number, originalPrice?: number) => void;
}

export function ProductCard({ product, onSelectProduct, onAddToCart }: ProductCardProps) {
  const variants = product.variants && product.variants.length > 0
    ? product.variants
    : [{ label: 'Standard', sellingPrice: product.sellingPrice, originalPrice: product.originalPrice, stock: product.stock }];

  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [imgError, setImgError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const activeVariant = variants[selectedVariantIdx] || variants[0];
  const currentPrice = activeVariant.sellingPrice;
  const currentMrp = activeVariant.originalPrice;
  const inStock = activeVariant.stock > 0 && product.stock > 0;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!inStock) return;
    onAddToCart(product, activeVariant.label, currentPrice, currentMrp);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article
      onClick={() => onSelectProduct(product)}
      className="group bg-white border border-stone-200/90 rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer flex flex-col"
    >
      {/* Studio Product Photo Container */}
      <div className="relative aspect-[4/3] bg-[#F4F2ED] overflow-hidden flex items-center justify-center p-3">
        {!imgError ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-stone-400 gap-2 p-4 text-center">
            <Package className="w-8 h-8 stroke-[1.5]" />
            <span className="text-xs font-medium text-stone-500">{product.name}</span>
          </div>
        )}
      </div>

      {/* Product Details */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-stone-500 mb-1.5">
            <span>{product.category}</span>
            {product.brand && (
              <>
                <span aria-hidden="true">·</span>
                <span>{product.brand}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className={inStock ? 'text-[#0F5A43] font-medium' : 'text-red-700 font-medium'}>
              {inStock ? 'In Stock' : 'Out of Stock'}
            </span>
          </div>

          <h3 className="text-base font-semibold text-stone-900 leading-snug line-clamp-2">
            {product.name}
          </h3>

          <p className="text-xs text-stone-500 mt-1.5 line-clamp-2 leading-relaxed">
            {product.description}
          </p>
        </div>

        <div className="space-y-3 pt-2 border-t border-stone-100">
          {/* Interactive Variant Selector */}
          {variants.length > 1 && (
            <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
              {variants.map((v, idx) => (
                <button
                  key={v.label}
                  type="button"
                  onClick={() => setSelectedVariantIdx(idx)}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    idx === selectedVariantIdx
                      ? 'bg-stone-900 text-white border-stone-900 font-medium'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-stone-400'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          )}

          {/* Price & Add to Cart Row */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-lg font-semibold text-stone-950">
                ₹{currentPrice}
              </span>
              {currentMrp && currentMrp > currentPrice && (
                <span className="font-mono tabular-nums text-xs text-stone-400 line-through">
                  ₹{currentMrp}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={!inStock}
              onClick={handleQuickAdd}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !inStock
                  ? 'bg-stone-100 text-stone-400 cursor-not-allowed'
                  : justAdded
                  ? 'bg-stone-900 text-white'
                  : 'bg-[#0F5A43] hover:bg-[#0B4634] text-white'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Added</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
