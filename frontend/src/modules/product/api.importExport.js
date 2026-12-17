import api from '../../core/api/client.js';

export async function downloadProductExport(params) {
  const response = await api.get('/products/export', { params, responseType: 'blob' });
  const disposition = response.headers['content-disposition'] || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a'); link.href = url; link.download = match?.[1] || `products.${params.format}`; link.click(); URL.revokeObjectURL(url);
}

export async function downloadProductTemplate(format = 'xlsx') {
  const response = await api.get('/products/import-template', { params: { format }, responseType: 'blob' });
  const url = URL.createObjectURL(response.data); const link = document.createElement('a'); link.href = url; link.download = `products_template.${format}`; link.click(); URL.revokeObjectURL(url);
}

export function importProducts(file, { mode = 'skip', dryRun = true } = {}) {
  const formData = new FormData(); formData.append('file', file); formData.append('mode', mode); formData.append('dryRun', String(dryRun));
  return api.post('/products/import', formData);
}

