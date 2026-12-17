import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { productsApi } from '../api.js';

const productsQueryKey = 'products';

function compactParams(params = {}) {
  const sort = params.sort || {};
  const filters = params.filters || {};
  const values = {
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 10,
    sortBy: sort.field ?? params.sortBy,
    sortOrder: sort.order ?? params.sortOrder,
    q: params.q,
    field: params.field,
    ...filters,
  };

  return Object.fromEntries(
    Object.entries(values).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  );
}

function unwrapListPayload(payload) {
  // Backend pagination is { success, data: [], meta: {} }.
  // Keep support for the optional smart-search response shapes as well.
  const rows = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload)
      ? payload
      : payload?.data?.items ?? payload?.data?.rows ?? payload?.data?.products ?? payload?.data?.data ?? payload?.items ?? payload?.rows ?? payload?.products ?? [];
  const meta = payload?.meta ?? (Array.isArray(payload?.data) ? {} : payload?.data?.meta) ?? {};
  const source = Array.isArray(payload?.data) ? payload : payload?.data ?? payload;

  return {
    rows: Array.isArray(rows) ? rows : [],
    meta: {
      ...meta,
      total: meta.total ?? source?.total ?? 0,
      page: meta.page ?? source?.page,
      pageSize: meta.pageSize ?? source?.pageSize,
    },
  };
}
export function useProducts(params = {}) {
  const queryClient = useQueryClient();
  const queryParams = compactParams(params);
  const query = useQuery({
    queryKey: [productsQueryKey, {
      page: queryParams.page,
      pageSize: queryParams.pageSize,
      sort: {
        field: queryParams.sortBy,
        order: queryParams.sortOrder,
      },
      q: queryParams.q,
      field: queryParams.field,
      filters: params.filters || {},
    }],
    queryFn: async () => {
      if (!params.smart) return productsApi.list(queryParams);
      try { return await productsApi.smartList(queryParams); } catch { return productsApi.list(queryParams); }
    },
    placeholderData: keepPreviousData,
  });

  const invalidateProducts = () =>
    queryClient.invalidateQueries({ queryKey: [productsQueryKey] });

  const create = useMutation({
    mutationFn: (formData) => productsApi.create(formData),
    onSuccess: invalidateProducts,
  });
  const update = useMutation({
    mutationFn: ({ id, formData }) => productsApi.update(id, formData),
    onSuccess: invalidateProducts,
  });
  const remove = useMutation({
    mutationFn: (id) => productsApi.remove(id),
    onSuccess: invalidateProducts,
  });
  const bulkRemove = useMutation({
    mutationFn: (ids) => productsApi.bulkRemove(ids),
    onSuccess: invalidateProducts,
  });
  const duplicate = useMutation({
    mutationFn: (id) => productsApi.duplicate(id),
    onSuccess: invalidateProducts,
  });
  const bulkDuplicate = useMutation({
    mutationFn: (ids) => productsApi.bulkDuplicate(ids),
    onSuccess: invalidateProducts,
  });

  const result = unwrapListPayload(query.data);
  return {
    ...query,
    products: result.rows,
    meta: result.meta,
    create,
    update,
    remove,
    bulkRemove,
    duplicate,
    bulkDuplicate,
  };
}

export function useProductTypes() {
  return useQuery({
    queryKey: [productsQueryKey, 'types'],
    queryFn: productsApi.types,
    select: (payload) => {
      const data = payload?.data ?? payload;
      return data?.items ?? data?.types ?? data?.data ?? data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}

