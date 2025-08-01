const Parser = require('rss-parser');
const { URL } = require('url');

class RSSParserService {
  constructor() {
    this.parser = new Parser({
      timeout: 15000,
      headers: {
        'User-Agent': 'RSS-Reader-Bot/1.0 (+https://rss-reader.app)',
        'Accept': 'application/rss+xml, application/xml, text/xml, application/atom+xml'
      },
      customFields: {
        feed: ['language', 'ttl', 'lastBuildDate', 'generator', 'copyright'],
        item: ['category', 'comments', 'guid', 'source', 'enclosure']
      }
    });
  }

  /**
   * Parse RSS feed from URL
   * @param {string} url - RSS feed URL
   * @returns {Object} Parsed feed data
   */
  async parseFeed(url) {
    try {
      console.log(`📡 Parsing RSS feed: ${url}`);
      
      // Validate URL format
      const validation = this.validateUrl(url);
      if (!validation.isValid) {
        throw new Error(validation.error);
      }

      // Parse the feed
      const feed = await this.parser.parseURL(url);
      
      // Extract and normalize feed data
      const feedData = this.normalizeFeedData(feed, url);
      
      console.log(`✅ Successfully parsed feed: ${feedData.title} (${feedData.items.length} items)`);
      
      return {
        success: true,
        feedData
      };
    } catch (error) {
      console.error(`❌ Error parsing RSS feed ${url}:`, error.message);
      
      return {
        success: false,
        error: this.normalizeError(error),
        feedData: null
      };
    }
  }

  /**
   * Validate RSS feed URL
   * @param {string} url - URL to validate
   * @returns {Object} Validation result
   */
  validateUrl(url) {
    try {
      if (!url || typeof url !== 'string') {
        return { isValid: false, error: 'URL is required and must be a string' };
      }

      // Remove whitespace
      url = url.trim();

      // Check if URL starts with http/https
      if (!url.match(/^https?:\/\//i)) {
        return { isValid: false, error: 'URL must start with http:// or https://' };
      }

      // Validate URL structure
      const parsedUrl = new URL(url);
      
      // Check for valid hostname
      if (!parsedUrl.hostname) {
        return { isValid: false, error: 'Invalid hostname in URL' };
      }

      // Check for suspicious or blocked domains
      const blockedDomains = ['localhost', '127.0.0.1', '0.0.0.0'];
      if (blockedDomains.includes(parsedUrl.hostname.toLowerCase())) {
        return { isValid: false, error: 'Local URLs are not allowed' };
      }

      return { isValid: true };
    } catch (error) {
      return { isValid: false, error: `Invalid URL format: ${error.message}` };
    }
  }

  /**
   * Normalize feed data to consistent format
   * @param {Object} feed - Raw feed data from parser
   * @param {string} originalUrl - Original feed URL
   * @returns {Object} Normalized feed data
   */
  normalizeFeedData(feed, originalUrl) {
    const now = new Date();
    
    return {
      title: this.cleanText(feed.title) || 'Untitled Feed',
      description: this.cleanText(feed.description) || '',
      link: feed.link || originalUrl,
      url: originalUrl,
      language: feed.language || 'en',
      lastBuildDate: feed.lastBuildDate ? new Date(feed.lastBuildDate) : now,
      generator: feed.generator || 'Unknown',
      copyright: feed.copyright || '',
      ttl: parseInt(feed.ttl) || 60, // Time to live in minutes
      image: this.extractImageUrl(feed),
      metadata: {
        feedType: this.detectFeedType(feed),
        itemCount: feed.items ? feed.items.length : 0,
        parsedAt: now,
        version: feed.paginationLinks ? 'RSS 2.0' : 'RSS 1.0'
      },
      items: this.normalizeItems(feed.items || [])
    };
  }

  /**
   * Normalize feed items
   * @param {Array} items - Raw feed items
   * @returns {Array} Normalized items
   */
  normalizeItems(items) {
    return items.slice(0, 50).map((item, index) => { // Limit to 50 items per feed
      const pubDate = this.parseDate(item.pubDate || item.isoDate);
      
      return {
        title: this.cleanText(item.title) || `Article ${index + 1}`,
        description: this.cleanText(item.contentSnippet || item.summary || item.description) || '',
        content: this.cleanContent(item.content || item['content:encoded'] || item.description || ''),
        link: item.link || '',
        guid: item.guid || item.id || item.link || `item-${index}`,
        author: this.cleanText(item.creator || item.author || ''),
        categories: this.extractCategories(item),
        publishedAt: pubDate,
        enclosure: this.extractEnclosure(item),
        comments: item.comments || '',
        source: item.source || ''
      };
    });
  }

  /**
   * Clean text content
   * @param {string} text - Text to clean
   * @returns {string} Cleaned text
   */
  cleanText(text) {
    if (!text) return '';
    
    return text
      .replace(/<[^>]*>/g, '') // Remove HTML tags
      .replace(/&nbsp;/g, ' ') // Replace &nbsp; with space
      .replace(/&amp;/g, '&') // Replace &amp; with &
      .replace(/&lt;/g, '<') // Replace &lt; with <
      .replace(/&gt;/g, '>') // Replace &gt; with >
      .replace(/&quot;/g, '"') // Replace &quot; with "
      .replace(/&#39;/g, "'") // Replace &#39; with '
      .replace(/\s+/g, ' ') // Replace multiple spaces with single space
      .trim();
  }

  /**
   * Clean HTML content while preserving some formatting
   * @param {string} content - Content to clean
   * @returns {string} Cleaned content
   */
  cleanContent(content) {
    if (!content) return '';
    
    // Preserve some basic HTML tags
    const allowedTags = ['p', 'br', 'strong', 'b', 'em', 'i', 'a', 'ul', 'ol', 'li', 'blockquote'];
    const tagPattern = new RegExp(`<(?!\/?(?:${allowedTags.join('|')})\s*\/?>)[^>]+>`, 'gi');
    
    return content
      .replace(tagPattern, '') // Remove disallowed HTML tags
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Parse date from various formats
   * @param {string|Date} dateStr - Date string or Date object
   * @returns {Date} Parsed date
   */
  parseDate(dateStr) {
    if (!dateStr) return new Date();
    
    if (dateStr instanceof Date) return dateStr;
    
    try {
      const parsed = new Date(dateStr);
      if (isNaN(parsed.getTime())) {
        return new Date();
      }
      return parsed;
    } catch (error) {
      return new Date();
    }
  }

  /**
   * Extract image URL from feed
   * @param {Object} feed - Feed object
   * @returns {string} Image URL
   */
  extractImageUrl(feed) {
    if (feed.image) {
      return feed.image.url || feed.image.href || feed.image;
    }
    
    if (feed.itunes && feed.itunes.image) {
      return feed.itunes.image.href || feed.itunes.image;
    }
    
    return '';
  }

  /**
   * Detect feed type (RSS, Atom, etc.)
   * @param {Object} feed - Feed object
   * @returns {string} Feed type
   */
  detectFeedType(feed) {
    if (feed.feedUrl && feed.feedUrl.includes('atom')) return 'atom';
    if (feed.generator && feed.generator.toLowerCase().includes('atom')) return 'atom';
    if (feed.subtitle !== undefined) return 'atom'; // Atom feeds have subtitle
    return 'rss';
  }

  /**
   * Extract categories from item
   * @param {Object} item - Feed item
   * @returns {Array} Categories array
   */
  extractCategories(item) {
    const categories = [];
    
    if (item.categories) {
      if (Array.isArray(item.categories)) {
        categories.push(...item.categories);
      } else {
        categories.push(item.categories);
      }
    }
    
    if (item.category) {
      if (Array.isArray(item.category)) {
        categories.push(...item.category);
      } else {
        categories.push(item.category);
      }
    }
    
    return categories.filter(cat => cat && typeof cat === 'string').map(cat => this.cleanText(cat));
  }

  /**
   * Extract enclosure information (for podcasts, videos, etc.)
   * @param {Object} item - Feed item
   * @returns {Object|null} Enclosure data
   */
  extractEnclosure(item) {
    if (item.enclosure) {
      return {
        url: item.enclosure.url || '',
        type: item.enclosure.type || 'unknown',
        length: parseInt(item.enclosure.length) || 0
      };
    }
    return null;
  }

  /**
   * Normalize error messages
   * @param {Error} error - Error object
   * @returns {string} Normalized error message
   */
  normalizeError(error) {
    if (error.code === 'ENOTFOUND') {
      return 'Domain not found. Please check the URL and try again.';
    }
    
    if (error.code === 'ECONNREFUSED') {
      return 'Connection refused. The server may be down.';
    }
    
    if (error.code === 'ETIMEDOUT') {
      return 'Request timed out. The server may be slow or unresponsive.';
    }
    
    if (error.message.includes('Invalid XML')) {
      return 'Invalid RSS/XML format. Please check if the URL points to a valid RSS feed.';
    }
    
    if (error.message.includes('Not Found') || error.message.includes('404')) {
      return 'RSS feed not found. Please check the URL.';
    }
    
    if (error.message.includes('Forbidden') || error.message.includes('403')) {
      return 'Access denied. The RSS feed may be restricted.';
    }
    
    return error.message || 'Unknown error occurred while parsing the feed.';
  }

  /**
   * Test feed connectivity without full parsing
   * @param {string} url - RSS feed URL
   * @returns {Object} Test result
   */
  async testFeed(url) {
    try {
      const validation = this.validateUrl(url);
      if (!validation.isValid) {
        return { success: false, error: validation.error };
      }

      const response = await fetch(url, {
        method: 'HEAD',
        timeout: 10000,
        headers: {
          'User-Agent': 'RSS-Reader-Bot/1.0 (+https://rss-reader.app)'
        }
      });

      if (!response.ok) {
        return {
          success: false,
          error: `Server returned ${response.status}: ${response.statusText}`
        };
      }

      const contentType = response.headers.get('content-type') || '';
      const isValidContentType = ['application/rss+xml', 'application/xml', 'text/xml', 'application/atom+xml']
        .some(type => contentType.includes(type)) || contentType.includes('xml');

      return {
        success: true,
        info: {
          contentType,
          isValidContentType,
          lastModified: response.headers.get('last-modified'),
          contentLength: response.headers.get('content-length')
        }
      };
    } catch (error) {
      return {
        success: false,
        error: this.normalizeError(error)
      };
    }
  }
}

module.exports = new RSSParserService();
