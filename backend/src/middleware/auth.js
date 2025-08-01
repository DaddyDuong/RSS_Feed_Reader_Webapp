// Load environment variables
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });

const jwt = require('jsonwebtoken');
// Using global fetch (available in Node.js 18+)

// Cache for Firebase public keys
let firebasePublicKeys = null;
let keysLastFetched = 0;
const KEYS_CACHE_DURATION = 3600000; // 1 hour

// Fetch Firebase public keys
const getFirebasePublicKeys = async () => {
  const now = Date.now();
  
  // Return cached keys if still valid
  if (firebasePublicKeys && (now - keysLastFetched) < KEYS_CACHE_DURATION) {
    return firebasePublicKeys;
  }
  
  try {
    const response = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
    firebasePublicKeys = await response.json();
    keysLastFetched = now;
    return firebasePublicKeys;
  } catch (error) {
    console.error('Failed to fetch Firebase public keys:', error);
    throw error;
  }
};

// Verify Firebase ID token manually
const verifyFirebaseToken = async (token) => {
  try {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    
    if (!projectId) {
      throw new Error('FIREBASE_PROJECT_ID not configured');
    }
    
    // Decode token header to get key ID
    const decodedHeader = jwt.decode(token, { complete: true });
    if (!decodedHeader) {
      throw new Error('Invalid token format');
    }
    
    const kid = decodedHeader.header.kid;
    if (!kid) {
      throw new Error('Token missing key ID');
    }
    
    // Get public keys
    const publicKeys = await getFirebasePublicKeys();
    const publicKey = publicKeys[kid];
    
    if (!publicKey) {
      throw new Error('Public key not found for token');
    }
    
    // Verify token
    const decoded = jwt.verify(token, publicKey, {
      algorithms: ['RS256'],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`
    });
    
    return decoded;
  } catch (error) {
    throw error;
  }
};

// Authentication middleware
const authenticateToken = async (ctx, next) => {
  try {
    const authHeader = ctx.headers.authorization;
    
    if (!authHeader) {
      ctx.status = 401;
      ctx.body = { error: 'Authorization header missing' };
      return;
    }

    // Extract token from "Bearer TOKEN" format
    const token = authHeader.split(' ')[1];
    
    if (!token) {
      ctx.status = 401;
      ctx.body = { error: 'Token missing from authorization header' };
      return;
    }

    // Verify the Firebase ID token
    const decodedToken = await verifyFirebaseToken(token);
    
    // Add user information to context state
    ctx.state.user = {
      uid: decodedToken.sub,
      email: decodedToken.email,
      emailVerified: decodedToken.email_verified,
      name: decodedToken.name,
      picture: decodedToken.picture,
      firebase: decodedToken
    };

    // Continue to next middleware
    await next();
    
  } catch (error) {
    console.error('Authentication error:', error);
    
    if (error.code === 'auth/id-token-expired') {
      ctx.status = 401;
      ctx.body = { error: 'Token expired' };
    } else if (error.code === 'auth/id-token-revoked') {
      ctx.status = 401;
      ctx.body = { error: 'Token revoked' };
    } else if (error.code === 'auth/invalid-id-token') {
      ctx.status = 401;
      ctx.body = { error: 'Invalid token' };
    } else {
      ctx.status = 401;
      ctx.body = { error: 'Authentication failed' };
    }
  }
};

// Optional middleware - allows both authenticated and unauthenticated requests
const optionalAuth = async (ctx, next) => {
  try {
    const authHeader = ctx.headers.authorization;
    
    if (authHeader) {
      const token = authHeader.split(' ')[1];
      
      if (token) {
        try {
          const decodedToken = await verifyFirebaseToken(token);
          ctx.state.user = {
            uid: decodedToken.sub,
            email: decodedToken.email,
            emailVerified: decodedToken.email_verified,
            name: decodedToken.name,
            picture: decodedToken.picture,
            firebase: decodedToken
          };
        } catch (error) {
          // Token is invalid, but we don't throw an error for optional auth
          console.warn('Optional auth failed:', error.message);
        }
      }
    }

    await next();
  } catch (error) {
    // For optional auth, we continue even if there's an error
    console.warn('Optional authentication error:', error);
    await next();
  }
};

// Middleware to check if user is authenticated
const requireAuth = async (ctx, next) => {
  if (!ctx.state.user) {
    ctx.status = 401;
    ctx.body = { error: 'Authentication required' };
    return;
  }
  await next();
};

// Get current user information
const getCurrentUser = async (ctx) => {
  if (!ctx.state.user) {
    ctx.status = 401;
    ctx.body = { error: 'Not authenticated' };
    return;
  }

  ctx.body = {
    user: {
      uid: ctx.state.user.uid,
      email: ctx.state.user.email,
      emailVerified: ctx.state.user.emailVerified,
      name: ctx.state.user.name,
      picture: ctx.state.user.picture
    }
  };
};

module.exports = {
  authenticateToken,
  optionalAuth,
  requireAuth,
  getCurrentUser
};
