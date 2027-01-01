import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, AutoComplete, Button, Card, Col, Descriptions, Drawer, Dropdown,
  Empty, Form, Image, Input, Modal, Popconfirm, Row, Select,
  Space, Table, Tag, Tooltip, Upload, message,
} from 'antd';
import {
  DeleteOutlined, EditOutlined, EyeOutlined, MoreOutlined, PlusOutlined,
  SettingOutlined, CopyOutlined, UploadOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { useProductTypes, useProducts } from '../hooks/useProducts.js';
import { useHotkeys } from '../hooks/useHotkeys.js';
import { PRODUCT_SHORTCUTS, shortcutList } from '../shortcuts.js';
import { downloadProductExport } from '../api.importExport.js';
import ImportExportModal from '../components/ImportExportModal.jsx';
import { productImageUrl } from '../imageUrl.js';
import { usePermission } from '../../../core/auth/usePermission.js';

const defaultColumns = ['id', 'image', 'name', 'type', 'description', 'dates', 'actions'];
const exportColumnMap = { id: 'ProductID', image: 'PathImage', name: 'ProductName', type: 'ProductType', description: 'Description', dates: 'UpdateDate' };
const columnLabels = { id: 'Mã tin', image: 'Ảnh đại diện', name: 'Tiêu đề', type: 'Danh mục', description: 'Nội dung', dates: 'Ngày cập nhật', actions: 'Thao tác' };
const dateFormat = 'DD/MM/YYYY HH:mm';

function productId(row) { return row.ProductID ?? row.productId ?? row.id; }
function productName(row) { return row.ProductName ?? row.productName ?? row.name; }
function productImage(row) { return productImageUrl(row.PathImage ?? row.pathImage ?? row.imageUrl); }
function normalizeField(value) {
  const aliases = { ProductName: 'name', Description: 'description', ProductID: 'id', ProductType: 'type' };
  const normalized = aliases[value] || value;
  return ['all', 'name', 'description', 'id', 'type'].includes(normalized) ? normalized : undefined;
}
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

function ProductManagementPage({ readOnly }) {
  const { can } = usePermission();
  const [searchParams, setSearchParams] = useSearchParams();
  const [form] = Form.useForm();
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);
  const [pageSize, setPageSize] = useState(Number(searchParams.get('pageSize')) || 10);
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [smart, setSmart] = useState(false);
  const [field, setField] = useState(normalizeField(searchParams.get('field')));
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
      const saved = JSON.parse(localStorage.getItem('news.columns.v1.default') || 'null');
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
    try { localStorage.setItem('news.columns.v1.default', JSON.stringify(next)); } catch { /* ignore storage errors */ }
  };
  const openCreate = () => { setEditing(null); form.resetFields(); setFormOpen(true); };
  const openEdit = (row) => { setEditing(row); form.setFieldsValue({ ...row, image: undefined }); setFormOpen(true); };
  const submit = async (values) => {
    try {
      const newsValues = {
        ProductName: values.ProductName,
        ProductType: values.ProductType,
        Description: values.Description,
        image: values.image,
      };
      if (editing) await update.mutateAsync({ id: productId(editing), formData: toFormData(newsValues) });
      else await create.mutateAsync(toFormData(newsValues));
      message.success(editing ? 'Đã cập nhật tin tức.' : 'Đã đăng tin tức.');
      setFormOpen(false); form.resetFields(); await refetch();
    } catch (requestError) { setError(fieldError(form, requestError)); }
  };
  const deleteOne = async (id) => {
    try { await remove.mutateAsync(id); setSelectedRowKeys((keys) => keys.filter((key) => key !== id)); message.success('Đã xóa tin tức.'); } catch (e) { setError(e.response?.data?.message || 'Không thể xóa tin tức.'); }
  };
  const duplicateOne = async (id) => {
    try { await duplicate.mutateAsync(id); message.success('Đã sao chép tin tức.'); } catch (e) { setError(e.response?.data?.message || 'Không thể sao chép tin tức.'); }
  };
  const bulkAction = (action) => Modal.confirm({ title: action === 'delete' ? 'Xóa các tin đã chọn?' : 'Sao chép các tin đã chọn?', content: `Có ${selectedRowKeys.length} tin được chọn.`, onOk: async () => {
    try {
      if (action === 'delete') await bulkRemove.mutateAsync(selectedRowKeys); else await bulkDuplicate.mutateAsync(selectedRowKeys);
      setSelectedRowKeys([]); message.success('Đã hoàn tất thao tác.');
    } catch (e) { setError(e.response?.data?.message || 'Không thể hoàn tất thao tác.'); }
  } });

  useHotkeys({
    create: { ...PRODUCT_SHORTCUTS.create, permission: 'product.create', run: openCreate },
    edit: { ...PRODUCT_SHORTCUTS.edit, permission: readOnly ? 'product.create' : 'product.update', run: () => selectedRowKeys.length === 1 && openEdit(products.find((row) => productId(row) === selectedRowKeys[0])) },
    view: { ...PRODUCT_SHORTCUTS.view, run: () => selectedRowKeys.length === 1 && setDetail(products.find((row) => productId(row) === selectedRowKeys[0])) },
    delete: { ...PRODUCT_SHORTCUTS.delete, permission: readOnly ? 'product.create' : 'product.delete', run: () => selectedRowKeys.length && bulkAction('delete') },
    duplicate: { ...PRODUCT_SHORTCUTS.duplicate, permission: readOnly ? 'product.create' : 'product.duplicate', run: () => selectedRowKeys.length && bulkAction('duplicate') },
    columns: { ...PRODUCT_SHORTCUTS.columns, run: () => setColumnOpen(true) },
    import: { ...PRODUCT_SHORTCUTS.import, permission: readOnly ? 'product.create' : 'product.import', run: () => setImportOpen(true) },
    export: { ...PRODUCT_SHORTCUTS.export, permission: readOnly ? 'product.create' : 'product.export', run: () => exportProducts('xlsx') },
    reload: { ...PRODUCT_SHORTCUTS.reload, run: () => refetch() },
    help: { ...PRODUCT_SHORTCUTS.help, run: () => setHelpOpen(true) },
    close: { ...PRODUCT_SHORTCUTS.close, run: () => { setFormOpen(false); setImportOpen(false); setHelpOpen(false); setDetail(null); } },
  }, { modalOpen: formOpen || importOpen || helpOpen, can });
  const columns = useMemo(() => {
    const all = {
      id: { title: 'Mã tin', key: 'id', render: (_, row) => `TIN${String(productId(row)).padStart(6, '0')}` },
      image: { title: 'Ảnh đại diện', key: 'image', width: 90, render: (_, row) => productImage(row) ? <Image width={42} height={42} src={productImage(row)} fallback="/placeholder-product.png" /> : <Tag>—</Tag> },
      name: { title: 'Tiêu đề', key: 'name', dataIndex: 'ProductName', ellipsis: true },
      type: { title: 'Danh mục', key: 'type', dataIndex: 'ProductType' },
      description: { title: 'Nội dung', key: 'description', dataIndex: 'Description', ellipsis: { showTitle: false }, render: (value) => <Tooltip title={value}>{value || '—'}</Tooltip> },
      dates: { title: 'Ngày cập nhật', key: 'dates', render: (_, row) => row.UpdateDate ? dayjs(row.UpdateDate).format(dateFormat) : '—' },
      actions: { title: 'Thao tác', key: 'actions', fixed: 'right', render: (_, row) => <Space>
        {can('product.read') && <Button size="small" icon={<EyeOutlined />} onClick={() => setDetail(row)} />}
        {!readOnly && can('product.update') && <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(row)} />}
        {!readOnly && can('product.duplicate') && <Button size="small" icon={<CopyOutlined />} onClick={() => duplicateOne(productId(row))} />}
        {!readOnly && can('product.delete') && <Popconfirm title="Xóa tin này?" onConfirm={() => deleteOne(productId(row))}><Button danger size="small" icon={<DeleteOutlined />} /></Popconfirm>}
      </Space> },
    };
    return visibleColumns.map((key) => all[key]).filter(Boolean);
  }, [visibleColumns, can, readOnly]);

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
    <h2>{readOnly ? 'Tin tức' : 'Quản lý tin tức'}</h2>
    {error && <Alert type="error" showIcon closable message={error} onClose={() => setError('')} />}
    <Card>
      <Space wrap>
        <Input.Search key={q} allowClear defaultValue={q} placeholder="Tìm tin tức..." onChange={(e) => onSearch(e.target.value)} style={{ width: 260 }} />
        <Select allowClear placeholder="Tìm theo trường" value={field} onChange={(value) => { setField(value); setPage(1); }} options={[{ value: 'name', label: 'Tiêu đề' }, { value: 'description', label: 'Nội dung' }, { value: 'id', label: 'Mã tin' }, { value: 'type', label: 'Danh mục' }]} />
        <Select allowClear placeholder="Danh mục tin" onChange={(value) => { setFilters((old) => ({ ...old, type: value })); setPage(1); }} options={types.map((type) => ({ value: type, label: type }))} />
        {!readOnly && can('product.create') && <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>Đăng tin</Button>}
        <Dropdown menu={{ items: [
          ...(!readOnly && can('product.import') ? [{ key: 'import', label: 'Import tin tức', onClick: () => setImportOpen(true) }] : []),
          ...(!readOnly && can('product.export') ? [{ key: 'export', label: 'Export tin tức', children: ['xlsx', 'csv', 'json', 'xml'].map((format) => ({ key: format, label: `Export ${format.toUpperCase()}`, onClick: () => exportProducts(format) })) }] : []),
          { key: 'columns', label: 'Chọn cột', icon: <SettingOutlined />, onClick: () => setColumnOpen(true) },
          { key: 'clear', label: 'Xóa bộ lọc', onClick: () => { setFilters({}); setQ(''); setField(undefined); setPage(1); } },
        ] }}><Button icon={<MoreOutlined />} /></Dropdown>      </Space>
      {!readOnly && selectedRowKeys.length > 0 && <Space style={{ marginTop: 16 }}><span>Đã chọn {selectedRowKeys.length}</span><Button onClick={() => setSelectedRowKeys([])}>Bỏ chọn</Button>{can('product.duplicate') && <Button onClick={() => bulkAction('duplicate')}>Sao chép</Button>}{can('product.delete') && <Button danger onClick={() => bulkAction('delete')}>Xóa đã chọn</Button>}</Space>}
    </Card>
    <Table rowKey={(row) => productId(row)} rowSelection={readOnly ? undefined : rowSelection} columns={columns} dataSource={products} loading={isLoading} className={isFetching && !isLoading ? 'product-table-fetching' : ''} locale={{ emptyText: <Empty description="Chưa có tin tức" /> }} onChange={changeTable} pagination={{ current: page, pageSize, total: meta.total, showSizeChanger: true, pageSizeOptions: [10, 15], showTotal: (total) => `Tổng ${total} tin` }} scroll={{ x: 900 }} />
    <ImportExportModal open={!readOnly && importOpen && can('product.import')} onClose={() => setImportOpen(false)} onDone={() => refetch()} />
    <Modal title="Phím tắt Tin tức" open={!readOnly && helpOpen} onCancel={() => setHelpOpen(false)} footer={null}><Space direction="vertical">{shortcutList.map((item) => <div key={item.label}><Tag>{item.label}</Tag>{item.description}</div>)}</Space></Modal>
    {!readOnly && <ProductFormModal open={formOpen} editing={editing} form={form} loading={create.isPending || update.isPending} onCancel={() => setFormOpen(false)} onSubmit={submit} types={types} />}
    <ProductDetailDrawer row={detail} open={Boolean(detail)} canEdit={!readOnly && can('product.update')} onClose={() => setDetail(null)} onEdit={(row) => { setDetail(null); openEdit(row); }} />
    <ColumnSettings open={columnOpen} columns={visibleColumns} onClose={() => setColumnOpen(false)} onChange={setColumns} />
  </Space>;
}

function ProductFormModal({ open, editing, form, loading, onCancel, onSubmit, types }) {
  return <Modal title={editing ? 'Sửa tin tức' : 'Đăng tin tức'} open={open} confirmLoading={loading} onCancel={onCancel} onOk={() => form.submit()} destroyOnClose><Form form={form} layout="vertical" onFinish={onSubmit}><Row gutter={16}><Col span={12}><Form.Item name="ProductName" label="Tiêu đề" rules={[{ required: true, message: 'Nhập tiêu đề tin' }]}><Input /></Form.Item></Col><Col span={12}><Form.Item name="ProductType" label="Danh mục" rules={[{ required: true, message: 'Nhập danh mục tin' }]}><AutoComplete options={types.map((type) => ({ value: type }))} filterOption={(input, option) => option.value.toLowerCase().includes(input.toLowerCase())} /></Form.Item></Col></Row><Form.Item name="Description" label="Nội dung"><Input.TextArea rows={6} /></Form.Item><Form.Item name="image" label="Ảnh đại diện" valuePropName="file" getValueFromEvent={(event) => event?.fileList?.[0] ? { file: event.fileList[0] } : undefined}><Upload maxCount={1} beforeUpload={(file) => { const valid = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 5 * 1024 * 1024; if (!valid) message.error('Ảnh phải là JPG, PNG, WEBP và không quá 5MB.'); return false; }}><Button icon={<UploadOutlined />}>Chọn ảnh</Button></Upload></Form.Item></Form></Modal>;
}

function ProductDetailDrawer({ row, open, canEdit, onClose, onEdit }) {
  if (!row) return null;
  return <Drawer title={productName(row)} open={open} onClose={onClose} extra={canEdit ? <Button icon={<EditOutlined />} onClick={() => onEdit(row)}>Sửa tin</Button> : null}><Image width="100%" src={productImage(row)} fallback="/placeholder-product.png" /><Descriptions column={1} bordered style={{ marginTop: 16 }}><Descriptions.Item label="Mã tin">TIN{String(productId(row)).padStart(6, '0')}</Descriptions.Item><Descriptions.Item label="Danh mục">{row.ProductType}</Descriptions.Item><Descriptions.Item label="Nội dung">{row.Description || '—'}</Descriptions.Item><Descriptions.Item label="Ngày đăng">{row.CreateDate && dayjs(row.CreateDate).format(dateFormat)}</Descriptions.Item><Descriptions.Item label="Cập nhật">{row.UpdateDate && dayjs(row.UpdateDate).format(dateFormat)}</Descriptions.Item></Descriptions></Drawer>;
}

function ColumnSettings({ open, columns, onClose, onChange }) {
  const [value, setValue] = useState(columns);
  useEffect(() => setValue(columns), [columns, open]);
  return <Modal title="Cài đặt cột" open={open} onCancel={onClose} onOk={() => { onChange(value); onClose(); }}><Select mode="multiple" style={{ width: '100%' }} value={value} onChange={setValue} options={defaultColumns.filter((key) => key !== 'actions').map((key) => ({ value: key, label: columnLabels[key] }))} /></Modal>;
}

function ProductPage() {
  const { can } = usePermission();
  return <ProductManagementPage readOnly={!can('product.create')} />;
}

export default ProductPage;

