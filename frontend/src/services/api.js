// API configuration and utilities
const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://us-central1-celtic-defender-467215-m9.cloudfunctions.net';

class ApiService {
  constructor() {
    this.baseURL = API_BASE_URL;
  }

  // Get authentication headers
  async getAuthHeaders(idToken) {
    const headers = {
      'Content-Type': 'application/json',
    };

    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    return headers;
  }

  // Make authenticated API request
  async makeRequest(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    
    // Log request details for debugging
    console.log('🌐 Making API request:', {
      url,
      method: options.method,
      headers: options.headers,
      body: options.body ? JSON.parse(options.body) : undefined
    });
    
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          ...options.headers,
        },
      });

      // Handle non-200 responses
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        // For POST requests, return the error data instead of throwing
        // This allows proper error handling in the UI
        if (options.method === 'POST') {
          return {
            success: false,
            error: errorData.error || `HTTP error! status: ${response.status}`,
            message: errorData.message,
            status: response.status
          };
        }
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }

      // Handle empty responses
      const text = await response.text();
      if (!text) {
        return {};
      }

      return JSON.parse(text);
    } catch (error) {
      console.error('API request failed:', error);
      throw error;
    }
  }

  // Make authenticated request with token
  async makeAuthenticatedRequest(endpoint, idToken, options = {}) {
    const headers = await this.getAuthHeaders(idToken);
    
    console.log('🔐 Making authenticated request:', {
      endpoint,
      hasToken: !!idToken,
      tokenPreview: idToken ? idToken.substring(0, 20) + '...' : 'none',
      headers: { ...headers, Authorization: headers.Authorization ? headers.Authorization.substring(0, 20) + '...' : 'none' }
    });
    
    try {
      return await this.makeRequest(endpoint, {
        ...options,
        headers: {
          ...headers,
          ...options.headers,
        },
      });
    } catch (error) {
      // If we get a 401 error, the token might be expired
      if (error.message.includes('401') || error.message.includes('Unauthorized') || error.message.includes('Authentication failed')) {
        console.warn('🔄 Authentication failed, token might be expired');
        // Re-throw the error for the caller to handle
        throw new Error('Authentication failed - token may be expired');
      }
      throw error;
    }
  }

  // HTTP Methods
  async get(endpoint, idToken = null) {
    if (idToken) {
      return this.makeAuthenticatedRequest(endpoint, idToken, {
        method: 'GET',
      });
    } else {
      return this.makeRequest(endpoint, {
        method: 'GET',
      });
    }
  }

  async post(endpoint, data = {}, idToken = null) {
    if (idToken) {
      return this.makeAuthenticatedRequest(endpoint, idToken, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } else {
      return this.makeRequest(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });
    }
  }

  async put(endpoint, data = {}, idToken = null) {
    if (idToken) {
      return this.makeAuthenticatedRequest(endpoint, idToken, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    } else {
      return this.makeRequest(endpoint, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });
    }
  }

  async delete(endpoint, idToken = null) {
    if (idToken) {
      return this.makeAuthenticatedRequest(endpoint, idToken, {
        method: 'DELETE',
      });
    } else {
      return this.makeRequest(endpoint, {
        method: 'DELETE',
      });
    }
  }

  // Auth endpoints
  async verifyToken(idToken) {
    return this.makeAuthenticatedRequest('/auth/verify', idToken, {
      method: 'GET',
    });
  }

  async getCurrentUser(idToken) {
    return this.makeAuthenticatedRequest('/auth/me', idToken);
  }

  async getUserProfile(idToken) {
    return this.makeAuthenticatedRequest('/user/profile', idToken);
  }

  // Test endpoints
  async testConnection(idToken = null) {
    if (idToken) {
      return this.makeAuthenticatedRequest('/apiTest', idToken);
    } else {
      return this.makeRequest('/apiTest');
    }
  }

  async healthCheck() {
    return this.makeRequest('/apiHealth');
  }

  // Feed endpoints
  async getFeeds(idToken) {
    try {
      return await this.get('/apiGetFeeds', idToken);
    } catch (error) {
      console.error('Failed to get feeds with auth, trying without auth:', error);
      try {
        return await this.get('/apiGetFeeds');
      } catch (retryError) {
        console.error('Failed to get feeds without auth:', retryError);
        throw retryError;
      }
    }
  }

  async addFeed(feedData, idToken) {
    return this.post('/apiAddFeed', feedData, idToken);
  }

  async refreshFeed(feedId, idToken) {
    return this.post(`/feeds/${feedId}/refresh`, {}, idToken);
  }

  // Bulk refresh feeds
  async refreshFeeds(feedIds, idToken) {
    return this.post('/bulkRefreshFeeds', { feedIds }, idToken);
  }

  // Alias for backward compatibility
  async bulkRefreshFeeds(feedIds, idToken) {
    return this.refreshFeeds(feedIds, idToken);
  }

  async deleteFeed(feedId, idToken) {
    return this.delete(`/apiDeleteFeed/${feedId}`, idToken);
  }

  // Article endpoints
  async markArticleRead(articleId, isRead, idToken) {
    return this.put(`/apiUpdateArticle?articleId=${articleId}`, { isRead }, idToken);
  }

  async getArticles(params = {}, idToken) {
    const queryParams = new URLSearchParams(params);
    return this.get(`/apiGetArticles?${queryParams}`, idToken);
  }

  async getArticle(articleId, idToken) {
    return this.get(`/apiGetArticle?articleId=${articleId}`, idToken);
  }

  // RSS test endpoint
  async testRssFeed(url, idToken = null) {
    return this.post('/apiTestRss', { url }, idToken);
  }
}

// Export both named and default exports for compatibility
const apiService = new ApiService();
export { apiService };
export default apiService;

// Backward compatibility alias
export const api = apiService;
