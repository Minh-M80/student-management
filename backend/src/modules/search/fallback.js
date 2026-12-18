const { QueryTypes } = require('sequelize');

const PRODUCT_SELECT = `
  SELECT ProductID, ProductName, PathImage, ProductType, Quantity, Unit,
         Price, Description, CreateDate, UpdateDate
  FROM products
`;

const SORT_COLUMNS = {
  Price: 'Price',
  Quantity: 'Quantity',
  CreateDate: 'CreateDate',
  ProductName: 'ProductName',
};

const HIGHLIGHT_FIELDS = [
  'ProductName',
  'ProductType',
  'Description',
  'ProductCode',
];

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeHtml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightText(value, query) {
  if (value === null || value === undefined) return null;
  const text = String(value);
  const tokens = [...new Set(String(query || '').trim().split(/\s+/).filter(Boolean))]
    .sort((left, right) => right.length - left.length);
  if (tokens.length === 0) return escapeHtml(text);

  const expression = new RegExp(`(${tokens.map(escapeRegex).join('|')})`, 'gi');
  const matchSet = new Set(tokens.map((token) => token.toLowerCase()));
  return text
    .split(expression)
    .map((part) => {
      const escaped = escapeHtml(part);
      return matchSet.has(part.toLowerCase()) ? `<mark>${escaped}</mark>` : escaped;
    })
    .join('');
}

function mapProduct(row, query) {
  const productId = Number(row.ProductID);
  const product = {
    ProductID: productId,
    ProductName: row.ProductName,
    PathImage: row.PathImage ?? null,
    ProductType: row.ProductType,
    Quantity: Number(row.Quantity),
    Unit: row.Unit,
    Price: Number(row.Price),
    Description: row.Description ?? null,
    CreateDate: row.CreateDate ?? null,
    UpdateDate: row.UpdateDate ?? null,
    ProductCode: `SP${String(productId).padStart(6, '0')}`,
  };

  product._highlight = Object.fromEntries(
    HIGHLIGHT_FIELDS.map((field) => [field, highlightText(product[field], query)]),
  );
  return product;
}

function buildWhere(query) {
  const clauses = [];
  const replacements = {};

  if (query.q) {
    const tokens = [...new Set(query.q.split(/\s+/).filter(Boolean))];
    const tokenClauses = tokens.map((token, index) => {
      const replacement = `like${index}`;
      replacements[replacement] = `%${escapeLike(token)}%`;
      return `(ProductName LIKE :${replacement} OR ProductType LIKE :${replacement} OR Description LIKE :${replacement} OR CAST(ProductID AS CHAR) LIKE :${replacement} OR CONCAT('SP', LPAD(ProductID, 6, '0')) LIKE :${replacement})`;
    });
    replacements.fullText = query.q;
    clauses.push(
      `((${tokenClauses.join(' AND ')}) OR MATCH(ProductName, Description) AGAINST (:fullText IN NATURAL LANGUAGE MODE))`,
    );
  }

  if (query.type) {
    clauses.push('ProductType = :type');
    replacements.type = query.type;
  }
  if (query.minPrice !== undefined) {
    clauses.push('Price >= :minPrice');
    replacements.minPrice = query.minPrice;
  }
  if (query.maxPrice !== undefined) {
    clauses.push('Price <= :maxPrice');
    replacements.maxPrice = query.maxPrice;
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    replacements,
  };
}

async function searchProducts(models, query) {
  const Product = models?.Product;
  if (!Product?.sequelize) throw new Error('Product model is not loaded for MySQL search fallback.');

  const { sql: whereSql, replacements } = buildWhere(query);
  const sortColumn = SORT_COLUMNS[query.sortBy] || SORT_COLUMNS.CreateDate;
  const sortOrder = query.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const offset = (query.page - 1) * query.pageSize;
  const sequelize = Product.sequelize;

  const [countRow] = await sequelize.query(
    `SELECT COUNT(*) AS total FROM products ${whereSql}`,
    { replacements, type: QueryTypes.SELECT },
  );
  const rows = await sequelize.query(
    `${PRODUCT_SELECT} ${whereSql} ORDER BY \`${sortColumn}\` ${sortOrder}, ProductID ASC LIMIT :limit OFFSET :offset`,
    {
      replacements: { ...replacements, limit: query.pageSize, offset },
      type: QueryTypes.SELECT,
    },
  );
  const facetRows = await sequelize.query(
    `SELECT ProductType, COUNT(*) AS count FROM products ${whereSql} GROUP BY ProductType ORDER BY ProductType ASC`,
    { replacements, type: QueryTypes.SELECT },
  );

  const total = Number(countRow?.total || 0);
  return {
    data: rows.map((row) => mapProduct(row, query.q)),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: query.pageSize > 0 ? Math.ceil(total / query.pageSize) : 0,
      engine: 'mysql',
    },
    facets: {
      ProductType: Object.fromEntries(facetRows.map((row) => [row.ProductType, Number(row.count)])),
    },
  };
}

module.exports = {
  searchProducts,
};
