import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { Category, CustomerProfile, Order, Product, ProductPricing, StoreConfig } from '../types/store';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationTypeValue = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationTypeValue;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationTypeValue,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function translateFirebaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password). You can use Continue with Google or enable Email/Password in Firebase Console.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account with this email address already exists. Please log in instead.';
  }
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password') || msg.includes('auth/user-not-found')) {
    return 'Invalid email address or password. Please check your credentials and try again.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Password is too weak. Please use at least 8 characters with letters and numbers.';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'Too many attempts detected. Please wait a few minutes before trying again.';
  }
  if (msg.includes('auth/requires-recent-login')) {
    return 'Please sign out and sign back in before changing your password.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completion.';
  }
  return err instanceof Error ? err.message : 'Authentication request failed.';
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  const user = cred.user;
  await ensureCustomerDocs(user);
  return user;
}

export async function registerCustomerWithEmail(
  fullName: string,
  email: string,
  password: string
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 120) });
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function signInCustomerWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  if (cred.user.emailVerified) {
    await ensureCustomerDocs(cred.user);
  }
  return cred.user;
}

export async function resendCustomerEmailVerification(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No customer session active.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function refreshCustomerAuthUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  if (auth.currentUser.emailVerified) {
    await ensureCustomerDocs(auth.currentUser);
  }
  return auth.currentUser;
}

export async function sendCustomerPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function changeCustomerPassword(currentPassword: string, newPassword: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Active customer account with an email address is required.');
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

export async function logoutUser(): Promise<void> {
  const current = auth.currentUser;
  if (current) {
    try {
      const token = await current.getIdToken();
      await fetch('/api/customer/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Ignore network issues during sign-out cleanup
    }
  }
  await signOut(auth);
}

export async function syncCustomerBackendSession(
  user: User,
  extra?: { fullName?: string; mobileNumber?: string }
): Promise<void> {
  try {
    const token = await user.getIdToken();
    await fetch('/api/customer/auth/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(extra || {}),
    });
  } catch {
    // Non-blocking sync
  }
}

export async function ensureCustomerDocs(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Customer').slice(0, 120);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        role: 'customer',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function loadCustomerProfile(uid: string): Promise<CustomerProfile | null> {
  const path = `users/${uid}/private/profile`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: data.uid,
      fullName: data.fullName || '',
      email: data.email || '',
      mobile: data.mobile || '',
      whatsapp: data.whatsapp || '',
      address: data.address || '',
      area: data.area || '',
      city: data.city || '',
      state: data.state || '',
      pinCode: data.pinCode || '',
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCustomerProfile(uid: string, profile: Omit<CustomerProfile, 'uid' | 'updatedAt'>): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const path = `users/${uid}/private/profile`;
  try {
    await setDoc(doc(db, 'users', uid, 'private', 'profile'), {
      uid,
      fullName: profile.fullName.slice(0, 120),
      email: profile.email.slice(0, 160),
      mobile: profile.mobile.slice(0, 20),
      whatsapp: profile.whatsapp.slice(0, 20),
      address: profile.address.slice(0, 300),
      area: profile.area.slice(0, 120),
      city: profile.city.slice(0, 100),
      state: profile.state.slice(0, 100),
      pinCode: profile.pinCode.slice(0, 12),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveInitialOrderToFirestore(order: Order): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const orderPath = `orders/${order.orderId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', order.orderId), {
      orderId: order.orderId,
      customerId: order.customerId,
      customerName: order.customerName.slice(0, 120),
      mobile: order.mobile.slice(0, 20),
      whatsapp: order.whatsapp.slice(0, 20),
      deliveryAddress: order.deliveryAddress.slice(0, 400),
      area: order.area.slice(0, 120),
      city: order.city.slice(0, 100),
      state: order.state.slice(0, 100),
      pinCode: order.pinCode,
      deliveryInstructions: order.deliveryInstructions.slice(0, 300),
      distanceKm: order.distanceKm,
      items: order.items,
      subtotal: order.subtotal,
      deliveryCharge: order.deliveryCharge,
      discount: order.discount,
      totalAmount: order.totalAmount,
      paymentMethod: order.paymentMethod,
      paymentStatus: 'Payment Pending',
      orderStatus: 'Order Placed',
      expectedDeliveryDate: order.expectedDeliveryDate,
      paymentSessionId: order.paymentSessionId || '',
      gatewayOrderId: order.gatewayOrderId || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const histId = `hist_${Date.now()}`;
    batch.set(doc(db, 'orders', order.orderId, 'statusHistory', histId), {
      orderId: order.orderId,
      status: 'Order Placed',
      note: 'Order created and awaiting verified UPI payment.',
      updatedBy: order.customerId,
      timestamp: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, orderPath);
  }
}

export async function fetchCustomerOrdersFromFirestore(uid: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, 'orders'), where('customerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Order),
        statusHistory: Array.isArray(data.statusHistory) ? data.statusHistory : [],
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : String(data.createdAt || ''),
        updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : String(data.updatedAt || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncAdminCatalogToFirestore(params: {
  categories: Category[];
  products: Product[];
  productPricing: Record<string, ProductPricing>;
  storeConfig: StoreConfig;
}): Promise<void> {
  // Authoritative catalog persistence happens via Express /api/admin/catalog/sync.
  // Best-effort Firestore mirror only runs when a matching Firestore admin doc exists.
  if (!auth.currentUser) return;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', auth.currentUser.uid));
    if (!adminSnap.exists()) return;
    const batch = writeBatch(db);
    for (const cat of params.categories.slice(0, 40)) {
      batch.set(doc(db, 'categories', cat.id), {
        id: cat.id,
        name: cat.name.slice(0, 80),
        slug: cat.slug.slice(0, 80),
        description: (cat.description || '').slice(0, 300),
        sortOrder: cat.sortOrder,
        active: cat.active,
        updatedAt: serverTimestamp(),
      });
    }
    for (const prod of params.products.slice(0, 100)) {
      batch.set(doc(db, 'products', prod.id), {
        id: prod.id,
        name: prod.name.slice(0, 140),
        title: prod.title.slice(0, 180),
        description: prod.description.slice(0, 1500),
        category: prod.category.slice(0, 80),
        subcategory: (prod.subcategory || '').slice(0, 80),
        brand: (prod.brand || '').slice(0, 80),
        dimensions: (prod.dimensions || '').slice(0, 120),
        stock: prod.stock,
        originalPrice: prod.originalPrice ?? prod.sellingPrice,
        sellingPrice: prod.sellingPrice,
        imageUrl: prod.imageUrl.slice(0, 500),
        images: (prod.images || [prod.imageUrl]).slice(0, 10),
        variants: (prod.variants || []).slice(0, 20),
        active: prod.active,
        featured: prod.featured,
        newArrival: prod.newArrival,
        bestSeller: prod.bestSeller,
        verificationNote: (prod.verificationNote || '').slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      const pricing = params.productPricing[prod.id];
      if (pricing) {
        batch.set(doc(db, 'productPricing', prod.id), {
          productId: prod.id,
          purchaseCost: pricing.purchaseCost,
          packagingCost: pricing.packagingCost,
          operationalExpense: pricing.operationalExpense,
          taxPercent: pricing.taxPercent,
          profitMarginPercent: pricing.profitMarginPercent,
          netProfitPerUnit: pricing.netProfitPerUnit,
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.set(doc(db, 'storeConfig', 'store'), {
      ...params.storeConfig,
      configId: 'store',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Non-blocking best-effort mirror
  }
}

export async function syncAdminOrderToFirestore(order: Order): Promise<void> {
  if (!auth.currentUser) return;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', auth.currentUser.uid));
    if (!adminSnap.exists()) return;
    await setDoc(doc(db, 'orders', order.orderId), {
      orderId: order.orderId,
      customerId: order.customerId,
      customerName: order.customerName,
      mobile: order.mobile,
      whatsapp: order.whatsapp,
      deliveryAddress: order.deliveryAddress,
      area: order.area,
      city: order.city,
      state: order.state,
      pinCode: order.pinCode,
      deliveryInstructions: order.deliveryInstructions,
      distanceKm: order.distanceKm,
      items: order.items,
      subtotal: order.subtotal,
      deliveryCharge: order.deliveryCharge,
      discount: order.discount,
      totalAmount: order.totalAmount,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      orderStatus: order.orderStatus,
      expectedDeliveryDate: order.expectedDeliveryDate,
      paymentSessionId: order.paymentSessionId || '',
      gatewayOrderId: order.gatewayOrderId || '',
      gatewayPaymentId: order.gatewayPaymentId || '',
      utrReference: order.utrReference || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking best-effort mirror
  }
}
