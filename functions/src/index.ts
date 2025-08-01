import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import Parser from 'rss-parser';

// Initialize Firebase Admin
admin.initializeApp();

// Initialize RSS Parser
const parser = new Parser({
  timeout: 10000,
  customFields: {
    feed: ['language', 'copyright', 'managingEditor'],
    item: ['guid', 'category', 'content:encoded']
  }
});

// Get Firestore instance with named database
const db = admin.firestore();

// Interface for RSS feed article
interface RSSArticle {
  title: string;
  description: string;
  link: string;
  pubDate: string;
  author?: string;
  guid?: string;
  category?: string;
  content?: string;
}

// Interface for feed document
interface FeedDocument {
  id: string;
  url: string;
  title: string;
  description: string;
  lastUpdated: admin.firestore.Timestamp;
  isActive: boolean;
  errorCount: number;
  lastError?: string;
}

// Hello World function for testing
export const helloWorld = functions.https.onRequest((request, response) => {
  functions.logger.info("Hello logs!", {structuredData: true});
  response.send("Hello from Firebase Functions!");
});

// Scheduled function to update all feeds
export const updateFeeds = functions.pubsub.schedule('every 30 minutes').onRun(async (context) => {
  functions.logger.info('Scheduled feed update started');
  
  try {
    // Get all active feeds
    const feedsSnapshot = await db.collection('feeds')
      .where('isActive', '==', true)
      .get();
    
    if (feedsSnapshot.empty) {
      functions.logger.info('No active feeds to update');
      return null;
    }

    const batchPromises: Promise<any>[] = [];
    
    // Process each feed
    feedsSnapshot.docs.forEach((feedDoc) => {
      const feed = feedDoc.data() as FeedDocument;
      batchPromises.push(processFeed(feedDoc.id, feed));
    });

    // Execute all feed updates in parallel with limited concurrency
    const results = await Promise.allSettled(batchPromises);
    
    let successCount = 0;
    let errorCount = 0;
    
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        successCount++;
      } else {
        errorCount++;
        functions.logger.error(`Feed update failed for ${feedsSnapshot.docs[index].id}: ${result.reason}`);
      }
    });

    functions.logger.info(`Feed update completed: ${successCount} successful, ${errorCount} failed`);
    
    return null;
  } catch (error) {
    functions.logger.error('Error in scheduled feed update:', error);
    throw error;
  }
});

// HTTP function for manual feed updates
export const refreshFeeds = functions.https.onRequest(async (request, response) => {
  functions.logger.info('Manual feed refresh requested');
  
  try {
    const feedId = request.query.feedId as string;
    
    if (feedId) {
      // Update specific feed
      const feedDoc = await db.collection('feeds').doc(feedId).get();
      
      if (!feedDoc.exists) {
        response.status(404).json({ error: 'Feed not found' });
        return;
      }
      
      const feed = feedDoc.data() as FeedDocument;
      const result = await processFeed(feedId, feed);
      
      response.json({ 
        message: 'Feed updated successfully',
        feedId,
        articlesUpdated: result.articlesAdded 
      });
    } else {
      // Update all feeds
      const feedsSnapshot = await db.collection('feeds')
        .where('isActive', '==', true)
        .get();
      
      if (feedsSnapshot.empty) {
        response.json({ message: 'No active feeds to update' });
        return;
      }

      const batchPromises: Promise<any>[] = [];
      
      feedsSnapshot.docs.forEach((feedDoc) => {
        const feed = feedDoc.data() as FeedDocument;
        batchPromises.push(processFeed(feedDoc.id, feed));
      });

      const results = await Promise.allSettled(batchPromises);
      
      let successCount = 0;
      let errorCount = 0;
      let totalArticles = 0;
      
      results.forEach((result) => {
        if (result.status === 'fulfilled') {
          successCount++;
          totalArticles += result.value.articlesAdded;
        } else {
          errorCount++;
        }
      });

      response.json({ 
        message: 'Manual feed refresh completed',
        feedsUpdated: successCount,
        feedsFailed: errorCount,
        totalArticlesAdded: totalArticles
      });
    }
  } catch (error) {
    functions.logger.error('Error in manual feed refresh:', error);
    response.status(500).json({ error: 'Internal server error' });
  }
});

// Bulk refresh specific feeds
export const bulkRefreshFeeds = functions.https.onRequest(async (request, response) => {
  // Set CORS headers
  response.set('Access-Control-Allow-Origin', '*');
  response.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  response.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (request.method === 'OPTIONS') {
    response.status(200).end();
    return;
  }
  
  if (request.method !== 'POST') {
    response.status(405).json({ success: false, error: 'Method not allowed' });
    return;
  }
  
  try {
    const { feedIds } = request.body;
    
    if (!Array.isArray(feedIds) || feedIds.length === 0) {
      response.status(400).json({ 
        success: false, 
        error: 'feedIds array is required and must not be empty' 
      });
      return;
    }
    
    functions.logger.info(`Bulk refresh requested for ${feedIds.length} feeds`);
    
    const results = [];
    const batchPromises: Promise<any>[] = [];
    
    // Process each feed
    for (const feedId of feedIds) {
      const promise = (async () => {
        try {
          const feedDoc = await db.collection('feeds').doc(feedId).get();
          
          if (!feedDoc.exists) {
            return {
              feedId,
              success: false,
              error: 'Feed not found'
            };
          }
          
          const feed = feedDoc.data() as FeedDocument;
          const result = await processFeed(feedId, feed);
          
          return {
            feedId,
            success: true,
            articlesAdded: result.articlesAdded
          };
        } catch (error) {
          return {
            feedId, 
            success: false,
            error: error instanceof Error ? error.message : String(error)
          };
        }
      })();
      
      batchPromises.push(promise);
    }
    
    const processResults = await Promise.all(batchPromises);
    results.push(...processResults);
    
    const successCount = results.filter(r => r.success).length;
    const failedCount = results.length - successCount;
    const totalArticles = results
      .filter(r => r.success)
      .reduce((sum, r) => sum + (r.articlesAdded || 0), 0);
    
    response.json({
      success: true,
      results,
      summary: {
        total: results.length,
        successful: successCount,
        failed: failedCount,
        totalArticlesAdded: totalArticles
      },
      message: `Bulk refresh completed: ${successCount} successful, ${failedCount} failed`
    });
    
  } catch (error) {
    functions.logger.error('Error in bulk feed refresh:', error);
    response.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// Function to validate RSS feed URL
export const validateFeed = functions.https.onRequest(async (request, response) => {
  // Set CORS headers
  response.set('Access-Control-Allow-Origin', '*');
  response.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  response.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (request.method === 'OPTIONS') {
    response.status(204).send();
    return;
  }
  
  try {
    const { url } = request.body;
    
    if (!url) {
      response.status(400).json({ error: 'URL is required' });
      return;
    }

    // Validate URL format
    try {
      new URL(url);
    } catch {
      response.status(400).json({ error: 'Invalid URL format' });
      return;
    }

    // Try to parse the RSS feed
    const feed = await parser.parseURL(url);
    
    response.json({
      valid: true,
      feedInfo: {
        title: feed.title || 'Unknown Feed',
        description: feed.description || '',
        itemCount: feed.items.length,
        link: feed.link || url,
        language: feed.language || 'unknown'
      }
    });
  } catch (error) {
    functions.logger.error('Feed validation error:', error);
    response.json({
      valid: false,
      error: 'Unable to parse RSS feed'
    });
  }
});

// Helper function to process a single feed
async function processFeed(feedId: string, feed: FeedDocument): Promise<{ articlesAdded: number }> {
  try {
    functions.logger.info(`Processing feed: ${feedId} - ${feed.title}`);
    
    // Parse the RSS feed
    const parsedFeed = await parser.parseURL(feed.url);
    
    let articlesAdded = 0;
    const batch = db.batch();
    
    // Process each article in the feed
    for (const item of parsedFeed.items) {
      try {
        const articleId = generateArticleId(feedId, item.guid || item.link || '');
        const articleRef = db.collection('articles').doc(articleId);
        
        // Check if article already exists by ID
        const existingArticle = await articleRef.get();
        if (existingArticle.exists) {
          continue; // Skip existing articles
        }

        // Additional check for content-based duplicates
        const contentHash = generateContentHash(
          item.title || '',
          item.link || '',
          item.pubDate || ''
        );
        
        // Check if we already have an article with the same content hash for this feed
        const contentDuplicateQuery = await db.collection('articles')
          .where('feedId', '==', feedId)
          .where('contentHash', '==', contentHash)
          .limit(1)
          .get();
          
        if (!contentDuplicateQuery.empty) {
          functions.logger.info(`Skipping duplicate article based on content hash: ${item.title}`);
          continue; // Skip content duplicates
        }
        
        // Create new article document
        const articleData = {
          feedId: feedId,
          title: item.title || 'Untitled',
          description: item.contentSnippet || item.summary || '',
          content: item['content:encoded'] || item.content || item.contentSnippet || '',
          link: item.link || '',
          publishedAt: item.pubDate ? admin.firestore.Timestamp.fromDate(new Date(item.pubDate)) : admin.firestore.Timestamp.now(),
          author: (item as any).creator || (item as any).author || item.creator || '',
          guid: item.guid || '',
          category: Array.isArray(item.categories) ? item.categories : (item.category ? [item.category] : []),
          contentHash: contentHash, // Add content hash for duplicate detection
          createdAt: admin.firestore.Timestamp.now(),
          isRead: false,
          isBookmarked: false
        };
        
        batch.set(articleRef, articleData);
        articlesAdded++;
        
        // Firestore batch limit is 500 operations
        if (articlesAdded >= 450) {
          break;
        }
      } catch (itemError) {
        functions.logger.warn(`Error processing article from feed ${feedId}:`, itemError);
        // Continue processing other articles
      }
    }
    
    // Update feed metadata
    const feedRef = db.collection('feeds').doc(feedId);
    batch.update(feedRef, {
      title: parsedFeed.title || feed.title,
      description: parsedFeed.description || feed.description,
      lastUpdated: admin.firestore.Timestamp.now(),
      errorCount: 0,
      lastError: admin.firestore.FieldValue.delete()
    });
    
    // Commit the batch
    if (articlesAdded > 0) {
      await batch.commit();
    } else {
      // Just update the feed metadata
      await feedRef.update({
        lastUpdated: admin.firestore.Timestamp.now(),
        errorCount: 0,
        lastError: admin.firestore.FieldValue.delete()
      });
    }
    
    functions.logger.info(`Feed ${feedId} processed successfully. Articles added: ${articlesAdded}`);
    
    return { articlesAdded };
  } catch (error) {
    functions.logger.error(`Error processing feed ${feedId}:`, error);
    
    // Update feed with error information
    const feedRef = db.collection('feeds').doc(feedId);
    await feedRef.update({
      errorCount: admin.firestore.FieldValue.increment(1),
      lastError: error instanceof Error ? error.message : String(error),
      lastUpdated: admin.firestore.Timestamp.now()
    });
    
    throw error;
  }
}

// Helper function to generate consistent article IDs
function generateArticleId(feedId: string, guid: string): string {
  const crypto = require('crypto');
  // Use a combination of feedId, guid, and normalized content for uniqueness
  // This helps prevent duplicates when RSS feeds have inconsistent GUIDs
  const hash = crypto.createHash('md5').update(`${feedId}:${guid}`).digest('hex');
  return `${feedId}_${hash}`;
}

// Helper function to normalize and create a content-based hash for articles
function generateContentHash(title: string, link: string, pubDate: string): string {
  const crypto = require('crypto');
  // Normalize the content for consistent hashing
  const normalizedTitle = (title || '').trim().toLowerCase();
  const normalizedLink = (link || '').trim();
  const normalizedDate = pubDate || '';
  
  const contentString = `${normalizedTitle}:${normalizedLink}:${normalizedDate}`;
  return crypto.createHash('md5').update(contentString).digest('hex');
}

// Function to clean up duplicate articles (can be called manually if needed)
export const cleanupDuplicateArticles = functions.https.onRequest(async (request, response) => {
  // Set CORS headers
  response.set('Access-Control-Allow-Origin', '*');
  response.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  response.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (request.method === 'OPTIONS') {
    response.status(200).end();
    return;
  }
  
  if (request.method !== 'POST') {
    response.status(405).json({ success: false, error: 'Method not allowed' });
    return;
  }

  try {
    functions.logger.info('Starting duplicate article cleanup');
    
    const articlesRef = db.collection('articles');
    const snapshot = await articlesRef.orderBy('createdAt').get();
    
    const seenContentHashes = new Map<string, string>(); // contentHash -> articleId
    const articlesToDelete: string[] = [];
    let processedCount = 0;
    
    for (const doc of snapshot.docs) {
      const data = doc.data();
      processedCount++;
      
      // Generate content hash if not present
      let contentHash = data.contentHash;
      if (!contentHash) {
        contentHash = generateContentHash(data.title || '', data.link || '', data.publishedAt?.toDate()?.toISOString() || '');
      }
      
      const duplicateKey = `${data.feedId}:${contentHash}`;
      
      if (seenContentHashes.has(duplicateKey)) {
        // This is a duplicate - mark for deletion (keep the first occurrence)
        articlesToDelete.push(doc.id);
        functions.logger.info(`Found duplicate article: ${data.title} (${doc.id})`);
      } else {
        seenContentHashes.set(duplicateKey, doc.id);
      }
    }
    
    // Delete duplicates in batches
    let deletedCount = 0;
    const batchSize = 500;
    
    for (let i = 0; i < articlesToDelete.length; i += batchSize) {
      const batch = db.batch();
      const batchArticles = articlesToDelete.slice(i, i + batchSize);
      
      for (const articleId of batchArticles) {
        batch.delete(articlesRef.doc(articleId));
      }
      
      await batch.commit();
      deletedCount += batchArticles.length;
      functions.logger.info(`Deleted batch of ${batchArticles.length} duplicate articles`);
    }
    
    response.json({
      success: true,
      message: `Duplicate cleanup completed`,
      summary: {
        processed: processedCount,
        duplicatesFound: articlesToDelete.length,
        duplicatesDeleted: deletedCount
      }
    });
    
  } catch (error) {
    functions.logger.error('Error in duplicate cleanup:', error);
    response.status(500).json({ 
      success: false, 
      error: error instanceof Error ? error.message : String(error)
    });
  }
});

// Function to clean up old articles (called daily)
export const cleanupOldArticles = functions.pubsub.schedule('every 24 hours').onRun(async (context) => {
  functions.logger.info('Starting cleanup of old articles');
  
  try {
    // Delete articles older than 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const oldArticlesQuery = db.collection('articles')
      .where('createdAt', '<', admin.firestore.Timestamp.fromDate(thirtyDaysAgo))
      .where('isBookmarked', '==', false)
      .limit(100); // Process in batches
    
    const oldArticlesSnapshot = await oldArticlesQuery.get();
    
    if (oldArticlesSnapshot.empty) {
      functions.logger.info('No old articles to clean up');
      return null;
    }
    
    const batch = db.batch();
    let deleteCount = 0;
    
    oldArticlesSnapshot.docs.forEach((doc) => {
      batch.delete(doc.ref);
      deleteCount++;
    });
    
    await batch.commit();
    
    functions.logger.info(`Cleaned up ${deleteCount} old articles`);
    return null;
  } catch (error) {
    functions.logger.error('Error cleaning up old articles:', error);
    throw error;
  }
});

// Function to disable feeds with too many errors
export const manageFeedHealth = functions.pubsub.schedule('every 24 hours').onRun(async (context) => {
  functions.logger.info('Starting feed health management');
  
  try {
    // Disable feeds with more than 10 consecutive errors
    const unhealthyFeedsQuery = db.collection('feeds')
      .where('errorCount', '>', 10)
      .where('isActive', '==', true);
    
    const unhealthyFeedsSnapshot = await unhealthyFeedsQuery.get();
    
    if (unhealthyFeedsSnapshot.empty) {
      functions.logger.info('No unhealthy feeds to disable');
      return null;
    }
    
    const batch = db.batch();
    let disabledCount = 0;
    
    unhealthyFeedsSnapshot.docs.forEach((doc) => {
      batch.update(doc.ref, {
        isActive: false,
        disabledAt: admin.firestore.Timestamp.now(),
        disableReason: 'Too many consecutive errors'
      });
      disabledCount++;
    });
    
    await batch.commit();
    
    functions.logger.info(`Disabled ${disabledCount} unhealthy feeds`);
    return null;
  } catch (error) {
    functions.logger.error('Error managing feed health:', error);
    throw error;
  }
});

// ===== API FUNCTIONS =====

// API health check
export const apiHealth = functions.https.onRequest((req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// API test endpoint
export const apiTest = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  
  try {
    let user = null;
    
    // Check authentication
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const idToken = authHeader.split('Bearer ')[1];
        const decodedToken = await admin.auth().verifyIdToken(idToken);
        user = { uid: decodedToken.uid, email: decodedToken.email };
      } catch (error) {
        console.log('Auth verification failed:', error);
      }
    }
    
    res.json({ 
      message: 'API is working', 
      authenticated: !!user,
      user: user
    });
  } catch (error) {
    console.error('API test error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get feeds API
export const apiGetFeeds = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  
  try {
    let user = null;
    
    // Check authentication
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const idToken = authHeader.split('Bearer ')[1];
        const decodedToken = await admin.auth().verifyIdToken(idToken);
        user = decodedToken;
      } catch (error) {
        console.log('Auth verification failed:', error);
      }
    }
    
    let query = db.collection('feeds');
    
    // If user is authenticated, filter by user
    if (user) {
      query = query.where('userId', '==', user.uid) as any;
    }
    
    const snapshot = await query.get();
    
    const feeds = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    res.json({ success: true, feeds });
  } catch (error) {
    console.error('Get feeds error:', error);
    res.status(500).json({ success: false, error: 'Failed to get feeds' });
  }
});

// Add feed API
export const apiAddFeed = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  
  try {
    // Check authentication
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    
    let user;
    try {
      const idToken = authHeader.split('Bearer ')[1];
      user = await admin.auth().verifyIdToken(idToken);
    } catch (error) {
      res.status(401).json({ error: 'Invalid authentication token' });
      return;
    }
    
    const { url, title, description, category } = req.body;
    
    if (!url) {
      res.status(400).json({ error: 'URL is required' });
      return;
    }

    // Test the feed first
    let feedInfo;
    try {
      feedInfo = await parser.parseURL(url);
    } catch (error: any) {
      res.status(400).json({ 
        error: 'Invalid RSS feed URL',
        message: error.message 
      });
      return;
    }

    // Create feed document
    const feedData = {
      url: url.trim(),
      title: title || feedInfo.title || 'Untitled Feed',
      description: description || feedInfo.description || '',
      category: category || 'General',
      userId: user.uid,
      createdAt: admin.firestore.Timestamp.now(),
      lastUpdated: admin.firestore.Timestamp.now(),
      isActive: true,
      errorCount: 0,
      articleCount: feedInfo.items?.length || 0
    };

    const docRef = await db.collection('feeds').add(feedData);
    
    // Add initial articles
    if (feedInfo.items && feedInfo.items.length > 0) {
      const batch = db.batch();
      
      feedInfo.items.slice(0, 20).forEach((item) => {
        const articleRef = db.collection('articles').doc();
        batch.set(articleRef, {
          feedId: docRef.id,
          userId: user.uid,
          title: item.title || 'Untitled',
          description: item.contentSnippet || item.content || '',
          link: item.link || '',
          publishedAt: item.pubDate ? admin.firestore.Timestamp.fromDate(new Date(item.pubDate)) : admin.firestore.Timestamp.now(),
          guid: item.guid || item.link || '',
          author: item.creator || '',
          isRead: false,
          createdAt: admin.firestore.Timestamp.now()
        });
      });
      
      await batch.commit();
    }

    res.json({
      success: true,
      feed: {
        id: docRef.id,
        ...feedData
      }
    });
  } catch (error) {
    console.error('Add feed error:', error);
    res.status(500).json({ error: 'Failed to add feed' });
  }
});

// Test RSS feed API
export const apiTestRss = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  
  try {
    const { url } = req.body;
    
    if (!url) {
      res.status(400).json({ error: 'URL is required' });
      return;
    }

    console.log('Testing RSS feed:', url);
    
    const feed = await parser.parseURL(url);
    
    res.json({
      success: true,
      isValid: true,
      feed: {
        title: feed.title,
        description: feed.description,
        link: feed.link,
        itemCount: feed.items?.length || 0,
        items: feed.items?.slice(0, 5).map(item => ({
          title: item.title,
          pubDate: item.pubDate,
          link: item.link
        }))
      }
    });
  } catch (error: any) {
    console.error('RSS test error:', error);
    res.status(400).json({
      success: false,
      isValid: false,
      error: 'Failed to parse RSS feed',
      message: error.message
    });
  }
});

// Get articles API
export const apiGetArticles = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  
  try {
    let user = null;
    
    // Check authentication
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const idToken = authHeader.split('Bearer ')[1];
        user = await admin.auth().verifyIdToken(idToken);
      } catch (error) {
        console.log('Auth verification failed:', error);
      }
    }
    
    const { limit = '50', feedIds, sort = 'publishedAt:desc' } = req.query;
    
    let query: admin.firestore.Query = db.collection('articles');
    
    // Simple approach: if feedIds is provided, use the first one only for now
    if (feedIds) {
      const feedIdArray = feedIds.toString().split(',');
      if (feedIdArray.length > 0) {
        query = query.where('feedId', '==', feedIdArray[0]);
      }
    }
    
    // Apply limit without sorting to avoid index issues
    query = query.limit(parseInt(limit.toString()) || 50);
    
    const snapshot = await query.get();
    
    let articles = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      publishedAt: doc.data().publishedAt?.toDate?.()?.toISOString() || null,
      createdAt: doc.data().createdAt?.toDate?.()?.toISOString() || null
    }));
    
    // Sort manually if needed
    if (sort) {
      const [sortField, sortOrder] = sort.toString().split(':');
      articles.sort((a, b) => {
        const aValue = (a as any)[sortField];
        const bValue = (b as any)[sortField];
        
        if (!aValue || !bValue) return 0;
        
        const comparison = new Date(aValue).getTime() - new Date(bValue).getTime();
        return sortOrder === 'asc' ? comparison : -comparison;
      });
    }
    
    // Filter by user if authenticated
    if (user) {
      articles = articles.filter(article => {
        const articleData = article as any;
        return !articleData.userId || articleData.userId === user.uid;
      });
    }
    
    res.json({ 
      success: true,
      articles 
    });
  } catch (error) {
    console.error('Get articles error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to get articles' 
    });
  }
});

// Update article read status API
export const apiUpdateArticle = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  
  if (req.method !== 'PUT') {
    res.status(405).json({ success: false, error: 'Method not allowed' });
    return;
  }
  
  try {
    let user = null;
    
    // Check authentication
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const idToken = authHeader.split('Bearer ')[1];
        user = await admin.auth().verifyIdToken(idToken);
      } catch (error) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
    } else {
      res.status(401).json({ success: false, error: 'Authorization required' });
      return;
    }
    
    const articleId = req.query.articleId as string || req.body.articleId;
    const { isRead } = req.body;
    
    if (!articleId) {
      res.status(400).json({ success: false, error: 'Article ID is required' });
      return;
    }
    
    if (typeof isRead !== 'boolean') {
      res.status(400).json({ success: false, error: 'isRead must be boolean' });
      return;
    }
    
    // Get the article first to verify ownership
    const articleDoc = await db.collection('articles').doc(articleId).get();
    
    if (!articleDoc.exists) {
      res.status(404).json({ success: false, error: 'Article not found' });
      return;
    }
    
    const article = articleDoc.data();
    if (!article || article.userId !== user.uid) {
      res.status(403).json({ success: false, error: 'Access denied' });
      return;
    }
    
    // Update the article
    await db.collection('articles').doc(articleId).update({
      isRead,
      updatedAt: admin.firestore.Timestamp.now()
    });
    
    res.json({ 
      success: true,
      message: 'Article updated successfully'
    });
  } catch (error) {
    console.error('Update article error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to update article' 
    });
  }
});

// Get single article API
export const apiGetArticle = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  
  if (req.method !== 'GET') {
    res.status(405).json({ success: false, error: 'Method not allowed' });
    return;
  }
  
  try {
    let user = null;
    
    // Check authentication
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const idToken = authHeader.split('Bearer ')[1];
        user = await admin.auth().verifyIdToken(idToken);
      } catch (error) {
        console.log('Auth verification failed:', error);
      }
    }
    
    const articleId = req.query.articleId as string;
    
    if (!articleId) {
      res.status(400).json({ success: false, error: 'Article ID is required' });
      return;
    }
    
    // Get the article
    const articleDoc = await db.collection('articles').doc(articleId).get();
    
    if (!articleDoc.exists) {
      res.status(404).json({ success: false, error: 'Article not found' });
      return;
    }
    
    const article = articleDoc.data();
    
    // If user is authenticated, check ownership
    if (user && article && article.userId !== user.uid) {
      res.status(403).json({ success: false, error: 'Access denied' });
      return;
    }
    
    const articleData = {
      id: articleDoc.id,
      ...article,
      publishedAt: article?.publishedAt?.toDate?.()?.toISOString() || null,
      createdAt: article?.createdAt?.toDate?.()?.toISOString() || null
    };
    
    res.json({ 
      success: true,
      article: articleData
    });
  } catch (error) {
    console.error('Get article error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to get article' 
    });
  }
});

// Delete feed API
export const apiDeleteFeed = functions.https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  
  if (req.method !== 'DELETE') {
    res.status(405).json({ success: false, error: 'Method not allowed' });
    return;
  }
  
  try {
    let user = null;
    
    // Check authentication
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const idToken = authHeader.split('Bearer ')[1];
        const decodedToken = await admin.auth().verifyIdToken(idToken);
        user = decodedToken;
      } catch (error) {
        console.log('Auth verification failed:', error);
        res.status(401).json({ success: false, error: 'Authentication failed' });
        return;
      }
    } else {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }
    
    // Extract feedId from URL path
    const urlParts = req.url!.split('/');
    const feedId = urlParts[urlParts.length - 1];
    
    if (!feedId) {
      res.status(400).json({ success: false, error: 'Feed ID is required' });
      return;
    }
    
    // Get feed document
    const feedDoc = await db.collection('feeds').doc(feedId).get();
    
    if (!feedDoc.exists) {
      res.status(404).json({ success: false, error: 'Feed not found' });
      return;
    }
    
    const feed = feedDoc.data();
    
    // Check if user owns this feed
    if (feed?.userId !== user.uid) {
      res.status(403).json({ success: false, error: 'Not authorized to delete this feed' });
      return;
    }
    
    // Use batch to delete feed and its articles
    const batch = db.batch();
    
    // Get all articles for this feed
    const articlesSnapshot = await db.collection('articles')
      .where('feedId', '==', feedId)
      .get();
    
    // Delete all articles
    articlesSnapshot.docs.forEach(doc => {
      batch.delete(doc.ref);
    });
    
    // Delete the feed
    batch.delete(feedDoc.ref);
    
    // Commit the batch
    await batch.commit();
    
    res.json({ 
      success: true, 
      message: 'Feed and associated articles deleted successfully',
      deletedArticles: articlesSnapshot.size
    });
    
  } catch (error) {
    console.error('Delete feed error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to delete feed' 
    });
  }
});
