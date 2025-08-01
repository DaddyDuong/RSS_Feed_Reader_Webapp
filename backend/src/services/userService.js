const { databaseService, collections, admin } = require('../config/database');

class UserService {
  constructor() {
    this.db = databaseService;
    this.collection = collections.USERS;
  }

  // Create or update user profile
  async createOrUpdateUser(uid, userData) {
    try {
      const existingUser = await this.db.read(this.collection, uid);
      
      if (existingUser) {
        // Update existing user
        const allowedFields = ['displayName', 'email', 'photoURL', 'preferences'];
        const updateData = {};
        
        allowedFields.forEach(field => {
          if (userData[field] !== undefined) {
            updateData[field] = userData[field];
          }
        });

        if (Object.keys(updateData).length > 0) {
          return await this.db.update(this.collection, uid, updateData);
        }
        return existingUser;
      } else {
        // Create new user
        const newUser = {
          email: userData.email || '',
          displayName: userData.displayName || '',
          photoURL: userData.photoURL || '',
          emailVerified: userData.emailVerified || false,
          preferences: {
            theme: 'light',
            articlesPerPage: 20,
            defaultSort: 'newest',
            autoRefresh: true,
            refreshInterval: 30, // minutes
            notifications: {
              newArticles: false,
              feedUpdates: false
            }
          },
          stats: {
            totalSubscriptions: 0,
            totalArticlesRead: 0
          }
        };

        return await this.db.create(this.collection, newUser, uid);
      }
    } catch (error) {
      throw new Error(`Error creating/updating user: ${error.message}`);
    }
  }

  // Get user profile
  async getUserProfile(uid) {
    try {
      const user = await this.db.read(this.collection, uid);
      if (!user) {
        throw new Error('User not found');
      }
      return user;
    } catch (error) {
      throw new Error(`Error getting user profile: ${error.message}`);
    }
  }

  // Update user preferences
  async updatePreferences(uid, preferences) {
    try {
      const user = await this.getUserProfile(uid);
      const updatedPreferences = {
        ...user.preferences,
        ...preferences
      };

      return await this.db.update(this.collection, uid, {
        preferences: updatedPreferences
      });
    } catch (error) {
      throw new Error(`Error updating user preferences: ${error.message}`);
    }
  }

  // Update user stats
  async updateStats(uid, stats) {
    try {
      const user = await this.getUserProfile(uid);
      const updatedStats = {
        ...user.stats,
        ...stats
      };

      return await this.db.update(this.collection, uid, {
        stats: updatedStats
      });
    } catch (error) {
      throw new Error(`Error updating user stats: ${error.message}`);
    }
  }

  // Increment user stats
  async incrementStats(uid, statName, increment = 1) {
    try {
      const userRef = this.db.db.collection(this.collection).doc(uid);
      const incrementValue = admin.firestore.FieldValue.increment(increment);
      
      await userRef.update({
        [`stats.${statName}`]: incrementValue,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return await this.getUserProfile(uid);
    } catch (error) {
      throw new Error(`Error incrementing user stats: ${error.message}`);
    }
  }

  // Delete user account
  async deleteUser(uid) {
    try {
      // In a real application, you might want to:
      // 1. Delete user's subscriptions
      // 2. Clean up any other user-related data
      // 3. Delete the user from Firebase Auth
      
      return await this.db.delete(this.collection, uid);
    } catch (error) {
      throw new Error(`Error deleting user: ${error.message}`);
    }
  }

  // Validate user data
  validateUserData(userData) {
    const errors = [];

    if (userData.email && !this.isValidEmail(userData.email)) {
      errors.push('Invalid email format');
    }

    if (userData.displayName && userData.displayName.length > 100) {
      errors.push('Display name too long (max 100 characters)');
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  // Helper method to validate email
  isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }
}

module.exports = new UserService();