const admin = require('firebase-admin');
const path = require('path');

// Initialize Firebase Admin if not already initialized
if (!admin.apps.length) {
  const serviceAccountPath = path.join(__dirname, '../../serviceAccountKey.json');
  
  try {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccountPath),
      projectId: process.env.FIREBASE_PROJECT_ID || 'celtic-defender-467215-m9',
    });
    console.log('✅ Firebase Admin SDK initialized successfully');
  } catch (error) {
    console.error('❌ Firebase Admin SDK initialization failed:', error.message);
    throw error;
  }
}

const db = admin.firestore();
// Set the database name to match Firebase configuration
db.settings({ databaseId: 'rssfeedreader' });

// Database collection references
const collections = {
  USERS: 'users',
  FEEDS: 'feeds',
  SUBSCRIPTIONS: 'subscriptions',
  ARTICLES: 'articles'
};

// Database utilities
class DatabaseService {
  constructor() {
    this.db = db;
    this.collections = collections;
  }

  // Generic CRUD operations
  async create(collectionName, data, docId = null) {
    try {
      const collection = this.db.collection(collectionName);
      const timestamp = admin.firestore.FieldValue.serverTimestamp();
      
      const docData = {
        ...data,
        createdAt: timestamp,
        updatedAt: timestamp
      };

      let docRef;
      if (docId) {
        docRef = collection.doc(docId);
        await docRef.set(docData);
      } else {
        docRef = await collection.add(docData);
      }

      return {
        id: docRef.id,
        ...docData
      };
    } catch (error) {
      throw new Error(`Error creating document in ${collectionName}: ${error.message}`);
    }
  }

  async read(collectionName, docId) {
    try {
      const docRef = this.db.collection(collectionName).doc(docId);
      const doc = await docRef.get();

      if (!doc.exists) {
        return null;
      }

      return {
        id: doc.id,
        ...doc.data()
      };
    } catch (error) {
      throw new Error(`Error reading document from ${collectionName}: ${error.message}`);
    }
  }

  async update(collectionName, docId, data) {
    try {
      const docRef = this.db.collection(collectionName).doc(docId);
      const timestamp = admin.firestore.FieldValue.serverTimestamp();
      
      const updateData = {
        ...data,
        updatedAt: timestamp
      };

      await docRef.update(updateData);
      
      // Return updated document
      const updatedDoc = await docRef.get();
      return {
        id: updatedDoc.id,
        ...updatedDoc.data()
      };
    } catch (error) {
      throw new Error(`Error updating document in ${collectionName}: ${error.message}`);
    }
  }

  async delete(collectionName, docId) {
    try {
      const docRef = this.db.collection(collectionName).doc(docId);
      await docRef.delete();
      return { id: docId, deleted: true };
    } catch (error) {
      throw new Error(`Error deleting document from ${collectionName}: ${error.message}`);
    }
  }

  // Query operations
  async query(collectionName, filters = [], orderBy = null, limit = null) {
    try {
      let query = this.db.collection(collectionName);

      // Apply filters
      filters.forEach(filter => {
        const [field, operator, value] = filter;
        query = query.where(field, operator, value);
      });

      // Apply ordering
      if (orderBy) {
        const [field, direction = 'asc'] = orderBy;
        query = query.orderBy(field, direction);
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
      throw new Error(`Error querying ${collectionName}: ${error.message}`);
    }
  }

  // Batch operations
  batch() {
    return this.db.batch();
  }

  // Transaction operations
  async runTransaction(callback) {
    return await this.db.runTransaction(callback);
  }

  // Collection group queries
  async collectionGroupQuery(collectionId, filters = [], orderBy = null, limit = null) {
    try {
      let query = this.db.collectionGroup(collectionId);

      // Apply filters
      filters.forEach(filter => {
        const [field, operator, value] = filter;
        query = query.where(field, operator, value);
      });

      // Apply ordering
      if (orderBy) {
        const [field, direction = 'asc'] = orderBy;
        query = query.orderBy(field, direction);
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
      throw new Error(`Error querying collection group ${collectionId}: ${error.message}`);
    }
  }
}

// Export singleton instance
const databaseService = new DatabaseService();

module.exports = {
  db,
  admin,
  collections,
  databaseService
};