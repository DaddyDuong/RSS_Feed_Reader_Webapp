import {
  Box,
  Typography,
  TextField,
  Button,
  Paper,
  Alert,
  CircularProgress,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Divider,
  Chip,
} from '@mui/material';
import {
  RssFeed,
  CheckCircle,
  Error,
  Warning,
  ArrowBack,
} from '@mui/icons-material';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useFeedsDispatch } from '../contexts/FeedsContext';
import { useUI } from '../contexts/UIContext';
import { useAuth } from '../contexts/AuthContext';
import { apiService } from '../services/api';

export default function AddFeed() {
  const navigate = useNavigate();
  const dispatch = useFeedsDispatch();
  const { showSnackbar } = useUI();
  const { getIdToken } = useAuth();
  
  const [feedUrl, setFeedUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedInfo, setFeedInfo] = useState(null);
  const [error, setError] = useState('');

  const handleTestFeed = async () => {
    if (!feedUrl.trim()) {
      setError('Please enter a feed URL');
      return;
    }

    setTesting(true);
    setError('');
    setFeedInfo(null);

    try {
      // For RSS testing, we don't necessarily need authentication
      // Try without auth first, then with auth if needed
      let response;
      try {
        response = await apiService.testRssFeed(feedUrl.trim());
      } catch (error) {
        // If the first attempt fails, try with authentication
        console.log('Retrying with authentication...');
        let idToken = null;
        try {
          idToken = await getIdToken();
        } catch (authError) {
          console.warn('Could not get ID token:', authError);
        }
        response = await apiService.testRssFeed(feedUrl.trim(), idToken);
      }
      
      if (response.success && response.isValid && response.feed) {
        setFeedInfo(response.feed);
        setError('');
      } else {
        setError(response.error || response.message || 'Failed to test feed');
      }
    } catch (err) {
      console.error('Error testing feed:', err);
      setError(err.response?.data?.message || 'Failed to test feed. Please check the URL and try again.');
    } finally {
      setTesting(false);
    }
  };

  const handleAddFeed = async () => {
    if (!feedInfo) {
      await handleTestFeed();
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Get authentication token
      let idToken = null;
      try {
        idToken = await getIdToken();
      } catch (error) {
        console.warn('Could not get ID token:', error);
      }

      const response = await apiService.addFeed({ 
        url: feedUrl.trim(),
        parseArticles: true 
      }, idToken);
      
      if (response && response.success && response.feed) {
        // Update feeds context
        dispatch({ type: 'ADD_FEED', payload: response.feed });
        
        showSnackbar(`Successfully added feed: ${response.feed.title}`, 'success');
        
        // Clear the form instead of redirecting
        setFeedUrl('');
        setError('');
        setFeedInfo(null);
      } else {
        setError(response?.message || response?.error || 'Failed to add feed');
      }
    } catch (err) {
      console.error('Error adding feed:', err);
      setError('Failed to add feed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (event) => {
    if (event.key === 'Enter') {
      if (feedInfo) {
        handleAddFeed();
      } else {
        handleTestFeed();
      }
    }
  };

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 4 }}>
        <Button
          startIcon={<ArrowBack />}
          onClick={() => navigate(-1)}
          sx={{ mr: 2 }}
        >
          Back
        </Button>
        <Typography variant="h4" sx={{ fontWeight: 600 }}>
          Add RSS Feed
        </Typography>
      </Box>

      <Paper 
        sx={{ 
          p: 4, 
          maxWidth: 600, 
          mx: 'auto',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(255, 255, 255, 0.2)',
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
        }}
      >
        <Typography variant="h6" gutterBottom>
          Enter RSS Feed URL
        </Typography>
        <Typography variant="body2" color="textSecondary" sx={{ mb: 3 }}>
          Enter the URL of an RSS feed you'd like to subscribe to. We'll test it first to make sure it's valid.
        </Typography>

        {/* URL Input */}
        <TextField
          fullWidth
          label="RSS Feed URL"
          placeholder="https://example.com/feed.xml"
          value={feedUrl}
          onChange={(e) => {
            setFeedUrl(e.target.value);
            setFeedInfo(null);
            setError('');
          }}
          onKeyPress={handleKeyPress}
          error={!!error}
          helperText={error}
          sx={{ mb: 3 }}
          disabled={loading || testing}
        />

        {/* Error Display */}
        {error && (
          <Alert 
            severity="error" 
            sx={{ 
              mb: 3,
              background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1) 0%, rgba(220, 38, 38, 0.05) 100%)',
              borderLeft: '4px solid #ef4444',
              borderRadius: 2,
            }}
          >
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {error}
            </Typography>
          </Alert>
        )}

        {/* Action Buttons */}
        <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
          <Button
            variant="outlined"
            onClick={handleTestFeed}
            disabled={!feedUrl.trim() || testing || loading}
            startIcon={testing ? <CircularProgress size={20} /> : <RssFeed />}
          >
            {testing ? 'Testing...' : 'Test Feed'}
          </Button>
          
          {feedInfo && (
            <Button
              variant="contained"
              onClick={handleAddFeed}
              disabled={loading}
              startIcon={loading ? <CircularProgress size={20} /> : <CheckCircle />}
            >
              {loading ? 'Adding...' : 'Add Feed'}
            </Button>
          )}
        </Box>

        {/* Feed Information */}
        {feedInfo && (
          <Box>
            <Alert 
              severity="success" 
              sx={{ 
                mb: 3,
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(5, 150, 105, 0.05) 100%)',
                borderLeft: '4px solid #10b981',
                borderRadius: 2,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CheckCircle sx={{ color: '#10b981' }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  ✨ Feed looks good! Here's what we found:
                </Typography>
              </Box>
            </Alert>

            <Paper 
              variant="outlined" 
              sx={{ 
                p: 3,
                backdropFilter: 'blur(10px)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                transition: 'all 0.2s ease-in-out',
                '&:hover': {
                  transform: 'translateY(-2px)',
                  boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                }
              }}
            >
              <Typography variant="h6" gutterBottom>
                {feedInfo.title}
              </Typography>
              
              {feedInfo.description && (
                <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                  {feedInfo.description}
                </Typography>
              )}

              <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                <Chip 
                  label={`${feedInfo.itemCount || 0} articles`} 
                  size="small" 
                  color="primary" 
                />
                {feedInfo.language && (
                  <Chip 
                    label={feedInfo.language.toUpperCase()} 
                    size="small" 
                    variant="outlined" 
                  />
                )}
                {feedInfo.category && (
                  <Chip 
                    label={feedInfo.category} 
                    size="small" 
                    variant="outlined" 
                  />
                )}
              </Box>

              {feedInfo.link && (
                <Typography variant="caption" color="textSecondary">
                  Website: {feedInfo.link}
                </Typography>
              )}
            </Paper>

            {/* Recent Articles Preview */}
            {feedInfo.items && feedInfo.items.length > 0 && (
              <Box sx={{ mt: 3 }}>
                <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 600 }}>
                  Recent Articles
                </Typography>
                <Paper variant="outlined">
                  <List dense>
                    {feedInfo.items.slice(0, 5).map((item, index) => (
                      <Box key={index}>
                        <ListItem>
                          <ListItemIcon>
                            <RssFeed color="primary" />
                          </ListItemIcon>
                          <ListItemText
                            primary={item.title}
                            secondary={
                              item.pubDate ? 
                                new Date(item.pubDate).toLocaleDateString() : 
                                'No date'
                            }
                            primaryTypographyProps={{
                              variant: 'body2',
                              noWrap: true,
                            }}
                          />
                        </ListItem>
                        {index < Math.min(feedInfo.items.length, 5) - 1 && <Divider />}
                      </Box>
                    ))}
                  </List>
                </Paper>
              </Box>
            )}
          </Box>
        )}

        {/* Common RSS Feed Examples */}
        <Box sx={{ mt: 4 }}>
          <Typography variant="subtitle2" gutterBottom>
            Popular RSS Feeds to Try:
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {[
              { name: 'BBC News', url: 'http://feeds.bbci.co.uk/news/rss.xml' },
              { name: 'TechCrunch', url: 'https://techcrunch.com/feed/' },
              { name: 'The Guardian', url: 'https://www.theguardian.com/rss' },
            ].map((example) => (
              <Paper
                key={example.name}
                component="button"
                onClick={() => setFeedUrl(example.url)}
                sx={{
                  p: 2,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2,
                  textAlign: 'left',
                  background: (theme) => theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.03)',
                  border: '1px solid transparent',
                  transition: 'all 0.2s ease-in-out',
                  '&:hover': {
                    transform: 'translateY(-2px)',
                    borderColor: (theme) => theme.palette.primary.main,
                    background: (theme) => theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
                  },
                }}
              >
                <RssFeed fontSize="small" color="action" />
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {example.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {example.url}
                  </Typography>
                </Box>
              </Paper>
            ))}
          </Box>
        </Box>
      </Paper>
    </Box>
  );
}
