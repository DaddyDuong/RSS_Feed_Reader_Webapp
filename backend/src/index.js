// Load environment variables first
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const Koa = require('koa');
const Router = require('koa-router');
const bodyParser = require('koa-bodyparser');
const cors = require('@koa/cors');
const { authenticateToken, optionalAuth, getCurrentUser } = require('./middleware/auth');

// Import middleware
const rateLimiter = require('./middleware/rateLimiter');
const validation = require('./middleware/validation');

// Import services
const userService = require('./services/userService');
const feedService = require('./services/feedService');
const subscriptionService = require('./services/subscriptionService');
const articleService = require('./services/articleService');
const rssParserService = require('./services/rssParserService');
const databaseInitializer = require('./config/databaseInitializer');

const app = new Koa();
const router = new Router();

// CORS Configuration
const corsConfig = {
  origin: function (ctx) {
    // Allow requests from development servers and localhost
    const origin = ctx.request.header.origin;
    const allowedOrigins = [
      'http://localhost:3000',
      'http://localhost:5173',
      'http://localhost:5174',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:5174'
    ];
    
    if (allowedOrigins.includes(origin)) {
      return origin;
    }
    
    // For development, allow any localhost origin
    if (process.env.NODE_ENV === 'development' && origin && origin.startsWith('http://localhost')) {
      return origin;
    }
    
    return 'http://localhost:5174'; // Default fallback
  },
  credentials: true,
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'Accept', 'Origin', 'X-Requested-With'],
  exposeHeaders: ['Content-Length', 'Date', 'X-Request-Id']
};

// Middleware
app.use(cors(corsConfig));
app.use(bodyParser());

// Error handling middleware
app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    console.error('API Error:', err);
    
    ctx.status = err.status || 500;
    ctx.body = {
      error: err.message || 'Internal server error',
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    };
  }
});

// Basic routes
router.get('/', async (ctx) => {
  ctx.body = {
    message: 'RSS Feed Reader API Server',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      health: '/api/health',
      auth: '/api/auth/*',
      users: '/api/users/*',
      feeds: '/api/feeds/*',
      subscriptions: '/api/subscriptions/*',
      articles: '/api/articles/*'
    }
  };
});

router.get('/api/health', async (ctx) => {
  const dbHealth = await databaseInitializer.healthCheck();
  
  ctx.body = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: dbHealth
  };
});

// Authentication routes
router.post('/api/auth/verify', authenticateToken, getCurrentUser);
router.get('/api/auth/me', authenticateToken, getCurrentUser);

// User routes
router.get('/api/users/profile', authenticateToken, async (ctx) => {
  const uid = ctx.state.user.uid;
  
  try {
    const profile = await userService.getUserProfile(uid);
    ctx.body = { success: true, profile };
  } catch (error) {
    if (error.message === 'User not found') {
      // Create user profile from auth data
      const profile = await userService.createOrUpdateUser(uid, {
        email: ctx.state.user.email,
        displayName: ctx.state.user.name,
        photoURL: ctx.state.user.picture,
        emailVerified: ctx.state.user.emailVerified
      });
      ctx.body = { success: true, profile };
    } else {
      throw error;
    }
  }
});

router.put('/api/users/profile', authenticateToken, async (ctx) => {
  const uid = ctx.state.user.uid;
  const userData = ctx.request.body;
  
  const profile = await userService.createOrUpdateUser(uid, userData);
  ctx.body = { success: true, profile };
});

router.put('/api/users/preferences', authenticateToken, async (ctx) => {
  const uid = ctx.state.user.uid;
  const preferences = ctx.request.body;
  
  const updatedProfile = await userService.updatePreferences(uid, preferences);
  ctx.body = { success: true, profile: updatedProfile };
});

// Feed routes
router.get('/api/feeds', async (ctx) => {
  const { category, limit } = ctx.query;
  
  let feeds;
  if (category) {
    feeds = await feedService.getFeedsByCategory(category, limit ? parseInt(limit) : null);
  } else {
    feeds = await feedService.getActiveFeeds(limit ? parseInt(limit) : null);
  }
  
  ctx.body = { success: true, feeds };
});

router.get('/api/feeds/:feedId', async (ctx) => {
  const { feedId } = ctx.params;
  
  const feed = await feedService.getFeedStats(feedId);
  ctx.body = { success: true, feed };
});

router.post('/api/feeds', authenticateToken, async (ctx) => {
  const feedData = ctx.request.body;
  
  try {
    const feed = await feedService.createOrGetFeed(feedData);
    ctx.body = { success: true, feed };
  } catch (error) {
    ctx.status = 400;
    ctx.body = { 
      success: false, 
      error: error.message,
      message: `Failed to add feed: ${error.message}`
    };
  }
});

router.put('/api/feeds/:feedId', authenticateToken, async (ctx) => {
  const { feedId } = ctx.params;
  const updateData = ctx.request.body;
  
  const feed = await feedService.updateFeed(feedId, updateData);
  ctx.body = { success: true, feed };
});

router.delete('/api/feeds/:feedId', authenticateToken, async (ctx) => {
  const { feedId } = ctx.params;
  
  try {
    await feedService.deleteFeed(feedId);
    ctx.body = { success: true, message: 'Feed deleted successfully' };
  } catch (error) {
    ctx.status = 400;
    ctx.body = { success: false, error: error.message };
  }
});

router.get('/api/feeds/search', async (ctx) => {
  const { q, limit } = ctx.query;
  
  if (!q) {
    ctx.status = 400;
    ctx.body = { error: 'Search query parameter "q" is required' };
    return;
  }
  
  const feeds = await feedService.searchFeeds(q, limit ? parseInt(limit) : 20);
  ctx.body = { success: true, feeds, query: q };
});

// RSS Feed Parser endpoints (Phase 4)
router.post('/api/feeds/parse', 
  rateLimiter.feedOperations,
  validation.validateFeedUrl,
  authenticateToken,
  async (ctx) => {
    const { url } = ctx.request.body;
    
    try {
      const result = await feedService.parseAndCreateFeed(url, ctx.state.user.uid);
      ctx.body = {
        success: true,
        message: 'Feed parsed and created successfully',
        ...result
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.post('/api/feeds/validate',
  rateLimiter.feedValidation,
  validation.validateFeedUrl,
  async (ctx) => {
    const { url } = ctx.request.body;
    
    try {
      const result = await feedService.testFeedUrl(url);
      ctx.body = {
        success: true,
        ...result
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.post('/api/feeds/:feedId/refresh',
  rateLimiter.feedRefresh,
  rateLimiter.perFeedRefresh,
  validation.validateFeedId,
  authenticateToken,
  async (ctx) => {
    const { feedId } = ctx.params;
    
    try {
      const result = await feedService.refreshFeed(feedId);
      ctx.body = {
        success: true,
        message: `Feed refreshed successfully. ${result.newArticlesCount} new articles added.`,
        ...result
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.post('/api/feeds/bulk-refresh', 
  rateLimiter.feedOperations,
  authenticateToken, 
  async (ctx) => {
    const { feedIds, maxConcurrent = 3 } = ctx.request.body;
    
    if (!Array.isArray(feedIds) || feedIds.length === 0) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: 'feedIds array is required and must not be empty'
      };
      return;
    }
    
    try {
      const results = [];
      const chunks = [];
      
      // Split feedIds into chunks for concurrent processing
      for (let i = 0; i < feedIds.length; i += maxConcurrent) {
        chunks.push(feedIds.slice(i, i + maxConcurrent));
      }
      
      // Process each chunk concurrently
      for (const chunk of chunks) {
        const chunkPromises = chunk.map(async (feedId) => {
          try {
            const result = await feedService.refreshFeed(feedId);
            return {
              feedId,
              success: true,
              newArticlesCount: result.newArticlesCount,
              refreshedAt: result.refreshedAt
            };
          } catch (error) {
            return {
              feedId,
              success: false,
              error: error.message
            };
          }
        });
        
        const chunkResults = await Promise.all(chunkPromises);
        results.push(...chunkResults);
      }
      
      const successCount = results.filter(r => r.success).length;
      const failedCount = results.length - successCount;
      
      ctx.body = {
        success: true,
        results,
        summary: {
          total: results.length,
          successful: successCount,
          failed: failedCount
        },
        message: `Bulk refresh completed: ${successCount} successful, ${failedCount} failed`
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.get('/api/feeds/:feedId/test',
  rateLimiter.feedValidation,
  validation.validateFeedId,
  async (ctx) => {
    const { feedId } = ctx.params;
    
    try {
      const feed = await feedService.getFeed(feedId);
      const result = await feedService.testFeedUrl(feed.url);
      
      ctx.body = {
        success: true,
        feed: {
          id: feed.id,
          title: feed.title,
          url: feed.url
        },
        test: result
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

// Enhanced feed routes with validation
router.post('/api/feeds', 
  rateLimiter.feedOperations,
  validation.validateFeedData,
  authenticateToken, 
  async (ctx) => {
    const feedData = ctx.request.body;
    
    try {
      // Use the new parse and create method
      const result = await feedService.parseAndCreateFeed(feedData.url, ctx.state.user.uid);
      ctx.body = { 
        success: true, 
        message: 'Feed added successfully',
        ...result 
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

// Enhanced article routes (Phase 4)
router.get('/api/articles',
  rateLimiter.general,
  validation.validateArticleQuery,
  optionalAuth,
  async (ctx) => {
    const { limit, orderBy, categories, feedIds, search } = ctx.query;
    const userId = ctx.state.user?.uid;
    
    console.log('📡 Articles API called:', { userId: userId ? 'Present' : 'None', limit, feedIds });
    
    try {
      let options = {
        limit: limit ? parseInt(limit) : 20,
        userId
      };

      // Parse orderBy parameter
      if (orderBy) {
        const [field, direction] = orderBy.split(':');
        options.orderBy = [field, direction || 'desc'];
      }

      // Parse categories
      if (categories) {
        options.categories = categories.split(',').map(c => c.trim());
      }

      // Parse feedIds
      if (feedIds) {
        options.feedIds = feedIds.split(',').map(id => id.trim());
      }

      // Handle search
      if (search) {
        options.search = search;
      }

      let articles;
      
      if (userId) {
        // If user is authenticated, get articles from their subscribed feeds only
        console.log('🔒 Getting articles for authenticated user:', userId);
        articles = await articleService.getUserArticlesWithFeedInfo(userId, options);
        console.log('📦 User articles result:', articles.length);
      } else {
        // If no user, get all articles (for public access)
        console.log('🌐 Getting articles for public access');
        articles = await articleService.getArticlesWithFeedInfo(options);
        console.log('📦 Public articles result:', articles.length);
      }

      ctx.body = {
        success: true,
        articles,
        count: articles.length,
        hasMore: articles.length === (options.limit || 20)
      };
    } catch (error) {
      console.error('❌ Articles API error:', error);
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.get('/api/articles/:articleId',
  rateLimiter.general,
  async (ctx) => {
    const { articleId } = ctx.params;
    
    try {
      const article = await articleService.getArticle(articleId);
      
      // Increment read count
      await articleService.incrementArticleStats(articleId, 'readCount');
      
      ctx.body = {
        success: true,
        article
      };
    } catch (error) {
      ctx.status = 404;
      ctx.body = {
        success: false,
        error: 'Article not found'
      };
    }
  }
);

router.get('/api/feeds/:feedId/articles',
  rateLimiter.general,
  validation.validateFeedId,
  validation.validateArticleQuery,
  async (ctx) => {
    const { feedId } = ctx.params;
    const { limit, categories, orderBy } = ctx.query;
    
    try {
      const options = {
        limit: limit ? parseInt(limit) : 20
      };

      if (categories) {
        options.categories = categories.split(',').map(c => c.trim());
      }

      if (orderBy) {
        const [field, direction] = orderBy.split(':');
        options.orderBy = [field, direction || 'desc'];
      }

      const articles = await articleService.getFeedArticles(feedId, options);
      
      ctx.body = {
        success: true,
        articles,
        feedId,
        count: articles.length
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.put('/api/articles/:articleId/read',
  rateLimiter.general,
  authenticateToken,
  async (ctx) => {
    const { articleId } = ctx.params;
    const { isRead = true } = ctx.request.body;
    
    try {
      const article = await articleService.updateArticle(articleId, { isRead });
      
      ctx.body = {
        success: true,
        article,
        message: isRead ? 'Article marked as read' : 'Article marked as unread'
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

// Enhanced subscription routes (Phase 4)
router.get('/api/subscriptions', 
  rateLimiter.general,
  authenticateToken, 
  async (ctx) => {
    const uid = ctx.state.user.uid;
    const { category, includeInactive, limit } = ctx.query;
    
    try {
      const options = {
        category: category || null,
        includeInactive: includeInactive === 'true',
        limit: limit ? parseInt(limit) : null
      };
      
      const subscriptions = await subscriptionService.getUserSubscriptions(uid, options);
      ctx.body = { 
        success: true, 
        subscriptions,
        count: subscriptions.length 
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.post('/api/subscriptions', 
  rateLimiter.feedOperations,
  validation.validateSubscriptionData,
  authenticateToken, 
  async (ctx) => {
    const uid = ctx.state.user.uid;
    const { feedId, ...options } = ctx.request.body;
    
    try {
      const subscription = await subscriptionService.createSubscription(uid, feedId, options);
      ctx.body = { 
        success: true, 
        subscription,
        message: 'Successfully subscribed to feed'
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.get('/api/subscriptions/:subscriptionId', 
  rateLimiter.general,
  authenticateToken, 
  async (ctx) => {
    const { subscriptionId } = ctx.params;
    
    try {
      const subscription = await subscriptionService.getSubscription(subscriptionId);
      
      // Verify ownership
      if (subscription.userId !== ctx.state.user.uid) {
        ctx.status = 403;
        ctx.body = { 
          success: false,
          error: 'Access denied' 
        };
        return;
      }
      
      ctx.body = { success: true, subscription };
    } catch (error) {
      ctx.status = 404;
      ctx.body = {
        success: false,
        error: 'Subscription not found'
      };
    }
  }
);

router.put('/api/subscriptions/:subscriptionId', 
  rateLimiter.general,
  validation.validateSubscriptionData,
  authenticateToken, 
  async (ctx) => {
    const { subscriptionId } = ctx.params;
    const uid = ctx.state.user.uid;
    const preferences = ctx.request.body;
    
    try {
      const subscription = await subscriptionService.updateSubscriptionPreferences(
        subscriptionId, 
        uid, 
        preferences
      );
      
      ctx.body = { 
        success: true, 
        subscription,
        message: 'Subscription preferences updated successfully'
      };
    } catch (error) {
      if (error.message.includes('access denied') || error.message.includes('not found')) {
        ctx.status = error.message.includes('access denied') ? 403 : 404;
      } else {
        ctx.status = 400;
      }
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.delete('/api/subscriptions/:subscriptionId', 
  rateLimiter.general,
  authenticateToken, 
  async (ctx) => {
    const { subscriptionId } = ctx.params;
    const uid = ctx.state.user.uid;
    
    try {
      const result = await subscriptionService.removeSubscription(subscriptionId, uid);
      ctx.body = { 
        success: true, 
        result,
        message: 'Subscription removed successfully'
      };
    } catch (error) {
      if (error.message.includes('access denied') || error.message.includes('not found')) {
        ctx.status = error.message.includes('access denied') ? 403 : 404;
      } else {
        ctx.status = 400;
      }
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.get('/api/subscriptions/categories', 
  rateLimiter.general,
  authenticateToken, 
  async (ctx) => {
    const uid = ctx.state.user.uid;
    
    try {
      const categories = await subscriptionService.getUserSubscriptionCategories(uid);
      ctx.body = { 
        success: true, 
        categories,
        count: categories.length 
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

// Enhanced bulk subscription management
router.post('/api/subscriptions/bulk-unsubscribe', 
  rateLimiter.feedOperations,
  authenticateToken, 
  async (ctx) => {
    const uid = ctx.state.user.uid;
    const { subscriptionIds } = ctx.request.body;
    
    if (!Array.isArray(subscriptionIds) || subscriptionIds.length === 0) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: 'subscriptionIds array is required and must not be empty'
      };
      return;
    }
    
    try {
      const results = await subscriptionService.bulkUnsubscribe(uid, subscriptionIds);
      ctx.body = { 
        success: true, 
        results,
        message: `Successfully processed ${subscriptionIds.length} subscriptions`
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

// RSS Parser endpoints (Phase 4)
router.post('/api/rss/test', 
  rateLimiter.feedOperations,
  validation.validateFeedUrl,
  async (ctx) => {
    const { url } = ctx.request.body;
    
    try {
      const testResult = await feedService.testFeedUrl(url);
      ctx.body = {
        success: true,
        feed: testResult.feedInfo,
        isValid: testResult.isValid,
        message: testResult.isValid ? 'Feed validation successful' : 'Feed validation failed',
        error: testResult.error
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.post('/api/rss/parse', 
  rateLimiter.feedOperations,
  validation.validateFeedUrl,
  authenticateToken,
  async (ctx) => {
    const { url, storeArticles = false, feedId = null } = ctx.request.body;
    const uid = ctx.state.user.uid;
    
    try {
      const parsedFeed = await rssParserService.parseFeed(url);
      
      let result = {
        success: true,
        feed: parsedFeed,
        message: 'Feed parsed successfully'
      };
      
      // Store articles if requested
      if (storeArticles) {
        let targetFeedId = feedId;
        
        // If no feedId provided, create a new feed
        if (!targetFeedId) {
          const newFeed = await feedService.createFeed({
            url,
            title: parsedFeed.title,
            description: parsedFeed.description,
            category: 'General',
            rssData: parsedFeed
          });
          targetFeedId = newFeed.id;
          result.feed = { ...parsedFeed, id: targetFeedId };
        }
        
        // Store articles
        const storedCount = await articleService.storeArticlesFromFeed(
          targetFeedId, 
          parsedFeed.items
        );
        
        result.articlesStored = storedCount;
        result.message = `Feed parsed and ${storedCount} articles stored`;
      }
      
      ctx.body = result;
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

router.get('/api/rss/validate/:encodedUrl', 
  rateLimiter.general,
  async (ctx) => {
    const { encodedUrl } = ctx.params;
    
    try {
      const url = decodeURIComponent(encodedUrl);
      const isValid = await rssParserService.validateUrl(url);
      
      ctx.body = {
        success: true,
        url,
        valid: isValid,
        message: isValid ? 'URL is a valid RSS/Atom feed' : 'URL is not a valid RSS/Atom feed'
      };
    } catch (error) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        error: error.message
      };
    }
  }
);

// Article routes - individual article by ID
router.get('/api/articles/:articleId', async (ctx) => {
  const { articleId } = ctx.params;
  
  const article = await articleService.getArticle(articleId);
  
  // Increment view count
  await articleService.incrementArticleStats(articleId, 'views', 1);
  
  ctx.body = { success: true, article };
});

router.get('/api/articles/search', optionalAuth, async (ctx) => {
  const { q, limit, categories } = ctx.query;
  
  if (!q) {
    ctx.status = 400;
    ctx.body = { error: 'Search query parameter "q" is required' };
    return;
  }
  
  const options = {
    userId: ctx.state.user?.uid || null,
    limit: limit ? parseInt(limit) : 20,
    categories: categories ? categories.split(',') : null
  };
  
  const articles = await articleService.searchArticles(q, options);
  ctx.body = { success: true, articles, query: q };
});

router.get('/api/articles/trending', async (ctx) => {
  const { limit } = ctx.query;
  
  const articles = await articleService.getTrendingArticles(limit ? parseInt(limit) : 10);
  ctx.body = { success: true, articles };
});

// Feed-specific article routes
router.get('/api/feeds/:feedId/articles', async (ctx) => {
  const { feedId } = ctx.params;
  const { limit, categories } = ctx.query;
  
  const options = {
    limit: limit ? parseInt(limit) : 20,
    categories: categories ? categories.split(',') : null
  };
  
  const articles = await articleService.getFeedArticles(feedId, options);
  ctx.body = { success: true, articles };
});

// Admin/Development routes
router.get('/api/admin/db/health', async (ctx) => {
  const health = await databaseInitializer.healthCheck();
  ctx.body = health;
});

router.post('/api/admin/db/init', async (ctx) => {
  const result = await databaseInitializer.initializeDatabase();
  ctx.body = { success: true, result };
});

router.post('/api/admin/db/sample-data', async (ctx) => {
  const result = await databaseInitializer.createSampleData();
  ctx.body = { success: true, result };
});

router.post('/api/admin/db/cleanup', async (ctx) => {
  const result = await databaseInitializer.cleanupDatabase();
  ctx.body = { success: true, result };
});

router.get('/api/admin/db/schema', async (ctx) => {
  const schema = databaseInitializer.getSchemaDocumentation();
  ctx.body = { success: true, schema };
});

// Test route that works with or without authentication
router.get('/api/test', optionalAuth, async (ctx) => {
  if (ctx.state.user) {
    ctx.body = {
      message: 'Hello authenticated user!',
      user: ctx.state.user.email,
      timestamp: new Date().toISOString()
    };
  } else {
    ctx.body = {
      message: 'Hello anonymous user!',
      timestamp: new Date().toISOString()
    };
  }
});

// Use routes
app.use(router.routes());
app.use(router.allowedMethods());

// Global error handling
app.on('error', (err, ctx) => {
  console.error('Server error:', err);
});

const PORT = process.env.PORT || 3001;

// Initialize database and start server
async function startServer() {
  try {
    console.log('🔄 Starting RSS Reader Backend Server...');
    
    // Initialize database
    await databaseInitializer.initializeDatabase();
    
    // Start server
    app.listen(PORT, () => {
      console.log(`🚀 RSS Reader Backend Server running on port ${PORT}`);
      console.log(`📡 Health check: http://localhost:${PORT}/api/health`);
      console.log(`📖 API Documentation: http://localhost:${PORT}/`);
      console.log(`🔧 Admin endpoints available at /api/admin/*`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

module.exports = app;
