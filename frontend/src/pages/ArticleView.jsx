import { Box, Typography, CircularProgress, Alert, Paper, Chip, IconButton, Button } from '@mui/material';
import { OpenInNew, Schedule } from '@mui/icons-material';
import { useParams } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useUI } from '../contexts/UIContext';
import { apiService } from '../services/api';

export default function ArticleView() {
  const { articleId } = useParams();
  const { getIdToken } = useAuth();
  const { showSnackbar } = useUI();
  
  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadArticle();
  }, [articleId]);

  const loadArticle = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Get authentication token
      let idToken = null;
      try {
        idToken = await getIdToken();
      } catch (error) {
        console.warn('Could not get ID token:', error);
      }

      // Get the article
      const response = await apiService.getArticle(articleId, idToken);
      
      if (response && response.success) {
        setArticle(response.article);
        
        // Mark article as read if it's not already read
        if (response.article && !response.article.isRead) {
          try {
            await apiService.markArticleRead(articleId, true, idToken);
            setArticle(prev => ({ ...prev, isRead: true }));
          } catch (error) {
            console.error('Failed to mark article as read:', error);
          }
        }
      } else {
        setError('Article not found');
      }
    } catch (error) {
      console.error('Error loading article:', error);
      setError(error.message);
    } finally {
      setLoading(false);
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

  if (!article) {
    return (
      <Box>
        <Alert severity="info">
          Article not found.
        </Alert>
      </Box>
    );
  }
  
  return (
    <Box>
      <Paper elevation={1} sx={{ p: 3 }}>
        {/* Article Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 3 }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h4" sx={{ fontWeight: 600, mb: 2 }}>
              {article.title}
            </Typography>
            
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 2 }}>
              {article.feed && (
                <Chip
                  label={article.feed.title || 'Unknown Feed'}
                  size="small"
                  variant="outlined"
                />
              )}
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
            </Box>
          </Box>
          
          <Box sx={{ display: 'flex', gap: 1 }}>
            {article.link && (
              <IconButton
                onClick={() => window.open(article.link, '_blank', 'noopener,noreferrer')}
                title="Open original article"
              >
                <OpenInNew />
              </IconButton>
            )}
          </Box>
        </Box>

        {/* Article Content */}
        <Box>
          {article.description && (
            <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
              {article.description}
            </Typography>
          )}
          
          {article.content ? (
            <Typography variant="body1" sx={{ lineHeight: 1.8 }}>
              {article.content}
            </Typography>
          ) : (
            <Box>
              <Typography variant="body1" sx={{ mb: 2 }}>
                Content is not available. Click the link below to read the full article on the original website.
              </Typography>
              {article.link && (
                <Button
                  variant="contained"
                  startIcon={<OpenInNew />}
                  onClick={() => window.open(article.link, '_blank', 'noopener,noreferrer')}
                >
                  Read Full Article
                </Button>
              )}
            </Box>
          )}
        </Box>
      </Paper>
    </Box>
  );
}
