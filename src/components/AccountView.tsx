import {
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  MapPin,
  Package,
  Plus,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  changeCustomerPassword,
  loadCustomerProfile,
  saveCustomerProfile,
  sendCustomerPasswordReset,
  translateFirebaseAuthError,
} from '../lib/firebase';
import type { CustomerAddress, Order, StoreConfig } from '../types/store';
import { CustomerAuthPanel, type CustomerAuthTab } from './CustomerAuthPanel';
import { MyOrdersView } from './MyOrdersView';

export type CustomerDashboardTab = 'profile' | 'addresses' | 'orders' | 'payments' | 'security';

interface CustomerPaymentRow {
  orderId: string;
  amount: number;
  paymentMethod: string;
  paymentStatus: string;
  gatewayProvider: string;
  transactionRef: string | null;
  refundStatus: string;
  refundAmount: number;
  createdAt: string;
}

interface AccountViewProps {
  user: User | null;
  storeConfig: StoreConfig;
  initialAuthTab?: CustomerAuthTab;
  initialSection?: CustomerDashboardTab;
  onSignOut: () => Promise<void>;
  onOpenAdminLogin: () => void;
  onResumePayment: (order: Order) => Promise<void>;
}

export function AccountView({
  user,
  storeConfig,
  initialAuthTab = 'login',
  initialSection = 'profile',
  onSignOut,
  onOpenAdminLogin,
  onResumePayment,
}: AccountViewProps) {
  const [tab, setTab] = useState<CustomerDashboardTab>(initialSection);

  // Profile fields
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [accountCreatedAt, setAccountCreatedAt] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Saved Addresses state
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrId, setAddrId] = useState<string | undefined>(undefined);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrName, setAddrName] = useState('');
  const [addrMobile, setAddrMobile] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrArea, setAddrArea] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPin, setAddrPin] = useState('');
  const [addrDefault, setAddrDefault] = useState(true);

  // Payment History state
  const [payments, setPayments] = useState<CustomerPaymentRow[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);

  // Security & Change Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [secFeedback, setSecFeedback] = useState('');
  const [secError, setSecError] = useState('');

  useEffect(() => {
    setTab(initialSection);
  }, [initialSection]);

  const fetchCustomerAccountData = async (currentUser: User) => {
    try {
      const token = await currentUser.getIdToken();
      const [profRes, payRes] = await Promise.all([
        fetch('/api/customer/profile', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/customer/payments', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (profRes.ok) {
        const d = (await profRes.json()) as {
          customer?: {
            fullName: string;
            mobileNumber: string;
            whatsappNumber: string;
            accountCreatedAt: string;
            addresses?: CustomerAddress[];
          };
        };
        if (d.customer) {
          setFullName(d.customer.fullName || currentUser.displayName || '');
          setMobile(d.customer.mobileNumber || '');
          setWhatsapp(d.customer.whatsappNumber || '');
          setAccountCreatedAt(d.customer.accountCreatedAt || '');
          setAddresses(d.customer.addresses || []);
        }
      }
      if (payRes.ok) {
        const pd = (await payRes.json()) as { payments?: CustomerPaymentRow[] };
        setPayments(pd.payments || []);
      }
    } catch {
      // Fallback to Firestore profile if available
      loadCustomerProfile(currentUser.uid)
        .then((p) => {
          if (!p) return;
          setFullName(p.fullName || currentUser.displayName || '');
          setMobile(p.mobile || '');
          setWhatsapp(p.whatsapp || '');
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    if (!user || !user.emailVerified) return;
    setFullName(user.displayName || '');
    setLoadingPayments(true);
    void fetchCustomerAccountData(user).finally(() => setLoadingPayments(false));
  }, [user]);

  if (!user || !user.emailVerified) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <CustomerAuthPanel
          user={user}
          initialTab={initialAuthTab}
          onAuthSuccess={() => {
            if (user) void fetchCustomerAccountData(user);
          }}
          onOpenAdminLogin={onOpenAdminLogin}
        />
      </div>
    );
  }

  const isPasswordAccount = user.providerData.some((p) => p.providerId === 'password');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    setErrorMsg('');
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/customer/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fullName: fullName.trim() || user.displayName || 'Customer',
          mobileNumber: mobile.trim(),
          whatsappNumber: whatsapp.trim() || mobile.trim(),
        }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        throw new Error(d.error || 'Could not update profile.');
      }
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      await saveCustomerProfile(user.uid, {
        fullName: fullName.trim() || user.displayName || 'Customer',
        email: user.email || '',
        mobile: mobile.trim(),
        whatsapp: whatsapp.trim() || mobile.trim(),
        address: def?.address || '',
        area: def?.area || '',
        city: def?.city || '',
        state: def?.state || '',
        pinCode: def?.pinCode || '',
      }).catch(() => {});
      setSavedMsg('Personal details updated securely.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const openAddAddress = (existing?: CustomerAddress) => {
    setAddrId(existing?.id);
    setAddrLabel(existing?.label || 'Home');
    setAddrName(existing?.fullName || fullName || user.displayName || '');
    setAddrMobile(existing?.mobile || mobile);
    setAddrStreet(existing?.address || '');
    setAddrArea(existing?.area || '');
    setAddrCity(existing?.city || '');
    setAddrState(existing?.state || '');
    setAddrPin(existing?.pinCode || '');
    setAddrDefault(existing?.isDefault ?? addresses.length === 0);
    setShowAddrForm(true);
    setErrorMsg('');
    setSavedMsg('');
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setSavedMsg('');
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/customer/addresses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: addrId,
          label: addrLabel.trim() || 'Home',
          fullName: addrName.trim() || fullName,
          mobile: addrMobile.trim() || mobile,
          whatsapp: whatsapp || addrMobile.trim() || mobile,
          address: addrStreet.trim(),
          area: addrArea.trim(),
          city: addrCity.trim(),
          state: addrState.trim(),
          pinCode: addrPin.trim(),
          isDefault: addrDefault,
        }),
      });
      const data = (await res.json()) as { addresses?: CustomerAddress[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not save address.');
      }
      setAddresses(data.addresses || []);
      setShowAddrForm(false);
      setSavedMsg('Saved delivery address.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save address.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    setErrorMsg('');
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/customer/addresses/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { addresses?: CustomerAddress[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      setAddresses(data.addresses || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete address.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecError('');
    setSecFeedback('');
    if (newPassword.length < 8) {
      setSecError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setSecError('New password and confirm password do not match.');
      return;
    }
    setSaving(true);
    try {
      await changeCustomerPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setSecFeedback('Your customer account password has been updated.');
    } catch (err) {
      setSecError(translateFirebaseAuthError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!user.email) return;
    setSecError('');
    setSecFeedback('');
    try {
      await sendCustomerPasswordReset(user.email);
      setSecFeedback(`Password setup / reset link sent to ${user.email}.`);
    } catch (err) {
      setSecError(translateFirebaseAuthError(err));
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-[#0F5A43]/10 text-[#0F5A43] flex items-center justify-center font-display text-xl font-bold shrink-0">
            {(fullName || user.email || 'C').charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F5A43]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Verified Customer Account</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-stone-950">
              {fullName || user.displayName || user.email}
            </h1>
            <div className="text-xs text-stone-600 mt-0.5">{user.email}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="px-4 py-2.5 border border-stone-300 text-stone-700 hover:bg-stone-50 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Customer Logout</span>
        </button>
      </div>

      {/* Customer Account Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-stone-200">
        {[
          { id: 'profile', label: 'My Profile', icon: UserIcon },
          { id: 'addresses', label: `Saved Addresses (${addresses.length})`, icon: MapPin },
          { id: 'orders', label: 'My Orders & Tracking', icon: Package },
          { id: 'payments', label: 'Payment History', icon: CreditCard },
          { id: 'security', label: 'Change Password & Security', icon: KeyRound },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as CustomerDashboardTab)}
              className={`px-4 py-2.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-200/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-[#0F5A43]/10 border border-[#0F5A43]/30 text-xs text-[#0F5A43] font-medium">
          {savedMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
      )}

      {/* TAB 1: MY PROFILE */}
      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">Personal Information</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Private to your customer account. Only you and Ambika Store fulfillment can view your delivery contact info.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5A43]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Verified Email Address</label>
              <input
                type="email"
                disabled
                value={user.email || ''}
                className="w-full px-3.5 py-2.5 text-sm border border-stone-200 bg-stone-50 text-stone-600 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Account Created</label>
              <input
                type="text"
                disabled
                value={accountCreatedAt ? new Date(accountCreatedAt).toLocaleDateString() : 'Active'}
                className="w-full px-3.5 py-2.5 text-sm border border-stone-200 bg-stone-50 text-stone-600 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Mobile Number</label>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5A43]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">WhatsApp Number</label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="For order updates"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5A43]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Personal Information'}
          </button>
        </form>
      )}

      {/* TAB 2: SAVED ADDRESSES */}
      {tab === 'addresses' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-stone-900">Saved Delivery Addresses</h2>
              <p className="text-xs text-stone-500">Select a saved address during checkout for faster ordering.</p>
            </div>
            <button
              type="button"
              onClick={() => openAddAddress()}
              className="px-4 py-2 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Address</span>
            </button>
          </div>

          {showAddrForm && (
            <form onSubmit={handleSaveAddress} className="bg-white border border-stone-300 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-stone-100">
                <h3 className="text-sm font-semibold text-stone-900">
                  {addrId ? 'Edit Saved Address' : 'Add Delivery Address'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddrForm(false)}
                  className="text-xs text-stone-500 hover:text-stone-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Address Label</label>
                  <input
                    type="text"
                    value={addrLabel}
                    onChange={(e) => setAddrLabel(e.target.value)}
                    placeholder="Home / Office"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Recipient Name *</label>
                  <input
                    type="text"
                    required
                    value={addrName}
                    onChange={(e) => setAddrName(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Mobile *</label>
                  <input
                    type="tel"
                    required
                    value={addrMobile}
                    onChange={(e) => setAddrMobile(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-medium text-stone-700 mb-1">Complete Street Address *</label>
                  <input
                    type="text"
                    required
                    value={addrStreet}
                    onChange={(e) => setAddrStreet(e.target.value)}
                    placeholder="House/Flat No., Building, Street, Landmark"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Area / Locality</label>
                  <input
                    type="text"
                    value={addrArea}
                    onChange={(e) => setAddrArea(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">State *</label>
                  <input
                    type="text"
                    required
                    value={addrState}
                    onChange={(e) => setAddrState(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">6-Digit PIN Code *</label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    pattern="[0-9]{6}"
                    value={addrPin}
                    onChange={(e) => setAddrPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
                  />
                </div>
                <div className="sm:col-span-2 flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addrDefault}
                      onChange={(e) => setAddrDefault(e.target.checked)}
                    />
                    <span className="text-stone-700 font-medium">Set as default delivery address</span>
                  </label>
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 bg-[#0F5A43] text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Address'}
              </button>
            </form>
          )}

          {addresses.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-xs text-stone-500">
              No saved addresses yet. Add one above so checkout fills automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {addresses.map((addr) => (
                <div key={addr.id} className="bg-white border border-stone-200 rounded-2xl p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-stone-900">{addr.label}</span>
                      {addr.isDefault && (
                        <span className="px-2 py-0.5 bg-[#0F5A43]/10 text-[#0F5A43] text-[10px] font-semibold rounded">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => openAddAddress(addr)}
                        className="text-[#0F5A43] font-medium hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAddress(addr.id)}
                        className="text-stone-400 hover:text-red-700 cursor-pointer"
                        title="Delete address"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-xs text-stone-700 leading-relaxed">
                    <div className="font-semibold text-stone-900">{addr.fullName}</div>
                    <div>
                      {addr.address}
                      {addr.area ? `, ${addr.area}` : ''}
                    </div>
                    <div>
                      {addr.city}, {addr.state} — {addr.pinCode}
                    </div>
                    <div className="text-stone-500 mt-1">Mobile: {addr.mobile}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MY ORDERS & TRACKING */}
      {tab === 'orders' && (
        <div className="-mx-4 sm:-mx-6">
          <MyOrdersView
            user={user}
            storeConfig={storeConfig}
            onResumePayment={onResumePayment}
          />
        </div>
      )}

      {/* TAB 4: PAYMENT HISTORY */}
      {tab === 'payments' && (
        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">My Payment History</h2>
            <p className="text-xs text-stone-500">Only verified transactions belonging to your account are shown here.</p>
          </div>
          {loadingPayments ? (
            <div className="text-xs text-stone-500 py-6">Loading payment records...</div>
          ) : payments.length === 0 ? (
            <div className="text-xs text-stone-500 py-6">No payment transactions recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9F6] border-b border-stone-200 text-stone-600">
                  <tr>
                    <th className="py-2.5 px-3">Order ID</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Method</th>
                    <th className="py-2.5 px-3">Transaction / UTR</th>
                    <th className="py-2.5 px-3">Payment Status</th>
                    <th className="py-2.5 px-3">Refund</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {payments.map((p) => (
                    <tr key={p.orderId}>
                      <td className="py-3 px-3 font-mono font-semibold text-stone-900">{p.orderId}</td>
                      <td className="py-3 px-3 text-stone-600">{new Date(p.createdAt).toLocaleDateString()}</td>
                      <td className="py-3 px-3 font-mono font-semibold text-stone-950">₹{p.amount}</td>
                      <td className="py-3 px-3 text-stone-600">{p.paymentMethod}</td>
                      <td className="py-3 px-3 font-mono text-stone-700">{p.transactionRef || '—'}</td>
                      <td className="py-3 px-3 font-semibold text-stone-800">{p.paymentStatus}</td>
                      <td className="py-3 px-3 text-stone-600">
                        {p.refundStatus !== 'None' ? `${p.refundStatus} (₹${p.refundAmount})` : 'None'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CHANGE PASSWORD & SECURITY */}
      {tab === 'security' && (
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">Account Security &amp; Password</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Sign-in methods linked: {user.providerData.map((p) => p.providerId).join(', ') || 'email'}
            </p>
          </div>

          {secError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{secError}</div>
          )}
          {secFeedback && (
            <div className="p-3 rounded-xl bg-[#0F5A43]/10 border border-[#0F5A43]/30 text-xs text-[#0F5A43]">
              {secFeedback}
            </div>
          )}

          {isPasswordAccount ? (
            <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Current Password</label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">New Password (min 8 chars)</label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Confirm New Password</label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                {saving ? 'Updating...' : 'Change Password'}
              </button>
            </form>
          ) : (
            <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-5 space-y-3 text-xs text-stone-700 max-w-lg">
              <p>
                You signed in using Google ({user.email}). Your password and 2-step authentication are protected by Google.
              </p>
              <button
                type="button"
                onClick={() => void handleSendResetEmail()}
                className="px-4 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-semibold rounded-lg cursor-pointer"
              >
                Send Password Setup / Reset Email
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
