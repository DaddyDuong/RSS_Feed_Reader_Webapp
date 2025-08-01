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
import { useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useUI } from '../contexts/UIContext';
import { apiService } from '../services/api';

export default function FeedView() {
  const { feedId } = useParams();
  const { getIdToken } = useAuth();
  const { showSnackbar } = useUI();
  
  const [feed, setFeed] = useState(null);
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadFeedData();
  }, [feedId]);

  const loadFeedData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Get authentication token
      let idToken = null;
      try {
        idToken = await getIdToken();
        console.log('🔑 Got ID token for feed view:', idToken ? 'Present' : 'None');
      } catch (error) {
        console.warn('Could not get ID token:', error);
      }

      console.log('📡 Fetching articles for feed:', feedId);
      
      // Get articles for this specific feed
      const response = await apiService.getArticles({ feedIds: feedId, limit: 50 }, idToken);
      
      console.log('📦 Feed API Response:', response);
      
      if (response && response.success) {
        setArticles(response.articles || []);
        
        // Get feed info from the first article if available
        if (response.articles && response.articles.length > 0 && response.articles[0].feed) {
          setFeed(response.articles[0].feed);
        }
      } else {
        setError('Failed to load feed articles');
      }
    } catch (error) {
      console.error('❌ Error loading feed data:', error);
      setError(error.message);
      showSnackbar('Failed to load feed articles. Please try logging in.', 'error');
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
        {feed ? feed.title : 'Feed View'}
      </Typography>
      
      {feed && (
        <Typography variant="body2" color="textSecondary" sx={{ mb: 3 }}>
          {feed.description}
        </Typography>
      )}
      
      {articles.length === 0 ? (
        <Alert severity="info">
          No articles found for this feed. This might be because you're not logged in or not subscribed to this feed.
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
