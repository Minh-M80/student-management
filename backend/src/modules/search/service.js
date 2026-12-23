const { randomUUID } = require('crypto');
const { can } = require('../../core/middlewares/auth');
const permissionCache = require('../../core/services/permissionCache');
const redisCache = require('../../core/services/redisCache');
const { getMeiliClient, isHealthy } = require('./meili/client');
const fallback = require('./fallback');

const PRODUCT_HIGHLIGHT_FIELDS = ['ProductName', 'ProductType', 'Description', 'ProductCode'];
const PRODUCT_FIELDS = [
  'ProductID',
  'ProductName',
  'PathImage',
  'ProductType',
  'Quantity',
  'Unit',
  'Price',
  'Description',
  'CreateDate',
  'UpdateDate',
  'ProductCode',
];

const GLOBAL_INDEXES = {
  products: {
    primaryKey: 'ProductID',
    attributes: PRODUCT_FIELDS,
    highlight: PRODUCT_HIGHLIGHT_FIELDS,
  },
  students: {
    primaryKey: 'id',
    attributes: ['id', 'studentCode', 'fullName', 'email', 'classCode', 'className', 'status'],
    highlight: ['studentCode', 'fullName', 'email', 'className'],
  },
  courses: {
    primaryKey: 'id',
    attributes: ['id', 'courseCode', 'courseName', 'description', 'teacherName', 'credits'],
    highlight: ['courseCode', 'courseName', 'description', 'teacherName'],
  },
  teachers: {
    primaryKey: 'id',
    attributes: ['id', 'teacherCode', 'fullName', 'department', 'degree', 'specialization'],
    highlight: ['teacherCode', 'fullName', 'department', 'specialization'],
  },
  users: {
    primaryKey: 'id',
    attributes: ['id', 'username', 'fullName', 'email', 'status'],
    highlight: ['username', 'fullName', 'email'],
  },
  classes: {
    primaryKey: 'id',
    attributes: ['id', 'classCode', 'className', 'schoolYear'],
    highlight: ['classCode', 'className', 'schoolYear'],
  },
};

let models;

function setModels(loadedModels) {
  models = loadedModels;
}

function createHighlightTags() {
  const token = randomUUID().replace(/-/g, '');
  return {
    pre: `__MEILI_HIGHLIGHT_START_${token}__`,
    post: `__MEILI_HIGHLIGHT_END_${token}__`,
  };
}

function escapeFormattedValue(value, tags) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replaceAll(tags.pre, '<mark>')
    .replaceAll(tags.post, '</mark>');
}

function sanitizeFormatted(value, tags) {
  if (typeof value === 'string') return escapeFormattedValue(value, tags);
  if (Array.isArray(value)) return value.map((item) => sanitizeFormatted(item, tags));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, sanitizeFormatted(item, tags)]),
    );
  }
  return value;
}

function formatHit(hit, tags) {
  const { _formatted: formatted, ...document } = hit;
  return {
    ...document,
    _highlight: sanitizeFormatted(formatted || {}, tags),
  };
}

function productFilters(query) {
  const filters = [];
  if (query.type) filters.push(`ProductType = ${JSON.stringify(query.type)}`);
  if (query.minPrice !== undefined) filters.push(`Price >= ${query.minPrice}`);
  if (query.maxPrice !== undefined) filters.push(`Price <= ${query.maxPrice}`);
  return filters;
}

function productSort(query) {
  if (!query.sortBy) return undefined;
  return [`${query.sortBy}:${query.sortOrder || 'desc'}`];
}

async function searchProductsWithMeili(query) {
  const client = await getMeiliClient();
  const tags = createHighlightTags();
  const options = {
    page: query.page,
    hitsPerPage: query.pageSize,
    facets: ['ProductType'],
    attributesToRetrieve: PRODUCT_FIELDS,
    attributesToHighlight: PRODUCT_HIGHLIGHT_FIELDS,
    highlightPreTag: tags.pre,
    highlightPostTag: tags.post,
  };
  const filters = productFilters(query);
  const sort = productSort(query);
  if (filters.length) options.filter = filters;
  if (sort) options.sort = sort;

  const result = await client.index('products').search(query.q, options);

  const total = Number(result.totalHits ?? result.estimatedTotalHits ?? result.hits.length);
  return {
    data: result.hits.map((hit) => formatHit(hit, tags)),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: query.pageSize > 0 ? Math.ceil(total / query.pageSize) : 0,
      engine: 'meilisearch',
    },
    facets: {
      ProductType: result.facetDistribution?.ProductType || {},
    },
  };
}

async function searchProducts(query) {
  return redisCache.getOrSet('products', { kind: 'search', query }, 15, async () => {
    try {
      if (await isHealthy()) return await searchProductsWithMeili(query);
    } catch (error) {
      console.warn(`[search] Meilisearch product search failed; using MySQL: ${error.message}`);
    }
    return fallback.searchProducts(models, query);
  });
}

async function getStudentScope(req) {
  if (!(await can(req, 'student.read'))) return null;
  return permissionCache.getScope(req.user.roleId, 'student.read');
}

async function getTeacherScope(req) {
  if (!(await can(req, 'teacher.read'))) return null;
  return permissionCache.getScope(req.user.roleId, 'teacher.read');
}

async function canReadUsers(req) {
  return can(req, 'user.read');
}

async function getClassScope(req) {
  if (!(await can(req, 'class.read'))) return null;
  return permissionCache.getScope(req.user.roleId, 'class.read');
}

function requestedIndexes(index) {
  return index === 'all' ? ['products', 'students', 'courses', 'teachers', 'users', 'classes'] : [index];
}

function createGlobalData(indexes) {
  return Object.fromEntries(indexes.map((index) => [index, []]));
}

async function searchGlobalWithMeili(query, req, studentScope, teacherScope, userAccess, classScope, indexes) {
  const client = await getMeiliClient();
  const data = createGlobalData(indexes);
  const searchableIndexes = indexes.filter((index) => {
    if (index === 'students') return Boolean(studentScope);
    if (index === 'teachers') return Boolean(teacherScope);
    if (index === 'users') return userAccess;
    if (index === 'classes') return Boolean(classScope);
    return true;
  });
  const tags = createHighlightTags();

  const results = await Promise.all(
    searchableIndexes.map(async (indexUid) => {
      const definition = GLOBAL_INDEXES[indexUid];
      const options = {
        limit: query.pageSize,
        offset: (query.page - 1) * query.pageSize,
        attributesToRetrieve: definition.attributes,
        attributesToHighlight: definition.highlight,
        highlightPreTag: tags.pre,
        highlightPostTag: tags.post,
      };
      if (indexUid === 'students' && studentScope === 'own') {
        options.filter = `userId = ${Number(req.user.id)}`;
      }
      if (indexUid === 'teachers' && teacherScope === 'own') {
        options.filter = `userId = ${Number(req.user.id)}`;
      }
      if (indexUid === 'classes' && classScope === 'own') {
        options.filter = `ownerUserId = ${Number(req.user.id)}`;
      }

      const result = await client.index(indexUid).search(query.q, options);
      return [indexUid, result];
    }),
  );

  const counts = {};
  for (const [indexUid, result] of results) {
    data[indexUid] = result.hits.map((hit) => formatHit(hit, tags));
    counts[indexUid] = Number(result.totalHits ?? result.estimatedTotalHits ?? result.hits.length);
  }

  return {
    data,
    meta: { engine: 'meilisearch', counts },
  };
}

async function searchGlobalWithFallback(query, req, indexes, permissions) {
  const result = await fallback.searchGlobal(models, query, indexes, {
    ...permissions,
    userId: req.user.id,
  });
  return { data: result.data, meta: { engine: 'mysql', counts: result.counts } };
}

async function searchGlobal(query, req) {
  const indexes = requestedIndexes(query.index);
  const studentScope = indexes.includes('students') ? await getStudentScope(req) : null;
  const teacherScope = indexes.includes('teachers') ? await getTeacherScope(req) : null;
  const userAccess = indexes.includes('users') ? await canReadUsers(req) : false;
  const classScope = indexes.includes('classes') ? await getClassScope(req) : null;
  const cacheKey = {
    query,
    roleId: req.user.roleId,
    studentScope,
    teacherScope,
    userAccess,
    classScope,
    ...(studentScope === 'own' ? { userId: req.user.id } : {}),
    ...(teacherScope === 'own' ? { userId: req.user.id } : {}),
    ...(classScope === 'own' ? { userId: req.user.id } : {}),
  };

  return redisCache.getOrSet('search-global', cacheKey, 15, async () => {
    try {
      if (await isHealthy()) {
        return await searchGlobalWithMeili(query, req, studentScope, teacherScope, userAccess, classScope, indexes);
      }
    } catch (error) {
      console.warn(`[search] Meilisearch global search failed; using MySQL fallback: ${error.message}`);
    }

    return searchGlobalWithFallback(query, req, indexes, {
      studentScope,
      teacherScope,
      userAccess,
      classScope,
    });
  });
}

function interleaveSuggestions(products, courses, limit = 8) {
  const suggestions = [];
  const maxLength = Math.max(products.length, courses.length);
  for (let index = 0; index < maxLength && suggestions.length < limit; index += 1) {
    if (products[index]) {
      suggestions.push({
        type: 'product',
        id: products[index].ProductID,
        title: products[index].ProductName,
      });
    }
    if (courses[index] && suggestions.length < limit) {
      suggestions.push({
        type: 'course',
        id: courses[index].id,
        title: courses[index].courseName,
      });
    }
  }
  return suggestions.slice(0, limit);
}

async function suggestWithMeili(query) {
  const client = await getMeiliClient();
  const [products, courses] = await Promise.all([
    client.index('products').search(query, {
      limit: 8,
      attributesToRetrieve: ['ProductID', 'ProductName'],
    }),
    client.index('courses').search(query, {
      limit: 8,
      attributesToRetrieve: ['id', 'courseName'],
    }),
  ]);
  return interleaveSuggestions(products.hits, courses.hits);
}

async function suggest(query) {
  if (!query) return [];
  return redisCache.getOrSet('search-suggest', { query }, 15, async () => {
    try {
      if (await isHealthy()) return await suggestWithMeili(query);
    } catch (error) {
      console.warn(`[search] Meilisearch suggestions failed; using MySQL: ${error.message}`);
    }

    const result = await fallback.searchProducts(models, {
      q: query,
      page: 1,
      pageSize: 8,
      sortBy: 'CreateDate',
      sortOrder: 'desc',
    });
    return result.data.slice(0, 8).map((product) => ({
      type: 'product',
      id: product.ProductID,
      title: product.ProductName,
    }));
  });
}

module.exports = {
  setModels,
  searchProducts,
  searchGlobal,
  suggest,
};
