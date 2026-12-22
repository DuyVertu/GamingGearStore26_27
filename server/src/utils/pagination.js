export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 100;

export const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const parsePagination = (query = {}, defaultLimit = DEFAULT_LIMIT, maxLimit = MAX_LIMIT) => {
  const hasPage = query?.page !== undefined && query?.page !== '';
  const hasLimit = query?.limit !== undefined && query?.limit !== '';
  const usePagination = hasPage || hasLimit;

  const rawPage = hasPage ? Number(query.page) : DEFAULT_PAGE;
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : DEFAULT_PAGE;

  const rawLimit = hasLimit ? Number(query.limit) : defaultLimit;
  const limit =
    Number.isInteger(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, maxLimit)
      : defaultLimit;

  const skip = (page - 1) * limit;

  return { usePagination, page, limit, skip };
};

export const buildPaginationMeta = ({ total, page, limit, usePagination }) => {
  if (!usePagination) {
    return {
      page: 1,
      limit: total,
      total,
      totalPages: total > 0 ? 1 : 0,
    };
  }

  return {
    page,
    limit,
    total,
    totalPages: total > 0 ? Math.ceil(total / limit) : 0,
  };
};
