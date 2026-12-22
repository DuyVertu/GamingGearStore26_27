import { buildPaginationMeta } from './pagination.js';

const CACHE_TTL_MS = 30_000;
const MAX_CACHED_PRODUCTS = 5000;

let cachedProducts = null;
let cacheExpiresAt = 0;
let inFlightWarmup = null;

export const isProductCacheEnabled = () => process.env.NODE_ENV !== 'test';

export const getCachedProducts = () => {
  if (!isProductCacheEnabled()) return null;
  if (!cachedProducts || Date.now() >= cacheExpiresAt) {
    cachedProducts = null;
    cacheExpiresAt = 0;
    return null;
  }
  return cachedProducts;
};

export const setCachedProducts = (products) => {
  if (!isProductCacheEnabled()) return;
  if (!Array.isArray(products) || products.length > MAX_CACHED_PRODUCTS) {
    cachedProducts = null;
    cacheExpiresAt = 0;
    return;
  }
  cachedProducts = products;
  cacheExpiresAt = Date.now() + CACHE_TTL_MS;
};

export const invalidateProductCache = () => {
  cachedProducts = null;
  cacheExpiresAt = 0;
  inFlightWarmup = null;
};

export const loadCatalogSnapshot = async (loaderFn) => {
  const existing = getCachedProducts();
  if (existing) {
    return { snapshot: existing, cacheHit: true };
  }

  if (!inFlightWarmup) {
    const promise = Promise.resolve()
      .then(() => loaderFn())
      .then((docs) => {
        if (inFlightWarmup === promise) {
          setCachedProducts(docs);
          inFlightWarmup = null;
        }
        return docs;
      })
      .catch((err) => {
        if (inFlightWarmup === promise) {
          inFlightWarmup = null;
        }
        throw err;
      });
    inFlightWarmup = promise;
  }

  const snapshot = await inFlightWarmup;
  return { snapshot, cacheHit: false };
};

const matchesExactOrIn = (actualValue, expected) => {
  if (!expected) return true;
  if (typeof expected === 'string') {
    return actualValue === expected;
  }
  if (Array.isArray(expected.$in)) {
    return expected.$in.includes(actualValue);
  }
  return true;
};

export const queryProductsInMemory = (
  snapshot,
  {
    categoryFilter = null,
    brands = [],
    priceRange = {},
    specFilters = {},
    keywordRegex = null,
    sort = 'newest',
    usePagination = false,
    safePage,
    parsedLimit,
    page,
    limit,
  }
) => {
  const filtered = snapshot.filter((product) => {
    if (categoryFilter && !matchesExactOrIn(product.category, categoryFilter)) {
      return false;
    }

    if (brands.length === 1 && product.brand !== brands[0]) {
      return false;
    }
    if (brands.length > 1 && !brands.includes(product.brand)) {
      return false;
    }

    if (priceRange.$gte !== undefined && product.price < priceRange.$gte) {
      return false;
    }
    if (priceRange.$lte !== undefined && product.price > priceRange.$lte) {
      return false;
    }

    for (const [key, expected] of Object.entries(specFilters)) {
      const actual = product.specs?.[key] ?? '';
      if (!matchesExactOrIn(actual, expected)) {
        return false;
      }
    }

    if (keywordRegex) {
      const matched =
        keywordRegex.test(product.name || '') ||
        keywordRegex.test(product.brand || '') ||
        keywordRegex.test(product.category || '');
      if (!matched) {
        return false;
      }
    }

    return true;
  });

  if (sort === 'price_asc') {
    filtered.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
  } else if (sort === 'price_desc') {
    filtered.sort((a, b) => (b.price ?? 0) - (a.price ?? 0));
  } else {
    filtered.sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }

  const resolvedPage =
    Number.isInteger(safePage) && safePage > 0
      ? safePage
      : Number.isInteger(page) && page > 0
        ? page
        : 1;
  const resolvedLimit =
    Number.isInteger(parsedLimit) && parsedLimit > 0
      ? parsedLimit
      : Number.isInteger(limit) && limit > 0
        ? limit
        : null;
  const shouldPaginate = Boolean(usePagination && resolvedLimit);

  const total = filtered.length;
  const products = shouldPaginate
    ? filtered.slice((resolvedPage - 1) * resolvedLimit, resolvedPage * resolvedLimit)
    : filtered;

  const pagination = buildPaginationMeta({
    total,
    page: resolvedPage,
    limit: resolvedLimit || total,
    usePagination: shouldPaginate,
  });

  return { products, total, pagination };
};
