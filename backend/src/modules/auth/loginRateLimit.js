const AppError = require('../../core/utils/AppError');

const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS = 10;
const attemptsByIp = new Map();

function loginRateLimit(req, res, next) {
  const now = Date.now();
  const cutoff = now - WINDOW_MS;
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const recentAttempts = (attemptsByIp.get(ip) || []).filter((timestamp) => timestamp > cutoff);

  if (recentAttempts.length >= MAX_REQUESTS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((recentAttempts[0] + WINDOW_MS - now) / 1000),
    );
    res.set('Retry-After', String(retryAfterSeconds));
    return next(
      new AppError(
        'RATE_LIMITED',
        'Bạn đã đăng nhập quá nhiều lần. Vui lòng thử lại sau.',
        429,
      ),
    );
  }

  recentAttempts.push(now);
  attemptsByIp.set(ip, recentAttempts);

  // Remove expired IP buckets so this in-memory limiter stays bounded.
  for (const [key, timestamps] of attemptsByIp) {
    const active = timestamps.filter((timestamp) => timestamp > cutoff);
    if (active.length) attemptsByIp.set(key, active);
    else attemptsByIp.delete(key);
  }

  return next();
}

module.exports = { loginRateLimit };
