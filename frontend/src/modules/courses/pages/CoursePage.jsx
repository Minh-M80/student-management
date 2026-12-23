import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Space,
  Spin,
  Table,
  Typography,
  message,
} from 'antd';
import { coursesApi } from '../api.js';
import { usePermission } from '../../../core/auth/usePermission.js';
import { useSearchParams } from 'react-router-dom';

function CoursePage() {
  const { can } = usePermission();
  const [searchParams] = useSearchParams();
  const [form] = Form.useForm();
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const response = await coursesApi.list({
          page,
          pageSize,
          q: search.trim() || undefined,
        });
        if (!active) return;
        setRows(response.data.data);
        setTotal(response.data.meta.total);
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || 'Không tải được danh sách môn học.');
      } finally {
        if (active) setLoading(false);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [page, pageSize, refreshKey, search]);
  useEffect(() => {
    const nextQuery = searchParams.get('q') || '';
    setSearch((current) => current === nextQuery ? current : nextQuery);
    setPage(1);
  }, [searchParams]);

  useEffect(() => {
    if (!formOpen) return;
    form.resetFields();
    if (editing) {
      form.setFieldsValue({
        ...editing,
        teacherId: editing.teacherId ?? null,
        description: editing.description ?? null,
      });
    } else {
      form.setFieldsValue({ credits: 3 });
    }
  }, [editing, form, formOpen]);

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(row) {
    setEditing(row);
    setFormOpen(true);
  }

  async function save(values) {
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await coursesApi.update(editing.id, values);
        message.success('Đã cập nhật môn học');
      } else {
        await coursesApi.create(values);
        message.success('Đã tạo môn học');
      }
      setFormOpen(false);
      setEditing(null);
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      const fieldErrors = requestError.response?.data?.errors || [];
      if (fieldErrors.length) {
        form.setFields(fieldErrors.map((item) => ({ name: item.field.split('.'), errors: [item.message] })));
      }
      setError(requestError.response?.data?.message || 'Không lưu được môn học.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(row) {
    try {
      await coursesApi.remove(row.id);
      message.success('Đã xóa môn học');
      if (rows.length === 1 && page > 1) setPage((value) => value - 1);
      else setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không xóa được môn học.');
    }
  }

  async function showDetail(id) {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    try {
      const response = await coursesApi.get(id);
      setDetail(response.data.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không tải được chi tiết môn học.');
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  const columns = [
    { title: 'Mã môn', dataIndex: 'courseCode', width: 120 },
    { title: 'Tên môn học', dataIndex: 'courseName' },
    { title: 'Tín chỉ', dataIndex: 'credits', width: 90 },
    {
      title: 'Giảng viên',
      render: (_, row) => row.teacher?.fullName || row.teacher?.teacherCode || 'Chưa phân công',
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 210,
      render: (_, row) => (
        <Space wrap>
          <Button size="small" onClick={() => showDetail(row.id)}>Xem</Button>
          {can('course.update') && <Button size="small" onClick={() => openEdit(row)}>Sửa</Button>}
          {can('course.delete') && (
            <Popconfirm title="Xóa môn học này?" onConfirm={() => remove(row)}>
              <Button danger size="small">Xóa</Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" className="page-stack">
      <Typography.Title level={3}>Quản lý môn học</Typography.Title>
      {error && <Alert type="error" showIcon message={error} />}
      <Space wrap>
        <Input
          allowClear
          value={search}
          placeholder="Tìm theo mã hoặc tên môn"
          style={{ width: 300 }}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        {can('course.create') && <Button type="primary" onClick={openCreate}>Thêm môn học</Button>}
      </Space>
      <Table
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={loading}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: ['10', '15'],
          onChange: (nextPage, nextPageSize) => {
            setPage(nextPageSize !== pageSize ? 1 : nextPage);
            setPageSize(nextPageSize);
          },
        }}
      />

      <Modal
        title={editing ? 'Cập nhật môn học' : 'Thêm môn học'}
        open={formOpen}
        onCancel={() => { setFormOpen(false); setEditing(null); }}
        onOk={() => form.submit()}
        confirmLoading={saving}
        okText="Lưu"
      >
        <Form form={form} layout="vertical" onFinish={save}>
          <Form.Item label="Mã môn" name="courseCode" rules={[{ required: true, message: 'Nhập mã môn' }, { max: 20 }]}>
            <Input maxLength={20} />
          </Form.Item>
          <Form.Item label="Tên môn học" name="courseName" rules={[{ required: true, message: 'Nhập tên môn học' }, { max: 150 }]}>
            <Input maxLength={150} />
          </Form.Item>
          <Form.Item label="Số tín chỉ" name="credits" rules={[{ required: true, message: 'Nhập số tín chỉ' }]}>
            <InputNumber min={1} max={255} precision={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Giảng viên (ID)" name="teacherId">
            <InputNumber min={1} precision={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Mô tả" name="description" rules={[{ max: 65535 }]}>
            <Input.TextArea rows={4} maxLength={65535} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={detail ? `Môn ${detail.courseCode}` : 'Chi tiết môn học'}
        open={detailOpen}
        onCancel={() => setDetailOpen(false)}
        footer={null}
      >
        {detailLoading ? <Spin /> : detail && (
          <Descriptions bordered column={1} size="small">
            <Descriptions.Item label="Tên môn">{detail.courseName}</Descriptions.Item>
            <Descriptions.Item label="Tín chỉ">{detail.credits}</Descriptions.Item>
            <Descriptions.Item label="Giảng viên">
              {detail.teacher?.fullName || detail.teacher?.teacherCode || 'Chưa phân công'}
            </Descriptions.Item>
            <Descriptions.Item label="Mô tả">{detail.description || '—'}</Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </Space>
  );
}

export default CoursePage;
