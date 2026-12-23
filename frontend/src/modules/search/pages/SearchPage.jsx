import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Empty, Input, InputNumber, Pagination, Select, Space, Spin, Typography } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import HighlightedText from '../components/HighlightedText.jsx';
import { searchProducts } from '../api.js';
import '../search.css';

const { Title, Text } = Typography;

function parsePage(value) {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function parsePrice(value) {
  if (value === null || value === '') return undefined;
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 ? price : undefined;
}

function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryText = searchParams.get('q') || '';
  const page = parsePage(searchParams.get('page'));
  const requestedPageSize = Number(searchParams.get('pageSize'));
  const pageSize = requestedPageSize === 15 ? 15 : 10;
  const type = searchParams.get('type') || undefined;
  const minPrice = parsePrice(searchParams.get('minPrice'));
  const maxPrice = parsePrice(searchParams.get('maxPrice'));
  const [draftQuery, setDraftQuery] = useState(queryText);

  useEffect(() => setDraftQuery(queryText), [queryText]);

  const requestParams = useMemo(() => ({
    q: queryText,
    page,
    pageSize,
    ...(type ? { type } : {}),
    ...(minPrice !== undefined ? { minPrice } : {}),
    ...(maxPrice !== undefined ? { maxPrice } : {}),
  }), [queryText, page, pageSize, type, minPrice, maxPrice]);

  const priceRangeValid = minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice;
  const { data: payload, isLoading, isFetching, error } = useQuery({
    queryKey: ['search-products', requestParams],
    queryFn: () => searchProducts(requestParams),
    enabled: priceRangeValid,
    placeholderData: keepPreviousData,
  });

  const products = priceRangeValid && Array.isArray(payload?.data) ? payload.data : [];
  const meta = payload?.meta || {};
  const facets = payload?.facets?.ProductType || {};
  const facetOptions = useMemo(() => {
    const values = new Set(Object.keys(facets));
    if (type) values.add(type);
    return [...values].sort((left, right) => left.localeCompare(right, 'vi'))
      .map((value) => ({ value, label: `${value}${facets[value] !== undefined ? ` (${facets[value]})` : ''}` }));
  }, [facets, type]);

  function updateParams(patch, resetPage = true) {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') next.delete(key);
      else next.set(key, String(value));
    });
    if (resetPage && !Object.hasOwn(patch, 'page')) next.set('page', '1');
    setSearchParams(next);
  }

  function submitSearch(event) {
    event.preventDefault();
    updateParams({ q: draftQuery.trim() });
  }

  const displayError = error?.response?.data?.message || error?.message;

  return (
    <main className="search-page">
      <div className="search-page-heading">
        <div>
          <Title level={2}>Tìm kiếm sản phẩm</Title>
          <Text type="secondary">Tìm theo tên, loại, mô tả hoặc mã sản phẩm.</Text>
        </div>
      </div>

      <Card className="search-filter-card">
        <form className="search-filter-form" onSubmit={submitSearch}>
          <Input
            allowClear
            maxLength={200}
            value={draftQuery}
            onChange={(event) => setDraftQuery(event.target.value)}
            placeholder="Nhập từ khóa tìm kiếm"
            prefix={<SearchOutlined />}
            aria-label="Từ khóa tìm kiếm"
          />
          <Button type="primary" htmlType="submit">Tìm kiếm</Button>
        </form>

        <div className="search-filter-fields">
          <Select
            allowClear
            value={type}
            placeholder="Tất cả loại sản phẩm"
            options={facetOptions}
            onChange={(value) => updateParams({ type: value })}
            aria-label="Lọc theo loại sản phẩm"
          />
          <InputNumber
            min={0}
            value={minPrice}
            placeholder="Giá từ"
            onChange={(value) => updateParams({ minPrice: value ?? undefined })}
            aria-label="Giá tối thiểu"
          />
          <InputNumber
            min={0}
            value={maxPrice}
            placeholder="Giá đến"
            onChange={(value) => updateParams({ maxPrice: value ?? undefined })}
            aria-label="Giá tối đa"
          />
          {(type || minPrice !== undefined || maxPrice !== undefined) && (
            <Button onClick={() => updateParams({ type: undefined, minPrice: undefined, maxPrice: undefined })}>
              Xóa bộ lọc
            </Button>
          )}
        </div>
      </Card>

      {!priceRangeValid && (
        <Alert type="warning" showIcon message="Giá từ không được lớn hơn giá đến." />
      )}
      {displayError && <Alert type="error" showIcon message={displayError} />}

      <div className="search-results-heading">
        <Text>
          {queryText ? `Kết quả cho “${queryText}”` : 'Tất cả sản phẩm'}
          {meta.total !== undefined ? ` · ${meta.total} sản phẩm` : ''}
        </Text>
        {(isLoading || isFetching) && <Spin size="small" aria-label="Đang tìm kiếm" />}
      </div>

      <Space direction="vertical" size="middle" className="search-results-list">
        {products.map((product) => (
          <Card key={product.ProductID} className="search-product-card">
            <div className="search-product-heading">
              <Title level={4}>
                <HighlightedText value={product._highlight?.ProductName ?? product.ProductName} />
              </Title>
              <Text code>{product.ProductCode || `SP${String(product.ProductID).padStart(6, '0')}`}</Text>
            </div>
            <Space wrap className="search-product-meta">
              {product.ProductType && <Text type="secondary">Loại: {product.ProductType}</Text>}
              <Text type="secondary">Số lượng: {product.Quantity} {product.Unit}</Text>
              <Text strong>{new Intl.NumberFormat('vi-VN').format(Number(product.Price || 0))} ₫</Text>
            </Space>
            {product.Description && (
              <p className="search-product-description">
                <HighlightedText value={product._highlight?.Description ?? product.Description} />
              </p>
            )}
          </Card>
        ))}
      </Space>

      {!isLoading && !isFetching && products.length === 0 && !displayError && priceRangeValid && (
        <Card><Empty description="Không tìm thấy sản phẩm phù hợp" /></Card>
      )}

      {Number(meta.total) > 0 && (
        <Pagination
          className="search-pagination"
          current={page}
          pageSize={pageSize}
          total={Number(meta.total)}
          showSizeChanger
          pageSizeOptions={[10, 15]}
          showTotal={(total) => `Tổng ${total} sản phẩm`}
          onChange={(nextPage, nextPageSize) => updateParams({ page: nextPage, pageSize: nextPageSize }, false)}
        />
      )}
    </main>
  );
}

export default SearchPage;

