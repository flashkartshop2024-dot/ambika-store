import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import QRCode from 'qrcode';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_STORE_CONFIG,
  INITIAL_PRIVATE_PRICING,
  INITIAL_PRODUCTS,
} from './src/data/initialCatalog.ts';
import type {
  AdminSecurityLog,
  Category,
  CustomerAddress,
  DeliveryEstimate,
  NotificationLog,
  Order,
  OrderItem,
  OrderLifecycleStatus,
  PaymentLifecycleStatus,
  PaymentSession,
  Product,
  ProductPricing,
  StoreConfig,
} from './src/types/store.ts';
import {
  ADMIN_CHALLENGE_COOKIE,
  ADMIN_CHALLENGE_TTL_MS,
  ADMIN_OTP_TTL_MS,
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_TTL_MS,
  ADMIN_TRUSTED_COOKIE,
  ADMIN_TRUSTED_DEVICE_TTL_MS,
  MAX_OTP_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  appendSecureCookie,
  appendSecurityLog,
  checkRateLimit,
  clearSecureCookie,
  extractRequestMeta,
  generateTotpQrDataUrl,
  generateTotpSecret,
  hashAdminPassword,
  hmacOtpHash,
  isEmailServiceConfigured,
  maskEmail,
  parseCookies,
  sendSecurityEmail,
  sha256Hex,
  toAdminPublicProfile,
  toAdminSessionInfo,
  validateAdminUsername,
  validateStrongPassword,
  verifyAdminPassword,
  verifyCookieCsrf,
  verifyOtpHash,
  verifyTotpToken,
  type AdminOtpRecord,
  type AdminPreAuthChallengeRecord,
  type AdminSessionRecord,
  type AdminTrustedDeviceRecord,
  type CustomerDbRecord,
  type CustomerSessionRecord,
  type OwnerAdminDbRecord,
  type UserRoleRecord,
} from './server/authSystem.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __rawDir = path.dirname(__filename);
const __dirname = path.basename(__rawDir) === 'dist-server' ? path.resolve(__rawDir, '..') : __rawDir;
const PORT = Number(process.env.PORT || 3000);
const PAYMENT_SESSION_DURATION_MS = 90_000;

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (!fs.existsSync(cfgPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseAppletConfig;
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') return null;
    return parsed;
  } catch {
    return null;
  }
}

const firebaseCfg = loadFirebaseConfig();
const adminApp = firebaseCfg
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseCfg.projectId })
  : null;

interface ServerStoreData {
  categories: Category[];
  products: Product[];
  productPricing: Record<string, ProductPricing>;
  storeConfig: StoreConfig;
  orders: Record<string, Order>;
  paymentSessions: Record<string, PaymentSession>;
  usedTransactionIds: Record<string, string>; // txId/utr -> orderId
  webhookEventIds: Record<string, boolean>;
  notificationLogs: NotificationLog[];
  // Account separation & security tables
  customers: Record<string, CustomerDbRecord>;
  ownerAdmins: Record<string, OwnerAdminDbRecord>;
  userRoles: Record<string, UserRoleRecord>;
  customerSessions: Record<string, CustomerSessionRecord>;
  adminSessions: Record<string, AdminSessionRecord>;
  adminTrustedDevices: Record<string, AdminTrustedDeviceRecord>;
  adminSecurityLogs: AdminSecurityLog[];
  adminOtps: Record<string, AdminOtpRecord>;
  adminPreAuthChallenges: Record<string, AdminPreAuthChallengeRecord>;
  usedTotpWindows: Record<string, number>;
  setupProofs: Record<string, { tokenHash: string; email: string; totpSecret: string; expiresAt: number }>;
  pendingTotpRotations: Record<string, { adminId: string; secret: string; expiresAt: number }>;
}

const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'ambika-server-store.json');

function createInitialStore(): ServerStoreData {
  const storeCfg: StoreConfig = {
    ...DEFAULT_STORE_CONFIG,
    upiId: process.env.STORE_UPI_ID || DEFAULT_STORE_CONFIG.upiId,
    upiPayeeName: process.env.STORE_UPI_NAME || DEFAULT_STORE_CONFIG.upiPayeeName,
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
    pendingTotpRotations: {},
  };
}

function loadServerStore(): ServerStoreData {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as Partial<ServerStoreData>;
      const base = createInitialStore();
      const mergedCfg = raw.storeConfig ? { ...base.storeConfig, ...raw.storeConfig } : base.storeConfig;
      // Migrate placeholder store info if still present from initial setup
      if (mergedCfg.address.includes('[Update in Owner Dashboard]') || mergedCfg.maxDeliveryDistanceKm === 15) {
        Object.assign(mergedCfg, base.storeConfig, {
          upiId: mergedCfg.upiId || base.storeConfig.upiId,
          upiPayeeName: mergedCfg.upiPayeeName || base.storeConfig.upiPayeeName,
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
        pendingTotpRotations: raw.pendingTotpRotations || {},
      };
    }
  } catch (err) {
    console.error('Failed to load server store, initializing fresh store:', err);
  }
  return createInitialStore();
}

const storeState: ServerStoreData = loadServerStore();

function persistStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(storeState, null, 2), 'utf8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('Failed to persist server store:', err);
  }
}

// --- Separated Authentication Middlewares ---
interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  admin?: OwnerAdminDbRecord;
  adminSession?: AdminSessionRecord;
  rawBody?: Buffer;
}

function getAuthenticatedAdminFromCookie(req: Request): { admin: OwnerAdminDbRecord; session: AdminSessionRecord } | null {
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
  if (!admin || !admin.twoFactorEnabled || roleRec?.role !== 'OWNER_ADMIN') {
    return null;
  }
  session.lastActiveAt = new Date().toISOString();
  return { admin, session };
}

async function requireCustomerAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!adminApp) {
    res.status(503).json({ error: 'Customer authentication service is not configured.' });
    return;
  }
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'Customer sign-in required. Please log in to your customer account.' });
    return;
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(match[1]);
    // Strict role separation: never allow a Firebase user to authenticate as OWNER_ADMIN via Firebase token
    const existingRole = storeState.userRoles[decoded.uid];
    if (existingRole && existingRole.role !== 'CUSTOMER') {
      res.status(403).json({ error: 'Account role conflict. Use the dedicated portal for this account.' });
      return;
    }
    const nowIso = new Date().toISOString();
    if (!existingRole) {
      storeState.userRoles[decoded.uid] = {
        userId: decoded.uid,
        role: 'CUSTOMER',
        assignedBy: 'system-customer-auth',
        createdAt: nowIso,
      };
    }
    const existingCust = storeState.customers[decoded.uid];
    if (!existingCust) {
      storeState.customers[decoded.uid] = {
        customerId: decoded.uid,
        fullName: decoded.name || decoded.email?.split('@')[0] || 'Customer',
        email: decoded.email || '',
        mobileNumber: '',
        whatsappNumber: '',
        emailVerified: Boolean(decoded.email_verified),
        accountCreatedAt: nowIso,
        lastLoginAt: nowIso,
        addresses: [],
      };
      persistStore();
    } else if (existingCust.emailVerified !== Boolean(decoded.email_verified)) {
      existingCust.emailVerified = Boolean(decoded.email_verified);
      persistStore();
    }

    req.user = {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
      name: decoded.name || existingCust?.fullName || decoded.email || 'Customer',
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired customer authentication session.' });
  }
}

function requireVerifiedCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user || !req.user.emailVerified) {
    res.status(403).json({
      error: 'Email verification required. Please verify your email address before continuing.',
    });
    return;
  }
  next();
}

function requireAdminSession(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const resolved = getAuthenticatedAdminFromCookie(req);
  if (!resolved) {
    res.status(401).json({ error: 'Unauthorized: Owner administrator login and 2FA verification required.' });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS' && !verifyCookieCsrf(req)) {
    res.status(403).json({ error: 'CSRF validation failed.' });
    return;
  }
  req.admin = resolved.admin;
  req.adminSession = resolved.session;
  next();
}

async function resolveCustomerOrAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const adminResolved = getAuthenticatedAdminFromCookie(req);
  if (adminResolved) {
    req.admin = adminResolved.admin;
    req.adminSession = adminResolved.session;
    next();
    return;
  }
  await requireCustomerAuth(req, res, next);
}

function isVerifiedAdminRequest(req: AuthenticatedRequest): boolean {
  return Boolean(req.admin && req.adminSession && storeState.userRoles[req.admin.adminId]?.role === 'OWNER_ADMIN');
}

// --- Distance & Delivery Calculation ---
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function estimatePinCodeCoords(pinCode: string, baseLat: number, baseLng: number, storePin: string): { lat: number; lng: number } {
  if (pinCode === storePin) {
    return { lat: baseLat, lng: baseLng };
  }
  const destNum = Number.parseInt(pinCode, 10);
  const storeNum = Number.parseInt(storePin || '400001', 10);
  if (Number.isNaN(destNum) || Number.isNaN(storeNum)) {
    return { lat: baseLat + 0.05, lng: baseLng + 0.05 };
  }
  const diff = destNum - storeNum;
  // Same postal zone (first 3 digits match) -> realistic hyperlocal km offset
  const samePrefix3 = pinCode.slice(0, 3) === (storePin || '400001').slice(0, 3);
  if (samePrefix3) {
    const localDelta = Math.min(Math.abs(diff), 40);
    return {
      lat: baseLat + (diff >= 0 ? 1 : -1) * (localDelta * 0.0045),
      lng: baseLng + (localDelta * 0.0032),
    };
  }
  // Distant city/state PIN
  const regionalDelta = Math.min(Math.abs(diff) / 1000, 12);
  return {
    lat: baseLat + regionalDelta * 0.45,
    lng: baseLng + regionalDelta * 0.35,
  };
}

async function computeDeliveryEstimate(params: {
  address: string;
  area: string;
  city: string;
  state: string;
  pinCode: string;
  subtotal: number;
}): Promise<DeliveryEstimate> {
  const cfg = storeState.storeConfig;
  const fullDest = [params.address, params.area, params.city, params.state, params.pinCode, 'India']
    .filter(Boolean)
    .join(', ');

  let distanceKm = 0;
  let calculationSource = 'PIN-code & locality geo-radius estimate';

  const mapsKey = process.env.GOOGLE_MAPS_API_KEY;
  if (mapsKey && params.address && params.city) {
    try {
      const geoUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(fullDest)}&key=${encodeURIComponent(mapsKey)}`;
      const geoRes = await fetch(geoUrl);
      if (geoRes.ok) {
        const geoData = (await geoRes.json()) as {
          status: string;
          results?: Array<{ geometry?: { location?: { lat: number; lng: number } } }>;
        };
        const loc = geoData.results?.[0]?.geometry?.location;
        if (loc) {
          // Use Google Routes API v2 for accurate driving distance
          const routesRes = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': mapsKey,
              'X-Goog-FieldMask': 'routes.distanceMeters',
            },
            body: JSON.stringify({
              origin: { location: { latLng: { latitude: cfg.latitude, longitude: cfg.longitude } } },
              destination: { location: { latLng: { latitude: loc.lat, longitude: loc.lng } } },
              travelMode: 'DRIVE',
            }),
          });
          if (routesRes.ok) {
            const routeData = (await routesRes.json()) as { routes?: Array<{ distanceMeters?: number }> };
            const meters = routeData.routes?.[0]?.distanceMeters;
            if (typeof meters === 'number' && meters > 0) {
              distanceKm = Math.round((meters / 1000) * 10) / 10;
              calculationSource = 'Google Maps Routes API';
            }
          }
          if (distanceKm === 0) {
            distanceKm = Math.round(haversineKm(cfg.latitude, cfg.longitude, loc.lat, loc.lng) * 1.25 * 10) / 10;
            calculationSource = 'Google Maps Geocoding + road-factor distance';
          }
        }
      }
    } catch {
      // Fall back cleanly below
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
  let reason = unlimitedPanIndia
    ? `Pan-India delivery available to ${params.city || 'your location'} (${params.pinCode}) · est. ${distanceKm} km from Bhestan, Surat.`
    : `Serviceable delivery zone (${distanceKm} km from store).`;

  if (allowedPins.length > 0 && !pinExplicitlyAllowed && !withinMaxDistance) {
    serviceable = false;
    reason = `Delivery address (${distanceKm} km, PIN ${params.pinCode}) is outside our ${cfg.maxDeliveryDistanceKm} km service radius and listed PIN codes.`;
  } else if (!withinMaxDistance && allowedPins.length === 0) {
    serviceable = false;
    reason = `Delivery address is approximately ${distanceKm} km away, which exceeds our maximum delivery radius of ${cfg.maxDeliveryDistanceKm} km.`;
  } else if (params.subtotal > 0 && params.subtotal < cfg.minOrderAmount) {
    serviceable = false;
    reason = `Minimum order amount is ₹${cfg.minOrderAmount}. Add ₹${Math.ceil(cfg.minOrderAmount - params.subtotal)} more to proceed.`;
  }

  // Delivery pricing rules:
  // 1. Orders below ₹100 -> below100Charge
  // 2. Orders >= ₹100 and < freeDeliveryThreshold -> above100Charge
  // 3. Orders >= freeDeliveryThreshold -> ₹0
  // 4. Distant surcharge only when radius limit > 0 and distantChargePerKm > 0
  let deliveryCharge = 0;
  if (params.subtotal >= cfg.freeDeliveryThreshold) {
    deliveryCharge = 0;
  } else if (params.subtotal < 100) {
    deliveryCharge = cfg.below100Charge;
  } else {
    deliveryCharge = cfg.above100Charge;
  }

  const standardRadius = Math.max(5, Math.floor(cfg.maxDeliveryDistanceKm * 0.6));
  if (
    !unlimitedPanIndia &&
    serviceable &&
    distanceKm > standardRadius &&
    cfg.distantChargePerKm > 0 &&
    params.subtotal < cfg.freeDeliveryThreshold
  ) {
    const extraKm = Math.ceil(distanceKm - standardRadius);
    deliveryCharge += extraKm * cfg.distantChargePerKm;
  }

  const freeDeliveryRemaining = Math.max(0, Math.round((cfg.freeDeliveryThreshold - params.subtotal) * 100) / 100);
  const expectedDate = new Date(Date.now() + (cfg.estimatedDeliveryDays || 2) * 86_400_000)
    .toISOString()
    .slice(0, 10);

  return {
    serviceable,
    distanceKm,
    deliveryCharge,
    reason,
    freeDeliveryRemaining,
    estimatedDeliveryDate: expectedDate,
    calculationSource,
  };
}

// --- WhatsApp Business Cloud API Notification Engine ---
function buildWhatsAppMessage(order: Order, eventLabel: string): string {
  const productSummary = order.items
    .map((item) => `${item.productName} (${item.variantLabel}) × ${item.quantity}`)
    .join(', ');

  return [
    `Hello ${order.customerName},`,
    '',
    `Update from ${storeState.storeConfig.storeName}: ${eventLabel}`,
    '',
    `Order ID: ${order.orderId}`,
    `Products: ${productSummary}`,
    `Total Amount: ₹${order.totalAmount}`,
    `Payment Status: ${order.paymentStatus}`,
    `Order Status: ${order.orderStatus}`,
    `Expected Delivery: ${order.expectedDeliveryDate}`,
    '',
    'You can track your order anytime in the My Orders section on our website.',
    `Thank you for choosing ${storeState.storeConfig.storeName}!`,
  ].join('\n');
}

function normalizeIndianPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

async function dispatchWhatsAppNotification(order: Order, eventStatus: string): Promise<NotificationLog> {
  const targetPhone = normalizeIndianPhone(order.whatsapp || order.mobile);
  const messageBody = buildWhatsAppMessage(order, eventStatus);
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const apiVersion = process.env.WHATSAPP_API_VERSION || 'v21.0';
  const templateName = `ambika_order_${eventStatus.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

  const log: NotificationLog = {
    logId: `wa_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    orderId: order.orderId,
    customerId: order.customerId,
    recipientPhone: targetPhone,
    templateName,
    eventStatus,
    deliveryStatus: 'Pending Configuration',
    messagePreview: messageBody,
    createdAt: new Date().toISOString(),
  };

  if (!accessToken || !phoneNumberId) {
    log.errorMessage = 'WhatsApp Business API credentials (WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID) not yet configured.';
    storeState.notificationLogs.unshift(log);
    persistStore();
    return log;
  }

  try {
    const waRes = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: targetPhone,
        type: 'text',
        text: { body: messageBody },
      }),
    });

    const waJson = (await waRes.json()) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (waRes.ok && waJson.messages?.[0]?.id) {
      log.deliveryStatus = 'Sent';
      log.providerMessageId = waJson.messages[0].id;
    } else {
      log.deliveryStatus = 'Failed';
      log.errorMessage = waJson.error?.message || `WhatsApp API returned HTTP ${waRes.status}`;
    }
  } catch (err) {
    log.deliveryStatus = 'Failed';
    log.errorMessage = err instanceof Error ? err.message : 'WhatsApp network request failed';
  }

  storeState.notificationLogs.unshift(log);
  persistStore();
  return log;
}

// --- Payment Reconciliation (Idempotent & Atomic) ---
async function reconcileVerifiedPayment(params: {
  orderId: string;
  paymentSessionId?: string;
  gatewayPaymentId: string;
  gatewayOrderId?: string;
  amountPaise: number;
  provider: 'razorpay' | 'cashfree' | 'upi_manual_review';
  verifiedBy: string;
}): Promise<{ ok: boolean; error?: string; statusCode?: number; order?: Order }> {
  const order = storeState.orders[params.orderId];
  if (!order) {
    return { ok: false, error: 'Order not found.', statusCode: 404 };
  }

  const expectedPaise = Math.round(order.totalAmount * 100);
  if (params.amountPaise !== expectedPaise) {
    return {
      ok: false,
      error: `Payment amount mismatch (received ₹${(params.amountPaise / 100).toFixed(2)}, expected ₹${order.totalAmount.toFixed(2)}).`,
      statusCode: 400,
    };
  }

  // Idempotency: if already confirmed with the exact same transaction ID
  if (order.paymentStatus === 'Payment Successful' && order.gatewayPaymentId === params.gatewayPaymentId) {
    return { ok: true, order };
  }

  // Anti-replay: reject transaction IDs already bound to any other order
  const existingOrderForTx = storeState.usedTransactionIds[params.gatewayPaymentId];
  if (existingOrderForTx && existingOrderForTx !== order.orderId) {
    return {
      ok: false,
      error: 'Duplicate transaction ID detected: this payment reference was already applied to another order.',
      statusCode: 409,
    };
  }

  // Verify sufficient stock before confirming
  for (const item of order.items) {
    const product = storeState.products.find((p) => p.id === item.productId);
    if (product) {
      const variant = product.variants.find((v) => v.label === item.variantLabel);
      if (variant && variant.stock < item.quantity) {
        return {
          ok: false,
          error: `Insufficient stock for ${product.name} (${variant.label}).`,
          statusCode: 409,
        };
      }
    }
  }

  // Deduct stock transactionally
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

  const nowIso = new Date().toISOString();
  storeState.usedTransactionIds[params.gatewayPaymentId] = order.orderId;
  order.paymentStatus = 'Payment Successful';
  order.orderStatus = 'Payment Confirmed';
  order.gatewayPaymentId = params.gatewayPaymentId;
  if (params.gatewayOrderId) order.gatewayOrderId = params.gatewayOrderId;
  order.gatewayProvider = params.provider;
  order.updatedAt = nowIso;
  order.statusHistory.push({
    id: `hist_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    orderId: order.orderId,
    status: 'Payment Confirmed',
    note: `Server-verified payment (${params.provider}) · Tx ${params.gatewayPaymentId}`,
    updatedBy: params.verifiedBy,
    timestamp: nowIso,
  });

  if (params.paymentSessionId && storeState.paymentSessions[params.paymentSessionId]) {
    const sess = storeState.paymentSessions[params.paymentSessionId];
    sess.status = 'Payment Successful';
    sess.verifiedAt = Date.now();
    sess.gatewayPaymentId = params.gatewayPaymentId;
  }

  persistStore();
  await dispatchWhatsAppNotification(order, 'Payment Confirmed');
  return { ok: true, order };
}

function getActiveGatewayProvider(): 'razorpay' | 'cashfree' | 'upi_manual_review' {
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) return 'razorpay';
  if (process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY) return 'cashfree';
  return 'upi_manual_review';
}

async function createPaymentSessionForOrder(order: Order): Promise<PaymentSession> {
  const provider = getActiveGatewayProvider();
  const paymentSessionId = `pay_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const amountPaise = Math.round(order.totalAmount * 100);
  const now = Date.now();
  const expiresAt = now + PAYMENT_SESSION_DURATION_MS;
  let gatewayOrderId: string | undefined;

  if (provider === 'razorpay') {
    const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: order.orderId,
        notes: {
          orderId: order.orderId,
          customerId: order.customerId,
          paymentSessionId,
        },
      }),
    });
    const rzpData = (await rzpRes.json()) as { id?: string; error?: { description?: string } };
    if (!rzpRes.ok || !rzpData.id) {
      throw new Error(rzpData.error?.description || 'Failed to create Razorpay order');
    }
    gatewayOrderId = rzpData.id;
  } else if (provider === 'cashfree') {
    const baseUrl =
      process.env.CASHFREE_ENV === 'production'
        ? 'https://api.cashfree.com/pg/orders'
        : 'https://sandbox.cashfree.com/pg/orders';
    const cfRes = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': '2023-08-01',
        'x-client-id': process.env.CASHFREE_APP_ID || '',
        'x-client-secret': process.env.CASHFREE_SECRET_KEY || '',
      },
      body: JSON.stringify({
        order_id: `${order.orderId}_${paymentSessionId.slice(-6)}`,
        order_amount: order.totalAmount,
        order_currency: 'INR',
        customer_details: {
          customer_id: order.customerId,
          customer_name: order.customerName,
          customer_phone: order.mobile.replace(/\D/g, '').slice(-10) || '9999999999',
        },
      }),
    });
    const cfData = (await cfRes.json()) as { order_id?: string; message?: string };
    if (!cfRes.ok || !cfData.order_id) {
      throw new Error(cfData.message || 'Failed to create Cashfree order');
    }
    gatewayOrderId = cfData.order_id;
  }

  const upiId = storeState.storeConfig.upiId || process.env.STORE_UPI_ID || '';
  const payeeName = storeState.storeConfig.upiPayeeName || 'Ambika Store';
  const upiUri = upiId
    ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&tr=${encodeURIComponent(paymentSessionId)}&tn=${encodeURIComponent(`Ambika Store ${order.orderId}`)}&am=${order.totalAmount.toFixed(2)}&cu=INR`
    : '';

  const qrCodeDataUrl = upiUri
    ? await QRCode.toDataURL(upiUri, {
        width: 240,
        margin: 2,
        color: { dark: '#18181B', light: '#FFFFFF' },
      })
    : undefined;

  const session: PaymentSession = {
    paymentSessionId,
    orderId: order.orderId,
    customerId: order.customerId,
    amount: order.totalAmount,
    amountPaise,
    currency: 'INR',
    provider,
    gatewayOrderId,
    upiUri,
    qrCodeDataUrl,
    status: 'Payment Pending',
    expiresAt,
    createdAt: now,
  };

  storeState.paymentSessions[paymentSessionId] = session;
  order.paymentSessionId = paymentSessionId;
  order.gatewayProvider = provider;
  if (gatewayOrderId) order.gatewayOrderId = gatewayOrderId;
  order.paymentStatus = 'Payment Pending';
  order.updatedAt = new Date().toISOString();
  persistStore();

  return session;
}

// --- Express App ---
async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  app.use(
    express.json({
      limit: '1mb',
      verify: (req: AuthenticatedRequest, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'ambika-store',
      gatewayProvider: getActiveGatewayProvider(),
      whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
      googleMapsConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY),
    });
  });

  // Public Store Catalog (strictly omits private costs/margins and secrets)
  app.get('/api/catalog', (_req, res) => {
    const activeCategories = storeState.categories.filter((c) => c.active).sort((a, b) => a.sortOrder - b.sortOrder);
    const activeProducts = storeState.products.filter((p) => p.active);
    res.json({
      categories: activeCategories,
      products: activeProducts,
      storeConfig: storeState.storeConfig,
    });
  });

  // Delivery Serviceability & Charge Calculation
  app.post('/api/delivery/calculate', async (req, res) => {
    try {
      const { address = '', area = '', city = '', state = '', pinCode = '', subtotal = 0 } = req.body as {
        address?: string;
        area?: string;
        city?: string;
        state?: string;
        pinCode?: string;
        subtotal?: number;
      };
      if (!/^[0-9]{6}$/.test(String(pinCode))) {
        res.status(400).json({ error: 'Please enter a valid 6-digit PIN code.' });
        return;
      }
      const estimate = await computeDeliveryEstimate({
        address: String(address).slice(0, 300),
        area: String(area).slice(0, 120),
        city: String(city).slice(0, 100),
        state: String(state).slice(0, 100),
        pinCode: String(pinCode),
        subtotal: Math.max(0, Number(subtotal) || 0),
      });
      res.json(estimate);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to calculate delivery estimate.' });
    }
  });

  // Create Authoritative Order + 90-second UPI Payment Session (Verified Customer ONLY)
  app.post('/api/payments/create-session', requireCustomerAuth, requireVerifiedCustomer, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const body = req.body as {
        items?: Array<{ productId: string; variantLabel: string; quantity: number }>;
        customerName?: string;
        mobile?: string;
        whatsapp?: string;
        deliveryAddress?: string;
        area?: string;
        city?: string;
        state?: string;
        pinCode?: string;
        deliveryInstructions?: string;
      };

      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
        res.status(400).json({ error: 'Cart is empty or invalid.' });
        return;
      }

      const customerName = String(body.customerName || '').trim();
      const mobile = String(body.mobile || '').trim();
      const whatsapp = String(body.whatsapp || mobile).trim();
      const deliveryAddress = String(body.deliveryAddress || '').trim();
      const area = String(body.area || '').trim();
      const city = String(body.city || '').trim();
      const state = String(body.state || '').trim();
      const pinCode = String(body.pinCode || '').trim();
      const deliveryInstructions = String(body.deliveryInstructions || '').trim().slice(0, 300);

      if (!customerName || customerName.length > 120) {
        res.status(400).json({ error: 'Customer full name is required.' });
        return;
      }
      if (!/^[0-9+\-\s]{10,16}$/.test(mobile)) {
        res.status(400).json({ error: 'Valid 10-digit mobile number is required.' });
        return;
      }
      if (!deliveryAddress || !city || !state || !/^[0-9]{6}$/.test(pinCode)) {
        res.status(400).json({ error: 'Complete delivery address, city, state, and 6-digit PIN code are required.' });
        return;
      }

      // Server-authoritative item lookup and pricing (prevents price tampering from browser!)
      const orderItems: OrderItem[] = [];
      let subtotal = 0;

      for (const reqItem of body.items) {
        const qty = Number(reqItem.quantity);
        if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
          res.status(400).json({ error: 'Invalid item quantity.' });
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
            error: `Insufficient stock for ${product.name} (${variant?.label || 'Standard'}). Available: ${availableStock}.`,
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
          variantLabel: variant ? variant.label : 'Standard',
          unitPrice,
          quantity: qty,
          lineTotal,
        });
      }

      subtotal = Math.round(subtotal * 100) / 100;
      const estimate = await computeDeliveryEstimate({
        address: deliveryAddress,
        area,
        city,
        state,
        pinCode,
        subtotal,
      });

      if (!estimate.serviceable) {
        res.status(400).json({ error: estimate.reason, deliveryEstimate: estimate });
        return;
      }

      const discount = 0;
      const totalAmount = Math.round((subtotal + estimate.deliveryCharge - discount) * 100) / 100;
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const orderId = `AMB-${dateStr}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const nowIso = new Date().toISOString();

      const order: Order = {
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
        paymentMethod: 'UPI',
        paymentStatus: 'Payment Pending',
        orderStatus: 'Order Placed',
        expectedDeliveryDate: estimate.estimatedDeliveryDate,
        statusHistory: [
          {
            id: `hist_${Date.now()}`,
            orderId,
            status: 'Order Placed',
            note: 'Order created and awaiting verified UPI payment.',
            updatedBy: user.uid,
            timestamp: nowIso,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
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
        upiConfigured: Boolean(storeState.storeConfig.upiId || process.env.STORE_UPI_ID),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to initiate payment session.' });
    }
  });

  // Recreate a fresh 90-second UPI Payment Session on an unpaid existing order
  app.post('/api/payments/recreate-session', resolveCustomerOrAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user;
      const isAdmin = isVerifiedAdminRequest(req);
      const { orderId } = req.body as { orderId?: string };
      const order = orderId ? storeState.orders[orderId] : undefined;
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (!isAdmin && (!user || order.customerId !== user.uid)) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
      }
      if (order.paymentStatus === 'Payment Successful') {
        res.status(409).json({ error: 'Payment for this order is already verified and successful.' });
        return;
      }
      if (order.orderStatus === 'Cancelled') {
        res.status(400).json({ error: 'Cancelled orders cannot start a new payment session.' });
        return;
      }

      const paymentSession = await createPaymentSessionForOrder(order);
      res.json({
        order,
        paymentSession,
        gatewayPublicKey: process.env.RAZORPAY_KEY_ID || null,
        upiConfigured: Boolean(storeState.storeConfig.upiId || process.env.STORE_UPI_ID),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to recreate payment session.' });
    }
  });

  // Poll live Payment Session status (handles 90s expiry & delayed webhook reconciliation)
  app.get('/api/payments/status/:paymentSessionId', resolveCustomerOrAdmin, (req: AuthenticatedRequest, res) => {
    const user = req.user;
    const isAdmin = isVerifiedAdminRequest(req);
    const session = storeState.paymentSessions[req.params.paymentSessionId];
    if (!session) {
      res.status(404).json({ error: 'Payment session not found.' });
      return;
    }
    if (!isAdmin && (!user || session.customerId !== user.uid)) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const order = storeState.orders[session.orderId];
    const now = Date.now();
    // Important: Do NOT overwrite an already verified successful payment as expired
    if (session.status === 'Payment Pending' && now > session.expiresAt) {
      session.status = 'Payment Expired';
      if (order && order.paymentStatus === 'Payment Pending') {
        order.paymentStatus = 'Payment Expired';
        order.updatedAt = new Date().toISOString();
      }
      persistStore();
    }
    res.json({
      paymentSession: session,
      order,
      remainingSeconds: Math.max(0, Math.ceil((session.expiresAt - now) / 1000)),
    });
  });

  // Server-Side Payment Gateway Verification (Razorpay / Cashfree)
  app.post('/api/payments/verify-gateway', resolveCustomerOrAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user;
      const isAdmin = isVerifiedAdminRequest(req);
      const { orderId, paymentSessionId, gatewayOrderId, gatewayPaymentId, gatewaySignature } = req.body as {
        orderId?: string;
        paymentSessionId?: string;
        gatewayOrderId?: string;
        gatewayPaymentId?: string;
        gatewaySignature?: string;
      };

      if (!orderId || !paymentSessionId || !gatewayPaymentId) {
        res.status(400).json({ error: 'Missing required payment verification fields.' });
        return;
      }

      const order = storeState.orders[orderId];
      const session = storeState.paymentSessions[paymentSessionId];
      if (!order || !session || session.orderId !== order.orderId) {
        res.status(404).json({ error: 'Order or payment session not found.' });
        return;
      }
      if (!isAdmin && (!user || order.customerId !== user.uid)) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
      }

      if (session.provider === 'razorpay') {
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        const keyId = process.env.RAZORPAY_KEY_ID;
        if (!keySecret || !keyId || !gatewayOrderId || !gatewaySignature) {
          res.status(400).json({ error: 'Razorpay credentials or signature missing.' });
          return;
        }
        const expectedSig = crypto
          .createHmac('sha256', keySecret)
          .update(`${gatewayOrderId}|${gatewayPaymentId}`)
          .digest('hex');

        const sigBuf = Buffer.from(gatewaySignature, 'utf8');
        const expBuf = Buffer.from(expectedSig, 'utf8');
        if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
          order.paymentStatus = 'Payment Failed';
          persistStore();
          res.status(400).json({ error: 'Invalid payment signature. Order remains unconfirmed.' });
          return;
        }

        // Authoritative Razorpay server-to-server check
        const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const rzpCheck = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(gatewayPaymentId)}`, {
          headers: { Authorization: `Basic ${auth}` },
        });
        const rzpPayment = (await rzpCheck.json()) as {
          id?: string;
          status?: string;
          amount?: number;
          order_id?: string;
          currency?: string;
        };
        if (
          !rzpCheck.ok ||
          rzpPayment.status !== 'captured' ||
          rzpPayment.order_id !== session.gatewayOrderId ||
          rzpPayment.currency !== 'INR' ||
          typeof rzpPayment.amount !== 'number'
        ) {
          res.status(400).json({ error: `Gateway reported payment status "${rzpPayment.status || 'unknown'}". Order not confirmed.` });
          return;
        }

        const result = await reconcileVerifiedPayment({
          orderId: order.orderId,
          paymentSessionId,
          gatewayPaymentId,
          gatewayOrderId,
          amountPaise: rzpPayment.amount,
          provider: 'razorpay',
          verifiedBy: 'gateway-razorpay-api',
        });
        if (!result.ok) {
          res.status(result.statusCode || 400).json({ error: result.error });
          return;
        }
        res.json({ verified: true, order: result.order });
        return;
      }

      if (session.provider === 'cashfree') {
        const appId = process.env.CASHFREE_APP_ID;
        const secretKey = process.env.CASHFREE_SECRET_KEY;
        if (!appId || !secretKey || !session.gatewayOrderId) {
          res.status(400).json({ error: 'Cashfree gateway credentials not configured.' });
          return;
        }
        const baseUrl =
          process.env.CASHFREE_ENV === 'production'
            ? `https://api.cashfree.com/pg/orders/${encodeURIComponent(session.gatewayOrderId)}/payments`
            : `https://sandbox.cashfree.com/pg/orders/${encodeURIComponent(session.gatewayOrderId)}/payments`;
        const cfRes = await fetch(baseUrl, {
          headers: {
            'x-api-version': '2023-08-01',
            'x-client-id': appId,
            'x-client-secret': secretKey,
          },
        });
        const cfPayments = (await cfRes.json()) as Array<{
          cf_payment_id?: string | number;
          payment_status?: string;
          payment_amount?: number;
          payment_currency?: string;
        }>;
        const paid = Array.isArray(cfPayments)
          ? cfPayments.find((p) => p.payment_status === 'SUCCESS' && p.payment_currency === 'INR')
          : undefined;
        if (!cfRes.ok || !paid || typeof paid.payment_amount !== 'number') {
          res.status(400).json({ error: 'Cashfree has not confirmed payment capture yet.' });
          return;
        }

        const result = await reconcileVerifiedPayment({
          orderId: order.orderId,
          paymentSessionId,
          gatewayPaymentId: String(paid.cf_payment_id || gatewayPaymentId),
          gatewayOrderId: session.gatewayOrderId,
          amountPaise: Math.round(paid.payment_amount * 100),
          provider: 'cashfree',
          verifiedBy: 'gateway-cashfree-api',
        });
        if (!result.ok) {
          res.status(result.statusCode || 400).json({ error: result.error });
          return;
        }
        res.json({ verified: true, order: result.order });
        return;
      }

      res.status(400).json({
        error:
          'Automated payment gateway credentials (Razorpay / Cashfree) are not configured on the server. Payment cannot be auto-confirmed.',
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Payment verification failed.' });
    }
  });

  // Manual UTR Submission (CRITICAL SECURITY: NEVER confirms payment automatically!)
  app.post('/api/payments/submit-utr', resolveCustomerOrAdmin, (req: AuthenticatedRequest, res) => {
    const user = req.user;
    const isAdmin = isVerifiedAdminRequest(req);
    const { orderId, paymentSessionId, utr } = req.body as {
      orderId?: string;
      paymentSessionId?: string;
      utr?: string;
    };

    const order = orderId ? storeState.orders[orderId] : undefined;
    const session = paymentSessionId ? storeState.paymentSessions[paymentSessionId] : undefined;
    if (!order || !session || session.orderId !== order.orderId) {
      res.status(404).json({ error: 'Order or payment session not found.' });
      return;
    }
    if (!isAdmin && (!user || order.customerId !== user.uid)) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (order.paymentStatus === 'Payment Successful') {
      res.status(409).json({ error: 'Order payment is already verified.' });
      return;
    }

    const cleanUtr = String(utr || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{10,24}$/.test(cleanUtr)) {
      res.status(400).json({ error: 'Invalid UTR format. Enter a valid 10–24 character alphanumeric UPI reference number.' });
      return;
    }

    // Strict Anti-Replay Check across all orders
    const existingOrderForUtr = storeState.usedTransactionIds[cleanUtr];
    if (existingOrderForUtr && existingOrderForUtr !== order.orderId) {
      res.status(409).json({
        error: 'Duplicate UTR rejected: this transaction reference has already been submitted for another order.',
      });
      return;
    }

    // Record UTR as pending verification ONLY — NEVER confirm!
    storeState.usedTransactionIds[cleanUtr] = order.orderId;
    order.utrReference = cleanUtr;
    order.paymentStatus = 'Payment Verification Required';
    order.updatedAt = new Date().toISOString();
    order.statusHistory.push({
      id: `hist_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      orderId: order.orderId,
      status: 'Order Placed',
      note: `UTR ${cleanUtr} submitted for verification. Awaiting gateway webhook or store owner bank confirmation.`,
      updatedBy: user?.uid || req.admin?.adminId || 'customer',
      timestamp: order.updatedAt,
    });

    session.status = 'Payment Verification Required';
    session.utrSubmitted = cleanUtr;
    persistStore();

    res.status(202).json({
      confirmed: false,
      paymentStatus: 'Payment Verification Required',
      order,
      message:
        'UTR recorded for verification. Your order will only be confirmed once our payment gateway webhook or store owner verifies the credit in our bank/UPI account.',
    });
  });

  // Razorpay Webhook (HMAC-SHA256 Verified & Idempotent)
  app.post('/api/webhooks/razorpay', async (req: AuthenticatedRequest, res) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const eventId = String(req.headers['x-razorpay-event-id'] || '');
    if (!webhookSecret || !signature || !req.rawBody) {
      res.status(400).json({ error: 'Webhook secret or signature missing.' });
      return;
    }

    const expected = crypto.createHmac('sha256', webhookSecret).update(req.rawBody).digest('hex');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: 'Invalid Razorpay webhook signature.' });
      return;
    }

    if (eventId && storeState.webhookEventIds[eventId]) {
      res.json({ ok: true, deduplicated: true });
      return;
    }

    const payload = req.body as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            status?: string;
            notes?: { orderId?: string; paymentSessionId?: string };
          };
        };
      };
    };

    if (payload.event === 'payment.captured' || payload.event === 'order.paid') {
      const entity = payload.payload?.payment?.entity;
      const orderId = entity?.notes?.orderId;
      if (entity?.id && typeof entity.amount === 'number' && orderId) {
        const result = await reconcileVerifiedPayment({
          orderId,
          paymentSessionId: entity.notes?.paymentSessionId,
          gatewayPaymentId: entity.id,
          gatewayOrderId: entity.order_id,
          amountPaise: entity.amount,
          provider: 'razorpay',
          verifiedBy: 'webhook-razorpay',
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

  // Cashfree Webhook (HMAC-SHA256 Verified & Idempotent)
  app.post('/api/webhooks/cashfree', async (req: AuthenticatedRequest, res) => {
    const secret = process.env.CASHFREE_SECRET_KEY;
    const signature = String(req.headers['x-webhook-signature'] || '');
    const timestamp = String(req.headers['x-webhook-timestamp'] || '');
    if (!secret || !signature || !timestamp || !req.rawBody) {
      res.status(400).json({ error: 'Cashfree webhook headers or secret missing.' });
      return;
    }

    const signedPayload = `${timestamp}${req.rawBody.toString('utf8')}`;
    const expected = crypto.createHmac('sha256', secret).update(signedPayload).digest('base64');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: 'Invalid Cashfree webhook signature.' });
      return;
    }

    const body = req.body as {
      type?: string;
      data?: {
        order?: { order_id?: string };
        payment?: { cf_payment_id?: string | number; payment_amount?: number; payment_status?: string };
      };
    };

    if (body.type === 'PAYMENT_SUCCESS_WEBHOOK' && body.data?.payment?.payment_status === 'SUCCESS') {
      const cfOrderId = body.data.order?.order_id || '';
      const matchedOrder = Object.values(storeState.orders).find((o) => o.gatewayOrderId === cfOrderId);
      if (matchedOrder && typeof body.data.payment.payment_amount === 'number') {
        const result = await reconcileVerifiedPayment({
          orderId: matchedOrder.orderId,
          paymentSessionId: matchedOrder.paymentSessionId,
          gatewayPaymentId: String(body.data.payment.cf_payment_id || cfOrderId),
          gatewayOrderId: cfOrderId,
          amountPaise: Math.round(body.data.payment.payment_amount * 100),
          provider: 'cashfree',
          verifiedBy: 'webhook-cashfree',
        });
        if (!result.ok) {
          res.status(result.statusCode || 400).json({ error: result.error });
          return;
        }
      }
    }
    res.json({ ok: true });
  });

  // ============================================================================
  // CUSTOMER ACCOUNT, ADDRESSES, PAYMENTS & ISOLATED ORDER APIS
  // ============================================================================
  app.post('/api/customer/auth/session', requireCustomerAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { fullName, mobileNumber } = req.body as { fullName?: string; mobileNumber?: string };
    const cust = storeState.customers[user.uid];
    const nowIso = new Date().toISOString();
    if (cust) {
      if (fullName && fullName.trim()) cust.fullName = fullName.trim().slice(0, 120);
      if (mobileNumber && /^[0-9+\-\s]{10,20}$/.test(mobileNumber.trim())) {
        cust.mobileNumber = mobileNumber.trim();
        if (!cust.whatsappNumber) cust.whatsappNumber = mobileNumber.trim();
      }
      cust.emailVerified = user.emailVerified;
      cust.lastLoginAt = nowIso;
    }

    const sessionId = `csess_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    storeState.customerSessions[sessionId] = {
      sessionId,
      customerId: user.uid,
      email: user.email,
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    };
    persistStore();
    res.json({
      role: 'CUSTOMER',
      sessionId,
      customer: storeState.customers[user.uid],
    });
  });

  app.post('/api/customer/auth/logout', requireCustomerAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    for (const [sid, sess] of Object.entries(storeState.customerSessions)) {
      if (sess.customerId === uid) delete storeState.customerSessions[sid];
    }
    persistStore();
    res.json({ ok: true });
  });

  app.get('/api/customer/profile', requireCustomerAuth, (req: AuthenticatedRequest, res) => {
    const cust = storeState.customers[req.user!.uid];
    res.json({
      role: 'CUSTOMER',
      customer: cust,
    });
  });

  app.put('/api/customer/profile', requireCustomerAuth, requireVerifiedCustomer, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const cust = storeState.customers[uid];
    if (!cust) {
      res.status(404).json({ error: 'Customer profile not found.' });
      return;
    }
    const { fullName, mobileNumber, whatsappNumber } = req.body as {
      fullName?: string;
      mobileNumber?: string;
      whatsappNumber?: string;
    };
    if (fullName && fullName.trim()) cust.fullName = fullName.trim().slice(0, 120);
    if (typeof mobileNumber === 'string') cust.mobileNumber = mobileNumber.trim().slice(0, 20);
    if (typeof whatsappNumber === 'string') cust.whatsappNumber = whatsappNumber.trim().slice(0, 20);
    persistStore();
    res.json({ customer: cust });
  });

  app.post('/api/customer/addresses', requireCustomerAuth, requireVerifiedCustomer, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const cust = storeState.customers[uid];
    if (!cust) {
      res.status(404).json({ error: 'Customer record not found.' });
      return;
    }
    const body = req.body as Partial<CustomerAddress>;
    if (!body.address?.trim() || !body.city?.trim() || !body.state?.trim() || !/^[0-9]{6}$/.test(String(body.pinCode || ''))) {
      res.status(400).json({ error: 'Complete address, city, state, and 6-digit PIN code are required.' });
      return;
    }
    const addrId = body.id && cust.addresses.some((a) => a.id === body.id)
      ? body.id
      : `addr_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    const isDefault = Boolean(body.isDefault) || cust.addresses.length === 0;
    const nextAddr: CustomerAddress = {
      id: addrId,
      label: String(body.label || 'Home').trim().slice(0, 40),
      fullName: String(body.fullName || cust.fullName).trim().slice(0, 120),
      mobile: String(body.mobile || cust.mobileNumber).trim().slice(0, 20),
      whatsapp: String(body.whatsapp || cust.whatsappNumber || body.mobile || cust.mobileNumber).trim().slice(0, 20),
      address: body.address.trim().slice(0, 300),
      area: String(body.area || '').trim().slice(0, 120),
      city: body.city.trim().slice(0, 100),
      state: body.state.trim().slice(0, 100),
      pinCode: String(body.pinCode),
      isDefault,
      updatedAt: new Date().toISOString(),
    };
    const filtered = cust.addresses.filter((a) => a.id !== addrId).map((a) => (isDefault ? { ...a, isDefault: false } : a));
    cust.addresses = [nextAddr, ...filtered].slice(0, 10);
    persistStore();
    res.json({ addresses: cust.addresses });
  });

  app.delete('/api/customer/addresses/:addressId', requireCustomerAuth, requireVerifiedCustomer, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const cust = storeState.customers[uid];
    if (!cust) {
      res.status(404).json({ error: 'Customer record not found.' });
      return;
    }
    cust.addresses = cust.addresses.filter((a) => a.id !== req.params.addressId);
    if (cust.addresses.length > 0 && !cust.addresses.some((a) => a.isDefault)) {
      cust.addresses[0].isDefault = true;
    }
    persistStore();
    res.json({ addresses: cust.addresses });
  });

  app.get('/api/customer/payments', requireCustomerAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const payments = Object.values(storeState.orders)
      .filter((o) => o.customerId === uid)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((o) => ({
        orderId: o.orderId,
        amount: o.totalAmount,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        gatewayProvider: o.gatewayProvider || 'upi_manual_review',
        transactionRef: o.gatewayPaymentId || o.utrReference || null,
        refundStatus: o.refundStatus || 'None',
        refundAmount: o.refundAmount || 0,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
      }));
    res.json({ payments });
  });

  // Customer Order Endpoints (strictly isolated to req.user.uid)
  app.get('/api/orders/my', requireCustomerAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const myOrders = Object.values(storeState.orders)
      .filter((o) => o.customerId === uid)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ orders: myOrders });
  });

  app.get('/api/orders/:orderId', resolveCustomerOrAdmin, (req: AuthenticatedRequest, res) => {
    const order = storeState.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!isVerifiedAdminRequest(req) && (!req.user || order.customerId !== req.user.uid)) {
      res.status(403).json({ error: 'Forbidden: You can only view your own orders.' });
      return;
    }
    res.json({ order });
  });

  app.post('/api/orders/:orderId/cancel', resolveCustomerOrAdmin, async (req: AuthenticatedRequest, res) => {
    const order = storeState.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!isVerifiedAdminRequest(req) && (!req.user || order.customerId !== req.user.uid)) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (order.orderStatus !== 'Order Placed' || order.paymentStatus === 'Payment Successful') {
      res.status(400).json({ error: 'Confirmed or dispatched orders must be cancelled through store support.' });
      return;
    }
    const nowIso = new Date().toISOString();
    order.orderStatus = 'Cancelled';
    order.updatedAt = nowIso;
    order.statusHistory.push({
      id: `hist_${Date.now()}`,
      orderId: order.orderId,
      status: 'Cancelled',
      note: 'Cancelled by customer prior to payment confirmation.',
      updatedBy: req.user?.uid || req.admin?.adminId || 'user',
      timestamp: nowIso,
    });
    persistStore();
    await dispatchWhatsAppNotification(order, 'Cancelled');
    res.json({ order });
  });

  // ============================================================================
  // OWNER ADMIN AUTHENTICATION, INITIAL SETUP, MANDATORY 2FA & PASSWORD RESET
  // ============================================================================
  app.get('/api/admin/auth/status', (_req, res) => {
    const initialized = Object.keys(storeState.ownerAdmins).length > 0;
    res.json({
      initialized,
      emailServiceConfigured: isEmailServiceConfigured(),
      setupOpen: !initialized,
    });
  });

  app.get('/api/admin/auth/me', (req: AuthenticatedRequest, res) => {
    const resolved = getAuthenticatedAdminFromCookie(req);
    if (!resolved) {
      res.json({ authenticated: false, admin: null });
      return;
    }
    res.json({
      authenticated: true,
      role: 'OWNER_ADMIN',
      admin: toAdminPublicProfile(resolved.admin),
      currentSessionId: resolved.session.sessionId,
    });
  });

  // Initial Setup Step 1: Request Email OTP (locked permanently once first admin exists)
  app.post('/api/admin/auth/setup/request-email-otp', async (req, res) => {
    if (Object.keys(storeState.ownerAdmins).length > 0) {
      res.status(403).json({ error: 'Initial admin setup is disabled. An owner account already exists.' });
      return;
    }
    const meta = extractRequestMeta(req);
    const rl = checkRateLimit(`setup_otp:${meta.ipAddress}`, 5, 15 * 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many setup OTP requests. Retry in ${rl.retryAfterSec}s.` });
      return;
    }
    const email = String((req.body as { email?: string }).email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid official email address.' });
      return;
    }

    const existingOtp = Object.values(storeState.adminOtps).find(
      (o) => o.purpose === 'setup_email' && o.targetEmail === email && !o.used && Date.now() < o.expiresAt
    );
    if (existingOtp && Date.now() - existingOtp.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - existingOtp.lastSentAt)) / 1000);
      res.status(429).json({ error: `Please wait ${waitSec}s before requesting another OTP.` });
      return;
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const otpId = `otp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    for (const o of Object.values(storeState.adminOtps)) {
      if (o.purpose === 'setup_email' && o.targetEmail === email) o.used = true;
    }
    storeState.adminOtps[otpId] = {
      id: otpId,
      purpose: 'setup_email',
      targetEmail: email,
      otpHash: hmacOtpHash(salt, otpCode),
      salt,
      expiresAt: Date.now() + ADMIN_OTP_TTL_MS,
      attempts: 0,
      lastSentAt: Date.now(),
      used: false,
    };

    const emailRes = await sendSecurityEmail({
      to: email,
      subject: 'Ambika Store — Owner Setup Email Verification Code',
      text: `Your Ambika Store owner administrator setup verification code is: ${otpCode}. It expires in 5 minutes.`,
      html: `<p>Your <strong>Ambika Store</strong> Owner Administrator setup verification code is:</p><h2 style="letter-spacing:4px;">${otpCode}</h2><p>This code expires in 5 minutes. Never share it with anyone.</p>`,
    });

    if (!emailRes.sent) {
      delete storeState.adminOtps[otpId];
      persistStore();
      res.status(503).json({
        error: emailRes.error || 'Email service not configured.',
        canUseGoogleEmailProof: Boolean(adminApp),
      });
      return;
    }

    persistStore();
    res.json({ sent: true, maskedEmail: maskEmail(email) });
  });

  // Initial Setup Step 2: Verify Official Email Ownership (via Email OTP OR verified Google token) & provision TOTP QR
  app.post('/api/admin/auth/setup/verify-email', async (req, res) => {
    if (Object.keys(storeState.ownerAdmins).length > 0) {
      res.status(403).json({ error: 'Initial admin setup is disabled. An owner account already exists.' });
      return;
    }
    const meta = extractRequestMeta(req);
    const rl = checkRateLimit(`setup_verify:${meta.ipAddress}`, 10, 15 * 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many attempts. Retry in ${rl.retryAfterSec}s.` });
      return;
    }
    const { email, otp, googleIdToken } = req.body as { email?: string; otp?: string; googleIdToken?: string };
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }

    let verified = false;
    if (googleIdToken) {
      if (!adminApp) {
        res.status(503).json({ error: 'Google verification service unavailable.' });
        return;
      }
      try {
        const decoded = await getAuth(adminApp).verifyIdToken(googleIdToken);
        if (decoded.email_verified && (decoded.email || '').toLowerCase() === cleanEmail) {
          verified = true;
        } else {
          res.status(400).json({ error: 'Google account email does not match or is not verified.' });
          return;
        }
      } catch {
        res.status(401).json({ error: 'Invalid Google verification proof.' });
        return;
      }
    } else if (otp) {
      const otpRec = Object.values(storeState.adminOtps)
        .filter((o) => o.purpose === 'setup_email' && o.targetEmail === cleanEmail && !o.used)
        .sort((a, b) => b.lastSentAt - a.lastSentAt)[0];
      if (!otpRec) {
        res.status(400).json({ error: 'No active setup OTP found for this email. Request a new code.' });
        return;
      }
      if (Date.now() > otpRec.expiresAt) {
        otpRec.used = true;
        persistStore();
        res.status(400).json({ error: 'OTP has expired. Request a new code.' });
        return;
      }
      otpRec.attempts += 1;
      if (otpRec.attempts > MAX_OTP_ATTEMPTS) {
        otpRec.used = true;
        persistStore();
        res.status(429).json({ error: 'Maximum OTP attempts exceeded. Request a new code.' });
        return;
      }
      if (!verifyOtpHash(otpRec.salt, String(otp).trim(), otpRec.otpHash)) {
        persistStore();
        res.status(400).json({ error: 'Incorrect verification OTP.' });
        return;
      }
      otpRec.used = true;
      verified = true;
    } else {
      res.status(400).json({ error: 'Provide either the email verification OTP or Google email verification.' });
      return;
    }

    if (!verified) {
      res.status(400).json({ error: 'Email verification failed.' });
      return;
    }

    const rawProof = crypto.randomBytes(32).toString('hex');
    const proofId = `sp_${Date.now()}`;
    const totpSecret = generateTotpSecret();
    storeState.setupProofs[proofId] = {
      tokenHash: sha256Hex(rawProof),
      email: cleanEmail,
      totpSecret,
      expiresAt: Date.now() + 15 * 60_000,
    };
    persistStore();

    const qr = await generateTotpQrDataUrl('owner', totpSecret);
    appendSecureCookie(res, req, 'ambika_admin_setup', rawProof, 900);
    res.json({
      emailVerified: true,
      verifiedEmail: cleanEmail,
      totpQrDataUrl: qr.qrDataUrl,
      totpManualKey: totpSecret,
    });
  });

  // Initial Setup Step 3: Save Admin ID, Strong Password (bcrypt), Mandatory 2FA Verification & Lock Setup
  app.post('/api/admin/auth/setup/complete', async (req, res) => {
    if (Object.keys(storeState.ownerAdmins).length > 0) {
      res.status(403).json({ error: 'Initial admin setup is permanently locked.' });
      return;
    }
    const cookies = parseCookies(req);
    const rawProof = cookies['ambika_admin_setup'];
    if (!rawProof) {
      res.status(401).json({ error: 'Email verification proof missing or expired. Restart initial setup.' });
      return;
    }
    const proofEntry = Object.entries(storeState.setupProofs).find(
      ([, p]) => p.tokenHash === sha256Hex(rawProof) && Date.now() < p.expiresAt
    );
    if (!proofEntry) {
      res.status(401).json({ error: 'Email verification session expired. Please verify your email again.' });
      return;
    }

    const [proofId, proof] = proofEntry;
    const { username, password, confirmPassword, totpCode } = req.body as {
      username?: string;
      password?: string;
      confirmPassword?: string;
      totpCode?: string;
    };

    const cleanUsername = String(username || '').trim();
    const uCheck = validateAdminUsername(cleanUsername);
    if (!uCheck.valid) {
      res.status(400).json({ error: uCheck.error });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Password and confirm password do not match.' });
      return;
    }
    const pCheck = validateStrongPassword(String(password || ''), cleanUsername);
    if (!pCheck.valid) {
      res.status(400).json({ error: pCheck.error });
      return;
    }

    const adminId = `admin_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    if (!verifyTotpToken(proof.totpSecret, String(totpCode || ''), adminId, storeState.usedTotpWindows)) {
      res.status(400).json({
        error: 'Invalid Authenticator 6-digit code. Scan the QR code with Google Authenticator / Authy and enter the current 6-digit code.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const passwordHash = await hashAdminPassword(String(password));
    const adminRec: OwnerAdminDbRecord = {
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
      lastLogin: nowIso,
    };

    storeState.ownerAdmins[adminId] = adminRec;
    storeState.userRoles[adminId] = {
      userId: adminId,
      role: 'OWNER_ADMIN',
      assignedBy: 'initial-owner-setup',
      createdAt: nowIso,
    };
    delete storeState.setupProofs[proofId];
    clearSecureCookie(res, req, 'ambika_admin_setup');

    const meta = extractRequestMeta(req);
    const rawSid = crypto.randomBytes(32).toString('hex');
    const sessionId = `asess_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    storeState.adminSessions[sessionId] = {
      sessionId,
      adminId,
      username: adminRec.username,
      tokenHash: sha256Hex(rawSid),
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_MS).toISOString(),
      lastActiveAt: nowIso,
    };

    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: 'SUCCESS',
      eventType: 'INITIAL_ADMIN_CREATED',
      details: `Owner administrator account "${cleanUsername}" initialized with mandatory 2FA.`,
    });

    persistStore();
    appendSecureCookie(res, req, ADMIN_SESSION_COOKIE, rawSid, ADMIN_SESSION_TTL_MS / 1000);
    res.status(201).json({
      authenticated: true,
      role: 'OWNER_ADMIN',
      admin: toAdminPublicProfile(adminRec),
    });
  });

  // Owner Admin Step 1 Login (Validates Admin ID + Password; checks trusted device or issues 2FA Challenge)
  app.post('/api/admin/auth/login', async (req, res) => {
    const meta = extractRequestMeta(req);
    const { username, password } = req.body as { username?: string; password?: string };
    const cleanUser = String(username || '').trim().toLowerCase();

    const rlIp = checkRateLimit(`admin_login_ip:${meta.ipAddress}`, 10, 15 * 60_000);
    const rlUser = checkRateLimit(`admin_login_user:${cleanUser}`, 6, 15 * 60_000);
    if (!rlIp.allowed || !rlUser.allowed) {
      appendSecurityLog(storeState.adminSecurityLogs, {
        adminId: cleanUser || 'unknown',
        deviceInformation: meta.deviceInformation,
        ipAddress: meta.ipAddress,
        verificationStatus: 'LOCKED',
        eventType: 'LOGIN_RATE_LIMITED',
        details: 'Too many failed login attempts blocked.',
      });
      persistStore();
      res.status(429).json({
        error: `Too many login attempts. Please wait ${Math.max(rlIp.retryAfterSec, rlUser.retryAfterSec)}s before trying again.`,
      });
      return;
    }

    const admin = Object.values(storeState.ownerAdmins).find((a) => a.usernameLower === cleanUser);
    const passwordOk = admin ? await verifyAdminPassword(String(password || ''), admin.passwordHash) : false;

    if (!admin || !passwordOk) {
      appendSecurityLog(storeState.adminSecurityLogs, {
        adminId: admin?.adminId || cleanUser || 'unknown',
        deviceInformation: meta.deviceInformation,
        ipAddress: meta.ipAddress,
        verificationStatus: 'FAILED',
        eventType: 'INVALID_CREDENTIALS',
        details: 'Rejected incorrect Admin ID or password.',
      });
      persistStore();
      res.status(401).json({ error: 'Invalid Admin ID or password.' });
      return;
    }

    // Check Trusted Device cookie (bound to User-Agent fingerprint)
    const cookies = parseCookies(req);
    const rawTrusted = cookies[ADMIN_TRUSTED_COOKIE];
    if (rawTrusted) {
      const td = Object.values(storeState.adminTrustedDevices).find(
        (d) =>
          d.adminId === admin.adminId &&
          d.tokenHash === sha256Hex(rawTrusted) &&
          d.uaHash === meta.uaHash &&
          Date.now() < new Date(d.expiresAt).getTime()
      );
      if (td) {
        const nowIso = new Date().toISOString();
        const rawSid = crypto.randomBytes(32).toString('hex');
        const sessionId = `asess_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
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
          lastActiveAt: nowIso,
        };
        appendSecurityLog(storeState.adminSecurityLogs, {
          adminId: admin.adminId,
          deviceInformation: meta.deviceInformation,
          ipAddress: meta.ipAddress,
          verificationStatus: 'SUCCESS',
          eventType: 'LOGIN_TRUSTED_DEVICE',
          details: 'Admin logged in using verified trusted device token.',
        });
        persistStore();
        appendSecureCookie(res, req, ADMIN_SESSION_COOKIE, rawSid, ADMIN_SESSION_TTL_MS / 1000);
        res.json({
          requiresTwoFactor: false,
          authenticated: true,
          role: 'OWNER_ADMIN',
          admin: toAdminPublicProfile(admin),
        });
        return;
      }
    }

    // Require Mandatory 2FA Verification on unrecognized/new devices
    const rawChallenge = crypto.randomBytes(32).toString('hex');
    const challengeId = `ch_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    storeState.adminPreAuthChallenges[challengeId] = {
      challengeId,
      tokenHash: sha256Hex(rawChallenge),
      adminId: admin.adminId,
      username: admin.username,
      registeredEmail: admin.registeredEmail,
      expiresAt: Date.now() + ADMIN_CHALLENGE_TTL_MS,
      attempts: 0,
      used: false,
    };

    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: 'PENDING_2FA',
      eventType: 'PASSWORD_VERIFIED_2FA_REQUIRED',
      details: 'Primary password verified; awaiting mandatory Two-Step Verification.',
    });
    persistStore();

    appendSecureCookie(res, req, ADMIN_CHALLENGE_COOKIE, rawChallenge, ADMIN_CHALLENGE_TTL_MS / 1000);
    res.json({
      requiresTwoFactor: true,
      methods: {
        totp: admin.totpEnabled,
        emailOtp: isEmailServiceConfigured(),
      },
      maskedEmail: maskEmail(admin.registeredEmail),
    });
  });

  // Owner Admin 2FA: Request Email OTP (Rate-Limited, Never Returned in Frontend)
  app.post('/api/admin/auth/2fa/send-email-otp', async (req, res) => {
    const cookies = parseCookies(req);
    const rawChallenge = cookies[ADMIN_CHALLENGE_COOKIE];
    if (!rawChallenge) {
      res.status(401).json({ error: 'Two-step verification challenge expired. Please log in again.' });
      return;
    }
    const challenge = Object.values(storeState.adminPreAuthChallenges).find(
      (c) => c.tokenHash === sha256Hex(rawChallenge) && !c.used && Date.now() < c.expiresAt
    );
    if (!challenge) {
      res.status(401).json({ error: 'Invalid or expired 2FA session. Start login again.' });
      return;
    }

    const recentOtp = Object.values(storeState.adminOtps).find(
      (o) => o.purpose === 'login_2fa' && o.adminId === challenge.adminId && !o.used && Date.now() < o.expiresAt
    );
    if (recentOtp && Date.now() - recentOtp.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - recentOtp.lastSentAt)) / 1000);
      res.status(429).json({ error: `Please wait ${waitSec}s before resending the OTP.` });
      return;
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const otpId = `otp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    for (const o of Object.values(storeState.adminOtps)) {
      if (o.purpose === 'login_2fa' && o.adminId === challenge.adminId) o.used = true;
    }
    storeState.adminOtps[otpId] = {
      id: otpId,
      purpose: 'login_2fa',
      targetEmail: challenge.registeredEmail,
      adminId: challenge.adminId,
      otpHash: hmacOtpHash(salt, otpCode),
      salt,
      expiresAt: Date.now() + ADMIN_OTP_TTL_MS,
      attempts: 0,
      lastSentAt: Date.now(),
      used: false,
    };

    const emailRes = await sendSecurityEmail({
      to: challenge.registeredEmail,
      subject: 'Ambika Store Admin — Two-Step Verification Code',
      text: `Your Ambika Store Owner Admin login OTP is: ${otpCode}. Valid for 5 minutes.`,
      html: `<p>Your <strong>Ambika Store</strong> Owner Administrator 2FA code is:</p><h2 style="letter-spacing:4px;">${otpCode}</h2><p>Valid for 5 minutes. If you did not initiate this login, reset your password immediately.</p>`,
    });

    if (!emailRes.sent) {
      delete storeState.adminOtps[otpId];
      persistStore();
      res.status(503).json({
        error: emailRes.error || 'Email service not configured. Please use your Authenticator App TOTP code.',
      });
      return;
    }

    persistStore();
    res.json({ sent: true, maskedEmail: maskEmail(challenge.registeredEmail) });
  });

  // Owner Admin 2FA Step 2: Verify TOTP or Email OTP -> Issue Real HttpOnly Session Cookie
  app.post('/api/admin/auth/2fa/verify', (req, res) => {
    const meta = extractRequestMeta(req);
    const rl = checkRateLimit(`admin_2fa:${meta.ipAddress}`, 10, 15 * 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many 2FA attempts. Retry in ${rl.retryAfterSec}s.` });
      return;
    }

    const cookies = parseCookies(req);
    const rawChallenge = cookies[ADMIN_CHALLENGE_COOKIE];
    if (!rawChallenge) {
      res.status(401).json({ error: '2FA challenge session missing or expired. Please log in again.' });
      return;
    }
    const challenge = Object.values(storeState.adminPreAuthChallenges).find(
      (c) => c.tokenHash === sha256Hex(rawChallenge) && !c.used && Date.now() < c.expiresAt
    );
    if (!challenge) {
      res.status(401).json({ error: '2FA challenge expired. Please restart login.' });
      return;
    }

    const admin = storeState.ownerAdmins[challenge.adminId];
    if (!admin) {
      res.status(401).json({ error: 'Administrator account not found.' });
      return;
    }

    challenge.attempts += 1;
    if (challenge.attempts > MAX_OTP_ATTEMPTS) {
      challenge.used = true;
      appendSecurityLog(storeState.adminSecurityLogs, {
        adminId: admin.adminId,
        deviceInformation: meta.deviceInformation,
        ipAddress: meta.ipAddress,
        verificationStatus: 'LOCKED',
        eventType: '2FA_MAX_ATTEMPTS',
        details: '2FA challenge locked after exceeding maximum verification attempts.',
      });
      persistStore();
      clearSecureCookie(res, req, ADMIN_CHALLENGE_COOKIE);
      res.status(429).json({ error: 'Maximum 2FA attempts exceeded. Please sign in again.' });
      return;
    }

    const { code, method = 'totp', trustDevice = false } = req.body as {
      code?: string;
      method?: 'totp' | 'email_otp';
      trustDevice?: boolean;
    };
    const cleanCode = String(code || '').trim();
    let verified = false;

    if (method === 'email_otp') {
      const otpRec = Object.values(storeState.adminOtps)
        .filter((o) => o.purpose === 'login_2fa' && o.adminId === admin.adminId && !o.used)
        .sort((a, b) => b.lastSentAt - a.lastSentAt)[0];
      if (!otpRec) {
        res.status(400).json({ error: 'No active Email OTP found. Click Send Email OTP first.' });
        return;
      }
      if (Date.now() > otpRec.expiresAt) {
        otpRec.used = true;
        persistStore();
        res.status(400).json({ error: 'Email OTP expired. Request a new code.' });
        return;
      }
      otpRec.attempts += 1;
      if (otpRec.attempts > MAX_OTP_ATTEMPTS) {
        otpRec.used = true;
        persistStore();
        res.status(429).json({ error: 'Too many OTP attempts. Request a new code.' });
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
        verificationStatus: 'FAILED',
        eventType: '2FA_FAILED',
        details: `Incorrect or expired ${method === 'email_otp' ? 'Email OTP' : 'Authenticator TOTP'} code.`,
      });
      persistStore();
      res.status(401).json({ error: 'Invalid or expired verification code.' });
      return;
    }

    // Complete login & issue HttpOnly session cookie
    challenge.used = true;
    clearSecureCookie(res, req, ADMIN_CHALLENGE_COOKIE);

    const nowIso = new Date().toISOString();
    admin.lastLogin = nowIso;
    const rawSid = crypto.randomBytes(32).toString('hex');
    const sessionId = `asess_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    storeState.adminSessions[sessionId] = {
      sessionId,
      adminId: admin.adminId,
      username: admin.username,
      tokenHash: sha256Hex(rawSid),
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_MS).toISOString(),
      lastActiveAt: nowIso,
    };

    if (trustDevice) {
      const rawTrusted = crypto.randomBytes(32).toString('hex');
      const deviceId = `td_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      storeState.adminTrustedDevices[deviceId] = {
        deviceId,
        adminId: admin.adminId,
        tokenHash: sha256Hex(rawTrusted),
        uaHash: meta.uaHash,
        deviceLabel: meta.deviceInformation.slice(0, 80),
        createdAt: nowIso,
        expiresAt: new Date(Date.now() + ADMIN_TRUSTED_DEVICE_TTL_MS).toISOString(),
      };
      appendSecureCookie(res, req, ADMIN_TRUSTED_COOKIE, rawTrusted, ADMIN_TRUSTED_DEVICE_TTL_MS / 1000);
    }

    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: 'SUCCESS',
      eventType: 'LOGIN_2FA_VERIFIED',
      details: `Owner login verified via ${method === 'email_otp' ? 'Email OTP' : 'Authenticator TOTP'}${trustDevice ? ' (device trusted)' : ''}.`,
    });
    persistStore();

    appendSecureCookie(res, req, ADMIN_SESSION_COOKIE, rawSid, ADMIN_SESSION_TTL_MS / 1000);
    res.json({
      authenticated: true,
      role: 'OWNER_ADMIN',
      admin: toAdminPublicProfile(admin),
    });
  });

  // Owner Admin Forgot Password (Requires Verified Email Delivery — Never Leaks OTPs)
  app.post('/api/admin/auth/forgot-password', async (req, res) => {
    const meta = extractRequestMeta(req);
    const rl = checkRateLimit(`admin_forgot:${meta.ipAddress}`, 5, 15 * 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many password reset requests. Wait ${rl.retryAfterSec}s.` });
      return;
    }

    const email = String((req.body as { email?: string }).email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }

    if (!isEmailServiceConfigured()) {
      res.status(503).json({
        error:
          'Verified email delivery is required for owner password recovery. Configure SMTP_HOST, SMTP_USER, SMTP_PASS (or RESEND_API_KEY) in server Secrets.',
      });
      return;
    }

    const admin = Object.values(storeState.ownerAdmins).find(
      (a) => a.registeredEmail.toLowerCase() === email && a.emailVerified
    );

    if (admin) {
      const existingReset = Object.values(storeState.adminOtps).find(
        (o) => o.purpose === 'password_reset' && o.adminId === admin.adminId && !o.used && Date.now() < o.expiresAt
      );
      if (existingReset && Date.now() - existingReset.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - existingReset.lastSentAt)) / 1000);
        res.status(429).json({ error: `Please wait ${waitSec}s before requesting another reset OTP.` });
        return;
      }

      const otpCode = String(crypto.randomInt(100000, 1000000));
      const salt = crypto.randomBytes(16).toString('hex');
      const otpId = `otp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      for (const o of Object.values(storeState.adminOtps)) {
        if (o.purpose === 'password_reset' && o.adminId === admin.adminId) o.used = true;
      }
      storeState.adminOtps[otpId] = {
        id: otpId,
        purpose: 'password_reset',
        targetEmail: admin.registeredEmail,
        adminId: admin.adminId,
        otpHash: hmacOtpHash(salt, otpCode),
        salt,
        expiresAt: Date.now() + 10 * 60_000,
        attempts: 0,
        lastSentAt: Date.now(),
        used: false,
      };

      await sendSecurityEmail({
        to: admin.registeredEmail,
        subject: 'Ambika Store Admin — Password Reset Verification Code',
        text: `Your Ambika Store Owner Admin password reset code is: ${otpCode}. Valid for 10 minutes.`,
        html: `<p>Your <strong>Ambika Store</strong> Owner Administrator password reset code is:</p><h2 style="letter-spacing:4px;">${otpCode}</h2><p>This code expires in 10 minutes. Completing this reset will revoke all active admin sessions.</p>`,
      });

      appendSecurityLog(storeState.adminSecurityLogs, {
        adminId: admin.adminId,
        deviceInformation: meta.deviceInformation,
        ipAddress: meta.ipAddress,
        verificationStatus: 'PENDING_2FA',
        eventType: 'PASSWORD_RESET_REQUESTED',
        details: 'Password reset verification code sent to registered verified email.',
      });
      persistStore();
    }

    // Generic response to avoid account enumeration
    res.json({
      sent: true,
      message: 'If this email matches a verified owner administrator account, a reset verification code has been sent.',
    });
  });

  app.post('/api/admin/auth/reset-password', async (req, res) => {
    const meta = extractRequestMeta(req);
    const rl = checkRateLimit(`admin_reset:${meta.ipAddress}`, 8, 15 * 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many attempts. Wait ${rl.retryAfterSec}s.` });
      return;
    }

    const { email, otp, newPassword, confirmPassword } = req.body as {
      email?: string;
      otp?: string;
      newPassword?: string;
      confirmPassword?: string;
    };
    const cleanEmail = String(email || '').trim().toLowerCase();
    const admin = Object.values(storeState.ownerAdmins).find(
      (a) => a.registeredEmail.toLowerCase() === cleanEmail && a.emailVerified
    );
    if (!admin) {
      res.status(400).json({ error: 'Invalid or expired reset verification code.' });
      return;
    }

    const otpRec = Object.values(storeState.adminOtps)
      .filter((o) => o.purpose === 'password_reset' && o.adminId === admin.adminId && !o.used)
      .sort((a, b) => b.lastSentAt - a.lastSentAt)[0];
    if (!otpRec || Date.now() > otpRec.expiresAt) {
      if (otpRec) otpRec.used = true;
      persistStore();
      res.status(400).json({ error: 'Invalid or expired reset verification code.' });
      return;
    }

    otpRec.attempts += 1;
    if (otpRec.attempts > MAX_OTP_ATTEMPTS) {
      otpRec.used = true;
      persistStore();
      res.status(429).json({ error: 'Too many failed reset attempts. Request a new reset code.' });
      return;
    }

    if (!verifyOtpHash(otpRec.salt, String(otp || '').trim(), otpRec.otpHash)) {
      persistStore();
      res.status(400).json({ error: 'Invalid or expired reset verification code.' });
      return;
    }

    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirm password do not match.' });
      return;
    }
    const pCheck = validateStrongPassword(String(newPassword || ''), admin.username);
    if (!pCheck.valid) {
      res.status(400).json({ error: pCheck.error });
      return;
    }

    otpRec.used = true;
    admin.passwordHash = await hashAdminPassword(String(newPassword));
    // Revoke ALL active admin sessions & trusted devices on password reset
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
      verificationStatus: 'SUCCESS',
      eventType: 'PASSWORD_RESET_COMPLETED',
      details: 'Owner password reset successfully; all active sessions and trusted devices revoked.',
    });
    persistStore();
    clearSecureCookie(res, req, ADMIN_SESSION_COOKIE);
    clearSecureCookie(res, req, ADMIN_TRUSTED_COOKIE);

    res.json({ ok: true, message: 'Password updated securely. All prior sessions were revoked. Sign in with your new password.' });
  });

  // Admin Authenticated Logout & Account Security Controls
  app.post('/api/admin/auth/logout', requireAdminSession, (req: AuthenticatedRequest, res) => {
    const meta = extractRequestMeta(req);
    const sess = req.adminSession!;
    delete storeState.adminSessions[sess.sessionId];
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: req.admin!.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: 'REVOKED',
      eventType: 'ADMIN_LOGOUT',
      details: 'Administrator signed out of current session.',
    });
    persistStore();
    clearSecureCookie(res, req, ADMIN_SESSION_COOKIE);
    res.json({ ok: true });
  });

  app.post('/api/admin/auth/logout-all', requireAdminSession, (req: AuthenticatedRequest, res) => {
    const meta = extractRequestMeta(req);
    const adminId = req.admin!.adminId;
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
      verificationStatus: 'REVOKED',
      eventType: 'LOGOUT_ALL_DEVICES',
      details: 'Administrator logged out from all devices and cleared all trusted devices.',
    });
    persistStore();
    clearSecureCookie(res, req, ADMIN_SESSION_COOKIE);
    clearSecureCookie(res, req, ADMIN_TRUSTED_COOKIE);
    res.json({ ok: true });
  });

  app.post('/api/admin/auth/change-username', requireAdminSession, async (req: AuthenticatedRequest, res) => {
    const admin = req.admin!;
    const { currentPassword, newUsername } = req.body as { currentPassword?: string; newUsername?: string };
    if (!(await verifyAdminPassword(String(currentPassword || ''), admin.passwordHash))) {
      res.status(401).json({ error: 'Current password verification failed.' });
      return;
    }
    const clean = String(newUsername || '').trim();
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
      verificationStatus: 'SUCCESS',
      eventType: 'ADMIN_ID_CHANGED',
      details: `Admin ID changed to "${clean}".`,
    });
    persistStore();
    res.json({ admin: toAdminPublicProfile(admin) });
  });

  app.post('/api/admin/auth/change-password', requireAdminSession, async (req: AuthenticatedRequest, res) => {
    const admin = req.admin!;
    const currentSess = req.adminSession!;
    const { currentPassword, newPassword, confirmPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
      confirmPassword?: string;
    };
    if (!(await verifyAdminPassword(String(currentPassword || ''), admin.passwordHash))) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirm password do not match.' });
      return;
    }
    const pCheck = validateStrongPassword(String(newPassword || ''), admin.username);
    if (!pCheck.valid) {
      res.status(400).json({ error: pCheck.error });
      return;
    }
    admin.passwordHash = await hashAdminPassword(String(newPassword));
    // Revoke all other sessions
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
      verificationStatus: 'SUCCESS',
      eventType: 'ADMIN_PASSWORD_CHANGED',
      details: 'Password changed; other active admin sessions revoked.',
    });
    persistStore();
    res.json({ ok: true });
  });

  app.post('/api/admin/auth/change-email/request', requireAdminSession, async (req: AuthenticatedRequest, res) => {
    const admin = req.admin!;
    const { currentPassword, newEmail } = req.body as { currentPassword?: string; newEmail?: string };
    if (!(await verifyAdminPassword(String(currentPassword || ''), admin.passwordHash))) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    const cleanEmail = String(newEmail || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const otpId = `otp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    for (const o of Object.values(storeState.adminOtps)) {
      if (o.purpose === 'email_change' && o.adminId === admin.adminId) o.used = true;
    }
    storeState.adminOtps[otpId] = {
      id: otpId,
      purpose: 'email_change',
      targetEmail: cleanEmail,
      adminId: admin.adminId,
      otpHash: hmacOtpHash(salt, otpCode),
      salt,
      expiresAt: Date.now() + ADMIN_OTP_TTL_MS,
      attempts: 0,
      lastSentAt: Date.now(),
      used: false,
    };

    const emailRes = await sendSecurityEmail({
      to: cleanEmail,
      subject: 'Ambika Store Admin — Confirm New Email Address',
      text: `Your Ambika Store Admin email change verification code is: ${otpCode}. Valid for 5 minutes.`,
      html: `<p>Confirm your new <strong>Ambika Store</strong> Owner Administrator email address using code:</p><h2 style="letter-spacing:4px;">${otpCode}</h2>`,
    });
    if (!emailRes.sent) {
      delete storeState.adminOtps[otpId];
      persistStore();
      res.status(503).json({ error: emailRes.error || 'Email delivery service not configured.' });
      return;
    }
    persistStore();
    res.json({ sent: true, maskedEmail: maskEmail(cleanEmail) });
  });

  app.post('/api/admin/auth/change-email/confirm', requireAdminSession, (req: AuthenticatedRequest, res) => {
    const admin = req.admin!;
    const { newEmail, otp } = req.body as { newEmail?: string; otp?: string };
    const cleanEmail = String(newEmail || '').trim().toLowerCase();
    const otpRec = Object.values(storeState.adminOtps)
      .filter((o) => o.purpose === 'email_change' && o.adminId === admin.adminId && o.targetEmail === cleanEmail && !o.used)
      .sort((a, b) => b.lastSentAt - a.lastSentAt)[0];
    if (!otpRec || Date.now() > otpRec.expiresAt) {
      res.status(400).json({ error: 'Invalid or expired email confirmation OTP.' });
      return;
    }
    otpRec.attempts += 1;
    if (otpRec.attempts > MAX_OTP_ATTEMPTS || !verifyOtpHash(otpRec.salt, String(otp || '').trim(), otpRec.otpHash)) {
      persistStore();
      res.status(400).json({ error: 'Incorrect verification OTP.' });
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
      verificationStatus: 'SUCCESS',
      eventType: 'ADMIN_EMAIL_CHANGED',
      details: `Registered admin email updated to ${maskEmail(cleanEmail)}.`,
    });
    persistStore();
    res.json({ admin: toAdminPublicProfile(admin) });
  });

  app.get('/api/admin/security', requireAdminSession, (req: AuthenticatedRequest, res) => {
    const admin = req.admin!;
    const currentSid = req.adminSession!.sessionId;
    const sessions = Object.values(storeState.adminSessions)
      .filter((s) => s.adminId === admin.adminId && Date.now() < new Date(s.expiresAt).getTime())
      .sort((a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime())
      .map((s) => toAdminSessionInfo(s, currentSid));

    const trustedDevices = Object.values(storeState.adminTrustedDevices)
      .filter((d) => d.adminId === admin.adminId && Date.now() < new Date(d.expiresAt).getTime())
      .map((d) => ({
        deviceId: d.deviceId,
        deviceLabel: d.deviceLabel,
        createdAt: d.createdAt,
        expiresAt: d.expiresAt,
      }));

    res.json({
      admin: toAdminPublicProfile(admin),
      sessions,
      trustedDevices,
      securityLogs: storeState.adminSecurityLogs.slice(0, 60),
    });
  });

  app.post('/api/admin/security/sessions/:sessionId/revoke', requireAdminSession, (req: AuthenticatedRequest, res) => {
    const admin = req.admin!;
    const target = storeState.adminSessions[req.params.sessionId];
    if (!target || target.adminId !== admin.adminId) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    delete storeState.adminSessions[req.params.sessionId];
    const meta = extractRequestMeta(req);
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: admin.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: 'REVOKED',
      eventType: 'SESSION_REVOKED',
      details: `Revoked session ${req.params.sessionId}.`,
    });
    persistStore();
    res.json({ ok: true });
  });

  app.post('/api/admin/security/trusted-devices/:deviceId/revoke', requireAdminSession, (req: AuthenticatedRequest, res) => {
    const admin = req.admin!;
    const target = storeState.adminTrustedDevices[req.params.deviceId];
    if (!target || target.adminId !== admin.adminId) {
      res.status(404).json({ error: 'Trusted device not found.' });
      return;
    }
    delete storeState.adminTrustedDevices[req.params.deviceId];
    persistStore();
    res.json({ ok: true });
  });

  app.post('/api/admin/security/totp/rotate', requireAdminSession, async (req: AuthenticatedRequest, res) => {
    const admin = req.admin!;
    const { currentPassword } = req.body as { currentPassword?: string };
    if (!(await verifyAdminPassword(String(currentPassword || ''), admin.passwordHash))) {
      res.status(401).json({ error: 'Current password verification failed.' });
      return;
    }
    const newSecret = generateTotpSecret();
    storeState.pendingTotpRotations[admin.adminId] = {
      adminId: admin.adminId,
      secret: newSecret,
      expiresAt: Date.now() + 10 * 60_000,
    };
    persistStore();
    const qr = await generateTotpQrDataUrl(admin.username, newSecret);
    res.json({ totpQrDataUrl: qr.qrDataUrl, totpManualKey: newSecret });
  });

  app.post('/api/admin/security/totp/confirm', requireAdminSession, (req: AuthenticatedRequest, res) => {
    const admin = req.admin!;
    const pending = storeState.pendingTotpRotations[admin.adminId];
    if (!pending || Date.now() > pending.expiresAt) {
      res.status(400).json({ error: 'No pending Authenticator rotation found. Start again.' });
      return;
    }
    const { code } = req.body as { code?: string };
    if (!verifyTotpToken(pending.secret, String(code || ''), admin.adminId, storeState.usedTotpWindows)) {
      res.status(400).json({ error: 'Invalid 6-digit code from the new Authenticator setup.' });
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
      verificationStatus: 'SUCCESS',
      eventType: 'TOTP_ROTATED',
      details: 'Owner updated Authenticator App (2FA) secret key.',
    });
    persistStore();
    res.json({ admin: toAdminPublicProfile(admin) });
  });

  // ============================================================================
  // OWNER / ADMIN PROTECTED STORE OPERATIONS APIS
  // ============================================================================
  app.get('/api/admin/customers', requireAdminSession, (_req, res) => {
    const allOrders = Object.values(storeState.orders);
    const list = Object.values(storeState.customers)
      .map((c) => {
        const custOrders = allOrders.filter((o) => o.customerId === c.customerId);
        const paidTotal = custOrders
          .filter((o) => o.paymentStatus === 'Payment Successful')
          .reduce((acc, o) => acc + o.totalAmount, 0);
        return {
          customerId: c.customerId,
          fullName: c.fullName,
          email: c.email,
          mobileNumber: c.mobileNumber || custOrders[0]?.mobile || '',
          emailVerified: c.emailVerified,
          accountCreatedAt: c.accountCreatedAt,
          lastLoginAt: c.lastLoginAt,
          orderCount: custOrders.length,
          totalSpent: Math.round(paidTotal * 100) / 100,
        };
      })
      .sort((a, b) => new Date(b.accountCreatedAt).getTime() - new Date(a.accountCreatedAt).getTime());
    res.json({ customers: list });
  });

  app.get('/api/admin/overview', requireAdminSession, (req: AuthenticatedRequest, res) => {
    const allOrders = Object.values(storeState.orders).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const todayStr = new Date().toISOString().slice(0, 10);
    const weekAgo = Date.now() - 7 * 86_400_000;
    const monthAgo = Date.now() - 30 * 86_400_000;

    const paidOrders = allOrders.filter((o) => o.paymentStatus === 'Payment Successful');
    const dailyRevenue = paidOrders
      .filter((o) => o.createdAt.startsWith(todayStr))
      .reduce((acc, o) => acc + o.totalAmount, 0);
    const weeklyRevenue = paidOrders
      .filter((o) => new Date(o.createdAt).getTime() >= weekAgo)
      .reduce((acc, o) => acc + o.totalAmount, 0);
    const monthlyRevenue = paidOrders
      .filter((o) => new Date(o.createdAt).getTime() >= monthAgo)
      .reduce((acc, o) => acc + o.totalAmount, 0);

    res.json({
      adminProfile: toAdminPublicProfile(req.admin!),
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
          (o) =>
            o.paymentStatus === 'Payment Pending' ||
            o.paymentStatus === 'Payment Verification Required' ||
            o.paymentStatus === 'Payment Processing'
        ).length,
        confirmedPayments: paidOrders.length,
        processingOrders: allOrders.filter((o) => o.orderStatus === 'Order Processing').length,
        readyForDispatch: allOrders.filter((o) => o.orderStatus === 'Ready for Dispatch').length,
        outForDelivery: allOrders.filter((o) => o.orderStatus === 'Out for Delivery').length,
        deliveredOrders: allOrders.filter((o) => o.orderStatus === 'Delivered').length,
        cancelledOrders: allOrders.filter((o) => o.orderStatus === 'Cancelled' || o.orderStatus === 'Failed').length,
        lowStockProducts: storeState.products.filter((p) => p.stock <= 10).length,
      },
      integrations: {
        paymentGateway: getActiveGatewayProvider(),
        razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
        razorpayWebhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
        cashfreeConfigured: Boolean(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY),
        whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
        googleMapsConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY),
        upiConfigured: Boolean(storeState.storeConfig.upiId || process.env.STORE_UPI_ID),
        emailOtpConfigured: isEmailServiceConfigured(),
      },
    });
  });

  app.post('/api/admin/catalog/sync', requireAdminSession, (req: AuthenticatedRequest, res) => {
    const { categories, products, productPricing, storeConfig } = req.body as {
      categories?: Category[];
      products?: Product[];
      productPricing?: Record<string, ProductPricing>;
      storeConfig?: StoreConfig;
    };
    if (Array.isArray(categories)) storeState.categories = categories;
    if (Array.isArray(products)) storeState.products = products;
    if (productPricing && typeof productPricing === 'object') {
      storeState.productPricing = productPricing;
    }
    if (storeConfig && typeof storeConfig === 'object') {
      storeState.storeConfig = { ...storeState.storeConfig, ...storeConfig, updatedAt: new Date().toISOString() };
    }
    const meta = extractRequestMeta(req);
    appendSecurityLog(storeState.adminSecurityLogs, {
      adminId: req.admin!.adminId,
      deviceInformation: meta.deviceInformation,
      ipAddress: meta.ipAddress,
      verificationStatus: 'SUCCESS',
      eventType: 'CATALOG_OR_SETTINGS_UPDATED',
      details: 'Updated catalog, inventory, or store settings.',
    });
    persistStore();
    res.json({ ok: true });
  });

  app.post('/api/admin/orders/:orderId/verify-payment', requireAdminSession, async (req: AuthenticatedRequest, res) => {
    const order = storeState.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const { approved, verifiedTransactionId, note } = req.body as {
      approved?: boolean;
      verifiedTransactionId?: string;
      note?: string;
    };
    const adminActor = `admin:${req.admin!.username}`;

    if (approved) {
      const txRef = String(verifiedTransactionId || order.utrReference || '').trim().toUpperCase();
      if (!txRef || txRef.length < 6) {
        res.status(400).json({ error: 'Enter the verified bank/UPI transaction ID before approving.' });
        return;
      }
      const result = await reconcileVerifiedPayment({
        orderId: order.orderId,
        paymentSessionId: order.paymentSessionId,
        gatewayPaymentId: txRef,
        amountPaise: Math.round(order.totalAmount * 100),
        provider: 'upi_manual_review',
        verifiedBy: adminActor,
      });
      if (!result.ok) {
        res.status(result.statusCode || 400).json({ error: result.error });
        return;
      }
      const meta = extractRequestMeta(req);
      appendSecurityLog(storeState.adminSecurityLogs, {
        adminId: req.admin!.adminId,
        deviceInformation: meta.deviceInformation,
        ipAddress: meta.ipAddress,
        verificationStatus: 'SUCCESS',
        eventType: 'PAYMENT_APPROVED',
        details: `Approved payment ${txRef} for order ${order.orderId}.`,
      });
      persistStore();
      res.json({ order: result.order });
      return;
    } else {
      const nowIso = new Date().toISOString();
      order.paymentStatus = 'Payment Failed';
      order.orderStatus = 'Failed';
      order.updatedAt = nowIso;
      order.statusHistory.push({
        id: `hist_${Date.now()}`,
        orderId: order.orderId,
        status: 'Failed',
        note: note || 'Owner rejected unverified payment reference after bank reconciliation.',
        updatedBy: adminActor,
        timestamp: nowIso,
      });
      persistStore();
      await dispatchWhatsAppNotification(order, 'Payment Verification Failed');
      res.json({ order });
    }
  });

  app.post('/api/admin/orders/:orderId/status', requireAdminSession, async (req: AuthenticatedRequest, res) => {
    const order = storeState.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const { status, note } = req.body as { status?: OrderLifecycleStatus; note?: string };
    const allowed: OrderLifecycleStatus[] = [
      'Order Placed',
      'Payment Confirmed',
      'Order Processing',
      'Ready for Dispatch',
      'Out for Delivery',
      'Delivered',
      'Cancelled',
      'Failed',
    ];
    if (!status || !allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid order lifecycle status.' });
      return;
    }

    const fulfillmentStatuses: OrderLifecycleStatus[] = [
      'Payment Confirmed',
      'Order Processing',
      'Ready for Dispatch',
      'Out for Delivery',
      'Delivered',
    ];
    if (fulfillmentStatuses.includes(status) && order.paymentStatus !== 'Payment Successful') {
      res.status(400).json({
        error: 'Security rule: Cannot advance an unpaid order to confirmed or fulfillment status. Verify payment first.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    order.orderStatus = status;
    order.updatedAt = nowIso;
    order.statusHistory.push({
      id: `hist_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      orderId: order.orderId,
      status,
      note: note || `Order status updated to ${status}.`,
      updatedBy: `admin:${req.admin!.username}`,
      timestamp: nowIso,
    });
    persistStore();

    const waLog = await dispatchWhatsAppNotification(order, status);
    res.json({ order, whatsappLog: waLog });
  });

  app.post('/api/admin/orders/:orderId/refund', requireAdminSession, async (req: AuthenticatedRequest, res) => {
    const order = storeState.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.paymentStatus !== 'Payment Successful' || !order.gatewayPaymentId) {
      res.status(400).json({ error: 'Only orders with verified payments can be refunded.' });
      return;
    }
    const { amount, refundReference } = req.body as { amount?: number; refundReference?: string };
    const refundAmt = Math.min(order.totalAmount, Math.max(1, Number(amount) || order.totalAmount));
    const nowIso = new Date().toISOString();

    order.refundStatus = 'Recorded';
    order.refundAmount = refundAmt;
    order.refundReference = String(refundReference || `REF-${order.gatewayPaymentId}`).slice(0, 80);
    order.orderStatus = 'Cancelled';
    order.updatedAt = nowIso;
    order.statusHistory.push({
      id: `hist_${Date.now()}`,
      orderId: order.orderId,
      status: 'Cancelled',
      note: `Refund of ₹${refundAmt} linked to payment ${order.gatewayPaymentId} (Ref: ${order.refundReference}).`,
      updatedBy: `admin:${req.admin!.username}`,
      timestamp: nowIso,
    });
    persistStore();
    await dispatchWhatsAppNotification(order, 'Refund Initiated');
    res.json({ order });
  });

  app.get('/api/admin/orders/export', requireAdminSession, (_req, res) => {
    const rows = Object.values(storeState.orders).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Order ID',
      'Date',
      'Customer Name',
      'Mobile',
      'City',
      'PIN Code',
      'Items',
      'Subtotal',
      'Delivery Charge',
      'Total Amount',
      'Payment Status',
      'Order Status',
      'Transaction / UTR',
    ];
    const lines = [
      headers.map(escapeCsv).join(','),
      ...rows.map((o) =>
        [
          o.orderId,
          o.createdAt,
          o.customerName,
          o.mobile,
          o.city,
          o.pinCode,
          o.items.map((i) => `${i.productName} (${i.variantLabel}) x${i.quantity}`).join('; '),
          o.subtotal,
          o.deliveryCharge,
          o.totalAmount,
          o.paymentStatus,
          o.orderStatus,
          o.gatewayPaymentId || o.utrReference || '',
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ambika-store-orders.csv"');
    res.send(lines.join('\n'));
  });

  // Hostinger Full Website Package Export (Owner Admin Session OR Cryptographic Export Token)
  const serveHostingerZip = (res: Response) => {
    const zipPath = path.resolve(__dirname, 'exports', 'ambika-store-hostinger.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Hostinger deployment ZIP package has not been generated yet.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.download(zipPath, 'ambika-store-hostinger.zip');
  };

  app.get('/api/admin/export-hostinger-zip', requireAdminSession, (_req, res) => {
    serveHostingerZip(res);
  });

  app.get('/api/export/hostinger-zip', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      res.status(401).json({ error: 'Valid export download token is required.' });
      return;
    }
    const tokenFile = path.resolve(__dirname, 'exports', 'export-token.json');
    if (!fs.existsSync(tokenFile)) {
      res.status(401).json({ error: 'Download token is unavailable or expired.' });
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(tokenFile, 'utf8')) as {
        tokenHash?: string;
        expiresAt?: number;
      };
      if (!parsed.tokenHash || typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
        res.status(401).json({ error: 'Download token has expired.' });
        return;
      }
      const providedHashBuf = Buffer.from(sha256Hex(token), 'hex');
      const expectedHashBuf = Buffer.from(parsed.tokenHash, 'hex');
      if (
        providedHashBuf.length !== expectedHashBuf.length ||
        !crypto.timingSafeEqual(providedHashBuf, expectedHashBuf)
      ) {
        res.status(401).json({ error: 'Invalid export download token.' });
        return;
      }
      serveHostingerZip(res);
    } catch {
      res.status(401).json({ error: 'Invalid export download token.' });
    }
  });

  // Frontend Serving (Vite dev middleware vs production dist)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ambika Store server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Ambika Store server:', err);
  process.exit(1);
});
