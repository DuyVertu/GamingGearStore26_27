import { useState, useMemo, useEffect } from 'react';
import {
  Search,
  SlidersHorizontal,
  RotateCcw,
  ArrowUpDown,
  PackageSearch,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import ProductCard from '../components/ProductCard';
import Pagination from '../components/Pagination';
import api, { getApiErrorMessage } from '../utils/api';

const CATALOG_LIMIT = 6;

const PRICE_RANGES = [
  { id: 'all', label: 'Tất cả mức giá', min: 0, max: Infinity },
  { id: 'under-2m', label: 'Dưới 2.000.000₫', min: 0, max: 2000000 },
  { id: '2m-4m', label: 'Từ 2 - 4 triệu', min: 2000000, max: 4000000 },
  { id: 'over-4m', label: 'Trên 4.000.000₫', min: 4000000, max: Infinity },
];

const SPEC_FILTERS = [
  { key: 'switchType', label: 'Loại Switch (switchType)' },
  { key: 'sensor', label: 'Mắt đọc (sensor)' },
  { key: 'dpi', label: 'Độ nhạy (DPI)' },
  { key: 'pollingRate', label: 'Polling Rate (Hz)' },
  { key: 'connection', label: 'Loại kết nối (connection)' },
];

const INITIAL_FILTERS = {
  keyword: '',
  category: '',
  brand: '',
  priceRange: 'all',
  switchType: '',
  sensor: '',
  dpi: '',
  pollingRate: '',
  connection: '',
};

const CatalogPage = ({
  initialCategory = '',
  initialKeyword = '',
  onSelectProduct,
}) => {
  const [filters, setFilters] = useState({
    ...INITIAL_FILTERS,
    category: initialCategory,
    keyword: initialKeyword,
  });
  const [debouncedKeyword, setDebouncedKeyword] = useState(initialKeyword.trim());
  const [sortBy, setSortBy] = useState('newest');

  const [products, setProducts] = useState([]);
  const [optionProducts, setOptionProducts] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [prevInitialCategory, setPrevInitialCategory] = useState(initialCategory);
  if (prevInitialCategory !== initialCategory) {
    setPrevInitialCategory(initialCategory);
    setFilters((prev) => ({ ...prev, category: initialCategory }));
    setPage(1);
  }

  const [prevInitialKeyword, setPrevInitialKeyword] = useState(initialKeyword);
  if (prevInitialKeyword !== initialKeyword) {
    setPrevInitialKeyword(initialKeyword);
    setFilters((prev) => ({ ...prev, keyword: initialKeyword }));
    setPage(1);
  }

  // Debounce 250ms cho ô tìm kiếm từ khóa và reset về trang 1 khi thay đổi
  useEffect(() => {
    const trimmed = filters.keyword.trim();
    if (trimmed === debouncedKeyword) return undefined;
    const timer = setTimeout(() => {
      setDebouncedKeyword(trimmed);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [filters.keyword, debouncedKeyword]);

  // Tải toàn bộ danh mục 1 lần để giữ đầy đủ tùy chọn sidebar khi đang lọc
  useEffect(() => {
    const controller = new AbortController();
    api
      .get('/products', { signal: controller.signal })
      .then(({ data }) => {
        setOptionProducts(Array.isArray(data?.products) ? data.products : []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // Gửi đồng bộ tham số lọc lên GET /api/products (MongoDB Compound Index)
  useEffect(() => {
    const controller = new AbortController();

    const fetchFilteredProducts = async () => {
      setLoading(true);
      setError('');

      const selectedPrice =
        PRICE_RANGES.find((r) => r.id === filters.priceRange) || PRICE_RANGES[0];

      const params = {};
      if (debouncedKeyword) params.q = debouncedKeyword;
      if (filters.category) params.category = filters.category;
      if (filters.brand) params.brand = filters.brand;
      if (selectedPrice.id !== 'all') {
        params.minPrice = selectedPrice.min;
        if (Number.isFinite(selectedPrice.max)) {
          params.maxPrice = selectedPrice.max;
        }
      }
      if (filters.switchType) params.switchType = filters.switchType;
      if (filters.sensor) params.sensor = filters.sensor;
      if (filters.dpi) params.dpi = filters.dpi;
      if (filters.pollingRate) params.pollingRate = filters.pollingRate;
      if (filters.connection) params.connection = filters.connection;
      if (sortBy) params.sort = sortBy;
      params.page = page;
      params.limit = CATALOG_LIMIT;

      try {
        const { data } = await api.get('/products', {
          params,
          signal: controller.signal,
        });
        const list = Array.isArray(data?.products) ? data.products : [];
        const nextTotal = typeof data?.total === 'number' ? data.total : list.length;
        const nextTotalPages =
          typeof data?.pagination?.totalPages === 'number'
            ? data.pagination.totalPages
            : Math.ceil(nextTotal / CATALOG_LIMIT);
        setProducts(list);
        setTotal(nextTotal);
        setTotalPages(nextTotalPages);
      } catch (err) {
        if (err?.code === 'ERR_CANCELED') return;
        setError(getApiErrorMessage(err, 'Không thể tải danh sách sản phẩm'));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchFilteredProducts();
    return () => controller.abort();
  }, [
    debouncedKeyword,
    filters.category,
    filters.brand,
    filters.priceRange,
    filters.switchType,
    filters.sensor,
    filters.dpi,
    filters.pollingRate,
    filters.connection,
    sortBy,
    page,
  ]);

  // Trích xuất danh sách tùy chọn động từ dữ liệu sản phẩm MongoDB
  const filterOptions = useMemo(() => {
    const source = optionProducts.length > 0 ? optionProducts : products;
    const getUnique = (extractor) =>
      Array.from(
        new Set(
          source
            .map(extractor)
            .filter((val) => val && val !== 'N/A')
        )
      );

    return {
      categories: getUnique((p) => p.category),
      brands: getUnique((p) => p.brand),
      switchType: getUnique((p) => p.specs?.switchType),
      sensor: getUnique((p) => p.specs?.sensor),
      dpi: getUnique((p) => p.specs?.dpi),
      pollingRate: getUnique((p) => p.specs?.pollingRate),
      connection: getUnique((p) => p.specs?.connection),
    };
  }, [optionProducts, products]);

  const updateFilter = (field, value) => {
    setFilters((prev) => ({
      ...prev,
      [field]: prev[field] === value && field !== 'keyword' && field !== 'priceRange' ? '' : value,
    }));
    if (field !== 'keyword') {
      setPage(1);
    }
  };

  const resetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setDebouncedKeyword('');
    setSortBy('newest');
    setPage(1);
  };

  const handleSortChange = (nextSort) => {
    setSortBy(nextSort);
    setPage(1);
  };

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeFilterCount = useMemo(() => {
    return Object.entries(filters).filter(([key, val]) => {
      if (key === 'priceRange') return val !== 'all';
      return Boolean(val && val.trim());
    }).length;
  }, [filters]);

  return (
    <main className="min-h-screen bg-[#f8fafc] py-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row items-start gap-6">
          {/* CỘT TRÁI: SIDEBAR BỘ LỌC (Rộng 280px trên màn hình lớn) */}
          <aside className="w-full lg:w-[280px] shrink-0 bg-white border border-slate-200 rounded-xl shadow-sm p-4 space-y-5 lg:sticky lg:top-6">
            {/* Header bộ lọc & Nút xóa bộ lọc */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-rose-600" />
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                  Bộ lọc tìm kiếm
                </h2>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                    {activeFilterCount}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={resetFilters}
                disabled={activeFilterCount === 0 && sortBy === 'newest'}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:text-slate-300 disabled:cursor-not-allowed transition-all duration-200"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Xóa bộ lọc</span>
              </button>
            </div>

            {/* 1. Từ khóa tìm kiếm */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Từ khóa tìm kiếm
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filters.keyword}
                  onChange={(e) => updateFilter('keyword', e.target.value)}
                  placeholder="Tên gear, hãng, danh mục..."
                  className="w-full pl-9 pr-8 py-2 text-xs bg-[#f8fafc] border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-rose-600 focus:bg-white transition-all duration-200"
                />
                {filters.keyword && (
                  <button
                    type="button"
                    onClick={() => updateFilter('keyword', '')}
                    aria-label="Xóa từ khóa"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* 2. Danh mục */}
            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Danh mục
              </span>
              <div className="flex flex-wrap gap-1.5">
                {filterOptions.categories.map((cat) => {
                  const active = filters.category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => updateFilter('category', cat)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all duration-200 ${
                        active
                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                          : 'bg-[#f8fafc] text-slate-700 border-slate-200 hover:border-rose-300 hover:text-rose-600'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Thương hiệu */}
            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Thương hiệu
              </span>
              <div className="flex flex-wrap gap-1.5">
                {filterOptions.brands.map((brand) => {
                  const active = filters.brand === brand;
                  return (
                    <button
                      key={brand}
                      type="button"
                      onClick={() => updateFilter('brand', brand)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-all duration-200 ${
                        active
                          ? 'bg-rose-50 text-rose-600 border-rose-600 font-semibold'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-rose-300 hover:text-rose-600'
                      }`}
                    >
                      {brand}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Khoảng giá */}
            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Khoảng giá
              </span>
              <div className="space-y-1.5">
                {PRICE_RANGES.map((range) => {
                  const active = filters.priceRange === range.id;
                  return (
                    <button
                      key={range.id}
                      type="button"
                      onClick={() => updateFilter('priceRange', range.id)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium border transition-all duration-200 ${
                        active
                          ? 'bg-rose-50 border-rose-600 text-rose-600 font-semibold'
                          : 'bg-[#f8fafc] border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span>{range.label}</span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          active ? 'bg-rose-600' : 'bg-slate-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5 - 9. Thông số kỹ thuật: switchType, sensor, dpi, pollingRate, connection */}
            <div className="pt-3 border-t border-slate-100 space-y-3.5">
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-blue-600">
                Thông số kỹ thuật (Specs)
              </span>

              {SPEC_FILTERS.map(({ key, label }) => (
                <div key={key} className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    {label}
                  </label>
                  <select
                    value={filters[key]}
                    onChange={(e) => {
                      setFilters((prev) => ({ ...prev, [key]: e.target.value }));
                      setPage(1);
                    }}
                    className={`w-full px-2.5 py-2 text-xs rounded-lg border transition-all duration-200 focus:outline-none focus:border-rose-600 ${
                      filters[key]
                        ? 'bg-blue-50/60 border-blue-300 text-blue-700 font-semibold'
                        : 'bg-[#f8fafc] border-slate-200 text-slate-700'
                    }`}
                  >
                    <option value="">Tất cả</option>
                    {filterOptions[key]?.map((optionVal) => (
                      <option key={optionVal} value={optionVal}>
                        {optionVal}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </aside>

          {/* CỘT PHẢI: THỐNG KÊ KẾT QUẢ, THANH SẮP XẾP & LƯỚI SẢN PHẨM */}
          <section className="flex-1 w-full space-y-4">
            {/* Thanh công cụ: Số lượng kết quả & Sắp xếp */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold text-slate-900">
                  {filters.category || 'Tất cả Gaming Gear'}
                </h1>
                <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-600 text-xs font-bold">
                  Tìm thấy {total} sản phẩm
                </span>
                {loading && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                    <span>Đang lọc...</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  Sắp xếp:
                </span>
                <div className="flex items-center gap-1.5">
                  {[
                    { id: 'newest', label: 'Mặc định' },
                    { id: 'price_asc', label: 'Giá tăng dần' },
                    { id: 'price_desc', label: 'Giá giảm dần' },
                  ].map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => handleSortChange(option.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all duration-200 ${
                        sortBy === option.id
                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                          : 'bg-[#f8fafc] text-slate-700 border-slate-200 hover:border-rose-300 hover:text-rose-600'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {error && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs font-semibold text-rose-600 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Lưới hiển thị ProductCard hoặc Trạng thái trống */}
            {loading && products.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3 animate-pulse"
                  >
                    <div className="aspect-square w-full bg-slate-100 rounded-lg" />
                    <div className="h-3 w-1/3 bg-slate-100 rounded" />
                    <div className="h-4 w-5/6 bg-slate-100 rounded" />
                    <div className="h-5 w-1/2 bg-slate-100 rounded" />
                    <div className="h-8 w-full bg-slate-100 rounded-lg" />
                  </div>
                ))}
              </div>
            ) : products.length > 0 ? (
              <>
                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 transition-opacity duration-200 ${
                    loading ? 'opacity-60' : 'opacity-100'
                  }`}
                >
                  {products.map((product) => (
                    <ProductCard
                      key={product._id}
                      product={product}
                      onSelectProduct={onSelectProduct}
                    />
                  ))}
                </div>

                <Pagination
                  page={page}
                  totalPages={totalPages}
                  total={total}
                  itemLabel="sản phẩm"
                  disabled={loading}
                  onPageChange={handlePageChange}
                />
              </>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                  <PackageSearch className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  Không tìm thấy sản phẩm phù hợp
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Không có sản phẩm nào khớp với tổ hợp bộ lọc hiện tại. Vui lòng thử điều chỉnh hoặc xóa bớt điều kiện lọc.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition-all duration-200"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Xóa bộ lọc</span>
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};

export default CatalogPage;

