const AppError = require('../../core/utils/AppError');

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const attemptsByIp = new Map();

function getIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function resetLoginRateLimit(ip) {
  if (ip === undefined) attemptsByIp.clear();
  else attemptsByIp.delete(ip);
}

function pruneExpiredAttempts(now) {
  const cutoff = now - WINDOW_MS;
  for (const [ip, state] of attemptsByIp) {
    state.failures = state.failures.filter((timestamp) => timestamp > cutoff);
    if (state.failures.length === 0 && state.pending.size === 0) attemptsByIp.delete(ip);
  }
}

function loginRateLimit(req, res, next) {
  const now = Date.now();
  pruneExpiredAttempts(now);
  const ip = getIp(req);
  const state = attemptsByIp.get(ip) || { failures: [], pending: new Set() };
  attemptsByIp.set(ip, state);

  if (state.failures.length + state.pending.size >= MAX_FAILED_ATTEMPTS) {
    const oldestAttempt = state.failures[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldestAttempt + WINDOW_MS - now) / 1000));
    res.set('Retry-After', String(retryAfterSeconds));
    return next(new AppError(
      'RATE_LIMITED',
      'Bạn đã đăng nhập sai quá nhiều lần. Vui lòng thử lại sau.',
      429,
    ));
  }

  const attempt = Symbol('login-attempt');
  state.pending.add(attempt);
  let finalized = false;

  const finalize = () => {
    if (finalized) return;
    finalized = true;
    state.pending.delete(attempt);

    if (res.statusCode === 401) {
      state.failures.push(Date.now());
    } else if (res.statusCode >= 200 && res.statusCode < 300) {
      state.failures = [];
    }

    if (state.failures.length === 0 && state.pending.size === 0) attemptsByIp.delete(ip);
  };

  res.once('finish', finalize);
  res.once('close', finalize);
  return next();
}

module.exports = { loginRateLimit, resetLoginRateLimit, MAX_FAILED_ATTEMPTS };
