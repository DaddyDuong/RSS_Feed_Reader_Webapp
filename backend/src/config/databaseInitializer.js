const { databaseService, collections, admin } = require('./database');

class DatabaseInitializer {
  constructor() {
    this.db = databaseService;
  }

  // Initialize database with default data
  async initializeDatabase() {
    try {
      console.log('🔄 Initializing database...');

      // Initialize default categories
      await this.initializeCategories();

      // Initialize system configuration
      await this.initializeSystemConfig();

      // Verify database connectivity
      await this.verifyDatabaseConnection();

      console.log('✅ Database initialized successfully');
      return { success: true };
    } catch (error) {
      console.error('❌ Database initialization failed:', error);
      throw error;
    }
  }

  // Initialize default categories
  async initializeCategories() {
    try {
      const defaultCategories = [
        {
          id: 'technology',
          name: 'Technology',
          description: 'Technology news and updates',
          icon: '💻',
          color: '#007acc'
        },
        {
          id: 'science',
          name: 'Science',
          description: 'Scientific discoveries and research',
          icon: '🔬',
          color: '#28a745'
        },
        {
          id: 'business',
          name: 'Business',
          description: 'Business and finance news',
          icon: '💼',
          color: '#ffc107'
        },
        {
          id: 'sports',
          name: 'Sports',
          description: 'Sports news and updates',
          icon: '⚽',
          color: '#dc3545'
        },
        {
          id: 'entertainment',
          name: 'Entertainment',
          description: 'Entertainment and celebrity news',
          icon: '🎬',
          color: '#6f42c1'
        },
        {
          id: 'health',
          name: 'Health',
          description: 'Health and wellness content',
          icon: '🏥',
          color: '#20c997'
        },
        {
          id: 'politics',
          name: 'Politics',
          description: 'Political news and analysis',
          icon: '🏛️',
          color: '#fd7e14'
        },
        {
          id: 'general',
          name: 'General',
          description: 'General news and miscellaneous content',
          icon: '📰',
          color: '#6c757d'
        }
      ];

      for (const category of defaultCategories) {
        try {
          const existing = await this.db.read('categories', category.id);
          if (!existing) {
            await this.db.create('categories', category, category.id);
            console.log(`📁 Created category: ${category.name}`);
          }
        } catch (error) {
          console.log(`📁 Creating category: ${category.name}`);
          await this.db.create('categories', category, category.id);
        }
      }
    } catch (error) {
      throw new Error(`Error initializing categories: ${error.message}`);
    }
  }

  // Initialize system configuration
  async initializeSystemConfig() {
    try {
      const defaultConfig = {
        app: {
          name: 'RSS Feed Reader',
          version: '1.0.0',
          description: 'A modern RSS feed reader web application',
          supportEmail: 'support@rssreader.com'
        },
        features: {
          allowUserRegistration: true,
          allowFeedSubmission: true,
          maxSubscriptionsPerUser: 100,
          maxArticlesPerFeed: 500,
          articlesRetentionDays: 30
        },
        limits: {
          maxFeedUrlLength: 2048,
          maxFeedTitleLength: 200,
          maxFeedDescriptionLength: 1000,
          maxArticleTitleLength: 500,
          maxArticleDescriptionLength: 2000
        },
        refresh: {
          defaultInterval: 30, // minutes
          minInterval: 15,
          maxInterval: 1440 // 24 hours
        },
        security: {
          requireEmailVerification: false,
          allowGoogleSignIn: true,
          sessionTimeout: 168 // hours (1 week)
        }
      };

      try {
        const existing = await this.db.read('config', 'app');
        if (!existing) {
          await this.db.create('config', defaultConfig, 'app');
          console.log('⚙️ Created system configuration');
        }
      } catch (error) {
        await this.db.create('config', defaultConfig, 'app');
        console.log('⚙️ Created system configuration');
      }
    } catch (error) {
      throw new Error(`Error initializing system config: ${error.message}`);
    }
  }

  // Verify database connection and basic operations
  async verifyDatabaseConnection() {
    try {
      // Test basic database operations
      const testDoc = {
        test: true,
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
        message: 'Database connection test'
      };

      // Create test document
      const created = await this.db.create('test', testDoc);
      console.log('✅ Database CREATE operation successful');

      // Read test document
      const read = await this.db.read('test', created.id);
      console.log('✅ Database READ operation successful');

      // Update test document
      const updated = await this.db.update('test', created.id, {
        updated: true,
        message: 'Database connection test - updated'
      });
      console.log('✅ Database UPDATE operation successful');

      // Delete test document
      await this.db.delete('test', created.id);
      console.log('✅ Database DELETE operation successful');

      console.log('✅ Database connection verified');
    } catch (error) {
      throw new Error(`Database connection verification failed: ${error.message}`);
    }
  }

  // Create sample data for development/testing
  async createSampleData() {
    try {
      console.log('🔄 Creating sample data...');

      // Sample feeds
      const sampleFeeds = [
        {
          url: 'https://feeds.feedburner.com/TechCrunch',
          title: 'TechCrunch',
          description: 'The latest technology news and information on startups',
          website: 'https://techcrunch.com',
          category: 'technology',
          language: 'en',
          isActive: true
        },
        {
          url: 'https://rss.cnn.com/rss/edition.rss',
          title: 'CNN Top Stories',
          description: 'CNN.com delivers the latest breaking news and information',
          website: 'https://cnn.com',
          category: 'general',
          language: 'en',
          isActive: true
        },
        {
          url: 'https://feeds.nature.com/nature/rss/current',
          title: 'Nature - Current Issue',
          description: 'Nature is the world\'s most cited interdisciplinary science journal',
          website: 'https://nature.com',
          category: 'science',
          language: 'en',
          isActive: true
        }
      ];

      for (const feed of sampleFeeds) {
        try {
          // Check if feed already exists
          const existing = await this.db.query('feeds', [
            ['url', '==', feed.url]
          ]);

          if (existing.length === 0) {
            await this.db.create('feeds', feed);
            console.log(`📡 Created sample feed: ${feed.title}`);
          }
        } catch (error) {
          console.warn(`⚠️ Could not create sample feed ${feed.title}:`, error.message);
        }
      }

      console.log('✅ Sample data created successfully');
    } catch (error) {
      throw new Error(`Error creating sample data: ${error.message}`);
    }
  }

  // Database health check
  async healthCheck() {
    try {
      const startTime = Date.now();

      // Check if we can connect to Firestore
      const testQuery = await this.db.db.collection('config').limit(1).get();
      
      const responseTime = Date.now() - startTime;
      
      return {
        status: 'healthy',
        responseTime: `${responseTime}ms`,
        timestamp: new Date().toISOString(),
        collections: {
          accessible: true,
          count: testQuery.size >= 0
        }
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  // Clean up test data and orphaned records
  async cleanupDatabase() {
    try {
      console.log('🧹 Starting database cleanup...');

      // Clean up test documents
      const testDocs = await this.db.query('test', []);
      if (testDocs.length > 0) {
        const batch = this.db.batch();
        testDocs.forEach(doc => {
          const docRef = this.db.db.collection('test').doc(doc.id);
          batch.delete(docRef);
        });
        await batch.commit();
        console.log(`🗑️ Cleaned up ${testDocs.length} test documents`);
      }

      // Clean up orphaned subscriptions (subscriptions to non-existent feeds)
      const subscriptions = await this.db.query('subscriptions', []);
      let orphanedCount = 0;

      for (const subscription of subscriptions) {
        try {
          await this.db.read('feeds', subscription.feedId);
        } catch (error) {
          // Feed doesn't exist, mark subscription as inactive
          await this.db.update('subscriptions', subscription.id, {
            isActive: false,
            error: 'Feed no longer exists'
          });
          orphanedCount++;
        }
      }

      if (orphanedCount > 0) {
        console.log(`🧹 Cleaned up ${orphanedCount} orphaned subscriptions`);
      }

      // Clean up orphaned articles (articles from non-existent feeds)
      const articles = await this.db.query('articles', []);
      console.log(`🔍 Found ${articles.length} articles to check`);
      let orphanedArticlesCount = 0;

      for (const article of articles) {
        try {
          const feed = await this.db.read('feeds', article.feedId);
          console.log(`🔍 Article ${article.id} belongs to feed ${feed.id} (active: ${feed.isActive})`);
          // Also delete articles from inactive feeds
          if (!feed.isActive) {
            console.log(`🗑️ Deleting article ${article.id} from inactive feed ${feed.id}`);
            await this.db.delete('articles', article.id);
            orphanedArticlesCount++;
          }
        } catch (error) {
          // Feed doesn't exist, delete the article
          console.log(`🗑️ Deleting article ${article.id} from non-existent feed ${article.feedId}`);
          await this.db.delete('articles', article.id);
          orphanedArticlesCount++;
        }
      }

      if (orphanedArticlesCount > 0) {
        console.log(`🧹 Cleaned up ${orphanedArticlesCount} orphaned articles`);
      }

      console.log('✅ Database cleanup completed');
      return { 
        success: true, 
        cleanedUp: { 
          subscriptions: orphanedCount,
          articles: orphanedArticlesCount 
        } 
      };
    } catch (error) {
      throw new Error(`Database cleanup failed: ${error.message}`);
    }
  }

  // Export database schema documentation
  getSchemaDocumentation() {
    return {
      collections: {
        users: {
          description: 'User profiles and preferences',
          fields: {
            email: 'string - User email address',
            displayName: 'string - User display name',
            photoURL: 'string - User profile photo URL',
            preferences: 'object - User preferences and settings',
            stats: 'object - User statistics (subscriptions, articles read, etc.)',
            createdAt: 'timestamp - Account creation time',
            updatedAt: 'timestamp - Last profile update time'
          },
          subcollections: {
            readingHistory: 'User reading history'
          }
        },
        feeds: {
          description: 'RSS/Atom feed information',
          fields: {
            url: 'string - Feed URL',
            title: 'string - Feed title',
            description: 'string - Feed description',
            website: 'string - Associated website URL',
            category: 'string - Feed category',
            language: 'string - Feed language',
            isActive: 'boolean - Whether feed is active',
            lastUpdated: 'timestamp - Last content update',
            lastFetched: 'timestamp - Last fetch attempt',
            subscriberCount: 'number - Number of subscribers',
            articleCount: 'number - Number of articles',
            error: 'string - Last error message (if any)'
          }
        },
        subscriptions: {
          description: 'User feed subscriptions',
          fields: {
            userId: 'string - Reference to user',
            feedId: 'string - Reference to feed',
            isActive: 'boolean - Whether subscription is active',
            subscribedAt: 'timestamp - Subscription creation time',
            preferences: 'object - Subscription-specific preferences',
            stats: 'object - Subscription statistics'
          }
        },
        articles: {
          description: 'Feed articles/posts',
          fields: {
            feedId: 'string - Reference to parent feed',
            title: 'string - Article title',
            description: 'string - Article description/summary',
            content: 'string - Full article content',
            link: 'string - Article permalink',
            author: 'string - Article author',
            publishedAt: 'timestamp - Publication date',
            categories: 'array - Article categories/tags',
            guid: 'string - Unique article identifier',
            wordCount: 'number - Article word count',
            readTime: 'number - Estimated reading time in minutes',
            stats: 'object - Article statistics (views, shares, etc.)'
          }
        },
        categories: {
          description: 'Content categories',
          fields: {
            name: 'string - Category name',
            description: 'string - Category description',
            icon: 'string - Category icon/emoji',
            color: 'string - Category color code'
          }
        },
        config: {
          description: 'System configuration',
          fields: {
            app: 'object - Application settings',
            features: 'object - Feature flags',
            limits: 'object - System limits',
            security: 'object - Security settings'
          }
        }
      },
      indexes: 'See firestore.indexes.json for query optimization indexes',
      securityRules: 'See firestore.rules for data access security rules'
    };
  }
}

module.exports = new DatabaseInitializer();
