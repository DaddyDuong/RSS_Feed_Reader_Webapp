import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActions,
  Button,
  Chip,
  IconButton,
  List,
  ListItem,
  Paper,
  Avatar,
} from '@mui/material';
import {
  RssFeed,
  Article,
  TrendingUp,
  Schedule,
  BookmarkBorder,
  Visibility,
  MoreVert,
} from '@mui/icons-material';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useFeeds } from '../contexts/FeedsContext';
import { useArticles } from '../contexts/ArticlesContext';
import { useUI } from '../contexts/UIContext';
import { apiService } from '../services/api';

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, getIdToken } = useAuth();
  const { feeds } = useFeeds();
  const { articles } = useArticles();
  const { showSnackbar } = useUI();
  
  const [stats, setStats] = useState({
    totalFeeds: 0,
    totalArticles: 0,
    unreadArticles: 0,
    bookmarkedArticles: 0,
  });
  
  const [recentArticles, setRecentArticles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      
      // Get authentication token if user is logged in
      let idToken = null;
      if (user) {
        try {
          idToken = await getIdToken();
        } catch (error) {
          console.warn('Could not get ID token:', error);
        }
      }
      
      // Load recent articles - make this optional if backend isn't ready
      try {
        const articlesResponse = await apiService.getArticles({ limit: 5, sort: 'publishedAt:desc' }, idToken);
        if (articlesResponse && articlesResponse.success) {
          // Handle different response structures
          const articlesData = articlesResponse.articles || 
                              (articlesResponse.data && articlesResponse.data.articles) || 
                              [];
          setRecentArticles(articlesData);
        }
      } catch (error) {
        console.warn('Could not load recent articles from API:', error);
        // Use local data as fallback
        const safeArticles = articles || [];
        const recentLocal = safeArticles.slice(0, 5);
        setRecentArticles(recentLocal);
      }
      
      // Calculate stats from local context data
      const safeArticles = articles || [];
      const unreadCount = safeArticles.filter(article => !article.isRead).length;
      const bookmarkedCount = safeArticles.filter(article => article.isBookmarked).length;
      
      setStats({
        totalFeeds: (feeds || []).length,
        totalArticles: safeArticles.length,
        unreadArticles: unreadCount,
        bookmarkedArticles: bookmarkedCount,
      });
      
    } catch (error) {
      console.error('Error loading dashboard data:', error);
      showSnackbar('Failed to load dashboard data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const StatCard = ({ title, value, icon, color, onClick }) => (
    <Card 
      sx={{ 
        cursor: onClick ? 'pointer' : 'default',
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(255, 255, 255, 0.2)',
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
        transition: 'all 0.2s ease-in-out',
        '&:hover': onClick ? { 
          transform: 'translateY(-4px)', 
          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
        } : {},
        borderRadius: 3,
      }}
      onClick={onClick}
    >
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box>
            <Typography color="textSecondary" gutterBottom variant="subtitle1" sx={{ fontWeight: 500 }}>
              {title}
            </Typography>
            <Typography variant="h3" component="div" sx={{ fontWeight: 700, color: 'primary.main' }}>
              {value}
            </Typography>
          </Box>
          <Avatar 
            sx={{ 
              background: `linear-gradient(135deg, ${color} 0%, ${color}CC 100%)`,
              width: 64, 
              height: 64,
              boxShadow: '0 4px 8px rgba(0, 0, 0, 0.1)',
            }}
          >
            {icon}
          </Avatar>
        </Box>
      </CardContent>
    </Card>
  );

  return (
    <Box>
      {/* Welcome Header */}
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom sx={{ fontWeight: 600 }}>
          Welcome back, {user?.displayName || user?.email?.split('@')[0] || 'User'}!
        </Typography>
        <Typography variant="subtitle1" color="textSecondary">
          Here's what's happening with your RSS feeds today.
        </Typography>
      </Box>

      {/* Stats Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            title="Total Feeds"
            value={stats.totalFeeds}
            icon={<RssFeed />}
            color="primary.main"
            onClick={() => navigate('/feeds')}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            title="Total Articles"
            value={stats.totalArticles}
            icon={<Article />}
            color="success.main"
            onClick={() => navigate('/articles')}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            title="Unread"
            value={stats.unreadArticles}
            icon={<TrendingUp />}
            color="warning.main"
            onClick={() => navigate('/articles?filter=unread')}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            title="Bookmarked"
            value={stats.bookmarkedArticles}
            icon={<BookmarkBorder />}
            color="info.main"
            onClick={() => navigate('/bookmarks')}
          />
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        {/* Recent Articles */}
        <Grid size={{ xs: 12, md: 8 }}>
          <Paper 
            sx={{ 
              p: 3,
              backdropFilter: 'blur(10px)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
              borderRadius: 3,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                Recent Articles
              </Typography>
              <Button 
                variant="outlined" 
                size="small"
                onClick={() => navigate('/articles')}
              >
                View All
              </Button>
            </Box>
            
            {loading ? (
              <Typography>Loading articles...</Typography>
            ) : recentArticles.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <Article sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                <Typography variant="h6" color="textSecondary" gutterBottom>
                  No articles yet
                </Typography>
                <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                  Add some RSS feeds to start reading articles
                </Typography>
                <Button 
                  variant="contained" 
                  onClick={() => navigate('/feeds/add')}
                >
                  Add Your First Feed
                </Button>
              </Box>
            ) : (
              <List>
                {recentArticles.map((article, index) => (
                  <ListItem 
                    key={article.id}
                    divider={index < recentArticles.length - 1}
                    sx={{ 
                      cursor: 'pointer',
                      '&:hover': { bgcolor: 'action.hover' },
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      py: 2,
                    }}
                    onClick={() => navigate(`/articles/${article.id}`)}
                  >
                    <Box sx={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <Box sx={{ flex: 1 }}>
                        <Typography 
                          variant="subtitle1" 
                          sx={{ 
                            fontWeight: article.isRead ? 400 : 600,
                            mb: 1,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {article.title}
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Chip 
                            label={article.feedTitle || 'Unknown Feed'} 
                            size="small" 
                            variant="outlined" 
                          />
                          <Typography variant="caption" color="textSecondary">
                            <Schedule sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'middle' }} />
                            {new Date(article.publishedAt).toLocaleDateString()}
                          </Typography>
                        </Box>
                      </Box>
                      <IconButton edge="end" sx={{ ml: 2 }}>
                        <MoreVert />
                      </IconButton>
                    </Box>
                  </ListItem>
                ))}
              </List>
            )}
          </Paper>
        </Grid>

        {/* Quick Actions */}
        <Grid size={{ xs: 12, md: 4 }}>
          <Paper 
            sx={{ 
              p: 3,
              backdropFilter: 'blur(10px)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
              borderRadius: 3,
            }}
          >
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 3 }}>
              Quick Actions
            </Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Button
                variant="contained"
                startIcon={<RssFeed />}
                fullWidth
                onClick={() => navigate('/feeds/add')}
              >
                Add New Feed
              </Button>
              
              <Button
                variant="outlined"
                startIcon={<Article />}
                fullWidth
                onClick={() => navigate('/articles')}
              >
                Browse Articles
              </Button>
              
              <Button
                variant="outlined"
                startIcon={<BookmarkBorder />}
                fullWidth
                onClick={() => navigate('/bookmarks')}
              >
                View Bookmarks
              </Button>
              
              <Button
                variant="outlined"
                startIcon={<Visibility />}
                fullWidth
                onClick={() => navigate('/search')}
              >
                Search Articles
              </Button>
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
}
