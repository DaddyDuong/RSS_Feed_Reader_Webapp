const { databaseService, collections, admin } = require('../config/database');

class ArticleService {
  constructor() {
    this.db = databaseService;
    this.collection = collections.ARTICLES;
  }

  // Create article (typically called by feed parsing service)
  async createArticle(articleData) {
    try {
      // Validate required fields
      const requiredFields = ['feedId', 'title', 'link'];
      for (const field of requiredFields) {
        if (!articleData[field]) {
          throw new Error(`Missing required field: ${field}`);
        }
      }

      // Check if article already exists (by link and feedId)
      const existingArticles = await this.db.query(this.collection, [
        ['feedId', '==', articleData.feedId],
        ['link', '==', articleData.link]
      ]);

      if (existingArticles.length > 0) {
        // Article already exists, optionally update it
        return await this.updateArticle(existingArticles[0].id, {
          title: articleData.title,
          description: articleData.description,
          content: articleData.content,
          author: articleData.author,
          categories: articleData.categories || [],
          enclosures: articleData.enclosures || []
        });
      }

      // Create new article
      const newArticle = {
        feedId: articleData.feedId,
        title: articleData.title,
        description: articleData.description || '',
        content: articleData.content || '',
        link: articleData.link,
        author: articleData.author || '',
        publishedAt: articleData.publishedAt || admin.firestore.FieldValue.serverTimestamp(),
        categories: articleData.categories || [],
        enclosures: articleData.enclosures || [], // For images, audio, video
        guid: articleData.guid || articleData.link,
        language: articleData.language || 'en',
        wordCount: this.calculateWordCount(articleData.content || articleData.description || ''),
        readTime: this.calculateReadTime(articleData.content || articleData.description || ''),
        metadata: {
          scraped: articleData.scraped || false,
          fullContent: articleData.fullContent || false,
          sourceType: articleData.sourceType || 'rss'
        },
        stats: {
          views: 0,
          shares: 0
        }
      };

      return await this.db.create(this.collection, newArticle);
    } catch (error) {
      throw new Error(`Error creating article: ${error.message}`);
    }
  }

  // Get article by ID
  async getArticle(articleId) {
    try {
      const article = await this.db.read(this.collection, articleId);
      if (!article) {
        throw new Error('Article not found');
      }
      return article;
    } catch (error) {
      throw new Error(`Error getting article: ${error.message}`);
    }
  }

  // Get articles for a specific feed
  async getFeedArticles(feedId, options = {}) {
    try {
      const {
        limit = 20,
        orderBy = ['publishedAt', 'desc'],
        startAfter = null,
        categories = null
      } = options;

      let filters = [['feedId', '==', feedId]];
      
      if (categories && categories.length > 0) {
        filters.push(['categories', 'array-contains-any', categories]);
      }

      let query = this.db.db.collection(this.collection);

      // Apply filters
      filters.forEach(filter => {
        const [field, operator, value] = filter;
        query = query.where(field, operator, value);
      });

      // Apply ordering
      if (orderBy) {
        const [field, direction] = orderBy;
        query = query.orderBy(field, direction);
      }

      // Apply pagination
      if (startAfter) {
        query = query.startAfter(startAfter);
      }

      // Apply limit
      if (limit) {
        query = query.limit(limit);
      }

      const snapshot = await query.get();
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
    } catch (error) {
      throw new Error(`Error getting feed articles: ${error.message}`);
    }
  }

  // Get articles for user's subscriptions
  async getUserArticles(userId, options = {}) {
    try {
      console.log('👤 getUserArticles called for user:', userId, 'options:', options);
      const {
        limit = 50,
        orderBy = ['publishedAt', 'desc'],
        startAfter = null,
        categories = null,
        feedIds = null,
        dateRange = null
      } = options;

      // If specific feedIds are provided, use them
      let feedIdList = feedIds;
      
      // Otherwise, get user's subscribed feeds
      if (!feedIdList) {
        console.log('🔍 Getting user subscriptions...');
        const subscriptions = await this.db.query(
          collections.SUBSCRIPTIONS,
          [
            ['userId', '==', userId],
            ['isActive', '==', true]
          ]
        );
        console.log('📋 Found subscriptions:', subscriptions.length);
        feedIdList = subscriptions.map(sub => sub.feedId);
        console.log('📋 Feed IDs from subscriptions:', feedIdList);
      }

      if (feedIdList.length === 0) {
        console.log('⚠️  No active subscriptions found for user');
        return [];
      }

      // Firestore 'in' operator supports max 10 values
      const chunks = this.chunkArray(feedIdList, 10);
      const allArticles = [];

      for (const chunk of chunks) {
        let query = this.db.db.collection(this.collection);
        
        // Apply filters
        query = query.where('feedId', 'in', chunk);
        
        if (categories && categories.length > 0) {
          query = query.where('categories', 'array-contains-any', categories);
        }

        if (dateRange) {
          if (dateRange.start) {
            query = query.where('publishedAt', '>=', dateRange.start);
          }
          if (dateRange.end) {
            query = query.where('publishedAt', '<=', dateRange.end);
          }
        }

        // Apply ordering
        if (orderBy) {
          const [field, direction] = orderBy;
          query = query.orderBy(field, direction);
        }

        // Apply limit per chunk
        query = query.limit(Math.ceil(limit / chunks.length));

        const snapshot = await query.get();
        const articles = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        
        allArticles.push(...articles);
      }

      // Sort and limit final results
      if (orderBy) {
        const [field, direction] = orderBy;
        allArticles.sort((a, b) => {
          const aVal = a[field];
          const bVal = b[field];
          
          if (direction === 'desc') {
            return bVal > aVal ? 1 : -1;
          } else {
            return aVal > bVal ? 1 : -1;
          }
        });
      }

      return allArticles.slice(0, limit);
    } catch (error) {
      throw new Error(`Error getting user articles: ${error.message}`);
    }
  }

  // Get user articles with feed information
  async getUserArticlesWithFeedInfo(userId, options = {}) {
    try {
      console.log('🔍 getUserArticlesWithFeedInfo called for user:', userId);
      const articles = await this.getUserArticles(userId, options);
      console.log('📋 getUserArticles returned:', articles.length, 'articles');
      
      // Enrich articles with feed information
      const feedService = require('./feedService');
      const enrichedArticles = await Promise.all(
        articles.map(async (article) => {
          try {
            const feed = await feedService.getFeed(article.feedId);
            return {
              ...article,
              feed: {
                id: feed.id,
                title: feed.title,
                description: feed.description,
                website: feed.website,
                imageUrl: feed.imageUrl
              }
            };
          } catch (error) {
            // If feed not found, skip this article (it's from a deleted feed)
            console.log('⚠️  Feed not found for article:', article.id, 'feedId:', article.feedId);
            return null;
          }
        })
      );

      // Filter out null values (articles from deleted feeds)
      const validArticles = enrichedArticles.filter(article => article !== null);
      console.log('✅ Final enriched articles:', validArticles.length);
      return validArticles;
    } catch (error) {
      console.error('❌ getUserArticlesWithFeedInfo error:', error);
      throw new Error(`Error getting user articles with feed info: ${error.message}`);
    }
  }

  // Search articles
  async searchArticles(searchQuery, options = {}) {
    try {
      const {
        userId = null,
        feedIds = null,
        limit = 20,
        categories = null
      } = options;

      // Note: This is a basic search implementation
      // For production, consider using Algolia or Elasticsearch
      
      let feedIdList = feedIds;
      
      if (userId && !feedIdList) {
        const subscriptions = await this.db.query(
          collections.SUBSCRIPTIONS,
          [
            ['userId', '==', userId],
            ['isActive', '==', true]
          ]
        );
        feedIdList = subscriptions.map(sub => sub.feedId);
      }

      // Search in title (basic implementation)
      let query = this.db.db.collection(this.collection);
      
      if (feedIdList && feedIdList.length > 0) {
        const chunks = this.chunkArray(feedIdList, 10);
        const allResults = [];

        for (const chunk of chunks) {
          let chunkQuery = this.db.db.collection(this.collection);
          chunkQuery = chunkQuery.where('feedId', 'in', chunk);
          chunkQuery = chunkQuery.where('title', '>=', searchQuery);
          chunkQuery = chunkQuery.where('title', '<=', searchQuery + '\uf8ff');
          chunkQuery = chunkQuery.orderBy('title');
          chunkQuery = chunkQuery.limit(Math.ceil(limit / chunks.length));

          const snapshot = await chunkQuery.get();
          const results = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
          }));
          
          allResults.push(...results);
        }

        return allResults.slice(0, limit);
      } else {
        query = query.where('title', '>=', searchQuery);
        query = query.where('title', '<=', searchQuery + '\uf8ff');
        query = query.orderBy('title');
        query = query.limit(limit);

        const snapshot = await query.get();
        return snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
      }
    } catch (error) {
      throw new Error(`Error searching articles: ${error.message}`);
    }
  }

  // Update article
  async updateArticle(articleId, updateData) {
    try {
      const allowedFields = [
        'title', 'description', 'content', 'author', 
        'categories', 'enclosures', 'language', 'metadata',
        'isRead'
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

      // Recalculate word count and read time if content changed
      if (filteredData.content || filteredData.description) {
        const content = filteredData.content || filteredData.description || '';
        filteredData.wordCount = this.calculateWordCount(content);
        filteredData.readTime = this.calculateReadTime(content);
      }

      return await this.db.update(this.collection, articleId, filteredData);
    } catch (error) {
      throw new Error(`Error updating article: ${error.message}`);
    }
  }

  // Increment article stats
  async incrementArticleStats(articleId, statName, increment = 1) {
    try {
      const articleRef = this.db.db.collection(this.collection).doc(articleId);
      await articleRef.update({
        [`stats.${statName}`]: admin.firestore.FieldValue.increment(increment),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return await this.getArticle(articleId);
    } catch (error) {
      throw new Error(`Error incrementing article stats: ${error.message}`);
    }
  }

  // Delete old articles (cleanup)
  async deleteOldArticles(feedId, keepDays = 30) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - keepDays);

      const oldArticles = await this.db.query(
        this.collection,
        [
          ['feedId', '==', feedId],
          ['publishedAt', '<', cutoffDate]
        ],
        null,
        100 // Process in batches
      );

      if (oldArticles.length === 0) {
        return { deleted: 0 };
      }

      const batch = this.db.batch();
      oldArticles.forEach(article => {
        const articleRef = this.db.db.collection(this.collection).doc(article.id);
        batch.delete(articleRef);
      });

      await batch.commit();
      return { deleted: oldArticles.length };
    } catch (error) {
      throw new Error(`Error deleting old articles: ${error.message}`);
    }
  }

  // Delete all articles from a specific feed
  async deleteArticlesByFeedId(feedId) {
    try {
      const allArticles = await this.db.query(
        this.collection,
        [['feedId', '==', feedId]]
      );

      if (allArticles.length === 0) {
        return { deleted: 0 };
      }

      // Process articles in batches (Firestore batch limit is 500)
      const batchSize = 400;
      let totalDeleted = 0;

      for (let i = 0; i < allArticles.length; i += batchSize) {
        const batch = this.db.batch();
        const batchArticles = allArticles.slice(i, i + batchSize);

        batchArticles.forEach(article => {
          const articleRef = this.db.db.collection(this.collection).doc(article.id);
          batch.delete(articleRef);
        });

        await batch.commit();
        totalDeleted += batchArticles.length;
      }

      return { deleted: totalDeleted };
    } catch (error) {
      throw new Error(`Error deleting articles by feedId: ${error.message}`);
    }
  }

  // Get article statistics
  async getArticleStats(articleId) {
    try {
      const article = await this.getArticle(articleId);
      return {
        id: articleId,
        stats: article.stats,
        wordCount: article.wordCount,
        readTime: article.readTime,
        publishedAt: article.publishedAt,
        categories: article.categories
      };
    } catch (error) {
      throw new Error(`Error getting article stats: ${error.message}`);
    }
  }

  // Helper methods
  calculateWordCount(text) {
    if (!text) return 0;
    return text.trim().split(/\s+/).length;
  }

  calculateReadTime(text) {
    const wordCount = this.calculateWordCount(text);
    const wordsPerMinute = 200; // Average reading speed
    return Math.ceil(wordCount / wordsPerMinute);
  }

  chunkArray(array, chunkSize) {
    const chunks = [];
    for (let i = 0; i < array.length; i += chunkSize) {
      chunks.push(array.slice(i, i + chunkSize));
    }
    return chunks;
  }

  // Get trending articles (most viewed in last 24 hours)
  async getTrendingArticles(limit = 10) {
    try {
      const oneDayAgo = new Date();
      oneDayAgo.setDate(oneDayAgo.getDate() - 1);

      return await this.db.query(
        this.collection,
        [['publishedAt', '>=', oneDayAgo]],
        ['stats.views', 'desc'],
        limit
      );
    } catch (error) {
      throw new Error(`Error getting trending articles: ${error.message}`);
    }
  }

  // Bulk operations for feed processing
  async bulkCreateArticles(articles) {
    try {
      const batch = this.db.batch();
      const timestamp = admin.firestore.FieldValue.serverTimestamp();
      const createdArticles = [];

      for (const articleData of articles) {
        // Check if article already exists
        const existingArticles = await this.db.query(this.collection, [
          ['feedId', '==', articleData.feedId],
          ['link', '==', articleData.link]
        ]);

        if (existingArticles.length === 0) {
          const articleRef = this.db.db.collection(this.collection).doc();
          const newArticle = {
            ...articleData,
            wordCount: this.calculateWordCount(articleData.content || articleData.description || ''),
            readTime: this.calculateReadTime(articleData.content || articleData.description || ''),
            createdAt: timestamp,
            updatedAt: timestamp,
            stats: { views: 0, shares: 0 }
          };

          batch.set(articleRef, newArticle);
          createdArticles.push({ id: articleRef.id, ...newArticle });
        }
      }

      if (createdArticles.length > 0) {
        await batch.commit();
      }

      return {
        created: createdArticles.length,
        skipped: articles.length - createdArticles.length,
        articles: createdArticles
      };
    } catch (error) {
      throw new Error(`Error bulk creating articles: ${error.message}`);
    }
  }

  // Store articles from parsed RSS feed
  async storeArticlesFromFeed(feedId, feedItems) {
    try {
      console.log(`📝 Storing ${feedItems.length} articles for feed ${feedId}`);
      
      const articlesToCreate = [];
      const existingArticles = new Set();

      // Get existing articles for this feed to avoid duplicates
      const existingQuery = await this.db.query(this.collection, [
        ['feedId', '==', feedId]
      ]);

      // Create a set of existing article GUIDs/links for fast lookup
      existingQuery.forEach(article => {
        if (article.guid) existingArticles.add(article.guid);
        if (article.link) existingArticles.add(article.link);
      });

      // Process each feed item
      for (const item of feedItems) {
        // Skip if article already exists
        if (existingArticles.has(item.guid) || existingArticles.has(item.link)) {
          continue;
        }

        // Prepare article data
        const articleData = {
          feedId,
          title: item.title,
          description: item.description,
          content: item.content,
          link: item.link,
          guid: item.guid,
          author: item.author,
          publishedAt: item.publishedAt,
          categories: item.categories || [],
          comments: item.comments || '',
          source: item.source || '',
          enclosures: item.enclosure ? [item.enclosure] : [],
          language: 'en', // Could be extracted from feed metadata
          isRead: false,
          readCount: 0,
          shareCount: 0,
          metadata: {
            contentLength: item.content ? item.content.length : 0,
            hasImages: item.content ? item.content.includes('<img') : false,
            hasVideo: item.content ? item.content.includes('<video') || item.content.includes('youtube.com') : false,
            estimatedReadTime: this.calculateReadTime(item.content || item.description || '')
          },
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        articlesToCreate.push(articleData);
      }

      let newArticlesCount = 0;

      if (articlesToCreate.length > 0) {
        // Use batch creation for better performance
        const batchResult = await this.bulkCreateArticles(articlesToCreate);
        newArticlesCount = batchResult.created;
        
        console.log(`✅ Stored ${newArticlesCount} new articles, skipped ${articlesToCreate.length - newArticlesCount} duplicates`);
        
        // Update feed article count
        const feedService = require('./feedService');
        await feedService.updateFeed(feedId, {
          articleCount: existingQuery.length + newArticlesCount,
          lastUpdated: admin.firestore.FieldValue.serverTimestamp()
        }).catch(error => {
          console.warn('Failed to update feed article count:', error.message);
        });
      } else {
        console.log(`ℹ️ No new articles to store for feed ${feedId}`);
      }

      return newArticlesCount;
    } catch (error) {
      console.error(`❌ Error storing articles from feed:`, error.message);
      throw new Error(`Failed to store articles: ${error.message}`);
    }
  }

  // Calculate estimated read time in minutes
  calculateReadTime(content) {
    if (!content) return 0;
    
    // Average reading speed is about 200 words per minute
    const wordsPerMinute = 200;
    const wordCount = content.split(/\s+/).length;
    const readTime = Math.ceil(wordCount / wordsPerMinute);
    
    return Math.max(1, readTime); // Minimum 1 minute
  }

  // Get articles with RSS feed information
  async getArticlesWithFeedInfo(options = {}) {
    try {
      const {
        limit = 20,
        orderBy = ['publishedAt', 'desc'],
        startAfter = null,
        userId = null,
        feedIds = null
      } = options;

      let articles;
      
      if (feedIds && feedIds.length > 0) {
        // Get articles from specific feeds
        const chunks = this.chunkArray(feedIds, 10);
        const allArticles = [];
        
        for (const chunk of chunks) {
          const chunkArticles = await this.db.query(
            this.collection,
            [['feedId', 'in', chunk]],
            orderBy,
            limit
          );
          allArticles.push(...chunkArticles);
        }
        
        articles = allArticles
          .sort((a, b) => {
            if (orderBy[1] === 'desc') {
              return new Date(b[orderBy[0]]) - new Date(a[orderBy[0]]);
            }
            return new Date(a[orderBy[0]]) - new Date(b[orderBy[0]]);
          })
          .slice(0, limit);
      } else {
        // Get all articles
        let query = this.db.db.collection(this.collection);
        
        if (orderBy) {
          const [field, direction] = orderBy;
          query = query.orderBy(field, direction);
        }
        
        if (startAfter) {
          query = query.startAfter(startAfter);
        }
        
        if (limit) {
          query = query.limit(limit);
        }
        
        const snapshot = await query.get();
        articles = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
      }

      // Enrich articles with feed information
      const feedService = require('./feedService');
      const enrichedArticles = await Promise.all(
        articles.map(async (article) => {
          try {
            const feed = await feedService.getFeed(article.feedId);
            return {
              ...article,
              feed: {
                id: feed.id,
                title: feed.title,
                description: feed.description,
                website: feed.website,
                imageUrl: feed.imageUrl
              }
            };
          } catch (error) {
            // If feed not found, include minimal info (for deleted feeds)
            return {
              ...article,
              feed: {
                id: article.feedId,
                title: 'Deleted Feed',
                description: '',
                website: '',
                imageUrl: ''
              }
            };
          }
        })
      );

      return enrichedArticles;
    } catch (error) {
      throw new Error(`Error getting articles with feed info: ${error.message}`);
    }
  }
}

module.exports = new ArticleService();
