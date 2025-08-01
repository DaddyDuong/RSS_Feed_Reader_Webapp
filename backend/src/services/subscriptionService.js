const { databaseService, collections, admin } = require('../config/database');
const userService = require('./userService');
const feedService = require('./feedService');

class SubscriptionService {
  constructor() {
    this.db = databaseService;
    this.collection = collections.SUBSCRIPTIONS;
  }

  // Create subscription
  async createSubscription(userId, feedId, options = {}) {
    try {
      // Validate user exists
      await userService.getUserProfile(userId);

      // Validate feed exists
      await feedService.getFeed(feedId);

      // Check if subscription already exists
      const existingSubscriptions = await this.db.query(this.collection, [
        ['userId', '==', userId],
        ['feedId', '==', feedId],
        ['isActive', '==', true]
      ]);

      if (existingSubscriptions.length > 0) {
        throw new Error('Subscription already exists');
      }

      // Create subscription
      const subscriptionData = {
        userId,
        feedId,
        isActive: true,
        subscribedAt: admin.firestore.FieldValue.serverTimestamp(),
        preferences: {
          notifications: options.notifications || false,
          category: options.category || 'default',
          priority: options.priority || 'normal' // low, normal, high
        },
        stats: {
          articlesRead: 0,
          lastReadAt: null
        }
      };

      const subscription = await this.db.create(this.collection, subscriptionData);

      // Update user and feed stats
      await Promise.all([
        userService.incrementStats(userId, 'totalSubscriptions', 1),
        feedService.incrementSubscriberCount(feedId, 1)
      ]);

      return subscription;
    } catch (error) {
      throw new Error(`Error creating subscription: ${error.message}`);
    }
  }

  // Get user subscriptions
  async getUserSubscriptions(userId, options = {}) {
    try {
      const {
        includeInactive = false,
        category = null,
        limit = null,
        orderBy = ['subscribedAt', 'desc']
      } = options;

      let filters = [['userId', '==', userId]];
      
      if (!includeInactive) {
        filters.push(['isActive', '==', true]);
      }

      if (category) {
        filters.push(['preferences.category', '==', category]);
      }

      const subscriptions = await this.db.query(
        this.collection,
        filters,
        orderBy,
        limit
      );

      // Enrich with feed information
      const enrichedSubscriptions = await Promise.all(
        subscriptions.map(async (subscription) => {
          try {
            const feed = await feedService.getFeed(subscription.feedId);
            return {
              ...subscription,
              feed
            };
          } catch (error) {
            // If feed is not found, mark subscription as inactive
            await this.deactivateSubscription(subscription.id);
            return {
              ...subscription,
              feed: null,
              error: 'Feed not found'
            };
          }
        })
      );

      return enrichedSubscriptions;
    } catch (error) {
      throw new Error(`Error getting user subscriptions: ${error.message}`);
    }
  }

  // Get subscription by ID
  async getSubscription(subscriptionId) {
    try {
      const subscription = await this.db.read(this.collection, subscriptionId);
      if (!subscription) {
        throw new Error('Subscription not found');
      }

      // Enrich with feed information
      const feed = await feedService.getFeed(subscription.feedId);
      return {
        ...subscription,
        feed
      };
    } catch (error) {
      throw new Error(`Error getting subscription: ${error.message}`);
    }
  }

  // Update subscription preferences
  async updateSubscriptionPreferences(subscriptionId, userId, preferences) {
    try {
      const subscription = await this.db.read(this.collection, subscriptionId);
      
      if (!subscription) {
        throw new Error('Subscription not found');
      }

      if (subscription.userId !== userId) {
        throw new Error('Unauthorized: Cannot update another user\'s subscription');
      }

      const updatedPreferences = {
        ...subscription.preferences,
        ...preferences
      };

      return await this.db.update(this.collection, subscriptionId, {
        preferences: updatedPreferences
      });
    } catch (error) {
      throw new Error(`Error updating subscription preferences: ${error.message}`);
    }
  }

  // Update subscription stats
  async updateSubscriptionStats(subscriptionId, stats) {
    try {
      const subscription = await this.db.read(this.collection, subscriptionId);
      
      if (!subscription) {
        throw new Error('Subscription not found');
      }

      const updatedStats = {
        ...subscription.stats,
        ...stats
      };

      return await this.db.update(this.collection, subscriptionId, {
        stats: updatedStats
      });
    } catch (error) {
      throw new Error(`Error updating subscription stats: ${error.message}`);
    }
  }

  // Mark article as read for subscription
  async markArticleAsRead(userId, feedId, articleId) {
    try {
      // Find the subscription
      const subscriptions = await this.db.query(this.collection, [
        ['userId', '==', userId],
        ['feedId', '==', feedId],
        ['isActive', '==', true]
      ]);

      if (subscriptions.length === 0) {
        throw new Error('Subscription not found');
      }

      const subscription = subscriptions[0];

      // Update subscription stats
      await this.db.db.collection(this.collection).doc(subscription.id).update({
        'stats.articlesRead': admin.firestore.FieldValue.increment(1),
        'stats.lastReadAt': admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      // Update user stats
      await userService.incrementStats(userId, 'totalArticlesRead', 1);

      return { success: true };
    } catch (error) {
      throw new Error(`Error marking article as read: ${error.message}`);
    }
  }

  // Remove subscription (deactivate)
  async removeSubscription(subscriptionId, userId) {
    try {
      const subscription = await this.db.read(this.collection, subscriptionId);
      
      if (!subscription) {
        throw new Error('Subscription not found');
      }

      if (subscription.userId !== userId) {
        throw new Error('Unauthorized: Cannot remove another user\'s subscription');
      }

      // Deactivate subscription
      await this.db.update(this.collection, subscriptionId, {
        isActive: false,
        unsubscribedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      // Update user and feed stats
      await Promise.all([
        userService.incrementStats(userId, 'totalSubscriptions', -1),
        feedService.incrementSubscriberCount(subscription.feedId, -1)
      ]);

      return { success: true };
    } catch (error) {
      throw new Error(`Error removing subscription: ${error.message}`);
    }
  }

  // Reactivate subscription
  async reactivateSubscription(subscriptionId, userId) {
    try {
      const subscription = await this.db.read(this.collection, subscriptionId);
      
      if (!subscription) {
        throw new Error('Subscription not found');
      }

      if (subscription.userId !== userId) {
        throw new Error('Unauthorized: Cannot reactivate another user\'s subscription');
      }

      // Reactivate subscription
      await this.db.update(this.collection, subscriptionId, {
        isActive: true,
        reactivatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      // Update user and feed stats
      await Promise.all([
        userService.incrementStats(userId, 'totalSubscriptions', 1),
        feedService.incrementSubscriberCount(subscription.feedId, 1)
      ]);

      return { success: true };
    } catch (error) {
      throw new Error(`Error reactivating subscription: ${error.message}`);
    }
  }

  // Deactivate subscription (internal use)
  async deactivateSubscription(subscriptionId) {
    try {
      return await this.db.update(this.collection, subscriptionId, {
        isActive: false,
        deactivatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
    } catch (error) {
      throw new Error(`Error deactivating subscription: ${error.message}`);
    }
  }

  // Get subscription categories for user
  async getUserSubscriptionCategories(userId) {
    try {
      const subscriptions = await this.getUserSubscriptions(userId, {
        includeInactive: false
      });

      const categories = [...new Set(
        subscriptions
          .map(sub => sub.preferences.category)
          .filter(cat => cat && cat !== 'default')
      )];

      return ['default', ...categories.sort()];
    } catch (error) {
      throw new Error(`Error getting subscription categories: ${error.message}`);
    }
  }

  // Get feed subscribers (for feed owners/admins)
  async getFeedSubscribers(feedId, limit = null) {
    try {
      const subscriptions = await this.db.query(
        this.collection,
        [
          ['feedId', '==', feedId],
          ['isActive', '==', true]
        ],
        ['subscribedAt', 'desc'],
        limit
      );

      // Return subscription info without sensitive user data
      return subscriptions.map(sub => ({
        id: sub.id,
        subscribedAt: sub.subscribedAt,
        preferences: sub.preferences,
        stats: sub.stats
      }));
    } catch (error) {
      throw new Error(`Error getting feed subscribers: ${error.message}`);
    }
  }

  // Bulk operations
  async bulkUpdateSubscriptions(userId, subscriptionIds, updateData) {
    try {
      const batch = this.db.batch();
      const timestamp = admin.firestore.FieldValue.serverTimestamp();

      for (const subscriptionId of subscriptionIds) {
        const subscription = await this.db.read(this.collection, subscriptionId);
        
        if (!subscription || subscription.userId !== userId) {
          throw new Error(`Unauthorized or invalid subscription: ${subscriptionId}`);
        }

        const subscriptionRef = this.db.db.collection(this.collection).doc(subscriptionId);
        batch.update(subscriptionRef, {
          ...updateData,
          updatedAt: timestamp
        });
      }

      await batch.commit();
      return { success: true, updated: subscriptionIds.length };
    } catch (error) {
      throw new Error(`Error bulk updating subscriptions: ${error.message}`);
    }
  }
}

module.exports = new SubscriptionService();
