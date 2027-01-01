import { useState } from 'react';
import { Alert, Button, Modal, Select, Space, Statistic, Table, Upload, message } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import { downloadProductTemplate, importProducts } from '../api.importExport.js';

function ImportExportModal({ open, onClose, onDone }) {
  const [file, setFile] = useState(null); const [mode, setMode] = useState('skip'); const [report, setReport] = useState(null); const [loading, setLoading] = useState(false);
  const preview = async () => { if (!file) return; setLoading(true); try { const response = await importProducts(file, { mode, dryRun: true }); setReport(response.data?.data || response.data); } catch (error) { message.error(error.response?.data?.message || 'Không thể xem trước file.'); } finally { setLoading(false); } };
  const confirm = async () => { if (!file) return; setLoading(true); try { await importProducts(file, { mode, dryRun: false }); message.success('Đã nhập dữ liệu.'); onDone(); onClose(); } catch (error) { message.error(error.response?.data?.message || 'Không thể nhập dữ liệu.'); } finally { setLoading(false); } };
  return <Modal title="Import tin tức" open={open} onCancel={onClose} footer={null} destroyOnHidden><Space direction="vertical" style={{ width: '100%' }}><Button onClick={() => downloadProductTemplate('xlsx')}>Tải file mẫu tin tức XLSX</Button><Select value={mode} onChange={setMode} options={[{ value: 'skip', label: 'Bỏ qua mã đã tồn tại' }, { value: 'update', label: 'Cập nhật mã đã tồn tại' }]} style={{ width: '100%' }} /><Upload.Dragger accept=".xlsx,.csv,.json,.xml" maxCount={1} beforeUpload={(value) => { setFile(value); setReport(null); return false; }} onRemove={() => { setFile(null); setReport(null); }}><p><InboxOutlined /></p><p>Kéo thả hoặc chọn file</p></Upload.Dragger>{report && <><Alert type={report.errors?.length ? 'warning' : 'success'} message={`Tổng ${report.total}: thêm ${report.inserted}, cập nhật ${report.updated}, bỏ qua ${report.skipped}`} /><Table size="small" rowKey={(row) => `${row.row}-${row.field}`} dataSource={report.errors || []} columns={[{ title: 'Dòng', dataIndex: 'row' }, { title: 'Trường', dataIndex: 'field' }, { title: 'Lỗi', dataIndex: 'message' }]} pagination={{ pageSize: 5 }} /></>}<Space><Button onClick={preview} loading={loading} disabled={!file}>Xem trước</Button><Button type="primary" onClick={confirm} loading={loading} disabled={!file || !report || report.errors?.length > 0}>Nhập dữ liệu</Button></Space></Space></Modal>;
}
export default ImportExportModal;

