import { useState, useEffect, useCallback } from 'react';
import { Navigate, Link, useSearchParams } from 'react-router-dom';
import {
  User,
  Lock,
  Package,
  Heart,
  Save,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ShoppingCart,
  ShoppingBag,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../utils/api';
import { useStore } from '../store/useStore';
import ProductCard from '../components/ProductCard';

const TABS = [
  { id: 'profile', label: 'Hồ sơ cá nhân', icon: User },
  { id: 'password', label: 'Đổi mật khẩu', icon: Lock },
  { id: 'orders', label: 'Đơn hàng của tôi', icon: Package },
  { id: 'wishlist', label: 'Danh sách yêu thích', icon: Heart },
];

const STATUS_BADGE = {
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Processing: 'bg-blue-50 text-blue-600 border-blue-200',
  Completed: 'bg-emerald-50 text-[#16a34a] border-emerald-200',
  Cancelled: 'bg-rose-50 text-rose-600 border-rose-200',
};

const formatVND = (amount) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);

const formatDate = (iso) => {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
};

const ProfilePage = () => {
  const {
    user,
    token,
    wishlist,
    fetchProfile,
    updateProfile,
    fetchCartAndWishlist,
    toggleWishlist,
    addToCart,
  } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeTab = TABS.some((t) => t.id === tabParam) ? tabParam : 'profile';

  const [profileDraft, setProfileDraft] = useState({});
  const profileForm = {
    name: profileDraft.name ?? user?.name ?? '',
    phone: profileDraft.phone ?? user?.phone ?? '',
    address: profileDraft.address ?? user?.address ?? '',
  };
  const updateProfileField = (field, value) =>
    setProfileDraft((prev) => ({ ...prev, [field]: value }));
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });

  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdMsg, setPwdMsg] = useState({ type: '', text: '' });

  const [myOrders, setMyOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');

  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [wishlistNotice, setWishlistNotice] = useState({ type: '', text: '' });
  const [wishlistBusyId, setWishlistBusyId] = useState(null);

  const loadMyOrders = useCallback(async () => {
    if (!token) return;
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const { data } = await api.get('/orders/my-orders');
      setMyOrders(Array.isArray(data?.orders) ? data.orders : []);
    } catch (error) {
      setOrdersError(getApiErrorMessage(error, 'Không thể tải danh sách đơn hàng'));
    } finally {
      setOrdersLoading(false);
    }
  }, [token]);

  const loadWishlist = useCallback(async () => {
    if (!token) return;
    setWishlistLoading(true);
    try {
      await fetchCartAndWishlist();
    } catch (error) {
      setWishlistNotice({
        type: 'error',
        text: getApiErrorMessage(error, 'Không thể đồng bộ danh sách yêu thích'),
      });
    } finally {
      setWishlistLoading(false);
    }
  }, [token, fetchCartAndWishlist]);

  useEffect(() => {
    if (!token) return;
    let active = true;

    const bootstrap = async () => {
      fetchProfile().catch(() => {});

      setOrdersLoading(true);
      setOrdersError('');
      try {
        const { data } = await api.get('/orders/my-orders');
        if (active) setMyOrders(Array.isArray(data?.orders) ? data.orders : []);
      } catch (error) {
        if (active) setOrdersError(getApiErrorMessage(error, 'Không thể tải danh sách đơn hàng'));
      } finally {
        if (active) setOrdersLoading(false);
      }

      setWishlistLoading(true);
      try {
        await fetchCartAndWishlist();
      } catch (error) {
        if (active) {
          setWishlistNotice({
            type: 'error',
            text: getApiErrorMessage(error, 'Không thể đồng bộ danh sách yêu thích'),
          });
        }
      } finally {
        if (active) setWishlistLoading(false);
      }
    };

    bootstrap();
    return () => {
      active = false;
    };
  }, [token, fetchProfile, fetchCartAndWishlist]);

  if (!user || !token) {
    return <Navigate to="/auth" replace />;
  }

  const handleTabChange = (tabId) => {
    setSearchParams(tabId === 'profile' ? {} : { tab: tabId }, { replace: true });
    setProfileMsg({ type: '', text: '' });
    setPwdMsg({ type: '', text: '' });
    setWishlistNotice({ type: '', text: '' });
    if (tabId === 'orders') {
      loadMyOrders();
    } else if (tabId === 'wishlist') {
      loadWishlist();
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (profileSaving) return;

    const trimmedName = profileForm.name.trim();
    if (!trimmedName) {
      setProfileMsg({ type: 'error', text: 'Họ tên không được để trống.' });
      return;
    }

    setProfileSaving(true);
    setProfileMsg({ type: '', text: '' });
    try {
      const res = await updateProfile({
        name: trimmedName,
        phone: profileForm.phone.trim(),
        address: profileForm.address.trim(),
      });
      setProfileDraft({});
      setProfileMsg({
        type: 'success',
        text: res?.message || 'Đã cập nhật thông tin hồ sơ thành công.',
      });
    } catch (error) {
      setProfileMsg({
        type: 'error',
        text: error?.message || 'Cập nhật hồ sơ thất bại, vui lòng thử lại.',
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwdSaving) return;

    const { currentPassword, newPassword, confirmPassword } = pwdForm;
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwdMsg({ type: 'error', text: 'Vui lòng điền đầy đủ tất cả các trường.' });
      return;
    }
    if (newPassword.length < 6) {
      setPwdMsg({ type: 'error', text: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdMsg({ type: 'error', text: 'Xác nhận mật khẩu mới không khớp.' });
      return;
    }
    if (newPassword === currentPassword) {
      setPwdMsg({ type: 'error', text: 'Mật khẩu mới phải khác mật khẩu hiện tại.' });
      return;
    }

    setPwdSaving(true);
    setPwdMsg({ type: '', text: '' });
    try {
      const { data } = await api.put('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwdMsg({
        type: 'success',
        text: data?.message || 'Đổi mật khẩu thành công.',
      });
    } catch (error) {
      setPwdMsg({
        type: 'error',
        text: getApiErrorMessage(error, 'Đổi mật khẩu thất bại, vui lòng thử lại.'),
      });
    } finally {
      setPwdSaving(false);
    }
  };

  const handleRemoveWishlist = async (product) => {
    if (wishlistBusyId) return;
    setWishlistBusyId(product._id);
    setWishlistNotice({ type: '', text: '' });
    try {
      const res = await toggleWishlist(product);
      setWishlistNotice({
        type: res?.success ? 'success' : 'error',
        text: res?.message || 'Đã cập nhật danh sách yêu thích.',
      });
    } finally {
      setWishlistBusyId(null);
    }
  };

  const handleAddWishlistToCart = async (product) => {
    if (wishlistBusyId) return;
    setWishlistBusyId(product._id);
    setWishlistNotice({ type: '', text: '' });
    try {
      const res = await addToCart(product, 1);
      if (res?.success) {
        setWishlistNotice({
          type: 'success',
          text: `Đã thêm "${product.name}" vào giỏ hàng.`,
        });
      } else {
        setWishlistNotice({
          type: 'error',
          text: res?.message || 'Không thể thêm sản phẩm vào giỏ hàng.',
        });
      }
    } finally {
      setWishlistBusyId(null);
    }
  };

  return (
    <main className="min-h-screen bg-[#f8fafc] py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar 4 tab bên trái */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl shadow-sm p-4 space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <div className="w-11 h-11 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center font-extrabold text-base shrink-0">
              {(user.name || user.email || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">{user.name || 'Thành viên'}</p>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
              <span className="inline-block mt-1 px-2 py-0.5 rounded bg-blue-50 text-blue-600 text-[10px] font-bold uppercase">
                {user.role || 'Customer'}
              </span>
            </div>
          </div>

          <nav className="space-y-1">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              const badge = id === 'orders' ? myOrders.length : id === 'wishlist' ? wishlist.length : null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleTabChange(id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
                    active
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-[#f8fafc] hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </span>
                  {badge !== null && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        active ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-600'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Nội dung chính bên phải */}
        <section className="lg:col-span-9 bg-white border border-slate-200 rounded-xl shadow-sm p-5 sm:p-6">
          {/* Tab 1: Hồ sơ cá nhân */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-4 max-w-xl">
              <div className="pb-3 border-b border-slate-100">
                <h1 className="text-base font-extrabold text-slate-900">Hồ sơ cá nhân</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Quản lý thông tin liên hệ và địa chỉ giao hàng mặc định.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) => updateProfileField('name', e.target.value)}
                  placeholder="Nhập họ tên của bạn"
                  className="w-full px-3.5 py-2 text-sm bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600 transition-all duration-200"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
                <input
                  type="tel"
                  value={profileForm.phone}
                  onChange={(e) => updateProfileField('phone', e.target.value)}
                  placeholder="VD: 0901234567"
                  className="w-full px-3.5 py-2 text-sm bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600 transition-all duration-200"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Địa chỉ mặc định</label>
                <textarea
                  rows={3}
                  value={profileForm.address}
                  onChange={(e) => updateProfileField('address', e.target.value)}
                  placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
                  className="w-full px-3.5 py-2 text-sm bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600 transition-all duration-200"
                />
              </div>

              {profileMsg.text && (
                <div
                  role={profileMsg.type === 'error' ? 'alert' : 'status'}
                  className={`p-3 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                    profileMsg.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-[#16a34a]'
                      : 'bg-rose-50 border-rose-200 text-rose-600'
                  }`}
                >
                  {profileMsg.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{profileMsg.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={profileSaving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider shadow-sm transition-all duration-200"
              >
                {profileSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{profileSaving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
              </button>
            </form>
          )}

          {/* Tab 2: Đổi mật khẩu */}
          {activeTab === 'password' && (
            <form onSubmit={handleChangePassword} className="space-y-4 max-w-xl">
              <div className="pb-3 border-b border-slate-100">
                <h1 className="text-base font-extrabold text-slate-900">Đổi mật khẩu</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Đặt mật khẩu mạnh tối thiểu 6 ký tự để bảo vệ tài khoản.
                </p>
              </div>

              {[
                { key: 'currentPassword', label: 'Mật khẩu cũ', placeholder: 'Nhập mật khẩu hiện tại' },
                { key: 'newPassword', label: 'Mật khẩu mới', placeholder: 'Nhập mật khẩu mới (>= 6 ký tự)' },
                { key: 'confirmPassword', label: 'Xác nhận mật khẩu mới', placeholder: 'Nhập lại mật khẩu mới' },
              ].map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {field.label} *
                  </label>
                  <input
                    type="password"
                    required
                    value={pwdForm[field.key]}
                    onChange={(e) => setPwdForm({ ...pwdForm, [field.key]: e.target.value })}
                    placeholder={field.placeholder}
                    className="w-full px-3.5 py-2 text-sm bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600 transition-all duration-200"
                  />
                </div>
              ))}

              {pwdMsg.text && (
                <div
                  role={pwdMsg.type === 'error' ? 'alert' : 'status'}
                  className={`p-3 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                    pwdMsg.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-[#16a34a]'
                      : 'bg-rose-50 border-rose-200 text-rose-600'
                  }`}
                >
                  {pwdMsg.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{pwdMsg.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={pwdSaving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider shadow-sm transition-all duration-200"
              >
                {pwdSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                <span>{pwdSaving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}</span>
              </button>
            </form>
          )}

          {/* Tab 3: Đơn hàng của tôi */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h1 className="text-base font-extrabold text-slate-900">Đơn hàng của tôi</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Theo dõi lịch sử và trạng thái các đơn hàng đã đặt.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={ordersLoading}
                    onClick={loadMyOrders}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-[#f8fafc] hover:bg-slate-100 text-slate-600 text-xs font-semibold disabled:opacity-50 transition-all duration-200"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                    <span>Làm mới</span>
                  </button>
                  <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-600 text-xs font-bold">
                    {myOrders.length} đơn hàng
                  </span>
                </div>
              </div>

              {ordersError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600 flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{ordersError}</span>
                  </span>
                  <button type="button" onClick={loadMyOrders} className="underline font-bold">
                    Thử lại
                  </button>
                </div>
              )}

              {ordersLoading && myOrders.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-rose-600" />
                  <p className="text-xs font-medium">Đang tải đơn hàng của bạn...</p>
                </div>
              ) : myOrders.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">Bạn chưa có đơn hàng nào</p>
                  <Link
                    to="/catalog"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all duration-200"
                  >
                    Khám phá Gaming Gear
                  </Link>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-[#f8fafc]">
                        <th className="py-2.5 px-3 rounded-tl-lg">Mã đơn</th>
                        <th className="py-2.5 px-3">Ngày đặt</th>
                        <th className="py-2.5 px-3">Sản phẩm</th>
                        <th className="py-2.5 px-3">Tổng tiền</th>
                        <th className="py-2.5 px-3 rounded-tr-lg">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {myOrders.map((order) => {
                        const firstItem = order.items?.[0];
                        const totalQty = (order.items || []).reduce((s, it) => s + (it.quantity || 1), 0);
                        return (
                          <tr key={order._id} className="hover:bg-[#f8fafc] transition-all duration-200">
                            <td className="py-3 px-3 font-bold text-slate-900 font-mono text-[11px]">{order._id}</td>
                            <td className="py-3 px-3 text-slate-600 whitespace-nowrap">{formatDate(order.createdAt)}</td>
                            <td className="py-3 px-3 text-slate-600">
                              <p className="font-semibold text-slate-800 truncate max-w-[220px]">
                                {firstItem?.name || `${order.items?.length || 0} sản phẩm`}
                                {order.items?.length > 1 ? ` (+${order.items.length - 1} món khác)` : ''}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Tổng SL: {totalQty} • Thanh toán: {order.paymentMethod || 'COD'}
                              </p>
                            </td>
                            <td className="py-3 px-3 font-bold text-rose-600 whitespace-nowrap">
                              {formatVND(order.totalAmount)}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                                  STATUS_BADGE[order.status] || STATUS_BADGE.Pending
                                }`}
                              >
                                {order.status || 'Pending'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Danh sách yêu thích (Wishlist) */}
          {activeTab === 'wishlist' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h1 className="text-base font-extrabold text-slate-900">Danh sách yêu thích</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Các sản phẩm bạn đã lưu để mua sau.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-600 text-xs font-bold">
                  {wishlist.length} sản phẩm
                </span>
              </div>

              {wishlistNotice.text && (
                <div
                  role={wishlistNotice.type === 'error' ? 'alert' : 'status'}
                  className={`p-3 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                    wishlistNotice.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-600'
                      : 'bg-blue-50 border-blue-200 text-blue-600'
                  }`}
                >
                  {wishlistNotice.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{wishlistNotice.text}</span>
                </div>
              )}

              {wishlistLoading && wishlist.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-rose-600" />
                  <p className="text-xs font-medium">Đang tải danh sách yêu thích...</p>
                </div>
              ) : wishlist.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <Heart className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">Danh sách yêu thích đang trống</p>
                  <Link
                    to="/catalog"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all duration-200"
                  >
                    Tìm sản phẩm yêu thích
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {wishlist.map((product) => {
                    const inStock = (product.stock || 0) > 0;
                    const busy = wishlistBusyId === product._id;
                    return (
                      <div key={product._id} className="flex flex-col gap-2">
                        <ProductCard product={product} />
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRemoveWishlist(product)}
                            className="py-2 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 disabled:opacity-50 text-slate-600 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Bỏ tim</span>
                          </button>
                          <button
                            type="button"
                            disabled={!inStock || busy}
                            onClick={() => handleAddWishlistToCart(product)}
                            className={`py-2 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 ${
                              inStock && !busy
                                ? 'bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white border border-blue-200'
                                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                            }`}
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>Thêm vào giỏ</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default ProfilePage;
