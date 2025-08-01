import {
  Box,
  Typography,
  Paper,
  List,
  ListItem,
  IconButton,
  Chip,
  CircularProgress,
  Alert,
} from '@mui/material';
import {
  Visibility,
  Schedule,
} from '@mui/icons-material';
import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useUI } from '../contexts/UIContext';
import { useFeeds } from '../contexts/FeedsContext';
import { apiService } from '../services/api';

export default function AllArticles() {
  const { getIdToken } = useAuth();
  const { showSnackbar } = useUI();
  const { feeds } = useFeeds();
  
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Load articles when component mounts or when feeds change
    if (feeds.length > 0) {
      loadAllArticles();
    } else {
      // If no feeds, set empty state
      setArticles([]);
      setLoading(false);
    }
  }, [feeds]);

  useEffect(() => {
    // Listen for articles refresh events (e.g., after feed refresh)
    const handleArticlesRefresh = (event) => {
      console.log('🔄 Received articles refresh event:', event.detail);
      if (feeds.length > 0) {
        console.log('🔄 Refreshing articles due to feed refresh...');
        loadAllArticles();
      }
    };

    window.addEventListener('articles-should-refresh', handleArticlesRefresh);
    
    // Cleanup listener on unmount
    return () => {
      window.removeEventListener('articles-should-refresh', handleArticlesRefresh);
    };
  }, [feeds]); // Include feeds in dependency to ensure we have current feeds when refreshing

  const loadAllArticles = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Get authentication token if possible
      let idToken = null;
      try {
        idToken = await getIdToken();
        console.log('🔑 Got ID token for all articles:', idToken ? 'Present' : 'None');
      } catch (error) {
        console.warn('Could not get ID token, proceeding without authentication:', error);
      }

      console.log('📡 Fetching articles from', feeds.length, 'feeds');
      
      // Get the feed IDs from the current feeds
      const feedIds = feeds.map(feed => feed.id);
      
      if (feedIds.length === 0) {
        setArticles([]);
        return;
      }
      
      // Get articles from the specific feeds
      const response = await apiService.getArticles({ limit: 100, feedIds: feedIds.join(',') }, idToken);
      
      console.log('📦 All Articles API Response:', response);
      
      if (response && response.success) {
        setArticles(response.articles || []);
        if (response.articles.length === 0) {
          showSnackbar('No articles found in your feeds.', 'info');
        }
      } else {
        setError('Failed to load articles');
      }
    } catch (error) {
      console.error('❌ Error loading all articles:', error);
      setError(error.message);
      showSnackbar('Failed to load articles.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleArticleClick = async (article) => {
    try {
      // Mark article as read if it's not already read
      if (!article.isRead) {
        const idToken = await getIdToken();
        await apiService.markArticleRead(article.id, true, idToken);
        
        // Update local state to reflect the read status
        setArticles(prev => prev.map(a => 
          a.id === article.id 
            ? { ...a, isRead: true }
            : a
        ));
      }
    } catch (error) {
      console.error('Failed to mark article as read:', error);
      showSnackbar('Failed to mark article as read', 'error');
    }

    // Open the article in a new tab
    if (article.link) {
      window.open(article.link, '_blank', 'noopener,noreferrer');
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return 'No date';
    let date;
    if (timestamp._seconds) {
      date = new Date(timestamp._seconds * 1000);
    } else {
      date = new Date(timestamp);
    }
    return date.toLocaleDateString();
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 600, mb: 2 }}>
        All Articles
      </Typography>
      
      {articles.length === 0 ? (
        <Alert severity="info">
          No articles found. Add some RSS feeds to start reading articles.
        </Alert>
      ) : (
        <Paper elevation={1}>
          <List>
            {articles.map((article, index) => (
              <ListItem
                key={article.id}
                divider={index < articles.length - 1}
                sx={{
                  cursor: 'pointer',
                  '&:hover': { backgroundColor: 'action.hover' },
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  py: 2,
                }}
                onClick={() => handleArticleClick(article)}
              >
                <Box sx={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="h6" sx={{ fontWeight: 500, mb: 1 }}>
                      {article.title}
                    </Typography>
                    <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>
                      {article.description}
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Chip
                        label={article.feed?.title || 'Unknown Feed'}
                        size="small"
                        color="secondary"
                        variant="outlined"
                      />
                      <Chip
                        icon={<Schedule />}
                        label={formatDate(article.publishedAt)}
                        size="small"
                        variant="outlined"
                      />
                      {article.author && (
                        <Chip
                          label={article.author}
                          size="small"
                          variant="outlined"
                        />
                      )}
                      {article.categories && article.categories.map((category, i) => (
                        <Chip
                          key={i}
                          label={category}
                          size="small"
                          color="primary"
                          variant="outlined"
                        />
                      ))}
                      {article.isRead && (
                        <Chip
                          icon={<Visibility />}
                          label="Read"
                          size="small"
                          color="success"
                          variant="filled"
                        />
                      )}
                    </Box>
                  </Box>
                </Box>
              </ListItem>
            ))}
          </List>
        </Paper>
      )}
    </Box>
  );
}
