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
import { classesApi } from '../api.js';
import { usePermission } from '../../../core/auth/usePermission.js';
import { useSearchParams } from 'react-router-dom';

function ClassPage() {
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
        const response = await classesApi.list({
          page,
          pageSize,
          q: search.trim() || undefined,
        });
        if (!active) return;
        setRows(response.data.data);
        setTotal(response.data.meta.total);
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || 'Không tải được danh sách lớp.');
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
        homeroomTeacherId: editing.homeroomTeacherId ?? null,
        schoolYear: editing.schoolYear ?? null,
      });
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
        await classesApi.update(editing.id, values);
        message.success('Đã cập nhật lớp');
      } else {
        await classesApi.create(values);
        message.success('Đã tạo lớp');
      }
      setFormOpen(false);
      setEditing(null);
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      const fieldErrors = requestError.response?.data?.errors || [];
      if (fieldErrors.length) {
        form.setFields(fieldErrors.map((item) => ({ name: item.field.split('.'), errors: [item.message] })));
      }
      setError(requestError.response?.data?.message || 'Không lưu được lớp.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(row) {
    try {
      const response = await classesApi.remove(row.id);
      message.success(response.data.message || 'Đã xóa lớp');
      if (rows.length === 1 && page > 1) setPage((value) => value - 1);
      else setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không xóa được lớp.');
    }
  }

  async function showDetail(id) {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    try {
      const response = await classesApi.get(id);
      setDetail(response.data.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không tải được chi tiết lớp.');
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  const columns = [
    { title: 'Mã lớp', dataIndex: 'classCode', width: 130 },
    { title: 'Tên lớp', dataIndex: 'className' },
    {
      title: 'GV chủ nhiệm (ID)',
      dataIndex: 'homeroomTeacherId',
      render: (value) => value ?? 'Chưa phân công',
      width: 160,
    },
    { title: 'Năm học', dataIndex: 'schoolYear', width: 130 },
    { title: 'Số sinh viên', dataIndex: 'studentCount', width: 120 },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 210,
      render: (_, row) => (
        <Space wrap>
          <Button size="small" onClick={() => showDetail(row.id)}>Xem</Button>
          {can('class.update') && <Button size="small" onClick={() => openEdit(row)}>Sửa</Button>}
          {can('class.delete') && (
            <Popconfirm title="Xóa lớp này? Sinh viên sẽ được gỡ khỏi lớp." onConfirm={() => remove(row)}>
              <Button danger size="small">Xóa</Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" className="page-stack">
      <Typography.Title level={3}>Quản lý lớp học</Typography.Title>
      {error && <Alert type="error" showIcon message={error} />}
      <Space wrap>
        <Input
          allowClear
          value={search}
          placeholder="Tìm theo mã hoặc tên lớp"
          style={{ width: 300 }}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        {can('class.create') && <Button type="primary" onClick={openCreate}>Thêm lớp</Button>}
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
        title={editing ? 'Cập nhật lớp' : 'Thêm lớp'}
        open={formOpen}
        onCancel={() => { setFormOpen(false); setEditing(null); }}
        onOk={() => form.submit()}
        confirmLoading={saving}
        okText="Lưu"
      >
        <Form form={form} layout="vertical" onFinish={save}>
          <Form.Item label="Mã lớp" name="classCode" rules={[{ required: true, message: 'Nhập mã lớp' }, { max: 20 }]}>
            <Input maxLength={20} />
          </Form.Item>
          <Form.Item label="Tên lớp" name="className" rules={[{ required: true, message: 'Nhập tên lớp' }, { max: 150 }]}>
            <Input maxLength={150} />
          </Form.Item>
          <Form.Item label="Giáo viên chủ nhiệm (ID)" name="homeroomTeacherId">
            <InputNumber min={1} precision={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Năm học" name="schoolYear" rules={[{ max: 20 }]}>
            <Input maxLength={20} placeholder="Ví dụ: 2025-2029" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={detail ? `Lớp ${detail.classCode}` : 'Chi tiết lớp'}
        open={detailOpen}
        onCancel={() => setDetailOpen(false)}
        footer={null}
        width={760}
      >
        {detailLoading ? <Spin /> : detail && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions bordered column={1} size="small">
              <Descriptions.Item label="Tên lớp">{detail.className}</Descriptions.Item>
              <Descriptions.Item label="Năm học">{detail.schoolYear || '—'}</Descriptions.Item>
              <Descriptions.Item label="Giáo viên chủ nhiệm">
                {detail.homeroomTeacher?.fullName || detail.homeroomTeacher?.teacherCode || 'Chưa phân công'}
              </Descriptions.Item>
            </Descriptions>
            <Typography.Text strong>Danh sách sinh viên ({detail.students?.length || 0})</Typography.Text>
            <Table
              size="small"
              rowKey="id"
              pagination={false}
              dataSource={detail.students || []}
              columns={[
                { title: 'Mã sinh viên', dataIndex: 'studentCode' },
                { title: 'Họ và tên', dataIndex: 'fullName' },
              ]}
            />
          </Space>
        )}
      </Modal>
    </Space>
  );
}

export default ClassPage;
