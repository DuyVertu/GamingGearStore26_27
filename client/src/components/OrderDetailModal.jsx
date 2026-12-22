import { useState, useEffect, useCallback } from 'react';
import {
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Package,
  MapPin,
  CreditCard,
  Calendar,
  Hash,
  RefreshCw,
  User,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../utils/api';
import { formatOrderCode } from '../utils/order';
import ConfirmModal from './ConfirmModal';

const PLACEHOLDER_IMG = 'https://placehold.co/400x400/f1f5f9/0f172a?text=Gaming+Gear';

const ORDER_STATUSES = ['Pending', 'Processing', 'Completed', 'Cancelled'];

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

const OrderDetailModal = ({
  isOpen = false,
  orderId = null,
  isAdmin = false,
  onClose,
  onOrderUpdated,
}) => {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState({ type: '', text: '' });
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!isOpen || !orderId) return undefined;

    const controller = new AbortController();

    const fetchOrderDetail = async () => {
      setLoading(true);
      setError('');
      setStatusFeedback({ type: '', text: '' });
      try {
        const { data } = await api.get(`/orders/${orderId}`, {
          signal: controller.signal,
        });
        setOrder(data?.order || null);
      } catch (err) {
        if (err?.code === 'ERR_CANCELED') return;
        setOrder(null);
        setError(getApiErrorMessage(err, 'Không thể tải chi tiết đơn hàng'));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchOrderDetail();
    return () => controller.abort();
  }, [isOpen, orderId, reloadTick]);

  const handleClose = useCallback(() => {
    if (statusUpdating) return;
    setCancelConfirmOpen(false);
    setStatusFeedback({ type: '', text: '' });
    onClose?.();
  }, [statusUpdating, onClose]);

  useEffect(() => {
    if (!isOpen || cancelConfirmOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !statusUpdating) {
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, cancelConfirmOpen, statusUpdating, handleClose]);

  if (!isOpen || !orderId) return null;

  const commitStatusUpdate = async (nextStatus) => {
    if (!order || statusUpdating || order.status === nextStatus) return;

    setStatusUpdating(true);
    setStatusFeedback({ type: '', text: '' });
    try {
      const { data } = await api.patch(`/orders/${order._id}/status`, {
        status: nextStatus,
      });
      const updated = data?.order;
      const mergedOrder = updated
        ? {
            ...order,
            ...updated,
            items: order.items,
          }
        : { ...order, status: nextStatus };

      setOrder(mergedOrder);
      const displayCode = formatOrderCode(mergedOrder);
      const successText =
        data?.message ||
        (nextStatus === 'Cancelled'
          ? `Đã hủy đơn hàng ${displayCode} và hoàn lại tồn kho thành công`
          : `Đã cập nhật trạng thái đơn hàng sang ${nextStatus}`);

      setStatusFeedback({ type: 'success', text: successText });
      setCancelConfirmOpen(false);
      onOrderUpdated?.(mergedOrder, successText, nextStatus);
    } catch (err) {
      setStatusFeedback({
        type: 'error',
        text: getApiErrorMessage(err, 'Không thể cập nhật trạng thái đơn hàng'),
      });
      setCancelConfirmOpen(false);
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleSelectStatus = (nextStatus) => {
    if (!order || nextStatus === order.status || statusUpdating) return;
    if (nextStatus === 'Cancelled') {
      setCancelConfirmOpen(true);
      return;
    }
    commitStatusUpdate(nextStatus);
  };

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget && !statusUpdating && !cancelConfirmOpen) {
      handleClose();
    }
  };

  const isCancelled = order?.status === 'Cancelled';
  const totalQuantity = (order?.items || []).reduce(
    (sum, item) => sum + Number(item.quantity || 1),
    0
  );

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-detail-modal-title"
        onClick={handleBackdropClick}
        className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <Package className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="order-detail-modal-title"
                  className="text-sm sm:text-base font-extrabold text-slate-900"
                >
                  Chi tiết đơn hàng
                </h2>
                <p className="text-[11px] font-mono text-slate-500 truncate">
                  Mã đơn: {order ? formatOrderCode(order) : 'Đang tải...'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={statusUpdating}
              onClick={handleClose}
              aria-label="Đóng chi tiết đơn hàng"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-all duration-200 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 overflow-y-auto space-y-4 flex-1">
            {loading ? (
              <div className="py-14 flex flex-col items-center justify-center gap-2.5 text-slate-500">
                <Loader2 className="w-7 h-7 animate-spin text-rose-600" />
                <p className="text-xs font-medium">Đang tải thông tin chi tiết đơn hàng...</p>
              </div>
            ) : error ? (
              <div className="py-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-900">Không thể tải đơn hàng</p>
                <p className="text-xs text-rose-600 max-w-md mx-auto">{error}</p>
                <button
                  type="button"
                  onClick={() => setReloadTick((prev) => prev + 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all duration-200"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Thử lại</span>
                </button>
              </div>
            ) : order ? (
              <>
                {/* Thanh tóm tắt trạng thái & ngày đặt */}
                <div className="bg-[#f8fafc] border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-600">
                      <Hash className="w-3.5 h-3.5 text-slate-400" />
                      <strong className="font-mono text-slate-900">
                        {formatOrderCode(order)}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-slate-600">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatDate(order.createdAt)}</span>
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-bold ${
                      STATUS_BADGE[order.status] || STATUS_BADGE.Pending
                    }`}
                  >
                    {order.status || 'Pending'}
                  </span>
                </div>

                {/* Khu vực điều phối trạng thái cho Admin */}
                {isAdmin && (
                  <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                          Điều phối trạng thái (Owner)
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {isCancelled
                            ? 'Đơn hàng đã hủy — tồn kho đã được hoàn lại và không thể thay đổi thêm.'
                            : 'Chọn Cancelled sẽ hiện xác nhận và tự động hoàn lại tồn kho sản phẩm.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          aria-label="Đổi trạng thái đơn hàng"
                          value={order.status}
                          disabled={statusUpdating || isCancelled}
                          onChange={(e) => handleSelectStatus(e.target.value)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-bold focus:outline-none focus:border-rose-600 disabled:opacity-60 disabled:cursor-not-allowed ${
                            isCancelled
                              ? 'border-rose-200 bg-rose-50 text-rose-600'
                              : 'border-slate-200 bg-white text-slate-800'
                          }`}
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        {statusUpdating && (
                          <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                        )}
                      </div>
                    </div>

                    {statusFeedback.text && (
                      <div
                        role={statusFeedback.type === 'error' ? 'alert' : 'status'}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                          statusFeedback.type === 'error'
                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                            : 'bg-emerald-50 border-emerald-200 text-[#16a34a]'
                        }`}
                      >
                        {statusFeedback.type === 'error' ? (
                          <AlertCircle className="w-4 h-4 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        )}
                        <span>{statusFeedback.text}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Thông tin người nhận & Phương thức thanh toán */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 pb-1 border-b border-slate-100">
                      <MapPin className="w-3.5 h-3.5 text-rose-600" />
                      <span>Thông tin người nhận & Giao hàng</span>
                    </div>
                    <p className="font-bold text-slate-900 text-sm">
                      {order.shippingAddress?.fullName || order.user?.name || '—'}
                    </p>
                    <p className="text-slate-600">
                      SĐT:{' '}
                      <strong className="text-slate-800">
                        {order.shippingAddress?.phone || order.user?.phone || '—'}
                      </strong>
                    </p>
                    <p className="text-slate-600 leading-relaxed">
                      Địa chỉ: {order.shippingAddress?.address || '—'}
                    </p>
                    {isAdmin && order.user?.email && (
                      <p className="pt-1 text-[11px] text-slate-500 inline-flex items-center gap-1">
                        <User className="w-3 h-3 text-blue-600" />
                        <span>
                          Tài khoản: {order.user.name} ({order.user.email})
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 pb-1 border-b border-slate-100">
                      <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                      <span>Phương thức thanh toán</span>
                    </div>
                    <p className="font-bold text-blue-600 text-sm">
                      {order.paymentMethod === 'Bank'
                        ? 'Chuyển khoản Ngân hàng (Bank)'
                        : 'Thanh toán khi nhận hàng (COD)'}
                    </p>
                    <p className="text-slate-600">
                      Số lượng sản phẩm: <strong className="text-slate-900">{totalQuantity}</strong> món
                    </p>
                    <p className="text-slate-600">
                      Tổng giá trị:{' '}
                      <strong className="text-rose-600 text-sm">
                        {formatVND(order.totalAmount)}
                      </strong>
                    </p>
                  </div>
                </div>

                {/* Bảng danh sách sản phẩm */}
                <div className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Danh sách sản phẩm ({order.items?.length || 0} dòng)
                  </h3>
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#f8fafc] border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                            <th className="py-2.5 px-3">Sản phẩm</th>
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">Đơn giá</th>
                            <th className="py-2.5 px-3 text-center whitespace-nowrap">SL</th>
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">Thành tiền</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(order.items || []).map((item, idx) => {
                            const itemImg =
                              item.image || item.product?.images?.[0] || PLACEHOLDER_IMG;
                            const qty = Number(item.quantity || 1);
                            const unitPrice = Number(item.price || 0);
                            const lineTotal = unitPrice * qty;

                            return (
                              <tr key={item._id || item.product?._id || idx} className="bg-white">
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center gap-2.5">
                                    <img
                                      src={itemImg}
                                      alt={item.name}
                                      onError={(e) => {
                                        e.currentTarget.src = PLACEHOLDER_IMG;
                                      }}
                                      className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0 bg-[#f8fafc]"
                                    />
                                    <div className="min-w-0">
                                      <p className="font-semibold text-slate-900 line-clamp-2">
                                        {item.name}
                                      </p>
                                      {(item.product?.brand || item.product?.category) && (
                                        <p className="text-[11px] text-slate-500">
                                          {[item.product?.brand, item.product?.category]
                                            .filter(Boolean)
                                            .join(' • ')}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-right text-slate-600 font-medium whitespace-nowrap">
                                  {formatVND(unitPrice)}
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-600 font-bold">
                                    x{qty}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                                  {formatVND(lineTotal)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Tổng cộng */}
                <div className="bg-[#f8fafc] border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Tổng cộng thanh toán
                  </span>
                  <span className="text-lg font-extrabold text-rose-600">
                    {formatVND(order.totalAmount)}
                  </span>
                </div>
              </>
            ) : null}
          </div>

          {/* Footer */}
          <div className="px-5 py-3 bg-[#f8fafc] border-t border-slate-100 flex items-center justify-end shrink-0">
            <button
              type="button"
              disabled={statusUpdating}
              onClick={handleClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 disabled:opacity-50 transition-all duration-200"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>

      {/* ConfirmModal khi Admin chọn hủy đơn trong modal */}
      <ConfirmModal
        isOpen={cancelConfirmOpen}
        title="Xác nhận hủy đơn hàng"
        message={
          <>
            Bạn có chắc muốn chuyển đơn hàng{' '}
            <strong className="font-mono text-slate-900">{formatOrderCode(order)}</strong> sang
            trạng thái <strong className="text-rose-600">Cancelled</strong>? Hệ thống sẽ tự động
            hoàn lại số lượng tồn kho của các sản phẩm trong đơn và không thể hoàn tác.
          </>
        }
        confirmText="Xác nhận hủy đơn"
        cancelText="Giữ nguyên"
        variant="danger"
        loading={statusUpdating}
        onConfirm={() => commitStatusUpdate('Cancelled')}
        onCancel={() => setCancelConfirmOpen(false)}
      />
    </>
  );
};

export default OrderDetailModal;
