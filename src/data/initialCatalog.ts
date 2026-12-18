import type { Category, Product, ProductPricing, StoreConfig } from '../types/store.ts';

const NOW_ISO = '2026-12-18T05:00:00.000Z';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-cosmetics', name: 'Cosmetics', slug: 'cosmetics', description: 'Everyday hair serums, BB creams, antiseptic skincare, and moisturizing lotions.', sortOrder: 1, active: true, updatedAt: NOW_ISO },
  { id: 'cat-novelty', name: 'Novelty Items', slug: 'novelty-items', description: 'Fun plush accessories, trending gifts, and playful novelty finds.', sortOrder: 2, active: true, updatedAt: NOW_ISO },
  { id: 'cat-gifts', name: 'Gift Articles', slug: 'gift-articles', description: 'Framed Radha-Krishna devotional artwork and Vastu Seven Running Horses frames.', sortOrder: 3, active: true, updatedAt: NOW_ISO },
  { id: 'cat-beauty', name: 'Beauty Products', slug: 'beauty-products', description: 'Curated skin brightening creams, serums, and daily care essentials.', sortOrder: 4, active: true, updatedAt: NOW_ISO },
  { id: 'cat-fashion', name: 'Fashion Accessories', slug: 'fashion-accessories', description: 'Headbands, hair accessories, and everyday style accents.', sortOrder: 5, active: true, updatedAt: NOW_ISO },
  { id: 'cat-toys', name: 'Toys', slug: 'toys', description: 'Safe children’s toys, plush collectibles, and playful gift items.', sortOrder: 6, active: true, updatedAt: NOW_ISO },
  { id: 'cat-home', name: 'Home Accessories', slug: 'home-accessories', description: 'Wall decor frames, living space accents, and household essentials.', sortOrder: 7, active: true, updatedAt: NOW_ISO },
  { id: 'cat-stationery', name: 'Stationery', slug: 'stationery', description: 'Notebooks, pens, school supplies, and gifting stationery.', sortOrder: 8, active: true, updatedAt: NOW_ISO },
  { id: 'cat-other', name: 'Other Products', slug: 'other-products', description: 'Seasonal picks and general store essentials.', sortOrder: 9, active: true, updatedAt: NOW_ISO }
];

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  configId: 'store',
  storeName: 'Ambika Store',
  tagline: 'Ambika Novelty And Cosmetics Store & Gift Article',
  address: 'Shop No - 3, Sai Ram Home, Priynka Green Park ke samne, Priynka Char Rasta, Bhestan',
  city: 'Surat',
  state: 'Gujarat',
  pinCode: '395023',
  latitude: 21.1165,
  longitude: 72.8453,
  googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Priynka+Char+Rasta+Bhestan+Surat+Gujarat',
  whatsappNumber: '+91 8401852390',
  instagramHandle: '@choti_jaiswal5558 · @suraj.jaysawal',
  instagramUrl: 'https://www.instagram.com/choti_jaiswal5558/',
  storePhotoUrl: '/src/assets/images/ambika_store_banner_1797601334011.jpg',
  upiId: '',
  upiPayeeName: 'Ambika Store',
  maxDeliveryDistanceKm: 0,
  serviceablePinCodes: [],
  minOrderAmount: 1,
  below100Charge: 25,
  above100Charge: 15,
  freeDeliveryThreshold: 499,
  distantChargePerKm: 0,
  estimatedDeliveryDays: 3,
  updatedAt: NOW_ISO
};

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'livon-hair-serum',
    name: 'Livon Anti-Frizz Hair Serum',
    title: 'Livon Anti-Frizz Hair Serum with Vitamin E & Argan Oil',
    description: 'Leave-in hair serum formulated with Vitamin E and Argan Oil. Helps manage frizz and gives hair a smooth, salon-like glossy finish.',
    category: 'Cosmetics',
    subcategory: 'Hair Care',
    brand: 'Livon',
    dimensions: '50 ml / 100 ml bottle',
    stock: 24,
    originalPrice: 145,
    sellingPrice: 136,
    imageUrl: '/assets/products/livon-hair-serum.jpg',
    images: ['/assets/products/livon-hair-serum.jpg'],
    variants: [
      { label: '50 ml', sellingPrice: 136, originalPrice: 145, stock: 14, sku: 'AMB-LIV-50' },
      { label: '100 ml', sellingPrice: 248, originalPrice: 258, stock: 10, sku: 'AMB-LIV-100' }
    ],
    active: true,
    featured: true,
    newArrival: false,
    bestSeller: true,
    verificationNote: 'Confirm exact bottle MRP and formula variant against physical stock.',
    updatedAt: NOW_ISO
  },
  {
    id: 'ponds-bb-cream-ivory',
    name: "Pond's Bright Miracle BB+ Cream — Ivory",
    title: "Pond's Bright Miracle BB+ Cream (Ivory, SPF 30 PA++)",
    description: 'Ivory shade light-foundation BB cream with 3% Niacinamide and SPF 30 PA++ for all-in-one natural coverage, care, and sun protection.',
    category: 'Cosmetics',
    subcategory: 'Face & Makeup',
    brand: "Pond's",
    dimensions: '18 g / 30 g tube',
    stock: 18,
    originalPrice: 149,
    sellingPrice: 144,
    imageUrl: '/assets/products/ponds-bb-cream-ivory.jpg',
    images: ['/assets/products/ponds-bb-cream-ivory.jpg'],
    variants: [
      { label: '18 g · Ivory', sellingPrice: 144, stock: 10, sku: 'AMB-PBB-18' },
      { label: '30 g · Ivory', sellingPrice: 268, stock: 8, sku: 'AMB-PBB-30' }
    ],
    active: true,
    featured: true,
    newArrival: true,
    bestSeller: true,
    verificationNote: 'Photo confirms Ivory shade and SPF 30 PA++.',
    updatedAt: NOW_ISO
  },
  {
    id: 'boro-plus-antiseptic-cream',
    name: 'Boro Plus Ayurvedic Antiseptic Cream',
    title: 'Boro Plus Ayurvedic Antiseptic Cream — 10 Super Herbs',
    description: 'Ayurvedic antiseptic moisturising cream for face, hands, and body, featuring 10 Super Herbs and 24-hour moisturisation.',
    category: 'Cosmetics',
    subcategory: 'Skincare',
    brand: 'Boro Plus',
    dimensions: '19 ml / 40 ml / 80 ml',
    stock: 42,
    originalPrice: 45,
    sellingPrice: 45,
    imageUrl: '/assets/products/boro-plus-antiseptic-cream.jpg',
    images: ['/assets/products/boro-plus-antiseptic-cream.jpg'],
    variants: [
      { label: '19 ml', sellingPrice: 45, stock: 18, sku: 'AMB-BOR-19' },
      { label: '40 ml', sellingPrice: 90, stock: 14, sku: 'AMB-BOR-40' },
      { label: '80 ml', sellingPrice: 162, originalPrice: 165, stock: 10, sku: 'AMB-BOR-80' }
    ],
    active: true,
    featured: false,
    newArrival: false,
    bestSeller: true,
    verificationNote: '80 ml catalogue price is ₹162 vs ₹165 benchmark; confirm supplier MRP.',
    updatedAt: NOW_ISO
  },
  {
    id: 'vaseline-deep-moisture-48hr',
    name: 'Vaseline Deep Moisture Lotion — 48HR',
    title: 'Vaseline Intensive Care Deep Moisture Lotion (48HR, Ceramide + Hyaluron)',
    description: 'Non-sticky deep-moisture body lotion formulated with Ceramide and Hyaluron for 48-hour lasting skin hydration.',
    category: 'Cosmetics',
    subcategory: 'Body Care',
    brand: 'Vaseline',
    dimensions: '80 ml / 200 ml bottle',
    stock: 22,
    originalPrice: 90,
    sellingPrice: 85,
    imageUrl: '/assets/products/vaseline-deep-moisture-48hr.jpg',
    images: ['/assets/products/vaseline-deep-moisture-48hr.jpg'],
    variants: [
      { label: '80 ml', sellingPrice: 85, originalPrice: 90, stock: 12, sku: 'AMB-VAS48-80' },
      { label: '200 ml', sellingPrice: 210, originalPrice: 280, stock: 10, sku: 'AMB-VAS48-200' }
    ],
    active: true,
    featured: true,
    newArrival: false,
    bestSeller: false,
    verificationNote: 'Confirm 200 ml pack matches 48HR Ceramide-Hyaluron edition.',
    updatedAt: NOW_ISO
  },
  {
    id: 'ponds-bright-beauty-lotion',
    name: "Pond's Bright Beauty Body Lotion",
    title: "Pond's Bright Beauty Light Crème Body Lotion (1% Active Niacinamide)",
    description: 'Light crème body lotion enriched with 1% Active Niacinamide to nourish dry skin and promote brighter, smoother-looking skin.',
    category: 'Beauty Products',
    subcategory: 'Body Care',
    brand: "Pond's",
    dimensions: '90 ml / 275 ml bottle',
    stock: 16,
    originalPrice: 110,
    sellingPrice: 94,
    imageUrl: '/assets/products/ponds-bright-beauty-lotion.jpg',
    images: ['/assets/products/ponds-bright-beauty-lotion.jpg'],
    variants: [
      { label: '90 ml', sellingPrice: 94, stock: 9, sku: 'AMB-PBL-90' },
      { label: '275 ml', sellingPrice: 273, originalPrice: 415, stock: 7, sku: 'AMB-PBL-275' }
    ],
    active: true,
    featured: false,
    newArrival: true,
    bestSeller: false,
    verificationNote: 'Confirm 90 ml printed MRP on physical bottle before dispatch.',
    updatedAt: NOW_ISO
  },
  {
    id: 'vaseline-deep-moisture-72hr',
    name: 'Vaseline Deep Moisture Lotion — 72HR',
    title: 'Vaseline Deep Moisture Body Lotion (72HR Hyaluron & Ceramide Serum)',
    description: 'Non-sticky body lotion for dry skin featuring 72HR moisture lock with Hyaluron and Ceramide Serum.',
    category: 'Beauty Products',
    subcategory: 'Body Care',
    brand: 'Vaseline',
    dimensions: '50 ml pack (verify bottle label)',
    stock: 8,
    originalPrice: 90,
    sellingPrice: 85,
    imageUrl: '/assets/products/vaseline-deep-moisture-72hr.jpg',
    images: ['/assets/products/vaseline-deep-moisture-72hr.jpg'],
    variants: [
      { label: '50 ml (Photo Pack — Verify Stock)', sellingPrice: 85, originalPrice: 90, stock: 8, sku: 'AMB-VAS72-50' }
    ],
    active: true,
    featured: false,
    newArrival: true,
    bestSeller: false,
    verificationNote: 'Catalogue PDF flags pack-size check: photo shows 50 ml while earlier sheet listed 80 ml.',
    updatedAt: NOW_ISO
  },
  {
    id: 'plush-bunny-ear-headband',
    name: 'Plush Bunny Ear Moving Headband',
    title: 'Plush Bunny Ear Moving Headband — Squeeze-Air Novelty',
    description: 'Soft plush novelty headband with long floppy bunny ears that pop and move up when the lower side air-pads are squeezed.',
    category: 'Novelty Items',
    subcategory: 'Headwear & Novelty',
    brand: 'Ambika Selection',
    dimensions: 'Free size plush headband',
    stock: 15,
    sellingPrice: 298,
    imageUrl: '/assets/products/plush-bunny-ear-headband.jpg',
    images: ['/assets/products/plush-bunny-ear-headband.jpg'],
    variants: [
      { label: 'Bright Pink', sellingPrice: 298, stock: 6, sku: 'AMB-BUN-PNK' },
      { label: 'Pastel Blue Tie-Dye', sellingPrice: 298, stock: 5, sku: 'AMB-BUN-BLU' },
      { label: 'Purple Tie-Dye', sellingPrice: 298, stock: 4, sku: 'AMB-BUN-PRP' }
    ],
    active: true,
    featured: true,
    newArrival: true,
    bestSeller: true,
    verificationNote: 'Test squeeze-air ear mechanism and colour inventory before dispatch.',
    updatedAt: NOW_ISO
  },
  {
    id: 'radha-krishna-lotus-pond',
    name: 'Radha Krishna Frame — Lotus Pond',
    title: 'Radha Krishna Devotional Wall Frame — Lotus Pond Edition',
    description: 'Devotional Radha-Krishna artwork featuring serene lotus pond and garden details, housed in a decorative gold-trim box frame.',
    category: 'Gift Articles',
    subcategory: 'Devotional Frames',
    brand: 'Ambika Gifts',
    dimensions: '8 × 12 in / 12 × 18 in',
    stock: 12,
    originalPrice: 399,
    sellingPrice: 147,
    imageUrl: '/assets/products/radha-krishna-lotus-pond.jpg',
    images: ['/assets/products/radha-krishna-lotus-pond.jpg'],
    variants: [
      { label: '8 × 12 in Frame', sellingPrice: 147, originalPrice: 399, stock: 7, sku: 'AMB-RKL-812' },
      { label: '12 × 18 in Frame', sellingPrice: 232, originalPrice: 499, stock: 5, sku: 'AMB-RKL-1218' }
    ],
    active: true,
    featured: true,
    newArrival: false,
    bestSeller: true,
    verificationNote: 'Confirm outer frame dimensions and wall-mount hook before packing.',
    updatedAt: NOW_ISO
  },
  {
    id: 'radha-krishna-pink-moonlight',
    name: 'Radha Krishna Frame — Pink Moonlight',
    title: 'Radha Krishna Devotional Wall Frame — Pink Moonlight Edition',
    description: 'Pink-toned Radha-Krishna devotional wall art with floral accents, finished in a gold-trim box frame.',
    category: 'Gift Articles',
    subcategory: 'Devotional Frames',
    brand: 'Ambika Gifts',
    dimensions: '8 × 12 in / 12 × 18 in',
    stock: 10,
    originalPrice: 399,
    sellingPrice: 147,
    imageUrl: '/assets/products/radha-krishna-pink-moonlight.jpg',
    images: ['/assets/products/radha-krishna-pink-moonlight.jpg'],
    variants: [
      { label: '8 × 12 in Frame', sellingPrice: 147, originalPrice: 399, stock: 6, sku: 'AMB-RKP-812' },
      { label: '12 × 18 in Frame', sellingPrice: 232, originalPrice: 499, stock: 4, sku: 'AMB-RKP-1218' }
    ],
    active: true,
    featured: false,
    newArrival: true,
    bestSeller: false,
    updatedAt: NOW_ISO
  },
  {
    id: 'seven-running-horses-blue-sky',
    name: 'Seven Running Horses Frame — Blue Sky',
    title: 'Seven Running Horses Vastu Wall Frame — Blue Sky',
    description: 'Vastu-inspired artwork depicting seven white running horses against a crisp blue sky in a decorative gold-tone frame.',
    category: 'Home Accessories',
    subcategory: 'Vastu Wall Decor',
    brand: 'Ambika Gifts',
    dimensions: '9 × 13 in / 11 × 14 in',
    stock: 14,
    originalPrice: 199,
    sellingPrice: 142,
    imageUrl: '/assets/products/seven-running-horses-blue-sky.jpg',
    images: ['/assets/products/seven-running-horses-blue-sky.jpg'],
    variants: [
      { label: '9 × 13 in Frame', sellingPrice: 142, originalPrice: 199, stock: 8, sku: 'AMB-SRB-913' },
      { label: '11 × 14 in Frame', sellingPrice: 148, originalPrice: 249, stock: 6, sku: 'AMB-SRB-1114' }
    ],
    active: true,
    featured: true,
    newArrival: false,
    bestSeller: true,
    updatedAt: NOW_ISO
  },
  {
    id: 'seven-running-horses-golden-sunrise',
    name: 'Seven Running Horses Frame — Golden Sunrise',
    title: 'Seven Running Horses Vastu Wall Frame — Golden Sunrise',
    description: 'Seven running white horses illuminated by a warm golden sunrise, presented in a Vastu-style decorative wall frame.',
    category: 'Home Accessories',
    subcategory: 'Vastu Wall Decor',
    brand: 'Ambika Gifts',
    dimensions: '10 × 13 in',
    stock: 9,
    originalPrice: 199,
    sellingPrice: 150,
    imageUrl: '/assets/products/seven-running-horses-golden-sunrise.jpg',
    images: ['/assets/products/seven-running-horses-golden-sunrise.jpg'],
    variants: [
      { label: '10 × 13 in Frame', sellingPrice: 150, originalPrice: 199, stock: 9, sku: 'AMB-SRG-1013' }
    ],
    active: true,
    featured: false,
    newArrival: true,
    bestSeller: false,
    updatedAt: NOW_ISO
  },
  {
    id: 'radha-krishna-blue-mist',
    name: 'Radha Krishna Frame — Blue Mist',
    title: 'Radha Krishna Devotional Wall Frame — Blue Mist Edition',
    description: 'Cool blue devotional artwork depicting Radha and Krishna with flute against a soft luminous backdrop in a gold-trim box frame.',
    category: 'Gift Articles',
    subcategory: 'Devotional Frames',
    brand: 'Ambika Gifts',
    dimensions: '8 × 12 in / 12 × 18 in',
    stock: 11,
    originalPrice: 399,
    sellingPrice: 147,
    imageUrl: '/assets/products/radha-krishna-blue-mist.jpg',
    images: ['/assets/products/radha-krishna-blue-mist.jpg'],
    variants: [
      { label: '8 × 12 in Frame', sellingPrice: 147, originalPrice: 399, stock: 6, sku: 'AMB-RKB-812' },
      { label: '12 × 18 in Frame', sellingPrice: 232, originalPrice: 499, stock: 5, sku: 'AMB-RKB-1218' }
    ],
    active: true,
    featured: false,
    newArrival: false,
    bestSeller: false,
    updatedAt: NOW_ISO
  },
  {
    id: 'radha-krishna-ivory-peacock',
    name: 'Radha Krishna Frame — Ivory & Peacock',
    title: 'Radha Krishna Devotional Wall Frame — Ivory & Peacock Motif',
    description: 'Ivory-and-gold devotional Radha-Krishna artwork accented with a peacock motif and gold-trim box frame.',
    category: 'Gift Articles',
    subcategory: 'Devotional Frames',
    brand: 'Ambika Gifts',
    dimensions: '8 × 12 in / 12 × 18 in',
    stock: 10,
    originalPrice: 399,
    sellingPrice: 147,
    imageUrl: '/assets/products/radha-krishna-ivory-peacock.jpg',
    images: ['/assets/products/radha-krishna-ivory-peacock.jpg'],
    variants: [
      { label: '8 × 12 in Frame', sellingPrice: 147, originalPrice: 399, stock: 5, sku: 'AMB-RKI-812' },
      { label: '12 × 18 in Frame', sellingPrice: 232, originalPrice: 499, stock: 5, sku: 'AMB-RKI-1218' }
    ],
    active: true,
    featured: true,
    newArrival: true,
    bestSeller: false,
    updatedAt: NOW_ISO
  }
];

export const INITIAL_PRIVATE_PRICING: Record<string, ProductPricing> = Object.fromEntries(
  INITIAL_PRODUCTS.map((p) => {
    const purchaseCost = Math.round(p.sellingPrice * 0.68 * 100) / 100;
    const packagingCost = p.category === 'Gift Articles' || p.category === 'Home Accessories' ? 12 : 5;
    const operationalExpense = 5;
    const taxPercent = p.category === 'Cosmetics' || p.category === 'Beauty Products' ? 18 : 12;
    const netProfitPerUnit = Math.round((p.sellingPrice - purchaseCost - packagingCost - operationalExpense) * 100) / 100;
    const profitMarginPercent = Math.round((netProfitPerUnit / p.sellingPrice) * 1000) / 10;
    return [
      p.id,
      {
        productId: p.id,
        purchaseCost,
        packagingCost,
        operationalExpense,
        taxPercent,
        profitMarginPercent,
        netProfitPerUnit,
        updatedAt: NOW_ISO
      }
    ];
  })
);
