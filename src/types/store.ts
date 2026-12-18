export type OrderLifecycleStatus =
  | 'Order Placed'
  | 'Payment Confirmed'
  | 'Order Processing'
  | 'Ready for Dispatch'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Failed';

export type PaymentLifecycleStatus =
  | 'Payment Pending'
  | 'Payment Processing'
  | 'Payment Successful'
  | 'Payment Failed'
  | 'Payment Expired'
  | 'Payment Verification Required';

export interface ProductVariant {
  label: string;
  sellingPrice: number;
  originalPrice?: number;
  stock: number;
  sku?: string;
}

export interface Product {
  id: string;
  name: string;
  title: string;
  description: string;
  category: string;
  subcategory: string;
  brand: string;
  dimensions?: string;
  stock: number;
  originalPrice?: number;
  sellingPrice: number;
  imageUrl: string;
  images: string[];
  variants: ProductVariant[];
  active: boolean;
  featured: boolean;
  newArrival: boolean;
  bestSeller: boolean;
  verificationNote?: string;
  updatedAt: string;
}

export interface ProductPricing {
  productId: string;
  purchaseCost: number;
  packagingCost: number;
  operationalExpense: number;
  taxPercent: number;
  profitMarginPercent: number;
  netProfitPerUnit: number;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  active: boolean;
  updatedAt: string;
}

export interface StoreConfig {
  configId: 'store';
  storeName: string;
  tagline: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  latitude: number;
  longitude: number;
  googleMapsUrl: string;
  whatsappNumber: string;
  instagramHandle: string;
  instagramUrl: string;
  storePhotoUrl: string;
  upiId: string;
  upiPayeeName: string;
  maxDeliveryDistanceKm: number;
  serviceablePinCodes: string[];
  minOrderAmount: number;
  below100Charge: number;
  above100Charge: number;
  freeDeliveryThreshold: number;
  distantChargePerKm: number;
  estimatedDeliveryDays: number;
  updatedAt: string;
}

export interface CartItem {
  id: string;
  productId: string;
  productName: string;
  productImage: string;
  variantLabel: string;
  unitPrice: number;
  originalPrice?: number;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  productName: string;
  productImage: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderStatusEntry {
  id: string;
  orderId: string;
  status: OrderLifecycleStatus;
  note: string;
  updatedBy: string;
  timestamp: string;
}

export interface Order {
  orderId: string;
  customerId: string;
  customerEmail?: string;
  customerName: string;
  mobile: string;
  whatsapp: string;
  deliveryAddress: string;
  area: string;
  city: string;
  state: string;
  pinCode: string;
  deliveryInstructions: string;
  distanceKm: number;
  items: OrderItem[];
  subtotal: number;
  deliveryCharge: number;
  discount: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: PaymentLifecycleStatus;
  orderStatus: OrderLifecycleStatus;
  expectedDeliveryDate: string;
  paymentSessionId?: string;
  gatewayProvider?: 'razorpay' | 'cashfree' | 'upi_manual_review';
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  utrReference?: string;
  refundStatus?: 'None' | 'Recorded' | 'Processed';
  refundAmount?: number;
  refundReference?: string;
  statusHistory: OrderStatusEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentSession {
  paymentSessionId: string;
  orderId: string;
  customerId: string;
  amount: number;
  amountPaise: number;
  currency: 'INR';
  provider: 'razorpay' | 'cashfree' | 'upi_manual_review';
  gatewayOrderId?: string;
  upiUri: string;
  qrCodeDataUrl?: string;
  status: PaymentLifecycleStatus;
  expiresAt: number;
  createdAt: number;
  verifiedAt?: number;
  gatewayPaymentId?: string;
  utrSubmitted?: string;
}

export interface NotificationLog {
  logId: string;
  orderId: string;
  customerId: string;
  recipientPhone: string;
  templateName: string;
  eventStatus: string;
  deliveryStatus: 'Sent' | 'Pending Configuration' | 'Failed';
  providerMessageId?: string;
  errorMessage?: string;
  messagePreview: string;
  createdAt: string;
}

export interface DeliveryEstimate {
  serviceable: boolean;
  distanceKm: number;
  deliveryCharge: number;
  reason: string;
  freeDeliveryRemaining: number;
  estimatedDeliveryDate: string;
  calculationSource: string;
}

export type UserRole = 'CUSTOMER' | 'OWNER_ADMIN';

export interface CustomerAddress {
  id: string;
  label: string;
  fullName: string;
  mobile: string;
  whatsapp: string;
  address: string;
  area: string;
  city: string;
  state: string;
  pinCode: string;
  isDefault: boolean;
  updatedAt: string;
}

export interface CustomerProfile {
  uid: string;
  fullName: string;
  email: string;
  mobile: string;
  whatsapp: string;
  address: string;
  area: string;
  city: string;
  state: string;
  pinCode: string;
  emailVerified?: boolean;
  accountCreatedAt?: string;
  addresses?: CustomerAddress[];
  updatedAt: string;
}

export interface CustomerSummaryForAdmin {
  customerId: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  emailVerified: boolean;
  accountCreatedAt: string;
  lastLoginAt?: string;
  orderCount: number;
  totalSpent: number;
}

export interface AdminPublicProfile {
  adminId: string;
  username: string;
  registeredEmail: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  totpEnabled: boolean;
  emailOtpAvailable: boolean;
  createdAt: string;
  lastLogin?: string;
}

export interface AdminSessionInfo {
  sessionId: string;
  adminId: string;
  deviceInformation: string;
  ipAddress: string;
  createdAt: string;
  expiresAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface AdminSecurityLog {
  logId: string;
  adminId: string;
  loginTime: string;
  deviceInformation: string;
  ipAddress: string;
  verificationStatus: 'SUCCESS' | 'FAILED' | 'PENDING_2FA' | 'REVOKED' | 'LOCKED';
  eventType: string;
  details: string;
}

