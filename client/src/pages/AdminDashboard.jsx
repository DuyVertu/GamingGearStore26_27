import { useState, useEffect, useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import {
  BarChart3,
  Package,
  ShoppingCart,
  Users,
  Plus,
  Edit3,
  Trash2,
  Lock,
  Unlock,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import api, { getApiErrorMessage } from '../utils/api';
import { useStore } from '../store/useStore';

const PLACEHOLDER_IMG = 'https://placehold.co/400x400/f1f5f9/0f172a?text=Gaming+Gear';
const formatVND = (v) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(v || 0);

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

const formatYAxis = (v) => {
  if (v >= 1000000) return `${(v / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1000) return `${Math.round(v / 1000)}K`;
  return String(v);
};

const EMPTY_STATS = {
  totalRevenue: 0,
  completedRevenue: 0,
  totalOrders: 0,
  ordersByStatus: { Pending: 0, Processing: 0, Completed: 0, Cancelled: 0 },
  revenueByDay: [],
  revenueByMonth: [],
  topProducts: [],
};

const EMPTY_FORM = {
  name: '',
  brand: 'Logitech',
  category: 'Chuột',
  price: 1990000,
  originalPrice: 2490000,
  stock: 10,
  image: PLACEHOLDER_IMG,
  description: '',
  specs: {
    switchType: '',
    sensor: '',
    dpi: '',
    pollingRate: '1000Hz',
    connection: 'Wireless',
  },
};

const CATEGORIES = ['Chuột', 'Bàn phím', 'Tai nghe', 'Lót chuột'];

const AdminDashboard = ({ setProducts: propSetProducts }) => {
  const { user, token } = useStore();
  const isOwner = Boolean(user && token && user.role === 'Owner');

  const [tab, setTab] = useState('stats');
  const [chartMode, setChartMode] = useState('month');

  const [stats, setStats] = useState(EMPTY_STATS);
  const [statsLoading, setStatsLoading] = useState(false);

  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [customers, setCustomers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);

  const [banner, setBanner] = useState({ type: '', text: '' });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);

  const [deletingProductId, setDeletingProductId] = useState(null);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [lockingUserId, setLockingUserId] = useState(null);

  const fetchStats = useCallback(async () => {
    if (!isOwner) return;
    setStatsLoading(true);
    try {
      const { data } = await api.get('/orders/stats');
      setStats({
        totalRevenue: Number(data?.totalRevenue || 0),
        completedRevenue: Number(data?.completedRevenue || 0),
        totalOrders: Number(data?.totalOrders || 0),
        ordersByStatus: data?.ordersByStatus || EMPTY_STATS.ordersByStatus,
        revenueByDay: Array.isArray(data?.revenueByDay) ? data.revenueByDay : [],
        revenueByMonth: Array.isArray(data?.revenueByMonth) ? data.revenueByMonth : [],
        topProducts: Array.isArray(data?.topProducts) ? data.topProducts : [],
      });
    } catch (error) {
      setBanner({ type: 'error', text: getApiErrorMessage(error, 'Không thể tải dữ liệu thống kê') });
    } finally {
      setStatsLoading(false);
    }
  }, [isOwner]);

  const fetchProducts = useCallback(async () => {
    if (!isOwner) return;
    setProductsLoading(true);
    try {
      const { data } = await api.get('/products');
      const list = Array.isArray(data?.products) ? data.products : [];
      setProducts(list);
      if (propSetProducts) propSetProducts(list);
    } catch (error) {
      setBanner({ type: 'error', text: getApiErrorMessage(error, 'Không thể tải danh sách sản phẩm') });
    } finally {
      setProductsLoading(false);
    }
  }, [isOwner, propSetProducts]);

  const fetchOrders = useCallback(async () => {
    if (!isOwner) return;
    setOrdersLoading(true);
    try {
      const { data } = await api.get('/orders');
      setOrders(Array.isArray(data?.orders) ? data.orders : []);
    } catch (error) {
      setBanner({ type: 'error', text: getApiErrorMessage(error, 'Không thể tải danh sách đơn hàng') });
    } finally {
      setOrdersLoading(false);
    }
  }, [isOwner]);

  const fetchUsers = useCallback(async () => {
    if (!isOwner) return;
    setUsersLoading(true);
    try {
      const { data } = await api.get('/users');
      setCustomers(Array.isArray(data?.users) ? data.users : []);
    } catch (error) {
      setBanner({ type: 'error', text: getApiErrorMessage(error, 'Không thể tải danh sách khách hàng') });
    } finally {
      setUsersLoading(false);
    }
  }, [isOwner]);

  const refreshAll = useCallback(() => {
    if (!isOwner) return;
    fetchStats();
    fetchProducts();
    fetchOrders();
    fetchUsers();
  }, [isOwner, fetchStats, fetchProducts, fetchOrders, fetchUsers]);

  useEffect(() => {
    if (!isOwner) return;
    let active = true;

    const loadInitialData = async () => {
      setStatsLoading(true);
      setProductsLoading(true);
      setOrdersLoading(true);
      setUsersLoading(true);

      const [statsRes, productsRes, ordersRes, usersRes] = await Promise.allSettled([
        api.get('/orders/stats'),
        api.get('/products'),
        api.get('/orders'),
        api.get('/users'),
      ]);

      if (!active) return;

      if (statsRes.status === 'fulfilled') {
        const data = statsRes.value.data;
        setStats({
          totalRevenue: Number(data?.totalRevenue || 0),
          completedRevenue: Number(data?.completedRevenue || 0),
          totalOrders: Number(data?.totalOrders || 0),
          ordersByStatus: data?.ordersByStatus || EMPTY_STATS.ordersByStatus,
          revenueByDay: Array.isArray(data?.revenueByDay) ? data.revenueByDay : [],
          revenueByMonth: Array.isArray(data?.revenueByMonth) ? data.revenueByMonth : [],
          topProducts: Array.isArray(data?.topProducts) ? data.topProducts : [],
        });
      }

      if (productsRes.status === 'fulfilled') {
        const list = Array.isArray(productsRes.value.data?.products)
          ? productsRes.value.data.products
          : [];
        setProducts(list);
        if (propSetProducts) propSetProducts(list);
      }

      if (ordersRes.status === 'fulfilled') {
        setOrders(Array.isArray(ordersRes.value.data?.orders) ? ordersRes.value.data.orders : []);
      }

      if (usersRes.status === 'fulfilled') {
        setCustomers(Array.isArray(usersRes.value.data?.users) ? usersRes.value.data.users : []);
      }

      const firstRejected = [statsRes, productsRes, ordersRes, usersRes].find(
        (r) => r.status === 'rejected'
      );
      if (firstRejected) {
        setBanner({
          type: 'error',
          text: getApiErrorMessage(firstRejected.reason, 'Không thể tải đầy đủ dữ liệu quản trị'),
        });
      }

      setStatsLoading(false);
      setProductsLoading(false);
      setOrdersLoading(false);
      setUsersLoading(false);
    };

    loadInitialData();
    return () => {
      active = false;
    };
  }, [isOwner, propSetProducts]);

  const handleSelectTab = (nextTab) => {
    setTab(nextTab);
    setBanner({ type: '', text: '' });
    if (nextTab === 'stats') fetchStats();
    else if (nextTab === 'products') fetchProducts();
    else if (nextTab === 'orders') fetchOrders();
    else if (nextTab === 'users') fetchUsers();
  };

  if (!isOwner) return <Navigate to="/" replace />;

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditingId(p._id);
    setForm({
      name: p.name || '',
      brand: p.brand || '',
      category: p.category || 'Chuột',
      price: p.price ?? 0,
      originalPrice: p.originalPrice ?? 0,
      stock: p.stock ?? 0,
      image: p.images?.[0] || PLACEHOLDER_IMG,
      description: p.description || '',
      specs: { ...EMPTY_FORM.specs, ...(p.specs || {}) },
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (savingProduct) return;

    setFormError('');
    setSavingProduct(true);

    const payload = {
      name: form.name.trim(),
      brand: form.brand.trim(),
      category: form.category.trim(),
      price: Number(form.price),
      originalPrice: Number(form.originalPrice || 0),
      stock: Number(form.stock),
      images: [form.image?.trim() || PLACEHOLDER_IMG],
      description: form.description?.trim() || '',
      specs: {
        switchType: form.specs?.switchType?.trim() || '',
        sensor: form.specs?.sensor?.trim() || '',
        dpi: form.specs?.dpi?.trim() || '',
        pollingRate: form.specs?.pollingRate?.trim() || '',
        connection: form.specs?.connection?.trim() || '',
      },
    };

    try {
      if (editingId) {
        const { data } = await api.put(`/products/${editingId}`, payload);
        const updated = data?.product;
        setProducts((prev) => {
          const next = prev.map((p) => (p._id === editingId ? updated : p));
          if (propSetProducts) propSetProducts(next);
          return next;
        });
        setBanner({ type: 'success', text: data?.message || 'Cập nhật sản phẩm thành công' });
      } else {
        const { data } = await api.post('/products', payload);
        const created = data?.product;
        setProducts((prev) => {
          const next = [created, ...prev];
          if (propSetProducts) propSetProducts(next);
          return next;
        });
        setBanner({ type: 'success', text: data?.message || 'Tạo sản phẩm mới thành công' });
      }
      setModalOpen(false);
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Không thể lưu thông tin sản phẩm'));
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product) => {
    if (deletingProductId) return;
    if (!window.confirm(`Bạn có chắc muốn xóa sản phẩm "${product.name}"?`)) return;

    setDeletingProductId(product._id);
    setBanner({ type: '', text: '' });
    try {
      const { data } = await api.delete(`/products/${product._id}`);
      setProducts((prev) => {
        const next = prev.filter((x) => x._id !== product._id);
        if (propSetProducts) propSetProducts(next);
        return next;
      });
      setBanner({ type: 'success', text: data?.message || `Đã xóa sản phẩm "${product.name}"` });
    } catch (error) {
      setBanner({ type: 'error', text: getApiErrorMessage(error, 'Xóa sản phẩm thất bại') });
    } finally {
      setDeletingProductId(null);
    }
  };

  const handleOrderStatusChange = async (order, nextStatus) => {
    if (updatingOrderId || order.status === nextStatus) return;

    if (
      nextStatus === 'Cancelled' &&
      !window.confirm(`Xác nhận hủy đơn hàng ${order._id}? Hệ thống sẽ tự động hoàn lại tồn kho.`)
    ) {
      return;
    }

    setUpdatingOrderId(order._id);
    setBanner({ type: '', text: '' });
    try {
      const { data } = await api.patch(`/orders/${order._id}/status`, { status: nextStatus });
      const updatedOrder = data?.order;
      setOrders((prev) => prev.map((o) => (o._id === order._id ? updatedOrder || { ...o, status: nextStatus } : o)));

      if (nextStatus === 'Cancelled') {
        setBanner({
          type: 'success',
          text:
            data?.message ||
            `Đã hủy đơn hàng ${order._id} và hoàn lại tồn kho thành công!`,
        });
        fetchProducts();
      } else {
        setBanner({
          type: 'success',
          text: data?.message || `Đã cập nhật đơn hàng ${order._id} sang trạng thái ${nextStatus}`,
        });
      }
      fetchStats();
    } catch (error) {
      setBanner({
        type: 'error',
        text: getApiErrorMessage(error, 'Không thể cập nhật trạng thái đơn hàng'),
      });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleToggleUserLock = async (targetUser) => {
    if (lockingUserId || targetUser._id === user._id) return;

    setLockingUserId(targetUser._id);
    setBanner({ type: '', text: '' });
    try {
      const { data } = await api.patch(`/users/${targetUser._id}/lock`);
      const updatedUser = data?.user;
      setCustomers((prev) =>
        prev.map((u) =>
          u._id === targetUser._id
            ? updatedUser || { ...u, isLocked: !u.isLocked }
            : u
        )
      );
      setBanner({
        type: 'success',
        text:
          data?.message ||
          (updatedUser?.isLocked
            ? `Đã khóa tài khoản ${targetUser.email}`
            : `Đã mở khóa tài khoản ${targetUser.email}`),
      });
    } catch (error) {
      setBanner({
        type: 'error',
        text: getApiErrorMessage(error, 'Không thể thay đổi trạng thái khóa tài khoản'),
      });
    } finally {
      setLockingUserId(null);
    }
  };

  const totalStock = products.reduce((s, p) => s + Number(p.stock || 0), 0);
  const activeUsersCount = customers.filter((u) => !u.isLocked).length;
  const chartData = chartMode === 'day' ? stats.revenueByDay : stats.revenueByMonth;
  const chartXKey = chartMode === 'day' ? 'date' : 'month';

  return (
    <main className="min-h-screen bg-[#f8fafc] py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-600 text-xs font-bold uppercase">
              Owner Portal
            </span>
            <h1 className="text-lg font-extrabold text-slate-900 mt-0.5">
              Bảng Điều Khiển Quản Trị GEARVN
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'stats', label: '1. Thống kê', icon: BarChart3 },
              { id: 'products', label: '2. Sản phẩm', icon: Package },
              { id: 'orders', label: '3. Đơn hàng', icon: ShoppingCart },
              { id: 'users', label: '4. Khách hàng', icon: Users },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectTab(id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all duration-200 ${
                  tab === id
                    ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                    : 'bg-[#f8fafc] text-slate-700 border-slate-200 hover:border-rose-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={refreshAll}
              title="Làm mới dữ liệu"
              className="p-2 rounded-lg bg-[#f8fafc] text-slate-600 border border-slate-200 hover:border-blue-300 hover:text-blue-600 transition-all duration-200"
            >
              <RefreshCw
                className={`w-4 h-4 ${
                  statsLoading || productsLoading || ordersLoading || usersLoading ? 'animate-spin' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {banner.text && (
          <div
            role={banner.type === 'error' ? 'alert' : 'status'}
            className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 shadow-sm ${
              banner.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-emerald-50 border-emerald-200 text-[#16a34a]'
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner({ type: '', text: '' })}
              className="p-0.5 hover:opacity-75"
              aria-label="Đóng thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tab 1: Thống kê */}
        {tab === 'stats' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  title: 'Tổng Doanh Thu',
                  val: formatVND(stats.totalRevenue),
                  badge: `Hoàn thành: ${formatVND(stats.completedRevenue)}`,
                },
                {
                  title: 'Tổng Đơn Hàng',
                  val: stats.totalOrders,
                  badge: `${stats.ordersByStatus?.Pending || 0} chờ xử lý • ${stats.ordersByStatus?.Completed || 0} hoàn thành`,
                },
                {
                  title: 'Sản Phẩm Tồn Kho',
                  val: totalStock,
                  badge: `${products.length} mã SKU`,
                },
                {
                  title: 'Tài Khoản Khách Hàng',
                  val: customers.length,
                  badge: `${activeUsersCount} đang hoạt động`,
                },
              ].map((kpi, i) => (
                <div key={i} className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 space-y-1">
                  <p className="text-xs font-semibold text-slate-500 uppercase">{kpi.title}</p>
                  <p className="text-xl font-extrabold text-rose-600">{kpi.val}</p>
                  <span className="inline-block px-2 py-0.5 rounded bg-blue-50 text-blue-600 text-[11px] font-semibold">
                    {kpi.badge}
                  </span>
                </div>
              ))}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                  Biểu Đồ Doanh Thu Thực Tế (VNĐ)
                </h2>
                <div className="inline-flex rounded-lg border border-slate-200 bg-[#f8fafc] p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setChartMode('month')}
                    className={`px-3 py-1 rounded-md transition-all ${
                      chartMode === 'month' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Theo tháng
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('day')}
                    className={`px-3 py-1 rounded-md transition-all ${
                      chartMode === 'day' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Theo ngày
                  </button>
                </div>
              </div>

              {statsLoading && chartData.length === 0 ? (
                <div className="h-72 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-rose-600" />
                  <span>Đang tải biểu đồ doanh thu...</span>
                </div>
              ) : chartData.length === 0 ? (
                <div className="h-72 flex items-center justify-center text-xs text-slate-500 bg-[#f8fafc] rounded-xl border border-dashed border-slate-200">
                  Chưa có dữ liệu doanh thu từ đơn hàng hợp lệ.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey={chartXKey} stroke="#64748b" fontSize={12} />
                      <YAxis stroke="#64748b" fontSize={12} tickFormatter={formatYAxis} />
                      <Tooltip formatter={(v) => [formatVND(v), 'Doanh thu']} />
                      <Bar dataKey="revenue" fill="#e11d48" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Bảng Top sản phẩm bán chạy */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                    Top Sản Phẩm Bán Chạy
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-600 text-xs font-bold">
                  Top {stats.topProducts.length}
                </span>
              </div>

              {stats.topProducts.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Chưa có thống kê sản phẩm bán chạy.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase bg-[#f8fafc]">
                        <th className="p-3 w-12">Hạng</th>
                        <th className="p-3">Sản phẩm</th>
                        <th className="p-3">Đơn giá</th>
                        <th className="p-3">Đã bán</th>
                        <th className="p-3 text-right">Doanh thu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stats.topProducts.map((item, idx) => (
                        <tr key={item.productId || idx} className="hover:bg-slate-50/80">
                          <td className="p-3">
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-extrabold ${
                                idx === 0
                                  ? 'bg-amber-100 text-amber-700'
                                  : idx === 1
                                    ? 'bg-slate-200 text-slate-700'
                                    : idx === 2
                                      ? 'bg-orange-100 text-orange-700'
                                      : 'bg-blue-50 text-blue-600'
                              }`}
                            >
                              #{idx + 1}
                            </span>
                          </td>
                          <td className="p-3 font-semibold text-slate-900">
                            <div className="flex items-center gap-2.5">
                              <img
                                src={item.image || PLACEHOLDER_IMG}
                                alt={item.name}
                                className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                              <span className="truncate max-w-[260px]">{item.name}</span>
                            </div>
                          </td>
                          <td className="p-3 text-slate-600 font-medium">{formatVND(item.price)}</td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#16a34a] font-bold">
                              {item.totalSold} chiếc
                            </span>
                          </td>
                          <td className="p-3 text-right font-bold text-rose-600">
                            {formatVND(item.totalRevenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Sản phẩm */}
        {tab === 'products' && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                Quản lý Sản phẩm ({products.length})
              </h2>
              <button
                type="button"
                onClick={openAdd}
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all duration-200"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm sản phẩm</span>
              </button>
            </div>
            {productsLoading && products.length === 0 ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-rose-600" />
                <span>Đang tải danh sách sản phẩm...</span>
              </div>
            ) : products.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">Chưa có sản phẩm nào trong hệ thống.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase bg-[#f8fafc]">
                      <th className="p-3">Sản phẩm</th>
                      <th className="p-3">Thông số (Specs)</th>
                      <th className="p-3">Giá KM</th>
                      <th className="p-3">Tồn kho</th>
                      <th className="p-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.map((p) => {
                      const isDeleting = deletingProductId === p._id;
                      return (
                        <tr key={p._id} className="hover:bg-slate-50/80">
                          <td className="p-3 font-semibold text-slate-900">
                            <div className="flex items-center gap-2.5">
                              <img
                                src={p.images?.[0] || PLACEHOLDER_IMG}
                                alt={p.name}
                                className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="truncate max-w-[220px]">{p.name}</p>
                                <span className="text-[11px] text-slate-500">
                                  {p.brand} • {p.category}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="flex flex-wrap gap-1">
                              {Object.values(p.specs || {})
                                .filter((v) => v && v !== 'N/A')
                                .slice(0, 3)
                                .map((s, idx) => (
                                  <span
                                    key={idx}
                                    className="px-2 py-0.5 rounded bg-blue-50 text-blue-600 text-[11px] font-medium"
                                  >
                                    {s}
                                  </span>
                                ))}
                            </div>
                          </td>
                          <td className="p-3 text-rose-600 font-bold whitespace-nowrap">
                            {formatVND(p.price)}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span className={`font-bold ${p.stock > 0 ? 'text-[#16a34a]' : 'text-rose-600'}`}>
                              {p.stock > 0 ? `Còn ${p.stock}` : 'Hết hàng'}
                            </span>
                          </td>
                          <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="p-1.5 rounded-lg border border-slate-200 text-blue-600 hover:bg-blue-50"
                              title="Chỉnh sửa"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteProduct(p)}
                              className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                              title="Xóa sản phẩm"
                            >
                              {isDeleting ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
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

        {/* Tab 3: Đơn hàng */}
        {tab === 'orders' && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 space-y-3 overflow-x-auto">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                Điều phối Trạng thái Đơn hàng ({orders.length})
              </h2>
              <span className="text-[11px] text-slate-500">
                Chọn <strong>Cancelled</strong> sẽ tự động hoàn lại tồn kho sản phẩm
              </span>
            </div>
            {ordersLoading && orders.length === 0 ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-rose-600" />
                <span>Đang tải danh sách đơn hàng...</span>
              </div>
            ) : orders.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">Chưa có đơn hàng nào.</p>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase bg-[#f8fafc]">
                    <th className="p-3">Mã đơn</th>
                    <th className="p-3">Ngày đặt</th>
                    <th className="p-3">Khách hàng</th>
                    <th className="p-3">Thanh toán</th>
                    <th className="p-3">Tổng tiền</th>
                    <th className="p-3">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((o) => {
                    const isUpdating = updatingOrderId === o._id;
                    const isCancelled = o.status === 'Cancelled';
                    return (
                      <tr key={o._id} className="hover:bg-slate-50/60">
                        <td className="p-3 font-bold text-slate-900 font-mono text-[11px]">{o._id}</td>
                        <td className="p-3 text-slate-500 whitespace-nowrap">{formatDate(o.createdAt)}</td>
                        <td className="p-3 text-slate-700">
                          <p className="font-semibold text-slate-900">
                            {o.shippingAddress?.fullName || o.user?.name || 'Khách lẻ'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {o.shippingAddress?.phone || o.user?.email || ''}
                          </p>
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-600 font-semibold">
                            {o.paymentMethod}
                          </span>
                        </td>
                        <td className="p-3 font-bold text-rose-600 whitespace-nowrap">
                          {formatVND(o.totalAmount)}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <select
                              value={o.status}
                              disabled={isUpdating || isCancelled}
                              onChange={(e) => handleOrderStatusChange(o, e.target.value)}
                              className={`px-2.5 py-1.5 rounded-lg border font-bold focus:outline-none focus:border-rose-600 disabled:opacity-60 disabled:cursor-not-allowed ${
                                isCancelled
                                  ? 'border-rose-200 bg-rose-50 text-rose-600'
                                  : 'border-slate-200 bg-[#f8fafc] text-slate-800'
                              }`}
                            >
                              {['Pending', 'Processing', 'Completed', 'Cancelled'].map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                            {isUpdating && <Loader2 className="w-4 h-4 animate-spin text-rose-600" />}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Tab 4: Khách hàng */}
        {tab === 'users' && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 space-y-3 overflow-x-auto">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
              Quản lý Tài khoản Khách hàng ({customers.length})
            </h2>
            {usersLoading && customers.length === 0 ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-rose-600" />
                <span>Đang tải danh sách tài khoản...</span>
              </div>
            ) : customers.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">Chưa có tài khoản nào.</p>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase bg-[#f8fafc]">
                    <th className="p-3">Họ tên</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Role</th>
                    <th className="p-3">Trạng thái</th>
                    <th className="p-3 text-right">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.map((u) => {
                    const isSelf = u._id === user._id;
                    const isBusy = lockingUserId === u._id;
                    const locked = Boolean(u.isLocked);
                    return (
                      <tr key={u._id} className="hover:bg-slate-50/60">
                        <td className="p-3 font-bold text-slate-900">{u.name}</td>
                        <td className="p-3 text-slate-600">{u.email}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-600 font-bold">
                            {u.role}
                          </span>
                        </td>
                        <td className="p-3">
                          <span className={`font-bold ${locked ? 'text-rose-600' : 'text-[#16a34a]'}`}>
                            {locked ? 'Đã khóa' : 'Hoạt động'}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            disabled={isSelf || isBusy}
                            onClick={() => handleToggleUserLock(u)}
                            title={isSelf ? 'Không thể tự khóa tài khoản của chính mình' : ''}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed ${
                              locked
                                ? 'bg-blue-50 hover:bg-blue-100 text-blue-600'
                                : 'bg-rose-50 hover:bg-rose-100 text-rose-600'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : locked ? (
                              <>
                                <Unlock className="w-3.5 h-3.5" /> Mở khóa
                              </>
                            ) : (
                              <>
                                <Lock className="w-3.5 h-3.5" /> Khóa
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Modal Thêm / Sửa sản phẩm */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProduct}
            className="bg-white border border-slate-200 rounded-xl shadow-lg max-w-lg w-full p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-extrabold uppercase text-slate-900">
                {editingId ? 'Cập nhật sản phẩm' : 'Thêm sản phẩm mới'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <input
                required
                placeholder="Tên sản phẩm *"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="col-span-2 px-3 py-2 bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
              />
              <input
                required
                placeholder="Thương hiệu *"
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                className="px-3 py-2 bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
              />
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="px-3 py-2 bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                required
                placeholder="Giá bán (KM) *"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="px-3 py-2 bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
              />
              <input
                type="number"
                min="0"
                placeholder="Giá gốc"
                value={form.originalPrice}
                onChange={(e) => setForm({ ...form, originalPrice: e.target.value })}
                className="px-3 py-2 bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
              />
              <input
                type="number"
                min="0"
                step="1"
                required
                placeholder="Tồn kho (stock) *"
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: e.target.value })}
                className="px-3 py-2 bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
              />
              <input
                type="url"
                placeholder="URL hình ảnh"
                value={form.image}
                onChange={(e) => setForm({ ...form, image: e.target.value })}
                className="px-3 py-2 bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
              />
              {['switchType', 'sensor', 'dpi', 'pollingRate', 'connection'].map((k) => (
                <input
                  key={k}
                  placeholder={`Spec: ${k}`}
                  value={form.specs?.[k] || ''}
                  onChange={(e) =>
                    setForm({ ...form, specs: { ...form.specs, [k]: e.target.value } })
                  }
                  className="px-3 py-2 bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
                />
              ))}
              <textarea
                rows={2}
                placeholder="Mô tả sản phẩm"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="col-span-2 px-3 py-2 bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingProduct}
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white text-xs font-bold"
              >
                {savingProduct && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{savingProduct ? 'Đang lưu...' : 'Lưu thông tin'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};

export default AdminDashboard;

