const MAX_TRACKED_KEYS = 10000;

function getClientIp(req) {
  const cfIp = req.headers["cf-connecting-ip"];
  if (typeof cfIp === "string" && cfIp.trim()) {
    return cfIp.trim();
  }

  const forwardedFor = req.headers["x-forwarded-for"];
  if (typeof forwardedFor === "string" && forwardedFor.trim()) {
    // Leftmost IP is the original client IP across multi-hop proxies (Vercel -> Cloudflare -> Render)
    const firstIp = forwardedFor.split(",")[0].trim();
    if (firstIp) return firstIp;
  }

  const rawIp = req.ip || req.socket?.remoteAddress || "unknown";
  return String(rawIp).replace(/^::ffff:/, "");
}

function createRateLimiter({
  windowMs,
  max,
  message,
  keyPrefix = "",
  includePath = true,
}) {
  const hits = new Map();

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }, Math.max(windowMs, 60000));

  if (typeof cleanupTimer.unref === "function") {
    cleanupTimer.unref();
  }

  return (req, res, next) => {
    // Never count CORS preflight OPTIONS requests
    if (req.method === "OPTIONS") {
      return next();
    }

    const now = Date.now();
    const ip = getClientIp(req);
    const routeKey = includePath ? `${req.baseUrl}${req.path}` : "global";
    const key = `${keyPrefix}:${ip}:${routeKey}`;

    let entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      if (hits.size >= MAX_TRACKED_KEYS) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey) hits.delete(oldestKey);
      }
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    const remaining = Math.max(0, max - entry.count);
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((entry.resetAt - now) / 1000)
    );

    res.setHeader("RateLimit-Limit", max);
    res.setHeader("RateLimit-Remaining", remaining);

    if (entry.count > max) {
      res.setHeader("Retry-After", retryAfterSeconds);
      return res.status(429).json({
        success: false,
        retryAfterSeconds,
        message:
          message ||
          `Too many requests. Please try again in ${retryAfterSeconds} seconds.`,
      });
    }

    return next();
  };
}

// Auth limiter: 15 attempts per 15 minutes per IP per auth endpoint
const authLimiter = createRateLimiter({
  keyPrefix: "auth",
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: "Too many authentication attempts. Please try again in 15 minutes.",
});

// Strict OTP resend limiter: 3 requests per 15 minutes per IP
const otpResendLimiter = createRateLimiter({
  keyPrefix: "otp-resend",
  windowMs: 15 * 60 * 1000,
  max: 3,
  message: "Too many verification code requests. Please try again in 15 minutes.",
});

// Strict AI generation limiter: 8 requests per hour per IP per AI endpoint
const aiLimiter = createRateLimiter({
  keyPrefix: "ai",
  windowMs: 60 * 60 * 1000,
  max: 8,
  message:
    "AI generation limit reached. Please wait an hour before trying again.",
});

// Global API limiter across all /api/* routes (including GET): 80 requests per 15 minutes per IP
const globalApiLimiter = createRateLimiter({
  keyPrefix: "api-global",
  windowMs: 15 * 60 * 1000,
  max: 80,
  includePath: false,
  message: "Too many requests from this IP. Please slow down and try again shortly.",
});

module.exports = {
  createRateLimiter,
  getClientIp,
  authLimiter,
  otpResendLimiter,
  aiLimiter,
  globalApiLimiter,
};
