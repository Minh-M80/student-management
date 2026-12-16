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
  const data = payload?.data ?? payload;
  const rows = data?.items ?? data?.rows ?? data?.products ?? data?.data ?? [];
  const meta = data?.meta ?? {};

  return {
    rows: Array.isArray(rows) ? rows : [],
    meta: {
      ...meta,
      total: meta.total ?? data?.total ?? 0,
      page: meta.page ?? data?.page,
      pageSize: meta.pageSize ?? data?.pageSize,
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
    queryFn: () => productsApi.list(queryParams),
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

