// server.ts
import crypto2 from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import QRCode2 from "qrcode";

// src/data/initialCatalog.ts
var NOW_ISO = "2026-12-18T05:00:00.000Z";
var DEFAULT_CATEGORIES = [
  { id: "cat-cosmetics", name: "Cosmetics", slug: "cosmetics", description: "Everyday hair serums, BB creams, antiseptic skincare, and moisturizing lotions.", sortOrder: 1, active: true, updatedAt: NOW_ISO },
  { id: "cat-novelty", name: "Novelty Items", slug: "novelty-items", description: "Fun plush accessories, trending gifts, and playful novelty finds.", sortOrder: 2, active: true, updatedAt: NOW_ISO },
  { id: "cat-gifts", name: "Gift Articles", slug: "gift-articles", description: "Framed Radha-Krishna devotional artwork and Vastu Seven Running Horses frames.", sortOrder: 3, active: true, updatedAt: NOW_ISO },
  { id: "cat-beauty", name: "Beauty Products", slug: "beauty-products", description: "Curated skin brightening creams, serums, and daily care essentials.", sortOrder: 4, active: true, updatedAt: NOW_ISO },
  { id: "cat-fashion", name: "Fashion Accessories", slug: "fashion-accessories", description: "Headbands, hair accessories, and everyday style accents.", sortOrder: 5, active: true, updatedAt: NOW_ISO },
  { id: "cat-toys", name: "Toys", slug: "toys", description: "Safe children\u2019s toys, plush collectibles, and playful gift items.", sortOrder: 6, active: true, updatedAt: NOW_ISO },
  { id: "cat-home", name: "Home Accessories", slug: "home-accessories", description: "Wall decor frames, living space accents, and household essentials.", sortOrder: 7, active: true, updatedAt: NOW_ISO },
  { id: "cat-stationery", name: "Stationery", slug: "stationery", description: "Notebooks, pens, school supplies, and gifting stationery.", sortOrder: 8, active: true, updatedAt: NOW_ISO },
  { id: "cat-other", name: "Other Products", slug: "other-products", description: "Seasonal picks and general store essentials.", sortOrder: 9, active: true, updatedAt: NOW_ISO }
];
var DEFAULT_STORE_CONFIG = {
  configId: "store",
  storeName: "Ambika Store",
  tagline: "Ambika Novelty And Cosmetics Store & Gift Article",
  address: "Shop No - 3, Sai Ram Home, Priynka Green Park ke samne, Priynka Char Rasta, Bhestan",
  city: "Surat",
  state: "Gujarat",
  pinCode: "395023",
  latitude: 21.1165,
  longitude: 72.8453,
  googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=Priynka+Char+Rasta+Bhestan+Surat+Gujarat",
  whatsappNumber: "+91 8401852390",
  instagramHandle: "@choti_jaiswal5558 \xB7 @suraj.jaysawal",
  instagramUrl: "https://www.instagram.com/choti_jaiswal5558/",
  storePhotoUrl: "/src/assets/images/ambika_store_banner_1797601334011.jpg",
  upiId: "",
  upiPayeeName: "Ambika Store",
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
var INITIAL_PRODUCTS = [
  {
    id: "livon-hair-serum",
    name: "Livon Anti-Frizz Hair Serum",
    title: "Livon Anti-Frizz Hair Serum with Vitamin E & Argan Oil",
    description: "Leave-in hair serum formulated with Vitamin E and Argan Oil. Helps manage frizz and gives hair a smooth, salon-like glossy finish.",
    category: "Cosmetics",
    subcategory: "Hair Care",
    brand: "Livon",
    dimensions: "50 ml / 100 ml bottle",
    stock: 24,
    originalPrice: 145,
    sellingPrice: 136,
    imageUrl: "/assets/products/livon-hair-serum.jpg",
    images: ["/assets/products/livon-hair-serum.jpg"],
    variants: [
      { label: "50 ml", sellingPrice: 136, originalPrice: 145, stock: 14, sku: "AMB-LIV-50" },
      { label: "100 ml", sellingPrice: 248, originalPrice: 258, stock: 10, sku: "AMB-LIV-100" }
    ],
    active: true,
    featured: true,
    newArrival: false,
    bestSeller: true,
    verificationNote: "Confirm exact bottle MRP and formula variant against physical stock.",
    updatedAt: NOW_ISO
  },
  {
    id: "ponds-bb-cream-ivory",
    name: "Pond's Bright Miracle BB+ Cream \u2014 Ivory",
    title: "Pond's Bright Miracle BB+ Cream (Ivory, SPF 30 PA++)",
    description: "Ivory shade light-foundation BB cream with 3% Niacinamide and SPF 30 PA++ for all-in-one natural coverage, care, and sun protection.",
    category: "Cosmetics",
    subcategory: "Face & Makeup",
    brand: "Pond's",
    dimensions: "18 g / 30 g tube",
    stock: 18,
    originalPrice: 149,
    sellingPrice: 144,
    imageUrl: "/assets/products/ponds-bb-cream-ivory.jpg",
    images: ["/assets/products/ponds-bb-cream-ivory.jpg"],
    variants: [
      { label: "18 g \xB7 Ivory", sellingPrice: 144, stock: 10, sku: "AMB-PBB-18" },
      { label: "30 g \xB7 Ivory", sellingPrice: 268, stock: 8, sku: "AMB-PBB-30" }
    ],
    active: true,
    featured: true,
    newArrival: true,
    bestSeller: true,
    verificationNote: "Photo confirms Ivory shade and SPF 30 PA++.",
    updatedAt: NOW_ISO
  },
  {
    id: "boro-plus-antiseptic-cream",
    name: "Boro Plus Ayurvedic Antiseptic Cream",
    title: "Boro Plus Ayurvedic Antiseptic Cream \u2014 10 Super Herbs",
    description: "Ayurvedic antiseptic moisturising cream for face, hands, and body, featuring 10 Super Herbs and 24-hour moisturisation.",
    category: "Cosmetics",
    subcategory: "Skincare",
    brand: "Boro Plus",
    dimensions: "19 ml / 40 ml / 80 ml",
    stock: 42,
    originalPrice: 45,
    sellingPrice: 45,
    imageUrl: "/assets/products/boro-plus-antiseptic-cream.jpg",
    images: ["/assets/products/boro-plus-antiseptic-cream.jpg"],
    variants: [
      { label: "19 ml", sellingPrice: 45, stock: 18, sku: "AMB-BOR-19" },
      { label: "40 ml", sellingPrice: 90, stock: 14, sku: "AMB-BOR-40" },
      { label: "80 ml", sellingPrice: 162, originalPrice: 165, stock: 10, sku: "AMB-BOR-80" }
    ],
    active: true,
    featured: false,
    newArrival: false,
    bestSeller: true,
    verificationNote: "80 ml catalogue price is \u20B9162 vs \u20B9165 benchmark; confirm supplier MRP.",
    updatedAt: NOW_ISO
  },
  {
    id: "vaseline-deep-moisture-48hr",
    name: "Vaseline Deep Moisture Lotion \u2014 48HR",
    title: "Vaseline Intensive Care Deep Moisture Lotion (48HR, Ceramide + Hyaluron)",
    description: "Non-sticky deep-moisture body lotion formulated with Ceramide and Hyaluron for 48-hour lasting skin hydration.",
    category: "Cosmetics",
    subcategory: "Body Care",
    brand: "Vaseline",
    dimensions: "80 ml / 200 ml bottle",
    stock: 22,
    originalPrice: 90,
    sellingPrice: 85,
    imageUrl: "/assets/products/vaseline-deep-moisture-48hr.jpg",
    images: ["/assets/products/vaseline-deep-moisture-48hr.jpg"],
    variants: [
      { label: "80 ml", sellingPrice: 85, originalPrice: 90, stock: 12, sku: "AMB-VAS48-80" },
      { label: "200 ml", sellingPrice: 210, originalPrice: 280, stock: 10, sku: "AMB-VAS48-200" }
    ],
    active: true,
    featured: true,
    newArrival: false,
    bestSeller: false,
    verificationNote: "Confirm 200 ml pack matches 48HR Ceramide-Hyaluron edition.",
    updatedAt: NOW_ISO
  },
  {
    id: "ponds-bright-beauty-lotion",
    name: "Pond's Bright Beauty Body Lotion",
    title: "Pond's Bright Beauty Light Cr\xE8me Body Lotion (1% Active Niacinamide)",
    description: "Light cr\xE8me body lotion enriched with 1% Active Niacinamide to nourish dry skin and promote brighter, smoother-looking skin.",
    category: "Beauty Products",
    subcategory: "Body Care",
    brand: "Pond's",
    dimensions: "90 ml / 275 ml bottle",
    stock: 16,
    originalPrice: 110,
    sellingPrice: 94,
    imageUrl: "/assets/products/ponds-bright-beauty-lotion.jpg",
    images: ["/assets/products/ponds-bright-beauty-lotion.jpg"],
    variants: [
      { label: "90 ml", sellingPrice: 94, stock: 9, sku: "AMB-PBL-90" },
      { label: "275 ml", sellingPrice: 273, originalPrice: 415, stock: 7, sku: "AMB-PBL-275" }
    ],
    active: true,
    featured: false,
    newArrival: true,
    bestSeller: false,
    verificationNote: "Confirm 90 ml printed MRP on physical bottle before dispatch.",
    updatedAt: NOW_ISO
  },
  {
    id: "vaseline-deep-moisture-72hr",
    name: "Vaseline Deep Moisture Lotion \u2014 72HR",
    title: "Vaseline Deep Moisture Body Lotion (72HR Hyaluron & Ceramide Serum)",
    description: "Non-sticky body lotion for dry skin featuring 72HR moisture lock with Hyaluron and Ceramide Serum.",
    category: "Beauty Products",
    subcategory: "Body Care",
    brand: "Vaseline",
    dimensions: "50 ml pack (verify bottle label)",
    stock: 8,
    originalPrice: 90,
    sellingPrice: 85,
    imageUrl: "/assets/products/vaseline-deep-moisture-72hr.jpg",
    images: ["/assets/products/vaseline-deep-moisture-72hr.jpg"],
    variants: [
      { label: "50 ml (Photo Pack \u2014 Verify Stock)", sellingPrice: 85, originalPrice: 90, stock: 8, sku: "AMB-VAS72-50" }
    ],
    active: true,
    featured: false,
    newArrival: true,
    bestSeller: false,
    verificationNote: "Catalogue PDF flags pack-size check: photo shows 50 ml while earlier sheet listed 80 ml.",
    updatedAt: NOW_ISO
  },
  {
    id: "plush-bunny-ear-headband",
    name: "Plush Bunny Ear Moving Headband",
    title: "Plush Bunny Ear Moving Headband \u2014 Squeeze-Air Novelty",
    description: "Soft plush novelty headband with long floppy bunny ears that pop and move up when the lower side air-pads are squeezed.",
    category: "Novelty Items",
    subcategory: "Headwear & Novelty",
    brand: "Ambika Selection",
    dimensions: "Free size plush headband",
    stock: 15,
    sellingPrice: 298,
    imageUrl: "/assets/products/plush-bunny-ear-headband.jpg",
    images: ["/assets/products/plush-bunny-ear-headband.jpg"],
    variants: [
      { label: "Bright Pink", sellingPrice: 298, stock: 6, sku: "AMB-BUN-PNK" },
      { label: "Pastel Blue Tie-Dye", sellingPrice: 298, stock: 5, sku: "AMB-BUN-BLU" },
      { label: "Purple Tie-Dye", sellingPrice: 298, stock: 4, sku: "AMB-BUN-PRP" }
    ],
    active: true,
    featured: true,
    newArrival: true,
    bestSeller: true,
    verificationNote: "Test squeeze-air ear mechanism and colour inventory before dispatch.",
    updatedAt: NOW_ISO
  },
  {
    id: "radha-krishna-lotus-pond",
    name: "Radha Krishna Frame \u2014 Lotus Pond",
    title: "Radha Krishna Devotional Wall Frame \u2014 Lotus Pond Edition",
    description: "Devotional Radha-Krishna artwork featuring serene lotus pond and garden details, housed in a decorative gold-trim box frame.",
    category: "Gift Articles",
    subcategory: "Devotional Frames",
    brand: "Ambika Gifts",
    dimensions: "8 \xD7 12 in / 12 \xD7 18 in",
    stock: 12,
    originalPrice: 399,
    sellingPrice: 147,
    imageUrl: "/assets/products/radha-krishna-lotus-pond.jpg",
    images: ["/assets/products/radha-krishna-lotus-pond.jpg"],
    variants: [
      { label: "8 \xD7 12 in Frame", sellingPrice: 147, originalPrice: 399, stock: 7, sku: "AMB-RKL-812" },
      { label: "12 \xD7 18 in Frame", sellingPrice: 232, originalPrice: 499, stock: 5, sku: "AMB-RKL-1218" }
    ],
    active: true,
    featured: true,
    newArrival: false,
    bestSeller: true,
    verificationNote: "Confirm outer frame dimensions and wall-mount hook before packing.",
    updatedAt: NOW_ISO
  },
  {
    id: "radha-krishna-pink-moonlight",
    name: "Radha Krishna Frame \u2014 Pink Moonlight",
    title: "Radha Krishna Devotional Wall Frame \u2014 Pink Moonlight Edition",
    description: "Pink-toned Radha-Krishna devotional wall art with floral accents, finished in a gold-trim box frame.",
    category: "Gift Articles",
    subcategory: "Devotional Frames",
    brand: "Ambika Gifts",
    dimensions: "8 \xD7 12 in / 12 \xD7 18 in",
    stock: 10,
    originalPrice: 399,
    sellingPrice: 147,
    imageUrl: "/assets/products/radha-krishna-pink-moonlight.jpg",
    images: ["/assets/products/radha-krishna-pink-moonlight.jpg"],
    variants: [
      { label: "8 \xD7 12 in Frame", sellingPrice: 147, originalPrice: 399, stock: 6, sku: "AMB-RKP-812" },
      { label: "12 \xD7 18 in Frame", sellingPrice: 232, originalPrice: 499, stock: 4, sku: "AMB-RKP-1218" }
    ],
    active: true,
    featured: false,
    newArrival: true,
    bestSeller: false,
    updatedAt: NOW_ISO
  },
  {
    id: "seven-running-horses-blue-sky",
    name: "Seven Running Horses Frame \u2014 Blue Sky",
    title: "Seven Running Horses Vastu Wall Frame \u2014 Blue Sky",
    description: "Vastu-inspired artwork depicting seven white running horses against a crisp blue sky in a decorative gold-tone frame.",
    category: "Home Accessories",
    subcategory: "Vastu Wall Decor",
    brand: "Ambika Gifts",
    dimensions: "9 \xD7 13 in / 11 \xD7 14 in",
    stock: 14,
    originalPrice: 199,
    sellingPrice: 142,
    imageUrl: "/assets/products/seven-running-horses-blue-sky.jpg",
    images: ["/assets/products/seven-running-horses-blue-sky.jpg"],
    variants: [
      { label: "9 \xD7 13 in Frame", sellingPrice: 142, originalPrice: 199, stock: 8, sku: "AMB-SRB-913" },
      { label: "11 \xD7 14 in Frame", sellingPrice: 148, originalPrice: 249, stock: 6, sku: "AMB-SRB-1114" }
    ],
    active: true,
    featured: true,
    newArrival: false,
    bestSeller: true,
    updatedAt: NOW_ISO
  },
  {
    id: "seven-running-horses-golden-sunrise",
    name: "Seven Running Horses Frame \u2014 Golden Sunrise",
    title: "Seven Running Horses Vastu Wall Frame \u2014 Golden Sunrise",
    description: "Seven running white horses illuminated by a warm golden sunrise, presented in a Vastu-style decorative wall frame.",
    category: "Home Accessories",
    subcategory: "Vastu Wall Decor",
    brand: "Ambika Gifts",
    dimensions: "10 \xD7 13 in",
    stock: 9,
    originalPrice: 199,
    sellingPrice: 150,
    imageUrl: "/assets/products/seven-running-horses-golden-sunrise.jpg",
    images: ["/assets/products/seven-running-horses-golden-sunrise.jpg"],
    variants: [
      { label: "10 \xD7 13 in Frame", sellingPrice: 150, originalPrice: 199, stock: 9, sku: "AMB-SRG-1013" }
    ],
    active: true,
    featured: false,
    newArrival: true,
    bestSeller: false,
    updatedAt: NOW_ISO
  },
  {
    id: "radha-krishna-blue-mist",
    name: "Radha Krishna Frame \u2014 Blue Mist",
    title: "Radha Krishna Devotional Wall Frame \u2014 Blue Mist Edition",
    description: "Cool blue devotional artwork depicting Radha and Krishna with flute against a soft luminous backdrop in a gold-trim box frame.",
    category: "Gift Articles",
    subcategory: "Devotional Frames",
    brand: "Ambika Gifts",
    dimensions: "8 \xD7 12 in / 12 \xD7 18 in",
    stock: 11,
    originalPrice: 399,
    sellingPrice: 147,
    imageUrl: "/assets/products/radha-krishna-blue-mist.jpg",
    images: ["/assets/products/radha-krishna-blue-mist.jpg"],
    variants: [
      { label: "8 \xD7 12 in Frame", sellingPrice: 147, originalPrice: 399, stock: 6, sku: "AMB-RKB-812" },
      { label: "12 \xD7 18 in Frame", sellingPrice: 232, originalPrice: 499, stock: 5, sku: "AMB-RKB-1218" }
    ],
    active: true,
    featured: false,
    newArrival: false,
    bestSeller: false,
    updatedAt: NOW_ISO
  },
  {
    id: "radha-krishna-ivory-peacock",
    name: "Radha Krishna Frame \u2014 Ivory & Peacock",
    title: "Radha Krishna Devotional Wall Frame \u2014 Ivory & Peacock Motif",
    description: "Ivory-and-gold devotional Radha-Krishna artwork accented with a peacock motif and gold-trim box frame.",
    category: "Gift Articles",
    subcategory: "Devotional Frames",
    brand: "Ambika Gifts",
    dimensions: "8 \xD7 12 in / 12 \xD7 18 in",
    stock: 10,
    originalPrice: 399,
    sellingPrice: 147,
    imageUrl: "/assets/products/radha-krishna-ivory-peacock.jpg",
    images: ["/assets/products/radha-krishna-ivory-peacock.jpg"],
    variants: [
      { label: "8 \xD7 12 in Frame", sellingPrice: 147, originalPrice: 399, stock: 5, sku: "AMB-RKI-812" },
      { label: "12 \xD7 18 in Frame", sellingPrice: 232, originalPrice: 499, stock: 5, sku: "AMB-RKI-1218" }
    ],
    active: true,
    featured: true,
    newArrival: true,
    bestSeller: false,
    updatedAt: NOW_ISO
  }
];
var INITIAL_PRIVATE_PRICING = Object.fromEntries(
  INITIAL_PRODUCTS.map((p) => {
    const purchaseCost = Math.round(p.sellingPrice * 0.68 * 100) / 100;
    const packagingCost = p.category === "Gift Articles" || p.category === "Home Accessories" ? 12 : 5;
    const operationalExpense = 5;
    const taxPercent = p.category === "Cosmetics" || p.category === "Beauty Products" ? 18 : 12;
    const netProfitPerUnit = Math.round((p.sellingPrice - purchaseCost - packagingCost - operationalExpense) * 100) / 100;
    const profitMarginPercent = Math.round(netProfitPerUnit / p.sellingPrice * 1e3) / 10;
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

// server/authSystem.ts
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import QRCode from "qrcode";
var SERVER_HMAC_SECRET = process.env.AMBIKA_SERVER_SECRET || crypto.randomBytes(32).toString("hex");
var COMMON_WEAK_PASSWORDS = /* @__PURE__ */ new Set([
  "password1234",
  "password@123",
  "admin@123456",
  "ambika@12345",
  "ambikastore12",
  "123456789012",
  "qwertyuiop12",
  "welcome@1234",
  "letmein12345",
  "administrator"
]);
var ADMIN_SESSION_COOKIE = "ambika_admin_sid";
var ADMIN_CHALLENGE_COOKIE = "ambika_admin_2fa";
var ADMIN_TRUSTED_COOKIE = "ambika_admin_td";
var ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1e3;
var ADMIN_CHALLENGE_TTL_MS = 10 * 60 * 1e3;
var ADMIN_OTP_TTL_MS = Number(process.env.ADMIN_OTP_TTL_SECONDS || 300) * 1e3;
var ADMIN_TRUSTED_DEVICE_TTL_MS = 14 * 24 * 60 * 60 * 1e3;
var OTP_RESEND_COOLDOWN_MS = 60 * 1e3;
var MAX_OTP_ATTEMPTS = 5;
var rateBuckets = /* @__PURE__ */ new Map();
function checkRateLimit(key, maxRequests, windowMs) {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= maxRequests) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1e3)) };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}
function sha256Hex(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}
function hmacOtpHash(salt, otp) {
  return crypto.createHmac("sha256", SERVER_HMAC_SECRET).update(`${salt}:${otp}`).digest("hex");
}
function verifyOtpHash(salt, otp, expectedHash) {
  const candidate = hmacOtpHash(salt, otp);
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expectedHash, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
async function hashAdminPassword(password) {
  return bcrypt.hash(password, 12);
}
async function verifyAdminPassword(password, hash) {
  return bcrypt.compare(password, hash);
}
function validateStrongPassword(password, username) {
  if (typeof password !== "string" || password.length < 12) {
    return { valid: false, error: "Password must be at least 12 characters long." };
  }
  if (password.length > 128) {
    return { valid: false, error: "Password must not exceed 128 characters." };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: "Password must include at least one uppercase letter." };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: "Password must include at least one lowercase letter." };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, error: "Password must include at least one number." };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, error: "Password must include at least one special character (e.g. @, #, !, $)." };
  }
  const lower = password.toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(lower)) {
    return { valid: false, error: "This password is too common. Please choose a unique passphrase." };
  }
  if (username && username.length >= 3 && lower.includes(username.toLowerCase())) {
    return { valid: false, error: "Password must not contain your Admin ID / Username." };
  }
  return { valid: true };
}
function validateAdminUsername(username) {
  const clean = username.trim();
  if (!/^[a-zA-Z0-9_.-]{4,32}$/.test(clean)) {
    return {
      valid: false,
      error: "Admin ID must be 4\u201332 characters and use only letters, numbers, dots, underscores, or hyphens."
    };
  }
  return { valid: true };
}
function maskEmail(email) {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const visible = local.length <= 2 ? local[0] || "*" : `${local.slice(0, 2)}***`;
  return `${visible}@${domain}`;
}
var BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function generateTotpSecret() {
  const bytes = crypto.randomBytes(20);
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = value << 8 | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[value >>> bits - 5 & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[value << 5 - bits & 31];
  }
  return output;
}
function base32Decode(base32) {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = value << 5 | idx;
    bits += 5;
    if (bits >= 8) {
      out.push(value >>> bits - 8 & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
function computeTotpForCounter(secret, counter) {
  const key = base32Decode(secret);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac("sha1", key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const binCode = (hmac[offset] & 127) << 24 | (hmac[offset + 1] & 255) << 16 | (hmac[offset + 2] & 255) << 8 | hmac[offset + 3] & 255;
  return String(binCode % 1e6).padStart(6, "0");
}
function verifyTotpToken(secret, code, adminId, usedTotpWindows) {
  const cleanCode = code.trim();
  if (!/^[0-9]{6}$/.test(cleanCode)) return false;
  const step = Math.floor(Date.now() / 3e4);
  for (const offset of [-1, 0, 1]) {
    const candidateStep = step + offset;
    const expected = computeTotpForCounter(secret, candidateStep);
    const a = Buffer.from(cleanCode, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      const replayKey = `${adminId}:${candidateStep}`;
      if (usedTotpWindows[replayKey]) {
        return false;
      }
      usedTotpWindows[replayKey] = Date.now();
      const cutoff = Date.now() - 5 * 6e4;
      for (const [k, ts] of Object.entries(usedTotpWindows)) {
        if (ts < cutoff) delete usedTotpWindows[k];
      }
      return true;
    }
  }
  return false;
}
async function generateTotpQrDataUrl(username, secret) {
  const label = encodeURIComponent(`Ambika Store (${username})`);
  const otpauthUri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent("Ambika Store")}&algorithm=SHA1&digits=6&period=30`;
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 220,
    margin: 2,
    color: { dark: "#18181B", light: "#FFFFFF" }
  });
  return { otpauthUri, qrDataUrl };
}
function isEmailServiceConfigured() {
  const hasResend = Boolean(process.env.RESEND_API_KEY);
  const hasSmtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  return hasResend || hasSmtp;
}
async function sendSecurityEmail(params) {
  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.SMTP_FROM || "Ambika Store Security <no-reply@ambikastore.in>";
  if (resendKey) {
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [params.to],
          subject: params.subject,
          text: params.text,
          html: params.html
        })
      });
      if (r.ok) {
        return { sent: true, provider: "resend" };
      }
      const errBody = await r.text();
      return { sent: false, error: `Email provider error: ${errBody.slice(0, 180)}` };
    } catch (err) {
      return { sent: false, error: err instanceof Error ? err.message : "Resend request failed" };
    }
  }
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (host && user && pass) {
    try {
      const port = Number(process.env.SMTP_PORT || 587);
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass }
      });
      await transporter.sendMail({
        from: fromEmail,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html
      });
      return { sent: true, provider: "smtp" };
    } catch (err) {
      return { sent: false, error: err instanceof Error ? err.message : "SMTP delivery failed" };
    }
  }
  return {
    sent: false,
    error: "Email OTP service is not configured. Configure SMTP_HOST, SMTP_USER, SMTP_PASS (or RESEND_API_KEY) in server environment Secrets."
  };
}
function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}
function isHttpsRequest(req) {
  if (req.secure) return true;
  const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0]?.trim().toLowerCase();
  return proto === "https";
}
function appendSecureCookie(res, req, name, value, maxAgeSeconds) {
  const https = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
    "HttpOnly",
    https ? "SameSite=None" : "SameSite=Lax"
  ];
  if (https) {
    parts.push("Secure", "Partitioned");
  }
  const existing = res.getHeader("Set-Cookie");
  const next = Array.isArray(existing) ? [...existing.map(String), parts.join("; ")] : existing ? [String(existing), parts.join("; ")] : [parts.join("; ")];
  res.setHeader("Set-Cookie", next);
}
function clearSecureCookie(res, req, name) {
  appendSecureCookie(res, req, name, "", 0);
}
function extractRequestMeta(req) {
  const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0]?.trim();
  const ipAddress = fwd || req.ip || "unknown";
  const ua = String(req.headers["user-agent"] || "Unknown Device").slice(0, 220);
  return {
    ipAddress,
    deviceInformation: ua,
    uaHash: sha256Hex(ua)
  };
}
function verifyCookieCsrf(req) {
  const xrw = req.headers["x-requested-with"];
  const origin = req.headers.origin;
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").toLowerCase();
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (host && originHost !== host) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return xrw === "ambika-admin";
}
function toAdminPublicProfile(admin) {
  return {
    adminId: admin.adminId,
    username: admin.username,
    registeredEmail: admin.registeredEmail,
    emailVerified: admin.emailVerified,
    twoFactorEnabled: admin.twoFactorEnabled,
    totpEnabled: admin.totpEnabled,
    emailOtpAvailable: isEmailServiceConfigured(),
    createdAt: admin.createdAt,
    lastLogin: admin.lastLogin
  };
}
function toAdminSessionInfo(sess, currentSessionId) {
  return {
    sessionId: sess.sessionId,
    adminId: sess.adminId,
    deviceInformation: sess.deviceInformation,
    ipAddress: sess.ipAddress,
    createdAt: sess.createdAt,
    expiresAt: sess.expiresAt,
    lastActiveAt: sess.lastActiveAt,
    isCurrent: sess.sessionId === currentSessionId
  };
}
function appendSecurityLog(logs, entry) {
  const log = {
    logId: `sec_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
    loginTime: (/* @__PURE__ */ new Date()).toISOString(),
    ...entry
  };
  logs.unshift(log);
  if (logs.length > 300) {
    logs.length = 300;
  }
  return log;
}

// server.ts
dotenv.config();
var __filename = fileURLToPath(import.meta.url);
var __rawDir = path.dirname(__filename);
var __dirname = path.basename(__rawDir) === "dist-server" ? path.resolve(__rawDir, "..") : __rawDir;
var PORT = Number(process.env.PORT || 3e3);
var PAYMENT_SESSION_DURATION_MS = 9e4;
function loadFirebaseConfig() {
  const cfgPath = path.resolve(__dirname, "firebase-applet-config.json");
  if (!fs.existsSync(cfgPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    if (!parsed.projectId || parsed.projectId === "remixed-project-id") return null;
    return parsed;
  } catch {
    return null;
  }
}
var firebaseCfg = loadFirebaseConfig();
var adminApp = firebaseCfg ? getApps().length ? getApp() : initializeApp({ projectId: firebaseCfg.projectId }) : null;
var DATA_DIR = path.resolve(__dirname, "data");
var STORE_FILE = path.join(DATA_DIR, "ambika-server-store.json");
function createInitialStore() {
  const storeCfg = {
    ...DEFAULT_STORE_CONFIG,
    upiId: process.env.STORE_UPI_ID || DEFAULT_STORE_CONFIG.upiId,
    upiPayeeName: process.env.STORE_UPI_NAME || DEFAULT_STORE_CONFIG.upiPayeeName
  };
  return {
    categories: DEFAULT_CATEGORIES,
    products: INITIAL_PRODUCTS,
    productPricing: INITIAL_PRIVATE_PRICING,
    storeConfig: storeCfg,
    orders: {},
    paymentSessions: {},
    usedTransactionIds: {},
    webhookEventIds: {},
    notificationLogs: [],
    customers: {},
    ownerAdmins: {},
    userRoles: {},
    customerSessions: {},
    adminSessions: {},
    adminTrustedDevices: {},
    adminSecurityLogs: [],
    adminOtps: {},
    adminPreAuthChallenges: {},
    usedTotpWindows: {},
    setupProofs: {},
    pendingTotpRotations: {}
  };
}
function loadServerStore() {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));
      const base = createInitialStore();
      const mergedCfg = raw.storeConfig ? { ...base.storeConfig, ...raw.storeConfig } : base.storeConfig;
      if (mergedCfg.address.includes("[Update in Owner Dashboard]") || mergedCfg.maxDeliveryDistanceKm === 15) {
        Object.assign(mergedCfg, base.storeConfig, {
          upiId: mergedCfg.upiId || base.storeConfig.upiId,
          upiPayeeName: mergedCfg.upiPayeeName || base.storeConfig.upiPayeeName
        });
      }
      return {
        categories: Array.isArray(raw.categories) && raw.categories.length ? raw.categories : base.categories,
        products: Array.isArray(raw.products) && raw.products.length ? raw.products : base.products,
        productPricing: raw.productPricing || base.productPricing,
        storeConfig: mergedCfg,
        orders: raw.orders || {},
        paymentSessions: raw.paymentSessions || {},
        usedTransactionIds: raw.usedTransactionIds || {},
        webhookEventIds: raw.webhookEventIds || {},
        notificationLogs: Array.isArray(raw.notificationLogs) ? raw.notificationLogs : [],
        customers: raw.customers || {},
        ownerAdmins: raw.ownerAdmins || {},
        userRoles: raw.userRoles || {},
        customerSessions: raw.customerSessions || {},
        adminSessions: raw.adminSessions || {},
        adminTrustedDevices: raw.adminTrustedDevices || {},
        adminSecurityLogs: Array.isArray(raw.adminSecurityLogs) ? raw.adminSecurityLogs : [],
        adminOtps: raw.adminOtps || {},
        adminPreAuthChallenges: raw.adminPreAuthChallenges || {},
        usedTotpWindows: raw.usedTotpWindows || {},
        setupProofs: raw.setupProofs || {},
        pendingTotpRotations: raw.pendingTotpRotations || {}
      };
    }
  } catch (err) {
    console.error("Failed to load server store, initializing fresh store:", err);
  }
  return createInitialStore();
}
var storeState = loadServerStore();
function persistStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(storeState, null, 2), "utf8");
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error("Failed to persist server store:", err);
  }
}
function getAuthenticatedAdminFromCookie(req) {
  const cookies = parseCookies(req);
  const rawSid = cookies[ADMIN_SESSION_COOKIE];
  if (!rawSid) return null;
  const tokenHash = sha256Hex(rawSid);
  const session = Object.values(storeState.adminSessions).find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  if (Date.now() > new Date(session.expiresAt).getTime()) {
    delete storeState.adminSessions[session.sessionId];
    persistStore();
    return null;
  }
  const admin = storeState.ownerAdmins[session.adminId];
  const roleRec = storeState.userRoles[session.adminId];
  if (!admin || !admin.twoFactorEnabled || roleRec?.role !== "OWNER_ADMIN") {
    return null;
  }
  session.lastActiveAt = (/* @__PURE__ */ new Date()).toISOString();
  return { admin, session };
}
async function requireCustomerAuth(req, res, next) {
  if (!adminApp) {
    res.status(503).json({ error: "Customer authentication service is not configured." });
    return;
  }
  const authHeader = req.headers.authorization || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: "Customer sign-in required. Please log in to your customer account." });
    return;
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(match[1]);
    const existingRole = storeState.userRoles[decoded.uid];
    if (existingRole && existingRole.role !== "CUSTOMER") {
      res.status(403).json({ error: "Account role conflict. Use the dedicated portal for this account." });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    if (!existingRole) {
      storeState.userRoles[decoded.uid] = {
        userId: decoded.uid,
        role: "CUSTOMER",
        assignedBy: "system-customer-auth",
        createdAt: nowIso
      };
    }
    const existingCust = storeState.customers[decoded.uid];
    if (!existingCust) {
      storeState.customers[decoded.uid] = {
        customerId: decoded.uid,
        fullName: decoded.name || decoded.email?.split("@")[0] || "Customer",
        email: decoded.email || "",
        mobileNumber: "",
        whatsappNumber: "",
        emailVerified: Boolean(decoded.email_verified),
        accountCreatedAt: nowIso,
        lastLoginAt: nowIso,
        addresses: []
      };
      persistStore();
    } else if (existingCust.emailVerified !== Boolean(decoded.email_verified)) {
      existingCust.emailVerified = Boolean(decoded.email_verified);
      persistStore();
    }
    req.user = {
      uid: decoded.uid,
      email: decoded.email || "",
      emailVerified: Boolean(decoded.email_verified),
      name: decoded.name || existingCust?.fullName || decoded.email || "Customer"
    };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired customer authentication session." });
  }
}
function requireVerifiedCustomer(req, res, next) {
  if (!req.user || !req.user.emailVerified) {
    res.status(403).json({
      error: "Email verification required. Please verify your email address before continuing."
    });
    return;
  }
  next();
}
function requireAdminSession(req, res, next) {
  const resolved = getAuthenticatedAdminFromCookie(req);
  if (!resolved) {
    res.status(401).json({ error: "Unauthorized: Owner administrator login and 2FA verification required." });
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS" && !verifyCookieCsrf(req)) {
    res.status(403).json({ error: "CSRF validation failed." });
    return;
  }
  req.admin = resolved.admin;
  req.adminSession = resolved.session;
  next();
}
async function resolveCustomerOrAdmin(req, res, next) {
  const adminResolved = getAuthenticatedAdminFromCookie(req);
  if (adminResolved) {
    req.admin = adminResolved.admin;
    req.adminSession = adminResolved.session;
    next();
    return;
  }
  await requireCustomerAuth(req, res, next);
}
function isVerifiedAdminRequest(req) {
  return Boolean(req.admin && req.adminSession && storeState.userRoles[req.admin.adminId]?.role === "OWNER_ADMIN");
}
function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => deg * Math.PI / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
function estimatePinCodeCoords(pinCode, baseLat, baseLng, storePin) {
  if (pinCode === storePin) {
    return { lat: baseLat, lng: baseLng };
  }
  const destNum = Number.parseInt(pinCode, 10);
  const storeNum = Number.parseInt(storePin || "400001", 10);
  if (Number.isNaN(destNum) || Number.isNaN(storeNum)) {
    return { lat: baseLat + 0.05, lng: baseLng + 0.05 };
  }
  const diff = destNum - storeNum;
  const samePrefix3 = pinCode.slice(0, 3) === (storePin || "400001").slice(0, 3);
  if (samePrefix3) {
    const localDelta = Math.min(Math.abs(diff), 40);
    return {
      lat: baseLat + (diff >= 0 ? 1 : -1) * (localDelta * 45e-4),
      lng: baseLng + localDelta * 32e-4
    };
  }
  const regionalDelta = Math.min(Math.abs(diff) / 1e3, 12);
  return {
    lat: baseLat + regionalDelta * 0.45,
    lng: baseLng + regionalDelta * 0.35
  };
}
async function computeDeliveryEstimate(params) {
  const cfg = storeState.storeConfig;
  const fullDest = [params.address, params.area, params.city, params.state, params.pinCode, "India"].filter(Boolean).join(", ");
  let distanceKm = 0;
  let calculationSource = "PIN-code & locality geo-radius estimate";
  const mapsKey = process.env.GOOGLE_MAPS_API_KEY;
  if (mapsKey && params.address && params.city) {
    try {
      const geoUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(fullDest)}&key=${encodeURIComponent(mapsKey)}`;
      const geoRes = await fetch(geoUrl);
      if (geoRes.ok) {
        const geoData = await geoRes.json();
        const loc = geoData.results?.[0]?.geometry?.location;
        if (loc) {
          const routesRes = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Goog-Api-Key": mapsKey,
              "X-Goog-FieldMask": "routes.distanceMeters"
            },
            body: JSON.stringify({
              origin: { location: { latLng: { latitude: cfg.latitude, longitude: cfg.longitude } } },
              destination: { location: { latLng: { latitude: loc.lat, longitude: loc.lng } } },
              travelMode: "DRIVE"
            })
          });
          if (routesRes.ok) {
            const routeData = await routesRes.json();
            const meters = routeData.routes?.[0]?.distanceMeters;
            if (typeof meters === "number" && meters > 0) {
              distanceKm = Math.round(meters / 1e3 * 10) / 10;
              calculationSource = "Google Maps Routes API";
            }
          }
          if (distanceKm === 0) {
            distanceKm = Math.round(haversineKm(cfg.latitude, cfg.longitude, loc.lat, loc.lng) * 1.25 * 10) / 10;
            calculationSource = "Google Maps Geocoding + road-factor distance";
          }
        }
      }
    } catch {
    }
  }
  if (distanceKm === 0) {
    const est = estimatePinCodeCoords(params.pinCode, cfg.latitude, cfg.longitude, cfg.pinCode);
    distanceKm = Math.round(haversineKm(cfg.latitude, cfg.longitude, est.lat, est.lng) * 1.25 * 10) / 10;
    if (params.pinCode === cfg.pinCode && distanceKm < 1.5) {
      distanceKm = 1.5;
    }
  }
  const allowedPins = (cfg.serviceablePinCodes || []).map((p) => p.trim()).filter(Boolean);
  const pinExplicitlyAllowed = allowedPins.length > 0 && allowedPins.includes(params.pinCode);
  const unlimitedPanIndia = cfg.maxDeliveryDistanceKm <= 0;
  const withinMaxDistance = unlimitedPanIndia || distanceKm <= cfg.maxDeliveryDistanceKm;
  let serviceable = true;
  let reason = unlimitedPanIndia ? `Pan-India delivery available to ${params.city || "your location"} (${params.pinCode}) \xB7 est. ${distanceKm} km from Bhestan, Surat.` : `Serviceable delivery zone (${distanceKm} km from store).`;
  if (allowedPins.length > 0 && !pinExplicitlyAllowed && !withinMaxDistance) {
    serviceable = false;
    reason = `Delivery address (${distanceKm} km, PIN ${params.pinCode}) is outside our ${cfg.maxDeliveryDistanceKm} km service radius and listed PIN codes.`;
  } else if (!withinMaxDistance && allowedPins.length === 0) {
    serviceable = false;
    reason = `Delivery address is approximately ${distanceKm} km away, which exceeds our maximum delivery radius of ${cfg.maxDeliveryDistanceKm} km.`;
  } else if (params.subtotal > 0 && params.subtotal < cfg.minOrderAmount) {
    serviceable = false;
    reason = `Minimum order amount is \u20B9${cfg.minOrderAmount}. Add \u20B9${Math.ceil(cfg.minOrderAmount - params.subtotal)} more to proceed.`;
  }
  let deliveryCharge = 0;
  if (params.subtotal >= cfg.freeDeliveryThreshold) {
    deliveryCharge = 0;
  } else if (params.subtotal < 100) {
    deliveryCharge = cfg.below100Charge;
  } else {
    deliveryCharge = cfg.above100Charge;
  }
  const standardRadius = Math.max(5, Math.floor(cfg.maxDeliveryDistanceKm * 0.6));
  if (!unlimitedPanIndia && serviceable && distanceKm > standardRadius && cfg.distantChargePerKm > 0 && params.subtotal < cfg.freeDeliveryThreshold) {
    const extraKm = Math.ceil(distanceKm - standardRadius);
    deliveryCharge += extraKm * cfg.distantChargePerKm;
  }
  const freeDeliveryRemaining = Math.max(0, Math.round((cfg.freeDeliveryThreshold - params.subtotal) * 100) / 100);
  const expectedDate = new Date(Date.now() + (cfg.estimatedDeliveryDays || 2) * 864e5).toISOString().slice(0, 10);
  return {
    serviceable,
    distanceKm,
    deliveryCharge,
    reason,
    freeDeliveryRemaining,
    estimatedDeliveryDate: expectedDate,
    calculationSource
  };
}
function buildWhatsAppMessage(order, eventLabel) {
  const productSummary = order.items.map((item) => `${item.productName} (${item.variantLabel}) \xD7 ${item.quantity}`).join(", ");
  return [
    `Hello ${order.customerName},`,
    "",
    `Update from ${storeState.storeConfig.storeName}: ${eventLabel}`,
    "",
    `Order ID: ${order.orderId}`,
    `Products: ${productSummary}`,
    `Total Amount: \u20B9${order.totalAmount}`,
    `Payment Status: ${order.paymentStatus}`,
    `Order Status: ${order.orderStatus}`,
    `Expected Delivery: ${order.expectedDeliveryDate}`,
    "",
    "You can track your order anytime in the My Orders section on our website.",
    `Thank you for choosing ${storeState.storeConfig.storeName}!`
  ].join("\n");
}
function normalizeIndianPhone(rawPhone) {
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
}
async function dispatchWhatsAppNotification(order, eventStatus) {
  const targetPhone = normalizeIndianPhone(order.whatsapp || order.mobile);
  const messageBody = buildWhatsAppMessage(order, eventStatus);
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const apiVersion = process.env.WHATSAPP_API_VERSION || "v21.0";
  const templateName = `ambika_order_${eventStatus.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
  const log = {
    logId: `wa_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`,
    orderId: order.orderId,
    customerId: order.customerId,
    recipientPhone: targetPhone,
    templateName,
    eventStatus,
    deliveryStatus: "Pending Configuration",
    messagePreview: messageBody,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (!accessToken || !phoneNumberId) {
    log.errorMessage = "WhatsApp Business API credentials (WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID) not yet configured.";
    storeState.notificationLogs.unshift(log);
    persistStore();
    return log;
  }
  try {
    const waRes = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: targetPhone,
        type: "text",
        text: { body: messageBody }
      })
    });
    const waJson = await waRes.json();
    if (waRes.ok && waJson.messages?.[0]?.id) {
      log.deliveryStatus = "Sent";
      log.providerMessageId = waJson.messages[0].id;
    } else {
      log.deliveryStatus = "Failed";
      log.errorMessage = waJson.error?.message || `WhatsApp API returned HTTP ${waRes.status}`;
    }
  } catch (err) {
    log.deliveryStatus = "Failed";
    log.errorMessage = err instanceof Error ? err.message : "WhatsApp network request failed";
  }
  storeState.notificationLogs.unshift(log);
  persistStore();
  return log;
}
async function reconcileVerifiedPayment(params) {
  const order = storeState.orders[params.orderId];
  if (!order) {
    return { ok: false, error: "Order not found.", statusCode: 404 };
  }
  const expectedPaise = Math.round(order.totalAmount * 100);
  if (params.amountPaise !== expectedPaise) {
    return {
      ok: false,
      error: `Payment amount mismatch (received \u20B9${(params.amountPaise / 100).toFixed(2)}, expected \u20B9${order.totalAmount.toFixed(2)}).`,
      statusCode: 400
    };
  }
  if (order.paymentStatus === "Payment Successful" && order.gatewayPaymentId === params.gatewayPaymentId) {
    return { ok: true, order };
  }
  const existingOrderForTx = storeState.usedTransactionIds[params.gatewayPaymentId];
  if (existingOrderForTx && existingOrderForTx !== order.orderId) {
    return {
      ok: false,
      error: "Duplicate transaction ID detected: this payment reference was already applied to another order.",
      statusCode: 409
    };
  }
  for (const item of order.items) {
    const product = storeState.products.find((p) => p.id === item.productId);
    if (product) {
      const variant = product.variants.find((v) => v.label === item.variantLabel);
      if (variant && variant.stock < item.quantity) {
        return {
          ok: false,
          error: `Insufficient stock for ${product.name} (${variant.label}).`,
          statusCode: 409
        };
      }
    }
  }
  for (const item of order.items) {
    const product = storeState.products.find((p) => p.id === item.productId);
    if (product) {
      const variant = product.variants.find((v) => v.label === item.variantLabel);
      if (variant) {
        variant.stock = Math.max(0, variant.stock - item.quantity);
      }
      product.stock = Math.max(0, product.stock - item.quantity);
    }
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  storeState.usedTransactionIds[params.gatewayPaymentId] = order.orderId;
  order.paymentStatus = "Payment Successful";
  order.orderStatus = "Payment Confirmed";
  order.gatewayPaymentId = params.gatewayPaymentId;
  if (params.gatewayOrderId) order.gatewayOrderId = params.gatewayOrderId;
  order.gatewayProvider = params.provider;
  order.updatedAt = nowIso;
  order.statusHistory.push({
    id: `hist_${Date.now()}_${crypto2.randomBytes(2).toString("hex")}`,
    orderId: order.orderId,
    status: "Payment Confirmed",
    note: `Server-verified payment (${params.provider}) \xB7 Tx ${params.gatewayPaymentId}`,
    updatedBy: params.verifiedBy,
    timestamp: nowIso
  });
  if (params.paymentSessionId && storeState.paymentSessions[params.paymentSessionId]) {
    const sess = storeState.paymentSessions[params.paymentSessionId];
    sess.status = "Payment Successful";
    sess.verifiedAt = Date.now();
    sess.gatewayPaymentId = params.gatewayPaymentId;
  }
  persistStore();
  await dispatchWhatsAppNotification(order, "Payment Confirmed");
  return { ok: true, order };
}
function getActiveGatewayProvider() {
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) return "razorpay";
  if (process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY) return "cashfree";
  return "upi_manual_review";
}
async function createPaymentSessionForOrder(order) {
  const provider = getActiveGatewayProvider();
  const paymentSessionId = `pay_${Date.now()}_${crypto2.randomBytes(4).toString("hex")}`;
  const amountPaise = Math.round(order.totalAmount * 100);
  const now = Date.now();
  const expiresAt = now + PAYMENT_SESSION_DURATION_MS;
  let gatewayOrderId;
  if (provider === "razorpay") {
    const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: order.orderId,
        notes: {
          orderId: order.orderId,
          customerId: order.customerId,
          paymentSessionId
        }
      })
    });
    const rzpData = await rzpRes.json();
    if (!rzpRes.ok || !rzpData.id) {
      throw new Error(rzpData.error?.description || "Failed to create Razorpay order");
    }
    gatewayOrderId = rzpData.id;
  } else if (provider === "cashfree") {
    const baseUrl = process.env.CASHFREE_ENV === "production" ? "https://api.cashfree.com/pg/orders" : "https://sandbox.cashfree.com/pg/orders";
    const cfRes = await fetch(baseUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-version": "2023-08-01",
        "x-client-id": process.env.CASHFREE_APP_ID || "",
        "x-client-secret": process.env.CASHFREE_SECRET_KEY || ""
      },
      body: JSON.stringify({
        order_id: `${order.orderId}_${paymentSessionId.slice(-6)}`,
        order_amount: order.totalAmount,
        order_currency: "INR",
        customer_details: {
          customer_id: order.customerId,
          customer_name: order.customerName,
          customer_phone: order.mobile.replace(/\D/g, "").slice(-10) || "9999999999"
        }
      })
    });
    const cfData = await cfRes.json();
    if (!cfRes.ok || !cfData.order_id) {
      throw new Error(cfData.message || "Failed to create Cashfree order");
    }
    gatewayOrderId = cfData.order_id;
  }
  const upiId = storeState.storeConfig.upiId || process.env.STORE_UPI_ID || "";
  const payeeName = storeState.storeConfig.upiPayeeName || "Ambika Store";
  const upiUri = upiId ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&tr=${encodeURIComponent(paymentSessionId)}&tn=${encodeURIComponent(`Ambika Store ${order.orderId}`)}&am=${order.totalAmount.toFixed(2)}&cu=INR` : "";
  const qrCodeDataUrl = upiUri ? await QRCode2.toDataURL(upiUri, {
    width: 240,
    margin: 2,
    color: { dark: "#18181B", light: "#FFFFFF" }
  }) : void 0;
  const session = {
    paymentSessionId,
    orderId: order.orderId,
    customerId: order.customerId,
    amount: order.totalAmount,
    amountPaise,
    currency: "INR",
    provider,
    gatewayOrderId,
    upiUri,
    qrCodeDataUrl,
    status: "Payment Pending",
    expiresAt,
    createdAt: now
  };
  storeState.paymentSessions[paymentSessionId] = session;
  order.paymentSessionId = paymentSessionId;
  order.gatewayProvider = provider;
  if (gatewayOrderId) order.gatewayOrderId = gatewayOrderId;
  order.paymentStatus = "Payment Pending";
  order.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  persistStore();
  return session;
}
async function startServer() {
  const app = express();
  app.set("trust proxy", true);
  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "ambika-store",
      gatewayProvider: getActiveGatewayProvider(),
      whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
      googleMapsConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY)
    });
  });
  app.get("/api/catalog", (_req, res) => {
    const activeCategories = storeState.categories.filter((c) => c.active).sort((a, b) => a.sortOrder - b.sortOrder);
    const activeProducts = storeState.products.filter((p) => p.active);
    res.json({
      categories: activeCategories,
      products: activeProducts,
      storeConfig: storeState.storeConfig
    });
  });
  app.post("/api/delivery/calculate", async (req, res) => {
    try {
      const { address = "", area = "", city = "", state = "", pinCode = "", subtotal = 0 } = req.body;
      if (!/^[0-9]{6}$/.test(String(pinCode))) {
        res.status(400).json({ error: "Please enter a valid 6-digit PIN code." });
        return;
      }
      const estimate = await computeDeliveryEstimate({
        address: String(address).slice(0, 300),
        area: String(area).slice(0, 120),
        city: String(city).slice(0, 100),
        state: String(state).slice(0, 100),
        pinCode: String(pinCode),
        subtotal: Math.max(0, Number(subtotal) || 0)
      });
      res.json(estimate);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Unable to calculate delivery estimate." });
    }
  });
  app.post("/api/payments/create-session", requireCustomerAuth, requireVerifiedCustomer, async (req, res) => {
    try {
      const user = req.user;
      const body = req.body;
      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
        res.status(400).json({ error: "Cart is empty or invalid." });
        return;
      }
      const customerName = String(body.customerName || "").trim();
      const mobile = String(body.mobile || "").trim();
      const whatsapp = String(body.whatsapp || mobile).trim();
      const deliveryAddress = String(body.deliveryAddress || "").trim();
      const area = String(body.area || "").trim();
      const city = String(body.city || "").trim();
      const state = String(body.state || "").trim();
      const pinCode = String(body.pinCode || "").trim();
      const deliveryInstructions = String(body.deliveryInstructions || "").trim().slice(0, 300);
      if (!customerName || customerName.length > 120) {
        res.status(400).json({ error: "Customer full name is required." });
        return;
      }
      if (!/^[0-9+\-\s]{10,16}$/.test(mobile)) {
        res.status(400).json({ error: "Valid 10-digit mobile number is required." });
        return;
      }
      if (!deliveryAddress || !city || !state || !/^[0-9]{6}$/.test(pinCode)) {
        res.status(400).json({ error: "Complete delivery address, city, state, and 6-digit PIN code are required." });
        return;
      }
      const orderItems = [];
      let subtotal = 0;
      for (const reqItem of body.items) {
        const qty = Number(reqItem.quantity);
        if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
          res.status(400).json({ error: "Invalid item quantity." });
          return;
        }
        const product = storeState.products.find((p) => p.id === reqItem.productId && p.active);
        if (!product) {
          res.status(400).json({ error: `Product unavailable: ${reqItem.productId}` });
          return;
        }
        const variant = product.variants.find((v) => v.label === reqItem.variantLabel) || product.variants[0];
        const availableStock = variant ? variant.stock : product.stock;
        if (availableStock < qty) {
          res.status(409).json({
            error: `Insufficient stock for ${product.name} (${variant?.label || "Standard"}). Available: ${availableStock}.`
          });
          return;
        }
        const unitPrice = variant ? variant.sellingPrice : product.sellingPrice;
        const lineTotal = Math.round(unitPrice * qty * 100) / 100;
        subtotal += lineTotal;
        orderItems.push({
          productId: product.id,
          productName: product.name,
          productImage: product.imageUrl,
          variantLabel: variant ? variant.label : "Standard",
          unitPrice,
          quantity: qty,
          lineTotal
        });
      }
      subtotal = Math.round(subtotal * 100) / 100;
      const estimate = await computeDeliveryEstimate({
        address: deliveryAddress,
        area,
        city,
        state,
        pinCode,
        subtotal
      });
      if (!estimate.serviceable) {
        res.status(400).json({ error: estimate.reason, deliveryEstimate: estimate });
        return;
      }
      const discount = 0;
      const totalAmount = Math.round((subtotal + estimate.deliveryCharge - discount) * 100) / 100;
      const dateStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10).replace(/-/g, "");
      const orderId = `AMB-${dateStr}-${crypto2.randomBytes(3).toString("hex").toUpperCase()}`;
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const order = {
        orderId,
        customerId: user.uid,
        customerEmail: user.email,
        customerName,
        mobile,
        whatsapp,
        deliveryAddress,
        area,
        city,
        state,
        pinCode,
        deliveryInstructions,
        distanceKm: estimate.distanceKm,
        items: orderItems,
        subtotal,
        deliveryCharge: estimate.deliveryCharge,
        discount,
        totalAmount,
        paymentMethod: "UPI",
        paymentStatus: "Payment Pending",
        orderStatus: "Order Placed",
        expectedDeliveryDate: estimate.estimatedDeliveryDate,
        statusHistory: [
          {
            id: `hist_${Date.now()}`,
            orderId,
            status: "Order Placed",
            note: "Order created and awaiting verified UPI payment.",
            updatedBy: user.uid,
            timestamp: nowIso
          }
        ],
        createdAt: nowIso,
        updatedAt: nowIso
      };
      storeState.orders[orderId] = order;
      if (storeState.customers[user.uid]) {
        if (!storeState.customers[user.uid].mobileNumber) storeState.customers[user.uid].mobileNumber = mobile;
        if (!storeState.customers[user.uid].whatsappNumber) storeState.customers[user.uid].whatsappNumber = whatsapp;
      }
      const paymentSession = await createPaymentSessionForOrder(order);
      res.status(201).json({
        order,
        paymentSession,
        gatewayPublicKey: process.env.RAZORPAY_KEY_ID || null,
        upiConfigured: Boolean(storeState.storeConfig.upiId || process.env.STORE_UPI_ID)
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Unable to initiate payment session." });
    }
  });
  app.post("/api/payments/recreate-session", resolveCustomerOrAdmin, async (req, res) => {
    try {
      const user = req.user;
      const isAdmin = isVerifiedAdminRequest(req);
      const { orderId } = req.body;
      const order = orderId ? storeState.orders[orderId] : void 0;
      if (!order) {
        res.status(404).json({ error: "Order not found." });
        return;
      }
      if (!isAdmin && (!user || order.customerId !== user.uid)) {
        res.status(403).json({ error: "Forbidden." });
        return;
      }
      if (order.paymentStatus === "Payment Successful") {
        res.status(409).json({ error: "Payment for this order is already verified and successful." });
        return;
      }
      if (order.orderStatus === "Cancelled") {
        res.status(400).json({ error: "Cancelled orders cannot start a new payment session." });
        return;
      }
      const paymentSession = await createPaymentSessionForOrder(order);
      res.json({
        order,
        paymentSession,
        gatewayPublicKey: process.env.RAZORPAY_KEY_ID || null,
        upiConfigured: Boolean(storeState.storeConfig.upiId || process.env.STORE_UPI_ID)
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Unable to recreate payment session." });
    }
  });
  app.get("/api/payments/status/:paymentSessionId", resolveCustomerOrAdmin, (req, res) => {
    const user = req.user;
    const isAdmin = isVerifiedAdminRequest(req);
    const session = storeState.paymentSessions[req.params.paymentSessionId];
    if (!session) {
      res.status(404).json({ error: "Payment session not found." });
      return;
    }
    if (!isAdmin && (!user || session.customerId !== user.uid)) {
      res.status(403).json({ error: "Forbidden." });
      return;
    }
    const order = storeState.orders[session.orderId];
    const now = Date.now();
    if (session.status === "Payment Pending" && now > session.expiresAt) {
      session.status = "Payment Expired";
      if (order && order.paymentStatus === "Payment Pending") {
        order.paymentStatus = "Payment Expired";
        order.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      }
      persistStore();
    }
    res.json({
      paymentSession: session,
      order,
      remainingSeconds: Math.max(0, Math.ceil((session.expiresAt - now) / 1e3))
    });
  });
  app.post("/api/payments/verify-gateway", resolveCustomerOrAdmin, async (req, res) => {
    try {
      const user = req.user;
      const isAdmin = isVerifiedAdminRequest(req);
      const { orderId, paymentSessionId, gatewayOrderId, gatewayPaymentId, gatewaySignature } = req.body;
      if (!orderId || !paymentSessionId || !gatewayPaymentId) {
        res.status(400).json({ error: "Missing required payment verification fields." });
        return;
      }
      const order = storeState.orders[orderId];
      const session = storeState.paymentSessions[paymentSessionId];
      if (!order || !session || session.orderId !== order.orderId) {
        res.status(404).json({ error: "Order or payment session not found." });
        return;
      }
      if (!isAdmin && (!user || order.customerId !== user.uid)) {
        res.status(403).json({ error: "Forbidden." });
        return;
      }
      if (session.provider === "razorpay") {
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        const keyId = process.env.RAZORPAY_KEY_ID;
        if (!keySecret || !keyId || !gatewayOrderId || !gatewaySignature) {
          res.status(400).json({ error: "Razorpay credentials or signature missing." });
          return;
        }
        const expectedSig = crypto2.createHmac("sha256", keySecret).update(`${gatewayOrderId}|${gatewayPaymentId}`).digest("hex");
        const sigBuf = Buffer.from(gatewaySignature, "utf8");
        const expBuf = Buffer.from(expectedSig, "utf8");
        if (sigBuf.length !== expBuf.length || !crypto2.timingSafeEqual(sigBuf, expBuf)) {
          order.paymentStatus = "Payment Failed";
          persistStore();
          res.status(400).json({ error: "Invalid payment signature. Order remains unconfirmed." });
          return;
        }
        const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
        const rzpCheck = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(gatewayPaymentId)}`, {
          headers: { Authorization: `Basic ${auth}` }
        });
        const rzpPayment = await rzpCheck.json();
        if (!rzpCheck.ok || rzpPayment.status !== "captured" || rzpPayment.order_id !== session.gatewayOrderId || rzpPayment.currency !== "INR" || typeof rzpPayment.amount !== "number") {
          res.status(400).json({ error: `Gateway reported payment status "${rzpPayment.status || "unknown"}". Order not confirmed.` });
          return;
        }
        const result = await reconcileVerifiedPayment({
          orderId: order.orderId,
          paymentSessionId,
          gatewayPaymentId,
          gatewayOrderId,
          amountPaise: rzpPayment.amount,
          provider: "razorpay",
          verifiedBy: "gateway-razorpay-api"
        });
        if (!result.ok) {
          res.status(result.statusCode || 400).json({ error: result.error });
          return;
        }
        res.json({ verified: true, order: result.order });
        return;
      }
      if (session.provider === "cashfree") {
        const appId = process.env.CASHFREE_APP_ID;
        const secretKey = process.env.CASHFREE_SECRET_KEY;
        if (!appId || !secretKey || !session.gatewayOrderId) {
          res.status(400).json({ error: "Cashfree gateway credentials not configured." });
          return;
        }
        const baseUrl = process.env.CASHFREE_ENV === "production" ? `https://api.cashfree.com/pg/orders/${encodeURIComponent(session.gatewayOrderId)}/payments` : `https://sandbox.cashfree.com/pg/orders/${encodeURIComponent(session.gatewayOrderId)}/payments`;
        const cfRes = await fetch(baseUrl, {
          headers: {
            "x-api-version": "2023-08-01",
            "x-client-id": appId,
            "x-client-secret": secretKey
          }
        });
        const cfPayments = await cfRes.json();
        const paid = Array.isArray(cfPayments) ? cfPayments.find((p) => p.payment_status === "SUCCESS" && p.payment_currency === "INR") : void 0;
        if (!cfRes.ok || !paid || typeof paid.payment_amount !== "number") {
          res.status(400).json({ error: "Cashfree has not confirmed payment capture yet." });
          return;
        }
        const result = await reconcileVerifiedPayment({
          orderId: order.orderId,
          paymentSessionId,
          gatewayPaymentId: String(paid.cf_payment_id || gatewayPaymentId),
          gatewayOrderId: session.gatewayOrderId,
          amountPaise: Math.round(paid.payment_amount * 100),
          provider: "cashfree",
          verifiedBy: "gateway-cashfree-api"
        });
        if (!result.ok) {
          res.status(result.statusCode || 400).json({ error: result.error });
          return;
        }
        res.json({ verified: true, order: result.order });
        return;
      }
      res.status(400).json({
        error: "Automated payment gateway credentials (Razorpay / Cashfree) are not configured on the server. Payment cannot be auto-confirmed."
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Payment verification failed." });
    }
  });
  app.post("/api/payments/submit-utr", resolveCustomerOrAdmin, (req, res) => {
    const user = req.user;
    const isAdmin = isVerifiedAdminRequest(req);
    const { orderId, paymentSessionId, utr } = req.body;
    const order = orderId ? storeState.orders[orderId] : void 0;
    const session = paymentSessionId ? storeState.paymentSessions[paymentSessionId] : void 0;
    if (!order || !session || session.orderId !== order.orderId) {
      res.status(404).json({ error: "Order or payment session not found." });
      return;
    }
    if (!isAdmin && (!user || order.customerId !== user.uid)) {
      res.status(403).json({ error: "Forbidden." });
      return;
    }
    if (order.paymentStatus === "Payment Successful") {
      res.status(409).json({ error: "Order payment is already verified." });
      return;
    }
    const cleanUtr = String(utr || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{10,24}$/.test(cleanUtr)) {
      res.status(400).json({ error: "Invalid UTR format. Enter a valid 10\u201324 character alphanumeric UPI reference number." });
      return;
    }
    const existingOrderForUtr = storeState.usedTransactionIds[cleanUtr];
    if (existingOrderForUtr && existingOrderForUtr !== order.orderId) {
      res.status(409).json({
        error: "Duplicate UTR rejected: this transaction reference has already been submitted for another order."
      });
      return;
    }
    storeState.usedTransactionIds[cleanUtr] = order.orderId;
    order.utrReference = cleanUtr;
    order.paymentStatus = "Payment Verification Required";
    order.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    order.statusHistory.push({
      id: `hist_${Date.now()}_${crypto2.randomBytes(2).toString("hex")}`,
      orderId: order.orderId,
      status: "Order Placed",
      note: `UTR ${cleanUtr} submitted for verification. Awaiting gateway webhook or store owner bank confirmation.`,
      updatedBy: user?.uid || req.admin?.adminId || "customer",
      timestamp: order.updatedAt
    });
    session.status = "Payment Verification Required";
    session.utrSubmitted = cleanUtr;
    persistStore();
    res.status(202).json({
      confirmed: false,
      paymentStatus: "Payment Verification Required",
      order,
      message: "UTR recorded for verification. Your order will only be confirmed once our payment gateway webhook or store owner verifies the credit in our bank/UPI account."
    });
  });
  app.post("/api/webhooks/razorpay", async (req, res) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = String(req.headers["x-razorpay-signature"] || "");
    const eventId = String(req.headers["x-razorpay-event-id"] || "");
    if (!webhookSecret || !signature || !req.rawBody) {
      res.status(400).json({ error: "Webhook secret or signature missing." });
      return;
    }
    const expected = crypto2.createHmac("sha256", webhookSecret).update(req.rawBody).digest("hex");
    const sigBuf = Buffer.from(signature, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto2.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: "Invalid Razorpay webhook signature." });
      return;
    }
    if (eventId && storeState.webhookEventIds[eventId]) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
    const payload = req.body;
    if (payload.event === "payment.captured" || payload.event === "order.paid") {
      const entity = payload.payload?.payment?.entity;
      const orderId = entity?.notes?.orderId;
      if (entity?.id && typeof entity.amount === "number" && orderId) {
        const result = await reconcileVerifiedPayment({
          orderId,
          paymentSessionId: entity.notes?.paymentSessionId,
          gatewayPaymentId: entity.id,
          gatewayOrderId: entity.order_id,
          amountPaise: entity.amount,
          provider: "razorpay",
          verifiedBy: "webhook-razorpay"
        });
        if (!result.ok) {
          res.status(result.statusCode || 400).json({ error: result.error });
          return;
        }
      }
    }
    if (eventId) {
      storeState.webhookEventIds[eventId] = true;
      persistStore();
    }
    res.json({ ok: true });
  });
  app.post("/api/webhooks/cashfree", async (req, res) => {
    const secret = process.env.CASHFREE_SECRET_KEY;
    const signature = String(req.headers["x-webhook-signature"] || "");
    const timestamp = String(req.headers["x-webhook-timestamp"] || "");
    if (!secret || !signature || !timestamp || !req.rawBody) {
      res.status(400).json({ error: "Cashfree webhook headers or secret missing." });
      return;
    }
    const signedPayload = `${timestamp}${req.rawBody.toString("utf8")}`;
    const expected = crypto2.createHmac("sha256", secret).update(signedPayload).digest("base64");
    const sigBuf = Buffer.from(signature, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto2.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: "Invalid Cashfree webhook signature." });
      return;
    }
    const body = req.body;
    if (body.type === "PAYMENT_SUCCESS_WEBHOOK" && body.data?.payment?.payment_status === "SUCCESS") {
      const cfOrderId = body.data.order?.order_id || "";
      const matchedOrder = Object.values(storeState.orders).find((o) => o.gatewayOrderId === cfOrderId);
      if (matchedOrder && typeof body.data.payment.payment_amount === "number") {
        const result = await reconcileVerifiedPayment({
          orderId: matchedOrder.orderId,
          paymentSessionId: matchedOrder.paymentSessionId,
          gatewayPaymentId: String(body.data.payment.cf_payment_id || cfOrderId),
          gatewayOrderId: cfOrderId,
          amountPaise: Math.round(body.data.payment.payment_amount * 100),
          provider: "cashfree",
          verifiedBy: "webhook-cashfree"
        });
        if (!result.ok) {
          res.status(result.statusCode || 400).json({ error: result.error });
          return;
        }
      }
    }
    res.json({ ok: true });
  });
  app.post("/api/customer/auth/session", requireCustomerAuth, (req, res) => {
    const user = req.user;
    const { fullName, mobileNumber } = req.body;
    const cust = storeState.customers[user.uid];
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    if (cust) {
      if (fullName && fullName.trim()) cust.fullName = fullName.trim().slice(0, 120);
      if (mobileNumber && /^[0-9+\-\s]{10,20}$/.test(mobileNumber.trim())) {
        cust.mobileNumber = mobileNumber.trim();
        if (!cust.whatsappNumber) cust.whatsappNumber = mobileNumber.trim();
      }
      cust.emailVerified = user.emailVerified;
      cust.lastLoginAt = nowIso;
    }
    const sessionId = `csess_${Date.now()}_${crypto2.randomBytes(6).toString("hex")}`;
    storeState.customerSessions[sessionId] = {
      sessionId,
      customerId: user.uid,
      email: user.email,
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + 7 * 864e5).toISOString()
    };
    persistStore();
    res.json({
      role: "CUSTOMER",
      sessionId,
      customer: storeState.customers[user.uid]
    });
  });
  app.post("/api/customer/auth/logout", requireCustomerAuth, (req, res) => {
    const uid = req.user.uid;
    for (const [sid, sess] of Object.entries(storeState.customerSessions)) {
      if (sess.customerId === uid) delete storeState.customerSessions[sid];
    }
    persistStore();
    res.json({ ok: true });
  });
  app.get("/api/customer/profile", requireCustomerAuth, (req, res) => {
    const cust = storeState.customers[req.user.uid];
    res.json({
      role: "CUSTOMER",
      customer: cust
    });
  });
  app.put("/api/customer/profile", requireCustomerAuth, requireVerifiedCustomer, (req, res) => {
    const uid = req.user.uid;
    const cust = storeState.customers[uid];
    if (!cust) {
      res.status(404).json({ error: "Customer profile not found." });
      return;
    }
    const { fullName, mobileNumber, whatsappNumber } = req.body;
    if (fullName && fullName.trim()) cust.fullName = fullName.trim().slice(0, 120);
    if (typeof mobileNumber === "string") cust.mobileNumber = mobileNumber.trim().slice(0, 20);
    if (typeof whatsappNumber === "string") cust.whatsappNumber = whatsappNumber.trim().slice(0, 20);
    persistStore();
    res.json({ customer: cust });
  });
  app.post("/api/customer/addresses", requireCustomerAuth, requireVerifiedCustomer, (req, res) => {
    const uid = req.user.uid;
    const cust = storeState.customers[uid];
    if (!cust) {
      res.status(404).json({ error: "Customer record not found." });
      return;
    }
    const body = req.body;
    if (!body.address?.trim() || !body.city?.trim() || !body.state?.trim() || !/^[0-9]{6}$/.test(String(body.pinCode || ""))) {
      res.status(400).json({ error: "Complete address, city, state, and 6-digit PIN code are required." });
      return;
    }
    const addrId = body.id && cust.addresses.some((a) => a.id === body.id) ? body.id : `addr_${Date.now()}_${crypto2.randomBytes(2).toString("hex")}`;
    const isDefault = Boolean(body.isDefault) || cust.addresses.length === 0;
    const nextAddr = {
      id: addrId,
      label: String(body.label || "Home").trim().slice(0, 40),
      fullName: String(body.fullName || cust.fullName).trim().slice(0, 120),
      mobile: String(body.mobile || cust.mobileNumber).trim().slice(0, 20),
      whatsapp: String(body.whatsapp || cust.whatsappNumber || body.mobile || cust.mobileNumber).trim().slice(0, 20),
      address: body.address.trim().slice(0, 300),
      area: String(body.area || "").trim().slice(0, 120),
      city: body.city.trim().slice(0, 100),
      state: body.state.trim().slice(0, 100),
      pinCode: String(body.pinCode),
      isDefault,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const filtered = cust.addresses.filter((a) => a.id !== addrId).map((a) => isDefault ? { ...a, isDefault: false } : a);
    cust.addresses = [nextAddr, ...filtered].slice(0, 10);
    persistStore();
    res.json({ addresses: cust.addresses });
  });
  app.delete("/api/customer/addresses/:addressId", requireCustomerAuth, requireVerifiedCustomer, (req, res) => {
    const uid = req.user.uid;
    const cust = storeState.customers[uid];
    if (!cust) {
      res.status(404).json({ error: "Customer record not found." });
      return;
    }
    cust.addresses = cust.addresses.filter((a) => a.id !== req.params.addressId);
    if (cust.addresses.length > 0 && !cust.addresses.some((a) => a.isDefault)) {
      cust.addresses[0].isDefault = true;
    }
    persistStore();
    res.json({ addresses: cust.addresses });
  });
  app.get("/api/customer/payments", requireCustomerAuth, (req, res) => {
    const uid = req.user.uid;
    const payments = Object.values(storeState.orders).filter((o) => o.customerId === uid).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((o) => ({
      orderId: o.orderId,
      amount: o.totalAmount,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      gatewayProvider: o.gatewayProvider || "upi_manual_review",
      transactionRef: o.gatewayPaymentId || o.utrReference || null,
      refundStatus: o.refundStatus || "None",
      refundAmount: o.refundAmount || 0,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt
    }));
    res.json({ payments });
  });
  app.get("/api/orders/my", requireCustomerAuth, (req, res) => {
    const uid = req.user.uid;
    const myOrders = Object.values(storeState.orders).filter((o) => o.customerId === uid).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ orders: myOrders });
  });
  app.get("/api/orders/:orderId", resolveCustomerOrAdmin, (req, res) => {
    const order = storeState.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    if (!isVerifiedAdminRequest(req) && (!req.user || order.customerId !== req.user.uid)) {
      res.status(403).json({ error: "Forbidden: You can only view your own orders." });
      return;
    }
    res.json({ order });
  });
  app.post("/api/orders/:orderId/cancel", resolveCustomerOrAdmin, async (req, res) => {
    const order = storeState.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    if (!isVerifiedAdminRequest(req) && (!req.user || order.customerId !== req.user.uid)) {
      res.status(403).json({ error: "Forbidden." });
      return;
    }
    if (order.orderStatus !== "Order Placed" || order.paymentStatus === "Payment Successful") {
      res.status(400).json({ error: "Confirmed or dispatched orders must be cancelled through store support." });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    order.orderStatus = "Cancelled";
    order.updatedAt = nowIso;
    order.statusHistory.push({
      id: `hist_${Date.now()}`,
      orderId: order.orderId,
      status: "Cancelled",
      note: "Cancelled by customer prior to payment confirmation.",
      updatedBy: req.user?.uid || req.admin?.adminId || "user",
      timestamp: nowIso
    });
    persistStore();
    await dispatchWhatsAppNotification(order, "Cancelled");
    res.json({ order });
  });
  app.get("/api/admin/auth/status", (_req, res) => {
    const initialized = Object.keys(storeState.ownerAdmins).length > 0;
    res.json({
      initialized,
      emailServiceConfigured: isEmailServiceConfigured(),
      setupOpen: !initialized
    });
  });
  app.get("/api/admin/auth/me", (req, res) => {
    const resolved = getAuthenticatedAdminFromCookie(req);
    if (!resolved) {
      res.json({ authenticated: false, admin: null });
      return;
    }
    res.json({
      authenticated: true,
      role: "OWNER_ADMIN",
      admin: toAdminPublicProfile(resolved.admin),
      currentSessionId: resolved.session.sessionId
    });
  });
  app.post("/api/admin/auth/setup/request-email-otp", async (req, res) => {
    if (Object.keys(storeState.ownerAdmins).length > 0) {
      res.status(403).json({ error: "Initial admin setup is disabled. An owner account already exists." });
      return;
    }
    const meta = extractRequestMeta(req);
    const rl = checkRateLimit(`setup_otp:${meta.ipAddress}`, 5, 15 * 6e4);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many setup OTP requests. Retry in ${rl.retryAfterSec}s.` });
      return;
    }
    const email = String(req.body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "Enter a valid official email address." });
      return;
    }
    const existingOtp = Object.values(storeState.adminOtps).find(
      (o) => o.purpose === "setup_email" && o.targetEmail === email && !o.used && Date.now() < o.expiresAt
    );
    if (existingOtp && Date.now() - existingOtp.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - existingOtp.lastSentAt)) / 1e3);
      res.status(429).json({ error: `Please wait ${waitSec}s before requesting another OTP.` });
      return;
    }
    const otpCode = String(crypto2.randomInt(1e5, 1e6));
    const salt = crypto2.randomBytes(16).toString("hex");
    const otpId = `otp_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`;
    for (const o of Object.values(storeState.adminOtps)) {
      if (o.purpose === "setup_email" && o.targetEmail === email) o.used = true;
    }
    storeState.adminOtps[otpId] = {
      id: otpId,
      purpose: "setup_email",
      targetEmail: email,
      otpHash: hmacOtpHash(salt, otpCode),
      salt,
      expiresAt: Date.now() + ADMIN_OTP_TTL_MS,
      attempts: 0,
      lastSentAt: Date.now(),
      used: false
    };
    const emailRes = await sendSecurityEmail({
      to: email,
      subject: "Ambika Store \u2014 Owner Setup Email Verification Code",
      text: `Your Ambika Store owner administrator setup verification code is: ${otpCode}. It expires in 5 minutes.`,
      html: `<p>Your <strong>Ambika Store</strong> Owner Administrator setup verification code is:</p><h2 style="letter-spacing:4px;">${otpCode}</h2><p>This code expires in 5 minutes. Never share it with anyone.</p>`
    });
    if (!emailRes.sent) {
      delete storeState.adminOtps[otpId];
      persistStore();
      res.status(503).json({
        error: emailRes.error || "Email service not configured.",
        canUseGoogleEmailProof: Boolean(adminApp)
      });
      return;
    }
    persistStore();
    res.json({ sent: true, maskedEmail: maskEmail(email) });
  });
  app.post("/api/admin/auth/setup/verify-email", async (req, res) => {
    if (Object.keys(storeState.ownerAdmins).length > 0) {
      res.status(403).json({ error: "Initial admin setup is disabled. An owner account already exists." });
      return;
    }
    const meta = extractRequestMeta(req);
    const rl = checkRateLimit(`setup_verify:${meta.ipAddress}`, 10, 15 * 6e4);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many attempts. Retry in ${rl.retryAfterSec}s.` });
      return;
    }
    const { email, otp, googleIdToken } = req.body;
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: "Valid email address is required." });
      return;
    }
    let verified = false;
    if (googleIdToken) {
      if (!adminApp) {
        res.status(503).json({ error: "Google verification service unavailable." });
        return;
      }
      try {
        const decoded = await getAuth(adminApp).verifyIdToken(googleIdToken);
        if (decoded.email_verified && (decoded.email || "").toLowerCase() === cleanEmail) {
          verified = true;
        } else {
          res.status(400).json({ error: "Google account email does not match or is not verified." });
          return;
        }
      } catch {
        res.status(401).json({ error: "Invalid Google verification proof." });
        return;
      }
    } else if (otp) {
      const otpRec = Object.values(storeState.adminOtps).filter((o) => o.purpose === "setup_email" && o.targetEmail === cleanEmail && !o.used).sort((a, b) => b.lastSentAt - a.lastSentAt)[0];
      if (!otpRec) {
        res.status(400).json({ error: "No active setup OTP found for this email. Request a new code." });
        return;
      }
      if (Date.now() > otpRec.expiresAt) {
        otpRec.used = true;
        persistStore();
        res.status(400).json({ error: "OTP has expired. Request a new code." });
        return;
      }
      otpRec.attempts += 1;
      if (otpRec.attempts > MAX_OTP_ATTEMPTS) {
        otpRec.used = true;
        persistStore();
        res.status(429).json({ error: "Maximum OTP attempts exceeded. Request a new code." });
        return;
      }
      if (!verifyOtpHash(otpRec.salt, String(otp).trim(), otpRec.otpHash)) {
        persistStore();
        res.status(400).json({ error: "Incorrect verification OTP." });
        return;
      }
      otpRec.used = true;
      verified = true;
    } else {
      res.status(400).json({ error: "Provide either the email verification OTP or Google email verification." });
      return;
    }
    if (!verified) {
      res.status(400).json({ error: "Email verification failed." });
      return;
    }
    const rawProof = crypto2.randomBytes(32).toString("hex");
    const proofId = `sp_${Date.now()}`;
    const totpSecret = generateTotpSecret();
    storeState.setupProofs[proofId] = {
      tokenHash: sha256Hex(rawProof),
      email: cleanEmail,
      totpSecret,
      expiresAt: Date.now() + 15 * 6e4
    };
    persistStore();
    const qr = await generateTotpQrDataUrl("owner", totpSecret);
    appendSecureCookie(res, req, "ambika_admin_setup", rawProof, 900);
    res.json({
      emailVerified: true,
      verifiedEmail: cleanEmail,
      totpQrDataUrl: qr.qrDataUrl,
      totpManualKey: totpSecret
    });
  });
  app.post("/api/admin/auth/setup/complete", async (req, res) => {
    if (Object.keys(storeState.ownerAdmins).length > 0) {
      res.status(403).json({ error: "Initial admin setup is permanently locked." });
      return;
    }
    const cookies = parseCookies(req);
    const rawProof = cookies["ambika_admin_setup"];
    if (!rawProof) {
      res.status(401).json({ error: "Email verification proof missing or expired. Restart initial setup." });
      return;
    }
    const proofEntry = Object.entries(storeState.setupProofs).find(
      ([, p]) => p.tokenHash === sha256Hex(rawProof) && Date.now() < p.expiresAt
    );
    if (!proofEntry) {
      res.status(401).json({ error: "Email verification session expired. Please verify your email again." });
      return;
    }
    const [proofId, proof] = proofEntry;
    const { username, password, confirmPassword, totpCode } = req.body;
    const cleanUsername = String(username || "").trim();
    const uCheck = validateAdminUsername(cleanUsername);
    if (!uCheck.valid) {
      res.status(400).json({ error: uCheck.error });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: "Password and confirm password do not match." });
      return;
    }
    const pCheck = validateStrongPassword(String(password || ""), cleanUsername);
    if (!pCheck.valid) {
      res.status(400).json({ error: pCheck.error });
      return;
    }
    const adminId = `admin_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`;
    if (!verifyTotpToken(proof.totpSecret, String(totpCode || ""), adminId, storeState.usedTotpWindows)) {
      res.status(400).json({
        error: "Invalid Authenticator 6-digit code. Scan the QR code with Google Authenticator / Authy and enter the current 6-digit code."
      });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const passwordHash = await hashAdminPassword(String(password));
    const adminRec = {
      adminId,
      username: cleanUsername,
      usernameLower: cleanUsername.toLowerCase(),
      registeredEmail: proof.email,
      emailVerified: true,
      passwordHash,
      twoFactorEnabled: true,
      totpEnabled: true,
      totpSecret: proof.totpSecret,
      createdAt: nowIso,
      lastLogin: nowIso
    };
    storeState.ownerAdmins[adminId] = adminRec;
    storeState.userRoles[adminId] = {
      userId: adminId,
      role: "OWNER_ADMIN",
      assignedBy: "initial-owner-setup",
      createdAt: nowIso
    };
    delete storeState.setupProofs[proofId];
    clearSecureCookie(res, req, "ambika_admin_setup");
    const meta = extractRequestMeta(req);
    const rawSid = crypto2.randomBytes(32).toString("hex");
    const sessionId = `asess_${Date.now()}_${crypto2.randomBytes(4).toString("hex")}`;
    storeState.adminSessions[sessionId] = {
      sessionId,
      adminId,
      username: adminRec.username,
      tokenHash: sha256Hex(rawSid),
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_MS).toISOString(),
      lastActiveAt: nowIso
    };
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "SUCCESS",
      eventType: "INITIAL_ADMIN_CREATED",
      details: `Owner administrator account "${cleanUsername}" initialized with mandatory 2FA.`
    });
    persistStore();
    appendSecureCookie(res, req, ADMIN_SESSION_COOKIE, rawSid, ADMIN_SESSION_TTL_MS / 1e3);
    res.status(201).json({
      authenticated: true,
      role: "OWNER_ADMIN",
      admin: toAdminPublicProfile(adminRec)
    });
  });
  app.post("/api/admin/auth/login", async (req, res) => {
    const meta = extractRequestMeta(req);
    const { username, password } = req.body;
    const cleanUser = String(username || "").trim().toLowerCase();
    const rlIp = checkRateLimit(`admin_login_ip:${meta.ipAddress}`, 10, 15 * 6e4);
    const rlUser = checkRateLimit(`admin_login_user:${cleanUser}`, 6, 15 * 6e4);
    if (!rlIp.allowed || !rlUser.allowed) {
      appendSecurityLog(storeState.adminSecurityLogs, {
        adminId: cleanUser || "unknown",
        deviceInformation: meta.deviceInformation,
        ipAddress: meta.ipAddress,
        verificationStatus: "LOCKED",
        eventType: "LOGIN_RATE_LIMITED",
        details: "Too many failed login attempts blocked."
      });
      persistStore();
      res.status(429).json({
        error: `Too many login attempts. Please wait ${Math.max(rlIp.retryAfterSec, rlUser.retryAfterSec)}s before trying again.`
      });
      return;
    }
    const admin = Object.values(storeState.ownerAdmins).find((a) => a.usernameLower === cleanUser);
    const passwordOk = admin ? await verifyAdminPassword(String(password || ""), admin.passwordHash) : false;
    if (!admin || !passwordOk) {
      appendSecurityLog(storeState.adminSecurityLogs, {
        adminId: admin?.adminId || cleanUser || "unknown",
        deviceInformation: meta.deviceInformation,
        ipAddress: meta.ipAddress,
        verificationStatus: "FAILED",
        eventType: "INVALID_CREDENTIALS",
        details: "Rejected incorrect Admin ID or password."
      });
      persistStore();
      res.status(401).json({ error: "Invalid Admin ID or password." });
      return;
    }
    const cookies = parseCookies(req);
    const rawTrusted = cookies[ADMIN_TRUSTED_COOKIE];
    if (rawTrusted) {
      const td = Object.values(storeState.adminTrustedDevices).find(
        (d) => d.adminId === admin.adminId && d.tokenHash === sha256Hex(rawTrusted) && d.uaHash === meta.uaHash && Date.now() < new Date(d.expiresAt).getTime()
      );
      if (td) {
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        const rawSid = crypto2.randomBytes(32).toString("hex");
        const sessionId = `asess_${Date.now()}_${crypto2.randomBytes(4).toString("hex")}`;
        admin.lastLogin = nowIso;
        storeState.adminSessions[sessionId] = {
          sessionId,
          adminId: admin.adminId,
          username: admin.username,
          tokenHash: sha256Hex(rawSid),
          deviceInformation: meta.deviceInformation,
          ipAddress: meta.ipAddress,
          createdAt: nowIso,
          expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_MS).toISOString(),
          lastActiveAt: nowIso
        };
        appendSecurityLog(storeState.adminSecurityLogs, {
          adminId: admin.adminId,
          deviceInformation: meta.deviceInformation,
          ipAddress: meta.ipAddress,
          verificationStatus: "SUCCESS",
          eventType: "LOGIN_TRUSTED_DEVICE",
          details: "Admin logged in using verified trusted device token."
        });
        persistStore();
        appendSecureCookie(res, req, ADMIN_SESSION_COOKIE, rawSid, ADMIN_SESSION_TTL_MS / 1e3);
        res.json({
          requiresTwoFactor: false,
          authenticated: true,
          role: "OWNER_ADMIN",
          admin: toAdminPublicProfile(admin)
        });
        return;
      }
    }
    const rawChallenge = crypto2.randomBytes(32).toString("hex");
    const challengeId = `ch_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`;
    storeState.adminPreAuthChallenges[challengeId] = {
      challengeId,
      tokenHash: sha256Hex(rawChallenge),
      adminId: admin.adminId,
      username: admin.username,
      registeredEmail: admin.registeredEmail,
      expiresAt: Date.now() + ADMIN_CHALLENGE_TTL_MS,
      attempts: 0,
      used: false
    };
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "PENDING_2FA",
      eventType: "PASSWORD_VERIFIED_2FA_REQUIRED",
      details: "Primary password verified; awaiting mandatory Two-Step Verification."
    });
    persistStore();
    appendSecureCookie(res, req, ADMIN_CHALLENGE_COOKIE, rawChallenge, ADMIN_CHALLENGE_TTL_MS / 1e3);
    res.json({
      requiresTwoFactor: true,
      methods: {
        totp: admin.totpEnabled,
        emailOtp: isEmailServiceConfigured()
      },
      maskedEmail: maskEmail(admin.registeredEmail)
    });
  });
  app.post("/api/admin/auth/2fa/send-email-otp", async (req, res) => {
    const cookies = parseCookies(req);
    const rawChallenge = cookies[ADMIN_CHALLENGE_COOKIE];
    if (!rawChallenge) {
      res.status(401).json({ error: "Two-step verification challenge expired. Please log in again." });
      return;
    }
    const challenge = Object.values(storeState.adminPreAuthChallenges).find(
      (c) => c.tokenHash === sha256Hex(rawChallenge) && !c.used && Date.now() < c.expiresAt
    );
    if (!challenge) {
      res.status(401).json({ error: "Invalid or expired 2FA session. Start login again." });
      return;
    }
    const recentOtp = Object.values(storeState.adminOtps).find(
      (o) => o.purpose === "login_2fa" && o.adminId === challenge.adminId && !o.used && Date.now() < o.expiresAt
    );
    if (recentOtp && Date.now() - recentOtp.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - recentOtp.lastSentAt)) / 1e3);
      res.status(429).json({ error: `Please wait ${waitSec}s before resending the OTP.` });
      return;
    }
    const otpCode = String(crypto2.randomInt(1e5, 1e6));
    const salt = crypto2.randomBytes(16).toString("hex");
    const otpId = `otp_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`;
    for (const o of Object.values(storeState.adminOtps)) {
      if (o.purpose === "login_2fa" && o.adminId === challenge.adminId) o.used = true;
    }
    storeState.adminOtps[otpId] = {
      id: otpId,
      purpose: "login_2fa",
      targetEmail: challenge.registeredEmail,
      adminId: challenge.adminId,
      otpHash: hmacOtpHash(salt, otpCode),
      salt,
      expiresAt: Date.now() + ADMIN_OTP_TTL_MS,
      attempts: 0,
      lastSentAt: Date.now(),
      used: false
    };
    const emailRes = await sendSecurityEmail({
      to: challenge.registeredEmail,
      subject: "Ambika Store Admin \u2014 Two-Step Verification Code",
      text: `Your Ambika Store Owner Admin login OTP is: ${otpCode}. Valid for 5 minutes.`,
      html: `<p>Your <strong>Ambika Store</strong> Owner Administrator 2FA code is:</p><h2 style="letter-spacing:4px;">${otpCode}</h2><p>Valid for 5 minutes. If you did not initiate this login, reset your password immediately.</p>`
    });
    if (!emailRes.sent) {
      delete storeState.adminOtps[otpId];
      persistStore();
      res.status(503).json({
        error: emailRes.error || "Email service not configured. Please use your Authenticator App TOTP code."
      });
      return;
    }
    persistStore();
    res.json({ sent: true, maskedEmail: maskEmail(challenge.registeredEmail) });
  });
  app.post("/api/admin/auth/2fa/verify", (req, res) => {
    const meta = extractRequestMeta(req);
    const rl = checkRateLimit(`admin_2fa:${meta.ipAddress}`, 10, 15 * 6e4);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many 2FA attempts. Retry in ${rl.retryAfterSec}s.` });
      return;
    }
    const cookies = parseCookies(req);
    const rawChallenge = cookies[ADMIN_CHALLENGE_COOKIE];
    if (!rawChallenge) {
      res.status(401).json({ error: "2FA challenge session missing or expired. Please log in again." });
      return;
    }
    const challenge = Object.values(storeState.adminPreAuthChallenges).find(
      (c) => c.tokenHash === sha256Hex(rawChallenge) && !c.used && Date.now() < c.expiresAt
    );
    if (!challenge) {
      res.status(401).json({ error: "2FA challenge expired. Please restart login." });
      return;
    }
    const admin = storeState.ownerAdmins[challenge.adminId];
    if (!admin) {
      res.status(401).json({ error: "Administrator account not found." });
      return;
    }
    challenge.attempts += 1;
    if (challenge.attempts > MAX_OTP_ATTEMPTS) {
      challenge.used = true;
      appendSecurityLog(storeState.adminSecurityLogs, {
        adminId: admin.adminId,
        deviceInformation: meta.deviceInformation,
        ipAddress: meta.ipAddress,
        verificationStatus: "LOCKED",
        eventType: "2FA_MAX_ATTEMPTS",
        details: "2FA challenge locked after exceeding maximum verification attempts."
      });
      persistStore();
      clearSecureCookie(res, req, ADMIN_CHALLENGE_COOKIE);
      res.status(429).json({ error: "Maximum 2FA attempts exceeded. Please sign in again." });
      return;
    }
    const { code, method = "totp", trustDevice = false } = req.body;
    const cleanCode = String(code || "").trim();
    let verified = false;
    if (method === "email_otp") {
      const otpRec = Object.values(storeState.adminOtps).filter((o) => o.purpose === "login_2fa" && o.adminId === admin.adminId && !o.used).sort((a, b) => b.lastSentAt - a.lastSentAt)[0];
      if (!otpRec) {
        res.status(400).json({ error: "No active Email OTP found. Click Send Email OTP first." });
        return;
      }
      if (Date.now() > otpRec.expiresAt) {
        otpRec.used = true;
        persistStore();
        res.status(400).json({ error: "Email OTP expired. Request a new code." });
        return;
      }
      otpRec.attempts += 1;
      if (otpRec.attempts > MAX_OTP_ATTEMPTS) {
        otpRec.used = true;
        persistStore();
        res.status(429).json({ error: "Too many OTP attempts. Request a new code." });
        return;
      }
      if (verifyOtpHash(otpRec.salt, cleanCode, otpRec.otpHash)) {
        otpRec.used = true;
        verified = true;
      }
    } else {
      if (admin.totpEnabled && admin.totpSecret) {
        verified = verifyTotpToken(admin.totpSecret, cleanCode, admin.adminId, storeState.usedTotpWindows);
      }
    }
    if (!verified) {
      appendSecurityLog(storeState.adminSecurityLogs, {
        adminId: admin.adminId,
        deviceInformation: meta.deviceInformation,
        ipAddress: meta.ipAddress,
        verificationStatus: "FAILED",
        eventType: "2FA_FAILED",
        details: `Incorrect or expired ${method === "email_otp" ? "Email OTP" : "Authenticator TOTP"} code.`
      });
      persistStore();
      res.status(401).json({ error: "Invalid or expired verification code." });
      return;
    }
    challenge.used = true;
    clearSecureCookie(res, req, ADMIN_CHALLENGE_COOKIE);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    admin.lastLogin = nowIso;
    const rawSid = crypto2.randomBytes(32).toString("hex");
    const sessionId = `asess_${Date.now()}_${crypto2.randomBytes(4).toString("hex")}`;
    storeState.adminSessions[sessionId] = {
      sessionId,
      adminId: admin.adminId,
      username: admin.username,
      tokenHash: sha256Hex(rawSid),
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_MS).toISOString(),
      lastActiveAt: nowIso
    };
    if (trustDevice) {
      const rawTrusted = crypto2.randomBytes(32).toString("hex");
      const deviceId = `td_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`;
      storeState.adminTrustedDevices[deviceId] = {
        deviceId,
        adminId: admin.adminId,
        tokenHash: sha256Hex(rawTrusted),
        uaHash: meta.uaHash,
        deviceLabel: meta.deviceInformation.slice(0, 80),
        createdAt: nowIso,
        expiresAt: new Date(Date.now() + ADMIN_TRUSTED_DEVICE_TTL_MS).toISOString()
      };
      appendSecureCookie(res, req, ADMIN_TRUSTED_COOKIE, rawTrusted, ADMIN_TRUSTED_DEVICE_TTL_MS / 1e3);
    }
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "SUCCESS",
      eventType: "LOGIN_2FA_VERIFIED",
      details: `Owner login verified via ${method === "email_otp" ? "Email OTP" : "Authenticator TOTP"}${trustDevice ? " (device trusted)" : ""}.`
    });
    persistStore();
    appendSecureCookie(res, req, ADMIN_SESSION_COOKIE, rawSid, ADMIN_SESSION_TTL_MS / 1e3);
    res.json({
      authenticated: true,
      role: "OWNER_ADMIN",
      admin: toAdminPublicProfile(admin)
    });
  });
  app.post("/api/admin/auth/forgot-password", async (req, res) => {
    const meta = extractRequestMeta(req);
    const rl = checkRateLimit(`admin_forgot:${meta.ipAddress}`, 5, 15 * 6e4);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many password reset requests. Wait ${rl.retryAfterSec}s.` });
      return;
    }
    const email = String(req.body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "Enter a valid email address." });
      return;
    }
    if (!isEmailServiceConfigured()) {
      res.status(503).json({
        error: "Verified email delivery is required for owner password recovery. Configure SMTP_HOST, SMTP_USER, SMTP_PASS (or RESEND_API_KEY) in server Secrets."
      });
      return;
    }
    const admin = Object.values(storeState.ownerAdmins).find(
      (a) => a.registeredEmail.toLowerCase() === email && a.emailVerified
    );
    if (admin) {
      const existingReset = Object.values(storeState.adminOtps).find(
        (o) => o.purpose === "password_reset" && o.adminId === admin.adminId && !o.used && Date.now() < o.expiresAt
      );
      if (existingReset && Date.now() - existingReset.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - existingReset.lastSentAt)) / 1e3);
        res.status(429).json({ error: `Please wait ${waitSec}s before requesting another reset OTP.` });
        return;
      }
      const otpCode = String(crypto2.randomInt(1e5, 1e6));
      const salt = crypto2.randomBytes(16).toString("hex");
      const otpId = `otp_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`;
      for (const o of Object.values(storeState.adminOtps)) {
        if (o.purpose === "password_reset" && o.adminId === admin.adminId) o.used = true;
      }
      storeState.adminOtps[otpId] = {
        id: otpId,
        purpose: "password_reset",
        targetEmail: admin.registeredEmail,
        adminId: admin.adminId,
        otpHash: hmacOtpHash(salt, otpCode),
        salt,
        expiresAt: Date.now() + 10 * 6e4,
        attempts: 0,
        lastSentAt: Date.now(),
        used: false
      };
      await sendSecurityEmail({
        to: admin.registeredEmail,
        subject: "Ambika Store Admin \u2014 Password Reset Verification Code",
        text: `Your Ambika Store Owner Admin password reset code is: ${otpCode}. Valid for 10 minutes.`,
        html: `<p>Your <strong>Ambika Store</strong> Owner Administrator password reset code is:</p><h2 style="letter-spacing:4px;">${otpCode}</h2><p>This code expires in 10 minutes. Completing this reset will revoke all active admin sessions.</p>`
      });
      appendSecurityLog(storeState.adminSecurityLogs, {
        adminId: admin.adminId,
        deviceInformation: meta.deviceInformation,
        ipAddress: meta.ipAddress,
        verificationStatus: "PENDING_2FA",
        eventType: "PASSWORD_RESET_REQUESTED",
        details: "Password reset verification code sent to registered verified email."
      });
      persistStore();
    }
    res.json({
      sent: true,
      message: "If this email matches a verified owner administrator account, a reset verification code has been sent."
    });
  });
  app.post("/api/admin/auth/reset-password", async (req, res) => {
    const meta = extractRequestMeta(req);
    const rl = checkRateLimit(`admin_reset:${meta.ipAddress}`, 8, 15 * 6e4);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many attempts. Wait ${rl.retryAfterSec}s.` });
      return;
    }
    const { email, otp, newPassword, confirmPassword } = req.body;
    const cleanEmail = String(email || "").trim().toLowerCase();
    const admin = Object.values(storeState.ownerAdmins).find(
      (a) => a.registeredEmail.toLowerCase() === cleanEmail && a.emailVerified
    );
    if (!admin) {
      res.status(400).json({ error: "Invalid or expired reset verification code." });
      return;
    }
    const otpRec = Object.values(storeState.adminOtps).filter((o) => o.purpose === "password_reset" && o.adminId === admin.adminId && !o.used).sort((a, b) => b.lastSentAt - a.lastSentAt)[0];
    if (!otpRec || Date.now() > otpRec.expiresAt) {
      if (otpRec) otpRec.used = true;
      persistStore();
      res.status(400).json({ error: "Invalid or expired reset verification code." });
      return;
    }
    otpRec.attempts += 1;
    if (otpRec.attempts > MAX_OTP_ATTEMPTS) {
      otpRec.used = true;
      persistStore();
      res.status(429).json({ error: "Too many failed reset attempts. Request a new reset code." });
      return;
    }
    if (!verifyOtpHash(otpRec.salt, String(otp || "").trim(), otpRec.otpHash)) {
      persistStore();
      res.status(400).json({ error: "Invalid or expired reset verification code." });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: "New password and confirm password do not match." });
      return;
    }
    const pCheck = validateStrongPassword(String(newPassword || ""), admin.username);
    if (!pCheck.valid) {
      res.status(400).json({ error: pCheck.error });
      return;
    }
    otpRec.used = true;
    admin.passwordHash = await hashAdminPassword(String(newPassword));
    for (const [sid, s] of Object.entries(storeState.adminSessions)) {
      if (s.adminId === admin.adminId) delete storeState.adminSessions[sid];
    }
    for (const [did, d] of Object.entries(storeState.adminTrustedDevices)) {
      if (d.adminId === admin.adminId) delete storeState.adminTrustedDevices[did];
    }
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "SUCCESS",
      eventType: "PASSWORD_RESET_COMPLETED",
      details: "Owner password reset successfully; all active sessions and trusted devices revoked."
    });
    persistStore();
    clearSecureCookie(res, req, ADMIN_SESSION_COOKIE);
    clearSecureCookie(res, req, ADMIN_TRUSTED_COOKIE);
    res.json({ ok: true, message: "Password updated securely. All prior sessions were revoked. Sign in with your new password." });
  });
  app.post("/api/admin/auth/logout", requireAdminSession, (req, res) => {
    const meta = extractRequestMeta(req);
    const sess = req.adminSession;
    delete storeState.adminSessions[sess.sessionId];
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: req.admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "REVOKED",
      eventType: "ADMIN_LOGOUT",
      details: "Administrator signed out of current session."
    });
    persistStore();
    clearSecureCookie(res, req, ADMIN_SESSION_COOKIE);
    res.json({ ok: true });
  });
  app.post("/api/admin/auth/logout-all", requireAdminSession, (req, res) => {
    const meta = extractRequestMeta(req);
    const adminId = req.admin.adminId;
    for (const [sid, s] of Object.entries(storeState.adminSessions)) {
      if (s.adminId === adminId) delete storeState.adminSessions[sid];
    }
    for (const [did, d] of Object.entries(storeState.adminTrustedDevices)) {
      if (d.adminId === adminId) delete storeState.adminTrustedDevices[did];
    }
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "REVOKED",
      eventType: "LOGOUT_ALL_DEVICES",
      details: "Administrator logged out from all devices and cleared all trusted devices."
    });
    persistStore();
    clearSecureCookie(res, req, ADMIN_SESSION_COOKIE);
    clearSecureCookie(res, req, ADMIN_TRUSTED_COOKIE);
    res.json({ ok: true });
  });
  app.post("/api/admin/auth/change-username", requireAdminSession, async (req, res) => {
    const admin = req.admin;
    const { currentPassword, newUsername } = req.body;
    if (!await verifyAdminPassword(String(currentPassword || ""), admin.passwordHash)) {
      res.status(401).json({ error: "Current password verification failed." });
      return;
    }
    const clean = String(newUsername || "").trim();
    const uCheck = validateAdminUsername(clean);
    if (!uCheck.valid) {
      res.status(400).json({ error: uCheck.error });
      return;
    }
    admin.username = clean;
    admin.usernameLower = clean.toLowerCase();
    for (const s of Object.values(storeState.adminSessions)) {
      if (s.adminId === admin.adminId) s.username = clean;
    }
    const meta = extractRequestMeta(req);
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "SUCCESS",
      eventType: "ADMIN_ID_CHANGED",
      details: `Admin ID changed to "${clean}".`
    });
    persistStore();
    res.json({ admin: toAdminPublicProfile(admin) });
  });
  app.post("/api/admin/auth/change-password", requireAdminSession, async (req, res) => {
    const admin = req.admin;
    const currentSess = req.adminSession;
    const { currentPassword, newPassword, confirmPassword } = req.body;
    if (!await verifyAdminPassword(String(currentPassword || ""), admin.passwordHash)) {
      res.status(401).json({ error: "Current password is incorrect." });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: "New password and confirm password do not match." });
      return;
    }
    const pCheck = validateStrongPassword(String(newPassword || ""), admin.username);
    if (!pCheck.valid) {
      res.status(400).json({ error: pCheck.error });
      return;
    }
    admin.passwordHash = await hashAdminPassword(String(newPassword));
    for (const [sid, s] of Object.entries(storeState.adminSessions)) {
      if (s.adminId === admin.adminId && sid !== currentSess.sessionId) {
        delete storeState.adminSessions[sid];
      }
    }
    const meta = extractRequestMeta(req);
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "SUCCESS",
      eventType: "ADMIN_PASSWORD_CHANGED",
      details: "Password changed; other active admin sessions revoked."
    });
    persistStore();
    res.json({ ok: true });
  });
  app.post("/api/admin/auth/change-email/request", requireAdminSession, async (req, res) => {
    const admin = req.admin;
    const { currentPassword, newEmail } = req.body;
    if (!await verifyAdminPassword(String(currentPassword || ""), admin.passwordHash)) {
      res.status(401).json({ error: "Current password is incorrect." });
      return;
    }
    const cleanEmail = String(newEmail || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: "Enter a valid email address." });
      return;
    }
    const otpCode = String(crypto2.randomInt(1e5, 1e6));
    const salt = crypto2.randomBytes(16).toString("hex");
    const otpId = `otp_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`;
    for (const o of Object.values(storeState.adminOtps)) {
      if (o.purpose === "email_change" && o.adminId === admin.adminId) o.used = true;
    }
    storeState.adminOtps[otpId] = {
      id: otpId,
      purpose: "email_change",
      targetEmail: cleanEmail,
      adminId: admin.adminId,
      otpHash: hmacOtpHash(salt, otpCode),
      salt,
      expiresAt: Date.now() + ADMIN_OTP_TTL_MS,
      attempts: 0,
      lastSentAt: Date.now(),
      used: false
    };
    const emailRes = await sendSecurityEmail({
      to: cleanEmail,
      subject: "Ambika Store Admin \u2014 Confirm New Email Address",
      text: `Your Ambika Store Admin email change verification code is: ${otpCode}. Valid for 5 minutes.`,
      html: `<p>Confirm your new <strong>Ambika Store</strong> Owner Administrator email address using code:</p><h2 style="letter-spacing:4px;">${otpCode}</h2>`
    });
    if (!emailRes.sent) {
      delete storeState.adminOtps[otpId];
      persistStore();
      res.status(503).json({ error: emailRes.error || "Email delivery service not configured." });
      return;
    }
    persistStore();
    res.json({ sent: true, maskedEmail: maskEmail(cleanEmail) });
  });
  app.post("/api/admin/auth/change-email/confirm", requireAdminSession, (req, res) => {
    const admin = req.admin;
    const { newEmail, otp } = req.body;
    const cleanEmail = String(newEmail || "").trim().toLowerCase();
    const otpRec = Object.values(storeState.adminOtps).filter((o) => o.purpose === "email_change" && o.adminId === admin.adminId && o.targetEmail === cleanEmail && !o.used).sort((a, b) => b.lastSentAt - a.lastSentAt)[0];
    if (!otpRec || Date.now() > otpRec.expiresAt) {
      res.status(400).json({ error: "Invalid or expired email confirmation OTP." });
      return;
    }
    otpRec.attempts += 1;
    if (otpRec.attempts > MAX_OTP_ATTEMPTS || !verifyOtpHash(otpRec.salt, String(otp || "").trim(), otpRec.otpHash)) {
      persistStore();
      res.status(400).json({ error: "Incorrect verification OTP." });
      return;
    }
    otpRec.used = true;
    admin.registeredEmail = cleanEmail;
    admin.emailVerified = true;
    const meta = extractRequestMeta(req);
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "SUCCESS",
      eventType: "ADMIN_EMAIL_CHANGED",
      details: `Registered admin email updated to ${maskEmail(cleanEmail)}.`
    });
    persistStore();
    res.json({ admin: toAdminPublicProfile(admin) });
  });
  app.get("/api/admin/security", requireAdminSession, (req, res) => {
    const admin = req.admin;
    const currentSid = req.adminSession.sessionId;
    const sessions = Object.values(storeState.adminSessions).filter((s) => s.adminId === admin.adminId && Date.now() < new Date(s.expiresAt).getTime()).sort((a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime()).map((s) => toAdminSessionInfo(s, currentSid));
    const trustedDevices = Object.values(storeState.adminTrustedDevices).filter((d) => d.adminId === admin.adminId && Date.now() < new Date(d.expiresAt).getTime()).map((d) => ({
      deviceId: d.deviceId,
      deviceLabel: d.deviceLabel,
      createdAt: d.createdAt,
      expiresAt: d.expiresAt
    }));
    res.json({
      admin: toAdminPublicProfile(admin),
      sessions,
      trustedDevices,
      securityLogs: storeState.adminSecurityLogs.slice(0, 60)
    });
  });
  app.post("/api/admin/security/sessions/:sessionId/revoke", requireAdminSession, (req, res) => {
    const admin = req.admin;
    const target = storeState.adminSessions[req.params.sessionId];
    if (!target || target.adminId !== admin.adminId) {
      res.status(404).json({ error: "Session not found." });
      return;
    }
    delete storeState.adminSessions[req.params.sessionId];
    const meta = extractRequestMeta(req);
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "REVOKED",
      eventType: "SESSION_REVOKED",
      details: `Revoked session ${req.params.sessionId}.`
    });
    persistStore();
    res.json({ ok: true });
  });
  app.post("/api/admin/security/trusted-devices/:deviceId/revoke", requireAdminSession, (req, res) => {
    const admin = req.admin;
    const target = storeState.adminTrustedDevices[req.params.deviceId];
    if (!target || target.adminId !== admin.adminId) {
      res.status(404).json({ error: "Trusted device not found." });
      return;
    }
    delete storeState.adminTrustedDevices[req.params.deviceId];
    persistStore();
    res.json({ ok: true });
  });
  app.post("/api/admin/security/totp/rotate", requireAdminSession, async (req, res) => {
    const admin = req.admin;
    const { currentPassword } = req.body;
    if (!await verifyAdminPassword(String(currentPassword || ""), admin.passwordHash)) {
      res.status(401).json({ error: "Current password verification failed." });
      return;
    }
    const newSecret = generateTotpSecret();
    storeState.pendingTotpRotations[admin.adminId] = {
      adminId: admin.adminId,
      secret: newSecret,
      expiresAt: Date.now() + 10 * 6e4
    };
    persistStore();
    const qr = await generateTotpQrDataUrl(admin.username, newSecret);
    res.json({ totpQrDataUrl: qr.qrDataUrl, totpManualKey: newSecret });
  });
  app.post("/api/admin/security/totp/confirm", requireAdminSession, (req, res) => {
    const admin = req.admin;
    const pending = storeState.pendingTotpRotations[admin.adminId];
    if (!pending || Date.now() > pending.expiresAt) {
      res.status(400).json({ error: "No pending Authenticator rotation found. Start again." });
      return;
    }
    const { code } = req.body;
    if (!verifyTotpToken(pending.secret, String(code || ""), admin.adminId, storeState.usedTotpWindows)) {
      res.status(400).json({ error: "Invalid 6-digit code from the new Authenticator setup." });
      return;
    }
    admin.totpSecret = pending.secret;
    admin.totpEnabled = true;
    admin.twoFactorEnabled = true;
    delete storeState.pendingTotpRotations[admin.adminId];
    const meta = extractRequestMeta(req);
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "SUCCESS",
      eventType: "TOTP_ROTATED",
      details: "Owner updated Authenticator App (2FA) secret key."
    });
    persistStore();
    res.json({ admin: toAdminPublicProfile(admin) });
  });
  app.get("/api/admin/customers", requireAdminSession, (_req, res) => {
    const allOrders = Object.values(storeState.orders);
    const list = Object.values(storeState.customers).map((c) => {
      const custOrders = allOrders.filter((o) => o.customerId === c.customerId);
      const paidTotal = custOrders.filter((o) => o.paymentStatus === "Payment Successful").reduce((acc, o) => acc + o.totalAmount, 0);
      return {
        customerId: c.customerId,
        fullName: c.fullName,
        email: c.email,
        mobileNumber: c.mobileNumber || custOrders[0]?.mobile || "",
        emailVerified: c.emailVerified,
        accountCreatedAt: c.accountCreatedAt,
        lastLoginAt: c.lastLoginAt,
        orderCount: custOrders.length,
        totalSpent: Math.round(paidTotal * 100) / 100
      };
    }).sort((a, b) => new Date(b.accountCreatedAt).getTime() - new Date(a.accountCreatedAt).getTime());
    res.json({ customers: list });
  });
  app.get("/api/admin/overview", requireAdminSession, (req, res) => {
    const allOrders = Object.values(storeState.orders).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const weekAgo = Date.now() - 7 * 864e5;
    const monthAgo = Date.now() - 30 * 864e5;
    const paidOrders = allOrders.filter((o) => o.paymentStatus === "Payment Successful");
    const dailyRevenue = paidOrders.filter((o) => o.createdAt.startsWith(todayStr)).reduce((acc, o) => acc + o.totalAmount, 0);
    const weeklyRevenue = paidOrders.filter((o) => new Date(o.createdAt).getTime() >= weekAgo).reduce((acc, o) => acc + o.totalAmount, 0);
    const monthlyRevenue = paidOrders.filter((o) => new Date(o.createdAt).getTime() >= monthAgo).reduce((acc, o) => acc + o.totalAmount, 0);
    res.json({
      adminProfile: toAdminPublicProfile(req.admin),
      categories: storeState.categories,
      products: storeState.products,
      productPricing: storeState.productPricing,
      storeConfig: storeState.storeConfig,
      orders: allOrders,
      customersCount: Object.keys(storeState.customers).length,
      notificationLogs: storeState.notificationLogs.slice(0, 100),
      metrics: {
        totalOrders: allOrders.length,
        todaysOrders: allOrders.filter((o) => o.createdAt.startsWith(todayStr)).length,
        totalSales: paidOrders.reduce((acc, o) => acc + o.totalAmount, 0),
        dailyRevenue,
        weeklyRevenue,
        monthlyRevenue,
        pendingPayments: allOrders.filter(
          (o) => o.paymentStatus === "Payment Pending" || o.paymentStatus === "Payment Verification Required" || o.paymentStatus === "Payment Processing"
        ).length,
        confirmedPayments: paidOrders.length,
        processingOrders: allOrders.filter((o) => o.orderStatus === "Order Processing").length,
        readyForDispatch: allOrders.filter((o) => o.orderStatus === "Ready for Dispatch").length,
        outForDelivery: allOrders.filter((o) => o.orderStatus === "Out for Delivery").length,
        deliveredOrders: allOrders.filter((o) => o.orderStatus === "Delivered").length,
        cancelledOrders: allOrders.filter((o) => o.orderStatus === "Cancelled" || o.orderStatus === "Failed").length,
        lowStockProducts: storeState.products.filter((p) => p.stock <= 10).length
      },
      integrations: {
        paymentGateway: getActiveGatewayProvider(),
        razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
        razorpayWebhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
        cashfreeConfigured: Boolean(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY),
        whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
        googleMapsConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY),
        upiConfigured: Boolean(storeState.storeConfig.upiId || process.env.STORE_UPI_ID),
        emailOtpConfigured: isEmailServiceConfigured()
      }
    });
  });
  app.post("/api/admin/catalog/sync", requireAdminSession, (req, res) => {
    const { categories, products, productPricing, storeConfig } = req.body;
    if (Array.isArray(categories)) storeState.categories = categories;
    if (Array.isArray(products)) storeState.products = products;
    if (productPricing && typeof productPricing === "object") {
      storeState.productPricing = productPricing;
    }
    if (storeConfig && typeof storeConfig === "object") {
      storeState.storeConfig = { ...storeState.storeConfig, ...storeConfig, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
    }
    const meta = extractRequestMeta(req);
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: req.admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: "SUCCESS",
      eventType: "CATALOG_OR_SETTINGS_UPDATED",
      details: "Updated catalog, inventory, or store settings."
    });
    persistStore();
    res.json({ ok: true });
  });
  app.post("/api/admin/orders/:orderId/verify-payment", requireAdminSession, async (req, res) => {
    const order = storeState.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const { approved, verifiedTransactionId, note } = req.body;
    const adminActor = `admin:${req.admin.username}`;
    if (approved) {
      const txRef = String(verifiedTransactionId || order.utrReference || "").trim().toUpperCase();
      if (!txRef || txRef.length < 6) {
        res.status(400).json({ error: "Enter the verified bank/UPI transaction ID before approving." });
        return;
      }
      const result = await reconcileVerifiedPayment({
        orderId: order.orderId,
        paymentSessionId: order.paymentSessionId,
        gatewayPaymentId: txRef,
        amountPaise: Math.round(order.totalAmount * 100),
        provider: "upi_manual_review",
        verifiedBy: adminActor
      });
      if (!result.ok) {
        res.status(result.statusCode || 400).json({ error: result.error });
        return;
      }
      const meta = extractRequestMeta(req);
      appendSecurityLog(storeState.adminSecurityLogs, {
        adminId: req.admin.adminId,
        deviceInformation: meta.deviceInformation,
        ipAddress: meta.ipAddress,
        verificationStatus: "SUCCESS",
        eventType: "PAYMENT_APPROVED",
        details: `Approved payment ${txRef} for order ${order.orderId}.`
      });
      persistStore();
      res.json({ order: result.order });
      return;
    } else {
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      order.paymentStatus = "Payment Failed";
      order.orderStatus = "Failed";
      order.updatedAt = nowIso;
      order.statusHistory.push({
        id: `hist_${Date.now()}`,
        orderId: order.orderId,
        status: "Failed",
        note: note || "Owner rejected unverified payment reference after bank reconciliation.",
        updatedBy: adminActor,
        timestamp: nowIso
      });
      persistStore();
      await dispatchWhatsAppNotification(order, "Payment Verification Failed");
      res.json({ order });
    }
  });
  app.post("/api/admin/orders/:orderId/status", requireAdminSession, async (req, res) => {
    const order = storeState.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const { status, note } = req.body;
    const allowed = [
      "Order Placed",
      "Payment Confirmed",
      "Order Processing",
      "Ready for Dispatch",
      "Out for Delivery",
      "Delivered",
      "Cancelled",
      "Failed"
    ];
    if (!status || !allowed.includes(status)) {
      res.status(400).json({ error: "Invalid order lifecycle status." });
      return;
    }
    const fulfillmentStatuses = [
      "Payment Confirmed",
      "Order Processing",
      "Ready for Dispatch",
      "Out for Delivery",
      "Delivered"
    ];
    if (fulfillmentStatuses.includes(status) && order.paymentStatus !== "Payment Successful") {
      res.status(400).json({
        error: "Security rule: Cannot advance an unpaid order to confirmed or fulfillment status. Verify payment first."
      });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    order.orderStatus = status;
    order.updatedAt = nowIso;
    order.statusHistory.push({
      id: `hist_${Date.now()}_${crypto2.randomBytes(2).toString("hex")}`,
      orderId: order.orderId,
      status,
      note: note || `Order status updated to ${status}.`,
      updatedBy: `admin:${req.admin.username}`,
      timestamp: nowIso
    });
    persistStore();
    const waLog = await dispatchWhatsAppNotification(order, status);
    res.json({ order, whatsappLog: waLog });
  });
  app.post("/api/admin/orders/:orderId/refund", requireAdminSession, async (req, res) => {
    const order = storeState.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    if (order.paymentStatus !== "Payment Successful" || !order.gatewayPaymentId) {
      res.status(400).json({ error: "Only orders with verified payments can be refunded." });
      return;
    }
    const { amount, refundReference } = req.body;
    const refundAmt = Math.min(order.totalAmount, Math.max(1, Number(amount) || order.totalAmount));
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    order.refundStatus = "Recorded";
    order.refundAmount = refundAmt;
    order.refundReference = String(refundReference || `REF-${order.gatewayPaymentId}`).slice(0, 80);
    order.orderStatus = "Cancelled";
    order.updatedAt = nowIso;
    order.statusHistory.push({
      id: `hist_${Date.now()}`,
      orderId: order.orderId,
      status: "Cancelled",
      note: `Refund of \u20B9${refundAmt} linked to payment ${order.gatewayPaymentId} (Ref: ${order.refundReference}).`,
      updatedBy: `admin:${req.admin.username}`,
      timestamp: nowIso
    });
    persistStore();
    await dispatchWhatsAppNotification(order, "Refund Initiated");
    res.json({ order });
  });
  app.get("/api/admin/orders/export", requireAdminSession, (_req, res) => {
    const rows = Object.values(storeState.orders).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const escapeCsv = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const headers = [
      "Order ID",
      "Date",
      "Customer Name",
      "Mobile",
      "City",
      "PIN Code",
      "Items",
      "Subtotal",
      "Delivery Charge",
      "Total Amount",
      "Payment Status",
      "Order Status",
      "Transaction / UTR"
    ];
    const lines = [
      headers.map(escapeCsv).join(","),
      ...rows.map(
        (o) => [
          o.orderId,
          o.createdAt,
          o.customerName,
          o.mobile,
          o.city,
          o.pinCode,
          o.items.map((i) => `${i.productName} (${i.variantLabel}) x${i.quantity}`).join("; "),
          o.subtotal,
          o.deliveryCharge,
          o.totalAmount,
          o.paymentStatus,
          o.orderStatus,
          o.gatewayPaymentId || o.utrReference || ""
        ].map(escapeCsv).join(",")
      )
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="ambika-store-orders.csv"');
    res.send(lines.join("\n"));
  });
  const serveHostingerZip = (res) => {
    const zipPath = path.resolve(__dirname, "exports", "ambika-store-hostinger.zip");
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: "Hostinger deployment ZIP package has not been generated yet." });
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.download(zipPath, "ambika-store-hostinger.zip");
  };
  app.get("/api/admin/export-hostinger-zip", requireAdminSession, (_req, res) => {
    serveHostingerZip(res);
  });
  app.get("/api/export/hostinger-zip", (req, res) => {
    const token = typeof req.query.token === "string" ? req.query.token.trim() : "";
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      res.status(401).json({ error: "Valid export download token is required." });
      return;
    }
    const tokenFile = path.resolve(__dirname, "exports", "export-token.json");
    if (!fs.existsSync(tokenFile)) {
      res.status(401).json({ error: "Download token is unavailable or expired." });
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(tokenFile, "utf8"));
      if (!parsed.tokenHash || typeof parsed.expiresAt !== "number" || Date.now() > parsed.expiresAt) {
        res.status(401).json({ error: "Download token has expired." });
        return;
      }
      const providedHashBuf = Buffer.from(sha256Hex(token), "hex");
      const expectedHashBuf = Buffer.from(parsed.tokenHash, "hex");
      if (providedHashBuf.length !== expectedHashBuf.length || !crypto2.timingSafeEqual(providedHashBuf, expectedHashBuf)) {
        res.status(401).json({ error: "Invalid export download token." });
        return;
      }
      serveHostingerZip(res);
    } catch {
      res.status(401).json({ error: "Invalid export download token." });
    }
  });
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Ambika Store server running on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start Ambika Store server:", err);
  process.exit(1);
});
