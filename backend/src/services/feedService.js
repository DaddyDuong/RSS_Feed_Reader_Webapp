const { databaseService, collections, admin } = require('../config/database');
const rssParserService = require('./rssParserService');

// Handle node-fetch import for different Node.js versions
let fetch;
(async () => {
  try {
    const fetchModule = await import('node-fetch');
    fetch = fetchModule.default;
  } catch (error) {
    // Fallback for older Node.js versions or if node-fetch is not available
    console.warn('node-fetch not available, URL validation will be limited');
    fetch = null;
  }
})();

class FeedService {
  constructor() {
    this.db = databaseService;
    this.collection = collections.FEEDS;
  }

  // Create or get existing feed
  async createOrGetFeed(feedData) {
    try {
      // Validate feed URL
      const validation = await this.validateFeedUrl(feedData.url);
      if (!validation.isValid) {
        throw new Error(`Invalid feed: ${validation.error}`);
      }

      // Check if feed already exists
      const existingFeeds = await this.db.query(this.collection, [
        ['url', '==', feedData.url]
      ]);

      if (existingFeeds.length > 0) {
        const existingFeed = existingFeeds[0];
        
        // If the existing feed is inactive, reactivate it
        if (!existingFeed.isActive) {
          const reactivatedFeed = await this.db.update(this.collection, existingFeed.id, {
            isActive: true,
            error: null, // Clear any previous errors
            lastUpdated: admin.firestore.FieldValue.serverTimestamp()
          });
          
          return await this.getFeed(existingFeed.id); // Return the updated feed
        }
        
        return existingFeed;
      }

      // Create new feed
      const newFeed = {
        url: feedData.url,
        title: feedData.title || validation.feedInfo.title || 'Unknown Feed',
        description: feedData.description || validation.feedInfo.description || '',
        website: feedData.website || validation.feedInfo.website || '',
        lastUpdated: admin.firestore.FieldValue.serverTimestamp(),
        lastFetched: null,
        isActive: true,
        error: null,
        articleCount: 0,
        subscriberCount: 0,
        category: feedData.category || 'general',
        language: feedData.language || 'en',
        imageUrl: feedData.imageUrl || validation.feedInfo.imageUrl || '',
        metadata: {
          generator: validation.feedInfo.generator || '',
          feedType: validation.feedInfo.feedType || 'rss',
          encoding: validation.feedInfo.encoding || 'utf-8'
        }
      };

      return await this.db.create(this.collection, newFeed);
    } catch (error) {
      throw new Error(`Error creating feed: ${error.message}`);
    }
  }

  // Get feed by ID
  async getFeed(feedId) {
    try {
      const feed = await this.db.read(this.collection, feedId);
      if (!feed) {
        throw new Error('Feed not found');
      }
      return feed;
    } catch (error) {
      throw new Error(`Error getting feed: ${error.message}`);
    }
  }

  // Get all active feeds
  async getActiveFeeds(limit = null) {
    try {
      return await this.db.query(
        this.collection,
        [['isActive', '==', true]],
        ['title', 'asc'],
        limit
      );
    } catch (error) {
      throw new Error(`Error getting active feeds: ${error.message}`);
    }
  }

  // Get feeds by category
  async getFeedsByCategory(category, limit = null) {
    try {
      return await this.db.query(
        this.collection,
        [
          ['isActive', '==', true],
          ['category', '==', category]
        ],
        ['title', 'asc'],
        limit
      );
    } catch (error) {
      throw new Error(`Error getting feeds by category: ${error.message}`);
    }
  }

  // Update feed information
  async updateFeed(feedId, updateData) {
    try {
      // Only allow certain fields to be updated
      const allowedFields = [
        'title', 'description', 'website', 'category', 
        'language', 'imageUrl', 'isActive'
      ];
      
      const filteredData = {};
      allowedFields.forEach(field => {
        if (updateData[field] !== undefined) {
          filteredData[field] = updateData[field];
        }
      });

      if (Object.keys(filteredData).length === 0) {
        throw new Error('No valid fields to update');
      }

      return await this.db.update(this.collection, feedId, filteredData);
    } catch (error) {
      throw new Error(`Error updating feed: ${error.message}`);
    }
  }

  // Update feed last fetched time and error status
  async updateFeedStatus(feedId, status) {
    try {
      const updateData = {
        lastFetched: admin.firestore.FieldValue.serverTimestamp(),
        error: status.error || null
      };

      if (status.articleCount !== undefined) {
        updateData.articleCount = status.articleCount;
      }

      if (status.lastUpdated) {
        updateData.lastUpdated = status.lastUpdated;
      }

      return await this.db.update(this.collection, feedId, updateData);
    } catch (error) {
      throw new Error(`Error updating feed status: ${error.message}`);
    }
  }

  // Increment subscriber count
  async incrementSubscriberCount(feedId, increment = 1) {
    try {
      const feedRef = this.db.db.collection(this.collection).doc(feedId);
      await feedRef.update({
        subscriberCount: admin.firestore.FieldValue.increment(increment),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return await this.getFeed(feedId);
    } catch (error) {
      throw new Error(`Error updating subscriber count: ${error.message}`);
    }
  }

  // Delete feed (mark as inactive only, keep articles for "All Articles" view)
  async deleteFeed(feedId, deleteArticles = false) {
    try {
      const result = await this.db.update(this.collection, feedId, {
        isActive: false
      });

      // Only delete articles if explicitly requested (not for normal feed deletion)
      if (deleteArticles) {
        const articleService = require('./articleService');
        await articleService.deleteArticlesByFeedId(feedId);
      }

      return result;
    } catch (error) {
      throw new Error(`Error deleting feed: ${error.message}`);
    }
  }

  // Search feeds
  async searchFeeds(searchTerm, limit = 20) {
    try {
      // Note: Firestore doesn't support full-text search natively
      // This is a basic implementation that searches in title and description
      // In production, you might want to use Algolia or implement a more sophisticated search
      
      const titleResults = await this.db.query(
        this.collection,
        [
          ['isActive', '==', true],
          ['title', '>=', searchTerm],
          ['title', '<=', searchTerm + '\uf8ff']
        ],
        ['title', 'asc'],
        limit
      );

      // For better search, you might want to implement client-side filtering
      // or use a search service like Algolia
      return titleResults;
    } catch (error) {
      throw new Error(`Error searching feeds: ${error.message}`);
    }
  }

  // Validate feed URL
  async validateFeedUrl(url) {
    try {
      // Basic URL validation
      if (!url || typeof url !== 'string') {
        return { isValid: false, error: 'Invalid URL format' };
      }

      const urlPattern = /^https?:\/\/.+/;
      if (!urlPattern.test(url)) {
        return { isValid: false, error: 'URL must start with http:// or https://' };
      }

      // If fetch is not available, return basic validation
      if (!fetch) {
        return {
          isValid: true,
          feedInfo: {
            title: url.split('/').pop() || 'RSS Feed',
            description: '',
            website: url,
            contentType: 'application/xml',
            feedType: 'rss'
          }
        };
      }

      // Try to fetch the feed (basic validation)
      try {
        const response = await fetch(url, {
          method: 'HEAD',
          timeout: 10000,
          headers: {
            'User-Agent': 'RSS-Reader-Bot/1.0'
          }
        });

        if (!response.ok) {
          return { 
            isValid: false, 
            error: `Feed URL returned ${response.status}: ${response.statusText}` 
          };
        }

        // Basic content type check
        const contentType = response.headers.get('content-type') || '';
        const validTypes = ['application/rss+xml', 'application/xml', 'text/xml', 'application/atom+xml'];
        const hasValidType = validTypes.some(type => contentType.includes(type)) || 
                           contentType.includes('xml');

        return {
          isValid: true,
          feedInfo: {
            title: url.split('/').pop() || 'RSS Feed',
            description: '',
            website: url,
            contentType: contentType,
            feedType: contentType.includes('atom') ? 'atom' : 'rss'
          }
        };
      } catch (fetchError) {
        return { 
          isValid: false, 
          error: `Unable to access feed: ${fetchError.message}` 
        };
      }
    } catch (error) {
      return { 
        isValid: false, 
        error: `Validation error: ${error.message}` 
      };
    }
  }

  // Get feed statistics
  async getFeedStats(feedId) {
    try {
      const feed = await this.getFeed(feedId);
      
      // Get subscription count
      const subscriptions = await this.db.query(
        collections.SUBSCRIPTIONS,
        [
          ['feedId', '==', feedId],
          ['isActive', '==', true]
        ]
      );

      // Get recent articles count
      const recentArticles = await this.db.query(
        collections.ARTICLES,
        [['feedId', '==', feedId]],
        ['publishedAt', 'desc'],
        10
      );

      return {
        ...feed,
        actualSubscriberCount: subscriptions.length,
        recentArticleCount: recentArticles.length,
        subscriptions: subscriptions.length
      };
    } catch (error) {
      throw new Error(`Error getting feed stats: ${error.message}`);
    }
  }

  // Parse and create feed from RSS URL
  async parseAndCreateFeed(url, userId = null) {
    try {
      console.log(`🔍 Parsing RSS feed: ${url}`);
      
      // Parse the RSS feed
      const parseResult = await rssParserService.parseFeed(url);
      
      if (!parseResult.success) {
        throw new Error(parseResult.error);
      }

      const { feedData } = parseResult;
      
      // Check if feed already exists
      const existingFeeds = await this.db.query(this.collection, [
        ['url', '==', url]
      ]);

      let feed;
      if (existingFeeds.length > 0) {
        // Update existing feed
        feed = existingFeeds[0];
        await this.updateFeedFromParsedData(feed.id, feedData);
        feed = await this.getFeed(feed.id); // Get updated feed
      } else {
        // Create new feed
        feed = await this.createFeedFromParsedData(feedData);
      }

      // Store articles if feed was successfully created/updated
      if (feed && feedData.items.length > 0) {
        const articleService = require('./articleService');
        await articleService.storeArticlesFromFeed(feed.id, feedData.items);
      }

      console.log(`✅ Successfully processed feed: ${feed.title} (${feedData.items.length} articles)`);
      
      return {
        success: true,
        feed,
        articlesCount: feedData.items.length
      };
    } catch (error) {
      console.error(`❌ Error parsing and creating feed:`, error.message);
      throw new Error(`Failed to parse RSS feed: ${error.message}`);
    }
  }

  // Create feed from parsed RSS data
  async createFeedFromParsedData(feedData) {
    try {
      const newFeed = {
        url: feedData.url,
        title: feedData.title,
        description: feedData.description,
        website: feedData.link,
        lastUpdated: admin.firestore.FieldValue.serverTimestamp(),
        lastFetched: admin.firestore.FieldValue.serverTimestamp(),
        isActive: true,
        error: null,
        articleCount: feedData.items.length,
        subscriberCount: 0,
        category: 'general',
        language: feedData.language || 'en',
        imageUrl: feedData.image || '',
        metadata: {
          generator: feedData.generator || '',
          feedType: feedData.metadata?.feedType || 'rss',
          ttl: feedData.ttl || 60,
          copyright: feedData.copyright || '',
          lastBuildDate: feedData.lastBuildDate || null,
          ...feedData.metadata
        }
      };

      return await this.db.create(this.collection, newFeed);
    } catch (error) {
      throw new Error(`Error creating feed: ${error.message}`);
    }
  }

  // Update existing feed from parsed RSS data
  async updateFeedFromParsedData(feedId, feedData) {
    try {
      const updateData = {
        title: feedData.title,
        description: feedData.description,
        website: feedData.link,
        lastFetched: admin.firestore.FieldValue.serverTimestamp(),
        error: null,
        articleCount: feedData.items.length,
        language: feedData.language || 'en',
        imageUrl: feedData.image || '',
        metadata: {
          generator: feedData.generator || '',
          feedType: feedData.metadata?.feedType || 'rss',
          ttl: feedData.ttl || 60,
          copyright: feedData.copyright || '',
          lastBuildDate: feedData.lastBuildDate || null,
          ...feedData.metadata
        }
      };

      return await this.db.update(this.collection, feedId, updateData);
    } catch (error) {
      throw new Error(`Error updating feed: ${error.message}`);
    }
  }

  // Refresh feed and articles
  async refreshFeed(feedId) {
    try {
      const feed = await this.getFeed(feedId);
      if (!feed) {
        throw new Error('Feed not found');
      }

      console.log(`🔄 Refreshing feed: ${feed.title}`);

      // Parse the RSS feed
      const parseResult = await rssParserService.parseFeed(feed.url);
      
      if (!parseResult.success) {
        // Update feed with error status
        await this.updateFeedStatus(feedId, {
          error: parseResult.error,
          lastFetched: admin.firestore.FieldValue.serverTimestamp()
        });
        
        throw new Error(parseResult.error);
      }

      const { feedData } = parseResult;

      // Update feed information
      await this.updateFeedFromParsedData(feedId, feedData);

      // Store new articles
      const articleService = require('./articleService');
      const newArticlesCount = await articleService.storeArticlesFromFeed(feedId, feedData.items);

      console.log(`✅ Refreshed feed: ${feed.title} (${newArticlesCount} new articles)`);

      return {
        success: true,
        feed: await this.getFeed(feedId),
        newArticlesCount,
        totalArticles: feedData.items.length
      };
    } catch (error) {
      console.error(`❌ Error refreshing feed ${feedId}:`, error.message);
      
      // Update feed with error status
      await this.updateFeedStatus(feedId, {
        error: error.message,
        lastFetched: admin.firestore.FieldValue.serverTimestamp()
      }).catch(() => {}); // Ignore errors in error logging
      
      throw new Error(`Failed to refresh feed: ${error.message}`);
    }
  }

  // Test RSS feed URL without storing
  async testFeedUrl(url) {
    try {
      const testResult = await rssParserService.testFeed(url);
      
      if (!testResult.success) {
        return {
          isValid: false,
          error: testResult.error
        };
      }

      // Try to parse the feed
      const parseResult = await rssParserService.parseFeed(url);
      
      return {
        isValid: parseResult.success,
        error: parseResult.success ? null : parseResult.error,
        feedInfo: parseResult.success ? {
          title: parseResult.feedData.title,
          description: parseResult.feedData.description,
          website: parseResult.feedData.link,
          itemCount: parseResult.feedData.items.length,
          language: parseResult.feedData.language,
          feedType: parseResult.feedData.metadata?.feedType
        } : null
      };
    } catch (error) {
      return {
        isValid: false,
        error: error.message
      };
    }
  }

  // Enhanced validate feed URL using RSS parser
  async validateFeedUrl(url) {
    try {
      // Use RSS parser service for validation
      return await this.testFeedUrl(url);
    } catch (error) {
      return {
        isValid: false,
        error: error.message
      };
    }
  }
}

module.exports = new FeedService();
