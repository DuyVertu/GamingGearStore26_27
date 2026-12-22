import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  MapPin,
  CreditCard,
  ClipboardCheck,
  AlertCircle,
  CheckCircle2,
  QrCode,
  Loader2,
  ArrowRight,
  Package,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import ConfirmModal from '../components/ConfirmModal';

const PLACEHOLDER_IMG = 'https://placehold.co/400x400/f1f5f9/0f172a?text=Gaming+Gear';
const QR_SAMPLE = 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=GEARVN-BANK-TRANSFER-DEMO';
const formatVND = (val) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val || 0);

const CHECKOUT_STEPS = [
  { id: 1, label: 'Bước 1: Địa chỉ nhận hàng', short: 'Shipping', icon: MapPin },
  { id: 2, label: 'Bước 2: Thanh toán COD / Bank', short: 'Payment', icon: CreditCard },
  { id: 3, label: 'Bước 3: Xác nhận đơn hàng', short: 'Review', icon: ClipboardCheck },
];

const CheckoutPage = ({ onNavigateAuth, onOrderCreated }) => {
  const navigate = useNavigate();
  const { cart, user, token, updateCartQty, removeFromCart, clearCart, createOrder } = useStore();
  const [activeStep, setActiveStep] = useState(1);
  const [shippingEdits, setShippingEdits] = useState({});
  const shipping = {
    fullName: shippingEdits.fullName ?? user?.name ?? '',
    phone: shippingEdits.phone ?? user?.phone ?? '',
    address: shippingEdits.address ?? user?.address ?? '',
  };
  const updateShippingField = (field, value) =>
    setShippingEdits((prev) => ({ ...prev, [field]: value }));
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [authPrompt, setAuthPrompt] = useState(false);
  const [createdOrder, setCreatedOrder] = useState(null);
  const [orderMetrics, setOrderMetrics] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [cartNotice, setCartNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cartBusyId, setCartBusyId] = useState(null);
  const [cartConfirm, setCartConfirm] = useState(null);

  const totalItems = cart.reduce((sum, item) => sum + (item.qty || item.quantity || 1), 0);
  const totalAmount = cart.reduce((sum, item) => sum + (item.price || 0) * (item.qty || item.quantity || 1), 0);

  const handleGoAuth = () => {
    if (onNavigateAuth) {
      onNavigateAuth();
    } else {
      navigate('/auth');
    }
  };

  const handleUpdateQty = async (item, nextQty) => {
    if (cartBusyId) return;
    if (nextQty <= 0) {
      setCartConfirm({ type: 'remove-item', item });
      return;
    }
    setCartNotice('');
    setErrorMsg('');
    setCartBusyId(item._id);
    try {
      const res = await updateCartQty(item._id, nextQty);
      if (res && !res.success) {
        setCartNotice(res.message || 'Không thể cập nhật số lượng sản phẩm');
      }
    } finally {
      setCartBusyId(null);
    }
  };

  const executeRemoveItem = async (productId) => {
    if (cartBusyId) return;
    setCartNotice('');
    setErrorMsg('');
    setCartBusyId(productId);
    try {
      const res = await removeFromCart(productId);
      if (res && !res.success) {
        setCartNotice(res.message || 'Không thể xóa sản phẩm khỏi giỏ hàng');
      }
      setCartConfirm(null);
    } finally {
      setCartBusyId(null);
    }
  };

  const executeClearCart = async () => {
    if (cartBusyId) return;
    setCartNotice('');
    setErrorMsg('');
    setCartBusyId('ALL');
    try {
      const res = await clearCart();
      if (res && !res.success) {
        setCartNotice(res.message || 'Không thể xóa giỏ hàng');
      }
      setCartConfirm(null);
    } finally {
      setCartBusyId(null);
    }
  };

  const handleConfirmCartAction = () => {
    if (!cartConfirm) return;
    if (cartConfirm.type === 'clear-all') {
      executeClearCart();
    } else if (cartConfirm.type === 'remove-item' && cartConfirm.item) {
      executeRemoveItem(cartConfirm.item._id);
    }
  };

  const handleConfirmOrder = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setErrorMsg('');
    setCartNotice('');

    if (!user || !token) {
      setAuthPrompt(true);
      return;
    }

    if (!shipping.fullName.trim() || !shipping.phone.trim() || !shipping.address.trim()) {
      setActiveStep(1);
      setErrorMsg('Vui lòng điền đầy đủ Họ tên, SĐT và Địa chỉ nhận hàng ở Bước 1.');
      return;
    }

    if (cart.length === 0) return;

    setActiveStep(3);
    setSubmitting(true);
    try {
      const { order, metrics } = await createOrder({
        items: cart,
        shippingAddress: {
          fullName: shipping.fullName.trim(),
          phone: shipping.phone.trim(),
          address: shipping.address.trim(),
        },
        paymentMethod,
      });

      setCreatedOrder(order);
      setOrderMetrics(metrics || null);
      if (onOrderCreated) onOrderCreated(order);
    } catch (err) {
      const msg = err?.message || 'Đặt hàng thất bại, vui lòng thử lại.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (createdOrder) {
    return (
      <main className="min-h-screen bg-[#f8fafc] py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mx-auto bg-white border border-emerald-200 rounded-xl shadow-sm p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2 pb-5 border-b border-slate-100">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 border border-emerald-200 text-[#16a34a] flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">Đặt hàng thành công!</h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Cảm ơn bạn đã mua sắm tại GamingGear Store. Đơn hàng của bạn đã được lưu trên hệ thống.
            </p>
            <div className="inline-flex flex-wrap items-center justify-center gap-2 pt-2">
              <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-900 text-xs font-extrabold">
                Mã đơn: {createdOrder._id}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
                Trạng thái: {createdOrder.status || 'Pending'}
              </span>
              {orderMetrics?.executionTimeMs !== undefined && (
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-600 text-[11px] font-bold">
                  Xử lý: {orderMetrics.executionTimeMs}ms
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#f8fafc] border border-slate-200 rounded-xl p-4">
            <div className="space-y-1">
              <p className="font-bold uppercase tracking-wider text-slate-500 text-[11px]">Thông tin nhận hàng</p>
              <p className="font-bold text-slate-900">{createdOrder.shippingAddress?.fullName}</p>
              <p className="text-slate-600">SĐT: {createdOrder.shippingAddress?.phone}</p>
              <p className="text-slate-600">{createdOrder.shippingAddress?.address}</p>
            </div>
            <div className="space-y-1">
              <p className="font-bold uppercase tracking-wider text-slate-500 text-[11px]">Thanh toán</p>
              <p className="font-bold text-blue-600">
                {createdOrder.paymentMethod === 'Bank'
                  ? 'Chuyển khoản Ngân hàng (Bank)'
                  : 'Thanh toán khi nhận hàng (COD)'}
              </p>
              <p className="text-slate-600">
                Tổng thanh toán: <strong className="text-rose-600 text-sm">{formatVND(createdOrder.totalAmount)}</strong>
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Chi tiết sản phẩm ({createdOrder.items?.length || 0} món)
            </h2>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {(createdOrder.items || []).map((item, idx) => (
                <div key={item.product || idx} className="p-3 bg-white flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={item.image || PLACEHOLDER_IMG}
                      alt={item.name}
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{item.name}</p>
                      <p className="text-slate-500">
                        {formatVND(item.price)} × <strong className="text-blue-600">{item.quantity}</strong>
                      </p>
                    </div>
                  </div>
                  <span className="font-bold text-slate-900 shrink-0">
                    {formatVND((item.price || 0) * (item.quantity || 1))}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              to="/profile?tab=orders"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold uppercase tracking-wider shadow-sm transition-all duration-200"
            >
              <Package className="w-4 h-4" />
              <span>Xem đơn hàng của tôi</span>
            </Link>
            <Link
              to="/catalog"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold uppercase tracking-wider transition-all duration-200"
            >
              <span>Tiếp tục mua sắm</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f8fafc] py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl shadow-sm p-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-rose-600" />
            <h1 className="text-lg font-extrabold text-slate-900">Giỏ Hàng & Thanh Toán One-Page</h1>
            <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-600 text-xs font-bold">{totalItems} món</span>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              disabled={cartBusyId !== null || submitting}
              onClick={() => setCartConfirm({ type: 'clear-all' })}
              className="text-xs font-semibold text-slate-500 hover:text-rose-600 disabled:opacity-40 transition-all duration-200"
            >
              Xóa toàn bộ giỏ
            </button>
          )}
        </div>

        {/* Thanh chuyển 3 bước tức thì (0ms client state) */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 bg-white border border-slate-200 rounded-xl shadow-sm p-2.5">
          {CHECKOUT_STEPS.map((step) => {
            const StepIcon = step.icon;
            const isActive = activeStep === step.id;
            const isDone = activeStep > step.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveStep(step.id)}
                className={`flex items-center justify-center sm:justify-start gap-2 px-3 py-2 rounded-lg text-xs font-bold border transition-all duration-150 ${
                  isActive
                    ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                    : isDone
                      ? 'bg-emerald-50 text-[#16a34a] border-emerald-200 hover:bg-emerald-100/70'
                      : 'bg-[#f8fafc] text-slate-600 border-slate-200 hover:border-rose-300'
                }`}
              >
                <StepIcon className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline truncate">{step.label}</span>
                <span className="sm:hidden">{step.id}. {step.short}</span>
              </button>
            );
          })}
        </div>

        {authPrompt && (!user || !token) && (
          <div className="bg-white border-2 border-rose-600 rounded-xl shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-rose-600">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p className="text-xs sm:text-sm font-bold">Bạn cần đăng nhập tài khoản trước khi xác nhận thanh toán đơn hàng!</p>
            </div>
            <button type="button" onClick={handleGoAuth} className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold uppercase transition-all duration-200">
              Chuyển sang trang Đăng nhập
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="bg-rose-50 border-2 border-rose-500 rounded-xl shadow-sm p-4 flex items-start gap-2.5 text-rose-700"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-extrabold">Không thể hoàn tất đặt hàng</p>
              <p className="text-xs font-semibold">{errorMsg}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 space-y-3">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">Giỏ hàng của bạn</h2>
              {cartNotice && (
                <div role="alert" className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{cartNotice}</span>
                </div>
              )}
              {cart.length === 0 ? (
                <div className="py-6 text-center space-y-2">
                  <p className="text-xs text-slate-500">Giỏ hàng đang trống.</p>
                  <Link
                    to="/catalog"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all duration-200"
                  >
                    Khám phá sản phẩm
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {cart.map((item) => {
                    const qty = item.qty || item.quantity || 1;
                    const isBusy = cartBusyId === item._id || cartBusyId === 'ALL' || submitting;
                    return (
                      <div key={item._id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img src={item.images?.[0] || PLACEHOLDER_IMG} alt={item.name} className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0" />
                          <div className="min-w-0">
                            <h3 className="text-xs sm:text-sm font-semibold text-slate-900 truncate">{item.name}</h3>
                            <p className="text-xs font-bold text-rose-600">
                              {formatVND(item.price)}
                              <span className={`text-[11px] font-medium ml-2 ${item.stock > 0 ? 'text-[#16a34a]' : 'text-rose-600'}`}>
                                Kho: {item.stock}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateQty(item, qty - 1)}
                            aria-label="Giảm số lượng"
                            className="p-1 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-bold w-6 text-center">{qty}</span>
                          <button
                            type="button"
                            disabled={isBusy || qty >= item.stock}
                            onClick={() => handleUpdateQty(item, qty + 1)}
                            aria-label="Tăng số lượng"
                            className="p-1 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setCartConfirm({ type: 'remove-item', item })}
                            aria-label={`Xóa ${item.name} khỏi giỏ hàng`}
                            className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section
              onClick={() => setActiveStep(1)}
              className={`bg-white rounded-xl shadow-sm p-4 space-y-3 border transition-all duration-150 ${
                activeStep === 1 ? 'border-rose-500 ring-2 ring-rose-500/15' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-rose-600" />
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                    Bước 1: Địa chỉ nhận hàng (Shipping Address)
                  </h2>
                </div>
                {activeStep === 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveStep(2);
                    }}
                    className="text-[11px] font-bold text-blue-600 hover:text-rose-600 transition-colors"
                  >
                    Tiếp tục Bước 2 →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Họ và tên người nhận *"
                  value={shipping.fullName}
                  onFocus={() => setActiveStep(1)}
                  onChange={(e) => updateShippingField('fullName', e.target.value)}
                  className="px-3 py-2 text-xs bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
                />
                <input
                  type="tel"
                  placeholder="Số điện thoại *"
                  value={shipping.phone}
                  onFocus={() => setActiveStep(1)}
                  onChange={(e) => updateShippingField('phone', e.target.value)}
                  className="px-3 py-2 text-xs bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
                />
              </div>
              <input
                type="text"
                placeholder="Địa chỉ nhận hàng chi tiết *"
                value={shipping.address}
                onFocus={() => setActiveStep(1)}
                onChange={(e) => updateShippingField('address', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
              />
            </section>

            <section
              onClick={() => setActiveStep(2)}
              className={`bg-white rounded-xl shadow-sm p-4 space-y-3 border transition-all duration-150 ${
                activeStep === 2 ? 'border-rose-500 ring-2 ring-rose-500/15' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-rose-600" />
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                    Bước 2: Phương thức thanh toán (Payment Method)
                  </h2>
                </div>
                {activeStep === 2 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveStep(3);
                    }}
                    className="text-[11px] font-bold text-blue-600 hover:text-rose-600 transition-colors"
                  >
                    Sang Bước 3 →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { id: 'COD', title: 'Thanh toán khi nhận hàng (COD)', desc: 'Kiểm tra hàng trước khi thanh toán' },
                  { id: 'Bank', title: 'Chuyển khoản Ngân hàng (QR)', desc: 'Quét mã VietQR tự động điền nội dung' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(m.id);
                      setActiveStep(2);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all duration-150 ${
                      paymentMethod === m.id ? 'bg-rose-50/70 border-rose-600' : 'bg-[#f8fafc] border-slate-200'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">{m.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{m.desc}</p>
                  </button>
                ))}
              </div>
              {paymentMethod === 'Bank' && (
                <div className="p-3 rounded-xl bg-[#f8fafc] border border-slate-200 flex items-center gap-4">
                  <img src={QR_SAMPLE} alt="QR Mẫu" className="w-20 h-20 rounded-lg border border-slate-200 bg-white p-1 shrink-0" />
                  <div className="text-xs space-y-0.5 text-slate-700">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-600 font-bold text-[11px]">
                      <QrCode className="w-3 h-3" /> VietQR Mẫu
                    </span>
                    <p className="font-bold text-slate-900">Vietcombank - STK: 1029384756 (GAMINGGEAR STORE)</p>
                    <p>
                      Số tiền: <strong className="text-rose-600">{formatVND(totalAmount)}</strong>
                    </p>
                  </div>
                </div>
              )}
            </section>
          </div>

          <form
            onSubmit={handleConfirmOrder}
            onClick={() => setActiveStep(3)}
            className={`lg:col-span-5 bg-white rounded-xl shadow-sm p-5 space-y-4 lg:sticky lg:top-20 border transition-all duration-150 ${
              activeStep === 3 ? 'border-rose-500 ring-2 ring-rose-500/15' : 'border-slate-200'
            }`}
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <ClipboardCheck className="w-5 h-5 text-rose-600" />
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                Bước 3: Tóm tắt đơn hàng (Review Order)
              </h2>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1 divide-y divide-slate-100">
              {cart.map((item) => {
                const qty = item.qty || item.quantity || 1;
                return (
                  <div key={item._id} className="py-2 flex items-center justify-between text-xs">
                    <span className="text-slate-700 font-medium truncate max-w-[200px]">
                      {item.name} <strong className="text-blue-600">x{qty}</strong>
                    </span>
                    <span className="font-bold text-slate-900">{formatVND(item.price * qty)}</span>
                  </div>
                );
              })}
            </div>
            <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Người nhận:</span>
                <strong className="text-slate-800 truncate max-w-[190px]">{shipping.fullName || 'Chưa nhập'}</strong>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Thanh toán:</span>
                <strong className="text-slate-800">{paymentMethod}</strong>
              </div>
              <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2">
                <span>Tổng tiền:</span>
                <span className="text-rose-600">{formatVND(totalAmount)}</span>
              </div>
            </div>
            {errorMsg && (
              <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-300 text-xs font-semibold text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}
            <button
              type="submit"
              disabled={cart.length === 0 || submitting}
              className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-extrabold uppercase tracking-wider shadow-sm transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang tạo đơn hàng...</span>
                </>
              ) : (
                <span>Xác nhận đặt hàng ({totalItems} món)</span>
              )}
            </button>
          </form>
        </div>
      </div>
      <ConfirmModal
        isOpen={Boolean(cartConfirm)}
        title={
          cartConfirm?.type === 'clear-all'
            ? 'Xác nhận xóa toàn bộ giỏ hàng'
            : 'Xóa sản phẩm khỏi giỏ hàng'
        }
        message={
          cartConfirm?.type === 'clear-all' ? (
            <>
              Bạn có chắc muốn xóa toàn bộ <strong className="text-slate-900">{totalItems}</strong>{' '}
              sản phẩm đang có trong giỏ hàng không?
            </>
          ) : (
            <>
              Bạn có chắc muốn xóa sản phẩm{' '}
              <strong className="text-slate-900">"{cartConfirm?.item?.name}"</strong> khỏi giỏ hàng
              không?
            </>
          )
        }
        confirmText={cartConfirm?.type === 'clear-all' ? 'Xóa toàn bộ' : 'Xóa sản phẩm'}
        cancelText="Giữ lại"
        variant={cartConfirm?.type === 'clear-all' ? 'danger' : 'warning'}
        loading={cartBusyId !== null}
        onConfirm={handleConfirmCartAction}
        onCancel={() => setCartConfirm(null)}
      />
    </main>
  );
};

export default CheckoutPage;
