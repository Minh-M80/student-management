const AppError = require('../../core/utils/AppError');

const DEFAULT_LIMIT = 20;
const DEFAULT_WINDOW_MS = 60_000;
const buckets = new Map();
let requestsSinceCleanup = 0;

function removeExpiredBuckets(now) {
  for (const [userId, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(userId);
  }
}

function consumeChatRateLimit(userId, { limit = DEFAULT_LIMIT, windowMs = DEFAULT_WINDOW_MS, now = Date.now() } = {}) {
  if (userId === undefined || userId === null || String(userId).trim() === '') {
    throw new AppError('UNAUTHORIZED', 'Vui lòng đăng nhập', 401);
  }
  if (!Number.isInteger(limit) || limit <= 0 || !Number.isInteger(windowMs) || windowMs <= 0) {
    throw new TypeError('Rate limit and window must be positive integers.');
  }

  const key = String(userId);
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }

  if (bucket.count >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    throw new AppError('RATE_LIMITED', 'Bạn gửi quá nhiều câu hỏi. Vui lòng thử lại sau.', 429, [
      { field: 'message', message: `Thử lại sau ${retryAfterSeconds} giây.` },
    ]);
  }

  bucket.count += 1;
  requestsSinceCleanup += 1;
  if (requestsSinceCleanup >= 5000) {
    removeExpiredBuckets(now);
    requestsSinceCleanup = 0;
  }

  return {
    limit,
    remaining: Math.max(0, limit - bucket.count),
    resetAt: bucket.resetAt,
  };
}

function clearChatRateLimits() {
  buckets.clear();
  requestsSinceCleanup = 0;
}

module.exports = {
  consumeChatRateLimit,
  clearChatRateLimits,
  DEFAULT_LIMIT,
  DEFAULT_WINDOW_MS,
};
