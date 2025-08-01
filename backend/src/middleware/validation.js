const { URL } = require('url');

// Validation helper functions
const validators = {
  isValidUrl: (url) => {
    try {
      if (!url || typeof url !== 'string') return false;
      const parsedUrl = new URL(url.trim());
      return ['http:', 'https:'].includes(parsedUrl.protocol);
    } catch {
      return false;
    }
  },

  isValidEmail: (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  },

  isValidString: (str, minLength = 1, maxLength = 1000) => {
    return typeof str === 'string' && 
           str.trim().length >= minLength && 
           str.trim().length <= maxLength;
  },

  isValidInteger: (num, min = 0, max = Number.MAX_SAFE_INTEGER) => {
    const parsed = parseInt(num);
    return !isNaN(parsed) && parsed >= min && parsed <= max;
  },

  isValidArray: (arr, maxLength = 100) => {
    return Array.isArray(arr) && arr.length <= maxLength;
  },

  sanitizeString: (str) => {
    if (typeof str !== 'string') return '';
    return str.trim().replace(/[<>]/g, ''); // Remove < and > to prevent XSS
  },

  sanitizeUrl: (url) => {
    if (!url || typeof url !== 'string') return '';
    return url.trim();
  }
};

// Feed validation middleware
const validateFeedData = async (ctx, next) => {
  const { url, title, description, category } = ctx.request.body || {};

  const errors = [];

  // Validate URL (required)
  if (!url) {
    errors.push('Feed URL is required');
  } else if (!validators.isValidUrl(url)) {
    errors.push('Invalid feed URL format');
  }

  // Validate title (optional, but if provided must be valid)
  if (title && !validators.isValidString(title, 1, 200)) {
    errors.push('Feed title must be between 1 and 200 characters');
  }

  // Validate description (optional)
  if (description && !validators.isValidString(description, 0, 1000)) {
    errors.push('Feed description must not exceed 1000 characters');
  }

  // Validate category (optional)
  if (category && !validators.isValidString(category, 1, 50)) {
    errors.push('Feed category must be between 1 and 50 characters');
  }

  if (errors.length > 0) {
    ctx.status = 400;
    ctx.body = {
      success: false,
      error: 'Validation failed',
      details: errors
    };
    return;
  }

  // Sanitize inputs
  ctx.request.body.url = validators.sanitizeUrl(url);
  if (title) ctx.request.body.title = validators.sanitizeString(title);
  if (description) ctx.request.body.description = validators.sanitizeString(description);
  if (category) ctx.request.body.category = validators.sanitizeString(category);

  await next();
};

// Feed URL validation for single URL validation
const validateFeedUrl = async (ctx, next) => {
  // Fix: Check ctx.request.body first, then ctx.query, and properly handle empty objects
  let url;
  if (ctx.request.body && ctx.request.body.url) {
    url = ctx.request.body.url;
  } else if (ctx.query && ctx.query.url) {
    url = ctx.query.url;
  }

  if (!url) {
    ctx.status = 400;
    ctx.body = {
      success: false,
      error: 'Feed URL is required'
    };
    return;
  }

  if (!validators.isValidUrl(url)) {
    ctx.status = 400;
    ctx.body = {
      success: false,
      error: 'Invalid feed URL format'
    };
    return;
  }

  // Check for potentially dangerous URLs
  try {
    const parsedUrl = new URL(url);
    const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', '10.', '192.168.', '172.'];
    
    if (blockedHosts.some(blocked => parsedUrl.hostname.startsWith(blocked))) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: 'Local or private network URLs are not allowed'
      };
      return;
    }
  } catch (error) {
    ctx.status = 400;
    ctx.body = {
      success: false,
      error: 'Invalid URL format'
    };
    return;
  }

  await next();
};

// Article query validation
const validateArticleQuery = async (ctx, next) => {
  const { limit, orderBy, categories, feedIds, search } = ctx.query || {};

  const errors = [];

  // Validate limit
  if (limit && !validators.isValidInteger(limit, 1, 100)) {
    errors.push('Limit must be between 1 and 100');
  }

  // Validate orderBy
  const validOrderFields = ['publishedAt', 'createdAt', 'title', 'readCount'];
  if (orderBy) {
    const [field, direction] = orderBy.split(':');
    if (!validOrderFields.includes(field)) {
      errors.push(`Invalid order field. Must be one of: ${validOrderFields.join(', ')}`);
    }
    if (direction && !['asc', 'desc'].includes(direction)) {
      errors.push('Order direction must be "asc" or "desc"');
    }
  }

  // Validate categories
  if (categories) {
    const categoryArray = categories.split(',').map(c => c.trim());
    if (categoryArray.length > 10) {
      errors.push('Maximum 10 categories allowed');
    }
    if (categoryArray.some(cat => !validators.isValidString(cat, 1, 50))) {
      errors.push('Each category must be between 1 and 50 characters');
    }
  }

  // Validate feedIds
  if (feedIds) {
    const feedIdArray = feedIds.split(',').map(id => id.trim());
    if (feedIdArray.length > 20) {
      errors.push('Maximum 20 feed IDs allowed');
    }
    if (feedIdArray.some(id => !id || id.length > 50)) {
      errors.push('Invalid feed ID format');
    }
  }

  // Validate search query
  if (search && !validators.isValidString(search, 1, 200)) {
    errors.push('Search query must be between 1 and 200 characters');
  }

  if (errors.length > 0) {
    ctx.status = 400;
    ctx.body = {
      success: false,
      error: 'Validation failed',
      details: errors
    };
    return;
  }

  await next();
};

// Feed ID validation
const validateFeedId = async (ctx, next) => {
  const { feedId } = ctx.params || {};

  if (!feedId) {
    ctx.status = 400;
    ctx.body = {
      success: false,
      error: 'Feed ID is required'
    };
    return;
  }

  if (!validators.isValidString(feedId, 1, 50)) {
    ctx.status = 400;
    ctx.body = {
      success: false,
      error: 'Invalid feed ID format'
    };
    return;
  }

  await next();
};

// Subscription data validation
const validateSubscriptionData = async (ctx, next) => {
  const { feedId, category, notifications } = ctx.request.body || {};

  const errors = [];

  // Validate feedId (required)
  if (!feedId) {
    errors.push('Feed ID is required');
  } else if (!validators.isValidString(feedId, 1, 50)) {
    errors.push('Invalid feed ID format');
  }

  // Validate category (optional)
  if (category && !validators.isValidString(category, 1, 50)) {
    errors.push('Category must be between 1 and 50 characters');
  }

  // Validate notifications (optional boolean)
  if (notifications !== undefined && typeof notifications !== 'boolean') {
    errors.push('Notifications must be true or false');
  }

  if (errors.length > 0) {
    ctx.status = 400;
    ctx.body = {
      success: false,
      error: 'Validation failed',
      details: errors
    };
    return;
  }

  await next();
};

// Generic request body size validation
const validateRequestSize = (maxSizeKB = 100) => {
  return async (ctx, next) => {
    const contentLength = ctx.headers['content-length'];
    
    if (contentLength && parseInt(contentLength) > maxSizeKB * 1024) {
      ctx.status = 413;
      ctx.body = {
        success: false,
        error: `Request body too large. Maximum ${maxSizeKB}KB allowed.`
      };
      return;
    }

    await next();
  };
};

// Content type validation for JSON endpoints
const validateContentType = async (ctx, next) => {
  if (ctx.method === 'POST' || ctx.method === 'PUT' || ctx.method === 'PATCH') {
    const contentType = ctx.headers['content-type'];
    
    if (!contentType || !contentType.includes('application/json')) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: 'Content-Type must be application/json'
      };
      return;
    }
  }

  await next();
};

module.exports = {
  validateFeedData,
  validateFeedUrl,
  validateArticleQuery,
  validateFeedId,
  validateSubscriptionData,
  validateRequestSize,
  validateContentType,
  validators
};
