// News still uses the Product table and API. Use news codes in the interface.
export function newsCode(record) {
  return `TIN${String(record.ProductID).padStart(6, '0')}`;
}
