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

function buildGlobalWhere(query, columns, extraClause, extraReplacements = {}) {
  const clauses = [];
  const replacements = { ...extraReplacements };
  const tokens = [...new Set(String(query || '').trim().split(/\s+/).filter(Boolean))];

  tokens.forEach((token, index) => {
    const name = `globalLike${index}`;
    replacements[name] = `%${escapeLike(token)}%`;
    clauses.push(`(${columns.map((column) => `${column} LIKE :${name}`).join(' OR ')})`);
  });
  if (extraClause) clauses.push(extraClause);

  return {
    whereSql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    replacements,
  };
}

function addHighlights(row, query, fields) {
  return {
    ...row,
    _highlight: Object.fromEntries(fields.map((field) => [field, highlightText(row[field], query)])),
  };
}

async function queryGlobalRows(models, sql, replacements) {
  const model = models?.Product || models?.User || models?.Student || models?.Teacher || models?.Class;
  if (!model?.sequelize) throw new Error('No loaded Sequelize model is available for search fallback.');
  return model.sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
}

async function searchGlobalCourses(models, query) {
  const { whereSql, replacements } = buildGlobalWhere(query.q, [
    'c.course_code', 'c.course_name', 'c.description', 'u.full_name',
  ]);
  const fromSql = `FROM courses AS c
     LEFT JOIN teachers AS t ON t.id = c.teacher_id
     LEFT JOIN users AS u ON u.id = t.user_id`;
  const [countRow] = await queryGlobalRows(models, `SELECT COUNT(*) AS total ${fromSql} ${whereSql}`, replacements);
  const rows = await queryGlobalRows(
    models,
    `SELECT c.id, c.course_code AS courseCode, c.course_name AS courseName,
            c.credits, c.description, u.full_name AS teacherName
     ${fromSql}
     ${whereSql}
     ORDER BY c.id ASC LIMIT :limit OFFSET :offset`,
    { ...replacements, limit: query.pageSize, offset: (query.page - 1) * query.pageSize },
  );
  return {
    data: rows.map((row) => addHighlights(row, query.q, ['courseCode', 'courseName', 'description', 'teacherName'])),
    count: Number(countRow?.total || 0),
  };
}

async function searchGlobalStudents(models, query, scope, userId) {
  if (!scope) return { data: [], count: 0 };
  const scopeClause = scope === 'own' ? 's.user_id = :scopeUserId' : '';
  const { whereSql, replacements } = buildGlobalWhere(query.q, [
    's.student_code', 'u.full_name', 'u.email', 'c.class_name', 'c.class_code',
  ], scopeClause, scope === 'own' ? { scopeUserId: Number(userId) } : {});
  const fromSql = `FROM students AS s
     LEFT JOIN users AS u ON u.id = s.user_id
     LEFT JOIN classes AS c ON c.id = s.class_id`;
  const [countRow] = await queryGlobalRows(models, `SELECT COUNT(*) AS total ${fromSql} ${whereSql}`, replacements);
  const rows = await queryGlobalRows(
    models,
    `SELECT s.id, s.user_id AS userId, s.student_code AS studentCode,
            u.full_name AS fullName, u.email, c.class_code AS classCode,
            c.class_name AS className, s.status
     ${fromSql}
     ${whereSql}
     ORDER BY s.id ASC LIMIT :limit OFFSET :offset`,
    { ...replacements, limit: query.pageSize, offset: (query.page - 1) * query.pageSize },
  );
  return {
    data: rows.map((row) => {
      const publicStudent = { ...row };
      delete publicStudent.userId;
      return addHighlights(publicStudent, query.q, ['studentCode', 'fullName', 'email', 'className']);
    }),
    count: Number(countRow?.total || 0),
  };
}

async function searchGlobalTeachers(models, query, scope, userId) {
  if (!scope) return { data: [], count: 0 };
  const scopeClause = scope === 'own' ? 't.user_id = :scopeUserId' : '';
  const { whereSql, replacements } = buildGlobalWhere(query.q, [
    't.teacher_code', 'u.full_name', 't.department', 't.degree', 't.specialization',
  ], scopeClause, scope === 'own' ? { scopeUserId: Number(userId) } : {});
  const fromSql = `FROM teachers AS t LEFT JOIN users AS u ON u.id = t.user_id`;
  const [countRow] = await queryGlobalRows(models, `SELECT COUNT(*) AS total ${fromSql} ${whereSql}`, replacements);
  const rows = await queryGlobalRows(
    models,
    `SELECT t.id, t.teacher_code AS teacherCode, u.full_name AS fullName,
            t.department, t.degree, t.specialization
     ${fromSql}
     ${whereSql}
     ORDER BY t.id ASC LIMIT :limit OFFSET :offset`,
    { ...replacements, limit: query.pageSize, offset: (query.page - 1) * query.pageSize },
  );
  return {
    data: rows.map((row) => addHighlights(row, query.q, ['teacherCode', 'fullName', 'department', 'specialization'])),
    count: Number(countRow?.total || 0),
  };
}

async function searchGlobalUsers(models, query, allowed) {
  if (!allowed) return { data: [], count: 0 };
  const { whereSql, replacements } = buildGlobalWhere(query.q, ['username', 'full_name', 'email']);
  const [countRow] = await queryGlobalRows(models, `SELECT COUNT(*) AS total FROM users ${whereSql}`, replacements);
  const rows = await queryGlobalRows(
    models,
    `SELECT id, username, full_name AS fullName, email, status
     FROM users
     ${whereSql}
     ORDER BY id ASC LIMIT :limit OFFSET :offset`,
    { ...replacements, limit: query.pageSize, offset: (query.page - 1) * query.pageSize },
  );
  return {
    data: rows.map((row) => addHighlights(row, query.q, ['username', 'fullName', 'email'])),
    count: Number(countRow?.total || 0),
  };
}

async function searchGlobalClasses(models, query, scope, userId) {
  if (!scope) return { data: [], count: 0 };
  const scopeClause = scope === 'own' ? 't.user_id = :scopeUserId' : '';
  const { whereSql, replacements } = buildGlobalWhere(query.q, ['c.class_code', 'c.class_name', 'c.school_year'],
    scopeClause, scope === 'own' ? { scopeUserId: Number(userId) } : {});
  const fromSql = `FROM classes AS c LEFT JOIN teachers AS t ON t.id = c.homeroom_teacher_id`;
  const [countRow] = await queryGlobalRows(models, `SELECT COUNT(*) AS total ${fromSql} ${whereSql}`, replacements);
  const rows = await queryGlobalRows(
    models,
    `SELECT c.id, c.class_code AS classCode, c.class_name AS className, c.school_year AS schoolYear
     ${fromSql}
     ${whereSql}
     ORDER BY c.id ASC LIMIT :limit OFFSET :offset`,
    { ...replacements, limit: query.pageSize, offset: (query.page - 1) * query.pageSize },
  );
  return {
    data: rows.map((row) => addHighlights(row, query.q, ['classCode', 'className', 'schoolYear'])),
    count: Number(countRow?.total || 0),
  };
}

async function searchGlobal(models, query, indexes, permissions = {}) {
  const data = Object.fromEntries(indexes.map((index) => [index, []]));
  const counts = Object.fromEntries(indexes.map((index) => [index, 0]));
  if (indexes.includes('products')) {
    const result = await searchProducts(models, {
      q: query.q,
      page: query.page,
      pageSize: query.pageSize,
      sortBy: 'CreateDate',
      sortOrder: 'desc',
    });
    data.products = result.data;
    counts.products = result.meta.total;
  }
  if (indexes.includes('courses')) {
    const result = await searchGlobalCourses(models, query);
    data.courses = result.data;
    counts.courses = result.count;
  }
  if (indexes.includes('students')) {
    const result = await searchGlobalStudents(models, query, permissions.studentScope, permissions.userId);
    data.students = result.data;
    counts.students = result.count;
  }
  if (indexes.includes('teachers')) {
    const result = await searchGlobalTeachers(models, query, permissions.teacherScope, permissions.userId);
    data.teachers = result.data;
    counts.teachers = result.count;
  }
  if (indexes.includes('users')) {
    const result = await searchGlobalUsers(models, query, permissions.userAccess);
    data.users = result.data;
    counts.users = result.count;
  }
  if (indexes.includes('classes')) {
    const result = await searchGlobalClasses(models, query, permissions.classScope, permissions.userId);
    data.classes = result.data;
    counts.classes = result.count;
  }
  return { data, counts };
}

module.exports = {
  searchProducts,
  searchGlobal,
};
