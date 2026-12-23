import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Button, Card, Col, Descriptions, Drawer, Dropdown,
  Empty, Form, Image, Input, InputNumber, Modal, Popconfirm, Row, Select,
  Space, Switch, Table, Tag, Tooltip, Upload, message,
} from 'antd';
import {
  DeleteOutlined, EditOutlined, EyeOutlined, MoreOutlined, PlusOutlined,
  SettingOutlined, CopyOutlined, UploadOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { productsApi } from '../api.js';
import { useProductTypes, useProducts } from '../hooks/useProducts.js';
import { useHotkeys } from '../hooks/useHotkeys.js';
import { PRODUCT_SHORTCUTS, shortcutList } from '../shortcuts.js';
import { downloadProductExport } from '../api.importExport.js';
import ImportExportModal from '../components/ImportExportModal.jsx';
import ProductShop from '../components/ProductShop.jsx';
import { productImageUrl } from '../imageUrl.js';
import { usePermission } from '../../../core/auth/usePermission.js';

const defaultColumns = ['id', 'image', 'name', 'type', 'quantity', 'unit', 'price', 'description', 'dates', 'actions'];
const exportColumnMap = { id: 'ProductID', image: 'PathImage', name: 'ProductName', type: 'ProductType', quantity: 'Quantity', unit: 'Unit', price: 'Price', description: 'Description', dates: 'UpdateDate' };
const columnLabels = { id: 'Mã SP', image: 'Ảnh', name: 'Tên sản phẩm', type: 'Loại', quantity: 'Số lượng', unit: 'Đơn vị', price: 'Giá', description: 'Mô tả', dates: 'Ngày cập nhật', actions: 'Thao tác' };
const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const dateFormat = 'DD/MM/YYYY HH:mm';

function productId(row) { return row.ProductID ?? row.productId ?? row.id; }
function productName(row) { return row.ProductName ?? row.productName ?? row.name; }
function productImage(row) { return productImageUrl(row.PathImage ?? row.pathImage ?? row.imageUrl); }
function fieldError(form, error) {
  const errors = error.response?.data?.errors || [];
  if (errors.length) form.setFields(errors.map((item) => ({ name: item.field?.split('.') || item.path, errors: [item.message] })));
  return error.response?.data?.message || 'Thao tác không thành công.';
}

function toFormData(values) {
  const formData = new FormData();
  Object.entries(values).forEach(([key, value]) => {
    if (key === 'image' && value?.file?.originFileObj) formData.append('image', value.file.originFileObj);
    else if (value !== undefined && value !== null && value !== '') formData.append(key, value);
  });
  return formData;
}

function ProductManagementPage() {
  const { can } = usePermission();
  const [searchParams, setSearchParams] = useSearchParams();
  const [form] = Form.useForm();
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);
  const [pageSize, setPageSize] = useState(Number(searchParams.get('pageSize')) || 10);
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [smart, setSmart] = useState(false);
  const [field, setField] = useState(searchParams.get('field') || undefined);
  const [filters, setFilters] = useState({});
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [columnOpen, setColumnOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(defaultColumns);
  const [error, setError] = useState('');
  const debounceRef = useRef();
  const { data: typePayload } = useProductTypes();
  const types = Array.isArray(typePayload) ? typePayload : [];
  const { products, meta, isLoading, isFetching, refetch, create, update, remove, bulkRemove, duplicate, bulkDuplicate } = useProducts({ page, pageSize, q, field, filters, smart });

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('product.columns.v1.default') || 'null');
      if (Array.isArray(saved) && saved.length) setVisibleColumns(saved.filter((key) => defaultColumns.includes(key)));
    } catch { /* localStorage may be unavailable */ }
  }, []);
  useEffect(() => () => clearTimeout(debounceRef.current), []);
  useEffect(() => {
    const nextQuery = searchParams.get('q') || '';
    if (nextQuery !== q) {
      setPage(1);
      setQ(nextQuery);
    }
  }, [q, searchParams]);
  useEffect(() => {
    if ((searchParams.get('q') || '') !== q) return;
    const next = { page, pageSize };
    if (q) next.q = q;
    if (field) next.field = field;
    setSearchParams(next, { replace: true });
  }, [page, pageSize, q, field, searchParams, setSearchParams]);

  const exportProducts = async (format = 'xlsx') => {
    try {
      const columns = visibleColumns.map((key) => exportColumnMap[key]).filter(Boolean).join(',');
      await downloadProductExport({ format, ...(selectedRowKeys.length ? { ids: selectedRowKeys.join(',') } : filters), columns });
      message.success('Đã tải file xuất dữ liệu.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không thể xuất dữ liệu.');
    }
  };
  const setColumns = (columns) => {
    const next = columns.length ? columns : ['name'];
    setVisibleColumns(next);
    try { localStorage.setItem('product.columns.v1.default', JSON.stringify(next)); } catch { /* ignore storage errors */ }
  };
  const openCreate = () => { setEditing(null); form.resetFields(); setFormOpen(true); };
  const openEdit = (row) => { setEditing(row); form.setFieldsValue({ ...row, image: undefined }); setFormOpen(true); };
  const submit = async (values) => {
    try {
      if (editing) await update.mutateAsync({ id: productId(editing), formData: toFormData(values) });
      else await create.mutateAsync(toFormData(values));
      message.success(editing ? 'Đã cập nhật sản phẩm.' : 'Đã thêm sản phẩm.');
      setFormOpen(false); form.resetFields(); await refetch();
    } catch (requestError) { setError(fieldError(form, requestError)); }
  };
  const deleteOne = async (id) => {
    try { await remove.mutateAsync(id); setSelectedRowKeys((keys) => keys.filter((key) => key !== id)); message.success('Đã xóa sản phẩm.'); } catch (e) { setError(e.response?.data?.message || 'Không thể xóa sản phẩm.'); }
  };
  const duplicateOne = async (id) => {
    try { await duplicate.mutateAsync(id); message.success('Đã nhân bản sản phẩm.'); } catch (e) { setError(e.response?.data?.message || 'Không thể nhân bản sản phẩm.'); }
  };
  const bulkAction = (action) => Modal.confirm({ title: action === 'delete' ? 'Xóa các sản phẩm đã chọn?' : 'Nhân bản các sản phẩm đã chọn?', content: `Có ${selectedRowKeys.length} sản phẩm được chọn.`, onOk: async () => {
    try {
      if (action === 'delete') await bulkRemove.mutateAsync(selectedRowKeys); else await bulkDuplicate.mutateAsync(selectedRowKeys);
      setSelectedRowKeys([]); message.success('Đã hoàn tất thao tác.');
    } catch (e) { setError(e.response?.data?.message || 'Không thể hoàn tất thao tác.'); }
  } });

  useHotkeys({
    create: { ...PRODUCT_SHORTCUTS.create, permission: 'product.create', run: openCreate },
    edit: { ...PRODUCT_SHORTCUTS.edit, permission: 'product.update', run: () => selectedRowKeys.length === 1 && openEdit(products.find((row) => productId(row) === selectedRowKeys[0])) },
    view: { ...PRODUCT_SHORTCUTS.view, run: () => selectedRowKeys.length === 1 && setDetail(products.find((row) => productId(row) === selectedRowKeys[0])) },
    delete: { ...PRODUCT_SHORTCUTS.delete, permission: 'product.delete', run: () => selectedRowKeys.length && bulkAction('delete') },
    duplicate: { ...PRODUCT_SHORTCUTS.duplicate, permission: 'product.duplicate', run: () => selectedRowKeys.length && bulkAction('duplicate') },
    columns: { ...PRODUCT_SHORTCUTS.columns, run: () => setColumnOpen(true) },
    import: { ...PRODUCT_SHORTCUTS.import, permission: 'product.import', run: () => setImportOpen(true) },
    export: { ...PRODUCT_SHORTCUTS.export, permission: 'product.export', run: () => exportProducts('xlsx') },
    reload: { ...PRODUCT_SHORTCUTS.reload, run: () => refetch() },
    help: { ...PRODUCT_SHORTCUTS.help, run: () => setHelpOpen(true) },
    close: { ...PRODUCT_SHORTCUTS.close, run: () => { setFormOpen(false); setImportOpen(false); setHelpOpen(false); setDetail(null); } },
  }, { modalOpen: formOpen || importOpen || helpOpen, can });
  const columns = useMemo(() => {
    const all = {
      id: { title: 'Mã SP', key: 'id', render: (_, row) => `SP${String(productId(row)).padStart(6, '0')}` },
      image: { title: 'Ảnh', key: 'image', width: 64, render: (_, row) => productImage(row) ? <Image width={42} height={42} src={productImage(row)} fallback="/placeholder-product.png" /> : <Tag>—</Tag> },
      name: { title: 'Tên sản phẩm', key: 'name', dataIndex: 'ProductName', ellipsis: true },
      type: { title: 'Loại', key: 'type', dataIndex: 'ProductType' },
      quantity: { title: 'Số lượng', key: 'quantity', dataIndex: 'Quantity', sorter: true },
      unit: { title: 'Đơn vị', key: 'unit', dataIndex: 'Unit' },
      price: { title: 'Giá', key: 'price', dataIndex: 'Price', sorter: true, render: (value) => money.format(Number(value || 0)) },
      description: { title: 'Mô tả', key: 'description', dataIndex: 'Description', ellipsis: { showTitle: false }, render: (value) => <Tooltip title={value}>{value || '—'}</Tooltip> },
      dates: { title: 'Ngày cập nhật', key: 'dates', render: (_, row) => row.UpdateDate ? dayjs(row.UpdateDate).format(dateFormat) : '—' },
      actions: { title: 'Thao tác', key: 'actions', fixed: 'right', render: (_, row) => <Space>
        {can('product.read') && <Button size="small" icon={<EyeOutlined />} onClick={() => setDetail(row)} />}
        {can('product.update') && <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(row)} />}
        {can('product.duplicate') && <Button size="small" icon={<CopyOutlined />} onClick={() => duplicateOne(productId(row))} />}
        {can('product.delete') && <Popconfirm title="Xóa sản phẩm này?" onConfirm={() => deleteOne(productId(row))}><Button danger size="small" icon={<DeleteOutlined />} /></Popconfirm>}
      </Space> },
    };
    return visibleColumns.map((key) => all[key]).filter(Boolean);
  }, [visibleColumns, can]);

  const onSearch = (value) => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(1);
      setQ(value);
      const next = { page: 1, pageSize };
      if (value) next.q = value;
      if (field) next.field = field;
      setSearchParams(next, { replace: true });
    }, 400);
  };
  const changeTable = (pagination, _filters, sorter) => { setPage(pagination.current); setPageSize(pagination.pageSize); if (sorter?.field) setFilters((old) => ({ ...old, sortBy: sorter.field, sortOrder: sorter.order === 'descend' ? 'desc' : 'asc' })); };
  const rowSelection = { selectedRowKeys, onChange: setSelectedRowKeys, preserveSelectedRowKeys: true };

  return <Space direction="vertical" size="middle" className="page-stack" style={{ width: '100%' }}>
    <h2>Quản lý sản phẩm</h2>
    {error && <Alert type="error" showIcon closable message={error} onClose={() => setError('')} />}
    <Card>
      <Space wrap>
        <Input.Search key={q} allowClear defaultValue={q} placeholder="Tìm sản phẩm..." onChange={(e) => onSearch(e.target.value)} style={{ width: 260 }} />
        <Select allowClear placeholder="Tìm theo trường" value={field} onChange={(value) => { setField(value); setPage(1); }} options={[{ value: 'ProductName', label: 'Tên' }, { value: 'Description', label: 'Mô tả' }, { value: 'ProductID', label: 'Mã' }, { value: 'ProductType', label: 'Loại' }]} />
        <Select allowClear placeholder="Loại sản phẩm" onChange={(value) => { setFilters((old) => ({ ...old, type: value })); setPage(1); }} options={types.map((type) => ({ value: type, label: type }))} />
        <InputNumber min={0} placeholder="Giá từ" onChange={(value) => setFilters((old) => ({ ...old, minPrice: value }))} />
        <InputNumber min={0} placeholder="Giá đến" onChange={(value) => setFilters((old) => ({ ...old, maxPrice: value }))} />
        {can('product.create') && <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>Thêm sản phẩm</Button>}
        <Dropdown menu={{ items: [
          ...(can('product.import') ? [{ key: 'import', label: 'Import', onClick: () => setImportOpen(true) }] : []),
          ...(can('product.export') ? [{ key: 'export', label: 'Export', children: ['xlsx', 'csv', 'json', 'xml'].map((format) => ({ key: format, label: `Export ${format.toUpperCase()}`, onClick: () => exportProducts(format) })) }] : []),
          { key: 'columns', label: 'Chọn cột', icon: <SettingOutlined />, onClick: () => setColumnOpen(true) },
          { key: 'clear', label: 'Xóa bộ lọc', onClick: () => { setFilters({}); setQ(''); setField(undefined); setPage(1); } },
        ] }}><Button icon={<MoreOutlined />} /></Dropdown>      </Space>
      {selectedRowKeys.length > 0 && <Space style={{ marginTop: 16 }}><span>Đã chọn {selectedRowKeys.length}</span><Button onClick={() => setSelectedRowKeys([])}>Bỏ chọn</Button>{can('product.duplicate') && <Button onClick={() => bulkAction('duplicate')}>Nhân bản</Button>}{can('product.delete') && <Button danger onClick={() => bulkAction('delete')}>Xóa đã chọn</Button>}</Space>}
    </Card>
    <Table rowKey={(row) => productId(row)} rowSelection={rowSelection} columns={columns} dataSource={products} loading={isLoading} className={isFetching && !isLoading ? 'product-table-fetching' : ''} locale={{ emptyText: <Empty description="Chưa có sản phẩm" /> }} onChange={changeTable} pagination={{ current: page, pageSize, total: meta.total, showSizeChanger: true, pageSizeOptions: [10, 15], showTotal: (total) => `Tổng ${total} sản phẩm` }} scroll={{ x: 1100 }} />
    <ImportExportModal open={importOpen} onClose={() => setImportOpen(false)} onDone={() => refetch()} />
    <Modal title="Ph�m t?t Product" open={helpOpen} onCancel={() => setHelpOpen(false)} footer={null}><Space direction="vertical">{shortcutList.map((item) => <div key={item.label}><Tag>{item.label}</Tag>{item.description}</div>)}</Space></Modal>
    <ProductFormModal open={formOpen} editing={editing} form={form} loading={create.isPending || update.isPending} onCancel={() => setFormOpen(false)} onSubmit={submit} types={types} />
    <ProductDetailDrawer row={detail} open={Boolean(detail)} onClose={() => setDetail(null)} onEdit={(row) => { setDetail(null); openEdit(row); }} />
    <ColumnSettings open={columnOpen} columns={visibleColumns} onClose={() => setColumnOpen(false)} onChange={setColumns} />
  </Space>;
}

function ProductFormModal({ open, editing, form, loading, onCancel, onSubmit, types }) {
  return <Modal title={editing ? 'Cập nhật sản phẩm' : 'Thêm sản phẩm'} open={open} confirmLoading={loading} onCancel={onCancel} onOk={() => form.submit()} destroyOnClose><Form form={form} layout="vertical" onFinish={onSubmit}><Row gutter={16}><Col span={12}><Form.Item name="ProductName" label="Tên sản phẩm" rules={[{ required: true, message: 'Nhập tên sản phẩm' }]}><Input /></Form.Item></Col><Col span={12}><Form.Item name="ProductType" label="Loại sản phẩm" rules={[{ required: true, message: 'Chọn loại sản phẩm' }]}><Select showSearch options={types.map((type) => ({ value: type, label: type }))} /></Form.Item></Col></Row><Row gutter={16}><Col span={8}><Form.Item name="Quantity" label="Số lượng" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col><Col span={8}><Form.Item name="Unit" label="Đơn vị" rules={[{ required: true }]}><Input /></Form.Item></Col><Col span={8}><Form.Item name="Price" label="Giá" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col></Row><Form.Item name="Description" label="Mô tả"><Input.TextArea rows={4} /></Form.Item><Form.Item name="image" label="Ảnh sản phẩm" valuePropName="file" getValueFromEvent={(event) => event?.fileList?.[0] ? { file: event.fileList[0] } : undefined}><Upload maxCount={1} beforeUpload={(file) => { const valid = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 5 * 1024 * 1024; if (!valid) message.error('Ảnh phải là JPG, PNG, WEBP và không quá 5MB.'); return false; }}><Button icon={<UploadOutlined />}>Chọn ảnh</Button></Upload></Form.Item></Form></Modal>;
}

function ProductDetailDrawer({ row, open, onClose, onEdit }) {
  if (!row) return null;
  return <Drawer title={productName(row)} open={open} onClose={onClose} extra={<Button icon={<EditOutlined />} onClick={() => onEdit(row)}>Sửa</Button>}><Image width="100%" src={productImage(row)} fallback="/placeholder-product.png" /><Descriptions column={1} bordered style={{ marginTop: 16 }}><Descriptions.Item label="Mã">SP{String(productId(row)).padStart(6, '0')}</Descriptions.Item><Descriptions.Item label="Loại">{row.ProductType}</Descriptions.Item><Descriptions.Item label="Số lượng">{row.Quantity} {row.Unit}</Descriptions.Item><Descriptions.Item label="Giá">{money.format(Number(row.Price || 0))}</Descriptions.Item><Descriptions.Item label="Mô tả">{row.Description || '—'}</Descriptions.Item><Descriptions.Item label="Tạo lúc">{row.CreateDate && dayjs(row.CreateDate).format(dateFormat)}</Descriptions.Item><Descriptions.Item label="Cập nhật">{row.UpdateDate && dayjs(row.UpdateDate).format(dateFormat)}</Descriptions.Item></Descriptions></Drawer>;
}

function ColumnSettings({ open, columns, onClose, onChange }) {
  const [value, setValue] = useState(columns);
  useEffect(() => setValue(columns), [columns, open]);
  return <Modal title="Cài đặt cột" open={open} onCancel={onClose} onOk={() => { onChange(value); onClose(); }}><Select mode="multiple" style={{ width: '100%' }} value={value} onChange={setValue} options={defaultColumns.filter((key) => key !== 'actions').map((key) => ({ value: key, label: columnLabels[key] }))} /></Modal>;
}

function ProductPage() {
  const { can } = usePermission();
  if (can('product.create')) return <ProductManagementPage />;
  return <ProductShop canBuy={can('cart.create')} canOrders={can('order.read')} />;
}

export default ProductPage;

