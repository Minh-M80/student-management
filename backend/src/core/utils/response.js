function ok(res, data = null, message = 'OK', status = 200) {
  return res.status(status).json({ success: true, data, message });
}

function paginated(res, rows, meta) {
  const page = Number(meta.page);
  const pageSize = Number(meta.pageSize);
  const total = Number(meta.total);
  return res.status(200).json({
    success: true,
    data: rows,
    meta: {
      page,
      pageSize,
      total,
      totalPages: pageSize > 0 ? Math.ceil(total / pageSize) : 0,
    },
  });
}

function fail(res, code, message, status = 400, errors = []) {
  const payload = { success: false, code, message };
  if (errors?.length) payload.errors = errors;
  return res.status(status).json(payload);
}

module.exports = { ok, paginated, fail };
