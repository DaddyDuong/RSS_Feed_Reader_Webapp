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
  Button,
} from '@mui/material';
import {
  BookmarkBorder,
  Bookmark,
  Visibility,
  Schedule,
} from '@mui/icons-material';
import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useUI } from '../contexts/UIContext';
import { apiService } from '../services/api';
import AuthDebugPanel from '../components/AuthDebugPanel';

export default function Bookmarks() {
  const [bookmarkedArticles, setBookmarkedArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { currentUser, getIdToken } = useAuth();
  const { showSnackbar } = useUI();

  useEffect(() => {
    loadBookmarkedArticles();
  }, []);

  const loadBookmarkedArticles = async (retryWithRefresh = false) => {
    try {
      setLoading(true);
      setError(null);

      console.log('🔍 Loading bookmarked articles...');
      console.log('👤 Current user:', currentUser?.uid, currentUser?.email);

      // Since we're in a protected route, currentUser should exist
      if (!currentUser) {
        console.log('❌ No current user found');
        setError('Authentication required. Please refresh the page.');
        return;
      }

      const idToken = await getIdToken(retryWithRefresh);
      console.log('🔑 ID Token obtained:', idToken ? 'Yes' : 'No');
      
      if (!idToken) {
        console.log('❌ Failed to get ID token');
        setError('Unable to authenticate. Please try logging out and back in.');
        return;
      }

      console.log('📡 Making API request to get bookmarks...');
      const response = await apiService.getBookmarks(idToken, {
        limit: 20,
        orderBy: 'publishedAt',
        orderDirection: 'desc'
      });

      console.log('📋 API response:', response);

      if (response && response.success) {
        console.log('✅ Successfully loaded bookmarks:', response.articles?.length || 0);
        setBookmarkedArticles(response.articles || []);
      } else {
        console.log('❌ API response not successful:', response);
        setError('Failed to load bookmarked articles');
      }
    } catch (error) {
      console.error('❌ Error loading bookmarked articles:', error);
      
      // If authentication failed and we haven't tried refreshing the token yet, try once more
      if ((error.message.includes('Authentication failed') || error.message.includes('Unauthorized')) && !retryWithRefresh) {
        console.log('🔄 Retrying with token refresh...');
        await loadBookmarkedArticles(true);
        return;
      }
      
      if (error.message.includes('Authentication failed') || error.message.includes('Unauthorized')) {
        setError('Authentication expired. Please refresh the page or log out and back in.');
      } else {
        setError(error.message);
        showSnackbar('Failed to load bookmarked articles', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const runMigration = async () => {
    try {
      const idToken = await getIdToken();
      const response = await fetch('http://localhost:3002/api/admin/migrate-bookmarks', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${idToken}`,
          'Content-Type': 'application/json'
        }
      });
      
      const result = await response.json();
      console.log('Migration result:', result);
      
      if (result.success) {
        showSnackbar(`Migration successful: ${result.message}`, 'success');
        // Reload bookmarks after migration
        await loadBookmarkedArticles();
      } else {
        showSnackbar(`Migration failed: ${result.error}`, 'error');
      }
    } catch (error) {
      console.error('Migration error:', error);
      showSnackbar('Migration failed', 'error');
    }
  };

  const handleArticleClick = async (article) => {
    try {
      // Mark article as read if it's not already read
      if (!article.isRead) {
        const idToken = await getIdToken();
        await apiService.markArticleRead(article.id, true, idToken);
        
        // Update local state to reflect the read status
        setBookmarkedArticles(prev => prev.map(a => 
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

  const handleToggleBookmark = async (articleId) => {
    try {
      // Find the article to get its current bookmark state
      const article = bookmarkedArticles.find(a => a.id === articleId);
      if (!article) return;

      const newBookmarkState = !article.isBookmarked;
      const idToken = await getIdToken();
      await apiService.toggleBookmark(articleId, newBookmarkState, idToken);
      
      // If unbookmarking, remove from the list
      if (!newBookmarkState) {
        setBookmarkedArticles(prev => prev.filter(a => a.id !== articleId));
        showSnackbar('Bookmark removed', 'success');
      } else {
        // If bookmarking (shouldn't happen in this view, but just in case)
        setBookmarkedArticles(prev => prev.map(a => 
          a.id === articleId 
            ? { ...a, isBookmarked: newBookmarkState }
            : a
        ));
        showSnackbar('Bookmark updated', 'success');
      }
    } catch (error) {
      showSnackbar('Failed to toggle bookmark', 'error');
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
        <Typography variant="h4" sx={{ fontWeight: 600, mb: 2 }}>
          Bookmarks
        </Typography>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
        <Button 
          variant="contained" 
          onClick={() => loadBookmarkedArticles(false)}
          sx={{ mr: 2 }}
        >
          Retry
        </Button>
        <Button 
          variant="outlined" 
          onClick={() => loadBookmarkedArticles(true)}
        >
          Retry with Token Refresh
        </Button>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 600, mb: 2 }}>
        Bookmarks
      </Typography>
      
      {/* Debug Migration Button */}
      <Box sx={{ mb: 2 }}>
        <Button 
          variant="outlined" 
          color="secondary" 
          onClick={runMigration}
          sx={{ mr: 2 }}
        >
          🔄 Migrate Old Bookmarks
        </Button>
        <Button 
          variant="contained" 
          onClick={() => loadBookmarkedArticles(false)}
        >
          🔃 Refresh Bookmarks
        </Button>
      </Box>
      
      {bookmarkedArticles.length === 0 ? (
        <Alert severity="info">
          No bookmarked articles found. Start bookmarking articles you want to read later!
        </Alert>
      ) : (
        <Paper elevation={1}>
          <List>
            {bookmarkedArticles.map((article, index) => (
              <ListItem
                key={article.id}
                divider={index < bookmarkedArticles.length - 1}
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
                  <IconButton
                    edge="end"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleBookmark(article.id);
                    }}
                    color={article.isBookmarked ? 'primary' : 'default'}
                    sx={{ ml: 2 }}
                    title="Remove bookmark"
                  >
                    {article.isBookmarked ? <Bookmark /> : <BookmarkBorder />}
                  </IconButton>
                </Box>
              </ListItem>
            ))}
          </List>
        </Paper>
      )}
    </Box>
  );
}
