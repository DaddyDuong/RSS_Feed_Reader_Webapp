const rateLimit = require('koa-ratelimit');

// Create rate limiters for different endpoints
const rateLimiters = {
  // General API rate limiter
  general: rateLimit({
    driver: 'memory',
    db: new Map(),
    duration: 60000, // 1 minute
    max: 100, // 100 requests per minute
    id: (ctx) => ctx.state.user?.uid || ctx.ip,
    headers: {
      remaining: 'Rate-Limit-Remaining',
      reset: 'Rate-Limit-Reset',
      total: 'Rate-Limit-Total'
    },
    errorMessage: {
      error: 'Rate limit exceeded',
      message: 'Too many requests. Please try again later.',
      retryAfter: 60
    }
  }),

  // Feed operations (more restrictive)
  feedOperations: rateLimit({
    driver: 'memory',
    db: new Map(),
    duration: 60000, // 1 minute
    max: 20, // 20 requests per minute
    id: (ctx) => ctx.state.user?.uid || ctx.ip,
    headers: {
      remaining: 'Rate-Limit-Remaining',
      reset: 'Rate-Limit-Reset',
      total: 'Rate-Limit-Total'
    },
    errorMessage: {
      error: 'Rate limit exceeded',
      message: 'Too many feed operations. Please wait before trying again.',
      retryAfter: 60
    }
  }),

  // Feed refresh (very restrictive)
  feedRefresh: rateLimit({
    driver: 'memory',
    db: new Map(),
    duration: 300000, // 5 minutes
    max: 10, // 10 refreshes per 5 minutes
    id: (ctx) => ctx.state.user?.uid || ctx.ip,
    headers: {
      remaining: 'Rate-Limit-Remaining',
      reset: 'Rate-Limit-Reset',
      total: 'Rate-Limit-Total'
    },
    errorMessage: {
      error: 'Rate limit exceeded',
      message: 'Too many feed refresh requests. Please wait 5 minutes before trying again.',
      retryAfter: 300
    }
  }),

  // Feed validation (moderate)
  feedValidation: rateLimit({
    driver: 'memory',
    db: new Map(),
    duration: 60000, // 1 minute
    max: 30, // 30 validations per minute
    id: (ctx) => ctx.state.user?.uid || ctx.ip,
    headers: {
      remaining: 'Rate-Limit-Remaining',
      reset: 'Rate-Limit-Reset',
      total: 'Rate-Limit-Total'
    },
    errorMessage: {
      error: 'Rate limit exceeded',
      message: 'Too many feed validation requests. Please try again later.',
      retryAfter: 60
    }
  }),

  // Authentication operations
  auth: rateLimit({
    driver: 'memory',
    db: new Map(),
    duration: 60000, // 1 minute
    max: 30, // 30 auth requests per minute
    id: (ctx) => ctx.ip, // Use IP for auth operations
    headers: {
      remaining: 'Rate-Limit-Remaining',
      reset: 'Rate-Limit-Reset',
      total: 'Rate-Limit-Total'
    },
    errorMessage: {
      error: 'Rate limit exceeded',
      message: 'Too many authentication attempts. Please try again later.',
      retryAfter: 60
    }
  })
};

// Custom rate limiter that can be applied per user per feed
class PerFeedRateLimiter {
  constructor() {
    this.limits = new Map(); // feedId -> Map(userId -> { count, resetTime })
    this.maxPerFeed = 5; // Max refreshes per feed per user per hour
    this.windowMs = 60 * 60 * 1000; // 1 hour
  }

  middleware() {
    return async (ctx, next) => {
      const feedId = ctx.params.feedId;
      const userId = ctx.state.user?.uid;
      
      if (!feedId || !userId) {
        return await next();
      }

      const now = Date.now();
      const key = `${feedId}:${userId}`;
      
      if (!this.limits.has(feedId)) {
        this.limits.set(feedId, new Map());
      }
      
      const feedLimits = this.limits.get(feedId);
      const userLimit = feedLimits.get(userId) || { count: 0, resetTime: now + this.windowMs };
      
      // Reset if window has passed
      if (now > userLimit.resetTime) {
        userLimit.count = 0;
        userLimit.resetTime = now + this.windowMs;
      }
      
      // Check limit
      if (userLimit.count >= this.maxPerFeed) {
        ctx.status = 429;
        ctx.body = {
          error: 'Rate limit exceeded',
          message: `Too many refresh requests for this feed. Limit: ${this.maxPerFeed} per hour.`,
          retryAfter: Math.ceil((userLimit.resetTime - now) / 1000)
        };
        return;
      }
      
      // Increment counter
      userLimit.count++;
      feedLimits.set(userId, userLimit);
      
      // Clean up old entries periodically
      if (Math.random() < 0.01) { // 1% chance
        this.cleanup();
      }
      
      await next();
    };
  }

  cleanup() {
    const now = Date.now();
    for (const [feedId, feedLimits] of this.limits.entries()) {
      for (const [userId, limit] of feedLimits.entries()) {
        if (now > limit.resetTime) {
          feedLimits.delete(userId);
        }
      }
      if (feedLimits.size === 0) {
        this.limits.delete(feedId);
      }
    }
  }
}

const perFeedRateLimiter = new PerFeedRateLimiter();

// Export individual rate limiters and the per-feed limiter
module.exports = {
  general: rateLimiters.general,
  feedOperations: rateLimiters.feedOperations,
  feedRefresh: rateLimiters.feedRefresh,
  feedValidation: rateLimiters.feedValidation,
  auth: rateLimiters.auth,
  perFeedRefresh: perFeedRateLimiter.middleware()
};
