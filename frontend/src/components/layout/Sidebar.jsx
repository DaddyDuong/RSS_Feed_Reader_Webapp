import {
  Drawer,
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  Typography,
  Fab,
  Chip,
  IconButton,
  Tooltip,
} from '@mui/material';
import {
  RssFeed,
  Article,
  Add,
  Refresh,
  Delete,
} from '@mui/icons-material';
import { useLocation, useNavigate } from 'react-router-dom';
import { useUI } from '../../contexts/UIContext';
import { useFeeds } from '../../contexts/FeedsContext';
import { useFeedOperations } from '../../hooks/useFeedOperations';
import { useState } from 'react';

const drawerWidth = 280;

const menuItems = [
  { text: 'All Articles', icon: <Article />, path: '/articles' },
];

export default function Sidebar() {
  const { sidebarOpen, closeSidebar, showSnackbar } = useUI();
  const { feeds, loading } = useFeeds();
  const { refreshAllFeeds, deleteFeed } = useFeedOperations();
  const [refreshing, setRefreshing] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar(); // Close sidebar on mobile after navigation
  };

  const handleRefreshFeeds = async () => {
    console.log('Refreshing feeds...');
    setRefreshing(true);
    
    try {
      const result = await refreshAllFeeds(feeds);
      
      if (result.success) {
        showSnackbar(result.message || 'All feeds refreshed successfully', 'success');
        
        // Emit custom event to notify components that articles should be refreshed
        if (result.shouldRefreshArticles) {
          console.log('🔄 Broadcasting articles refresh event...');
          window.dispatchEvent(new CustomEvent('articles-should-refresh', {
            detail: { reason: 'feeds-refreshed', summary: result.summary }
          }));
        }
      } else {
        showSnackbar(result.error || 'Failed to refresh feeds', 'error');
      }
    } catch (error) {
      console.error('Error refreshing feeds:', error);
      showSnackbar('Failed to refresh feeds', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const handleDeleteFeed = async (feedId, feedTitle, event) => {
    event.stopPropagation(); // Prevent navigation when clicking delete
    
    if (!window.confirm(`Are you sure you want to delete "${feedTitle}"?`)) {
      return;
    }

    try {
      const result = await deleteFeed(feedId);
      
      if (result.success) {
        showSnackbar(result.message || 'Feed deleted successfully', 'success');
      } else {
        showSnackbar(result.error || 'Failed to delete feed', 'error');
      }
    } catch (error) {
      console.error('Error deleting feed:', error);
      showSnackbar('Failed to delete feed', 'error');
    }
  };

  const drawer = (
    <Box sx={{ overflow: 'auto', height: '100%' }}>
      {/* Add Feed Button */}
      <Box sx={{ p: 2 }}>
        <Fab
          variant="extended"
          color="primary"
          onClick={() => handleNavigation('/feeds/add')}
          sx={{ 
            width: '100%',
            justifyContent: 'flex-start',
            '& .MuiSvgIcon-root': { mr: 1 }
          }}
        >
          <Add />
          Add Feed
        </Fab>
      </Box>

      <Divider />

      {/* Main Navigation */}
      <List>
        {menuItems.map((item) => (
          <ListItem key={item.text} disablePadding>
            <ListItemButton
              selected={location.pathname === item.path}
              onClick={() => handleNavigation(item.path)}
            >
              <ListItemIcon>{item.icon}</ListItemIcon>
              <ListItemText primary={item.text} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>

      <Divider />

      {/* Feeds Section */}
      <Box sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h6" sx={{ fontWeight: 600 }}>
          Feeds
        </Typography>
        <Box>
          <Chip 
            label={feeds.length} 
            size="small" 
            color="primary" 
            variant="outlined" 
          />
          <Tooltip title="Refresh all feeds">
            <span>
              <IconButton
                size="small"
                onClick={handleRefreshFeeds}
                disabled={refreshing || loading || feeds.length === 0}
                sx={{ ml: 1 }}
              >
                <Refresh 
                  fontSize="small" 
                  sx={{ 
                    animation: refreshing ? 'spin 1s linear infinite' : 'none',
                    '@keyframes spin': {
                      '0%': {
                        transform: 'rotate(0deg)',
                      },
                      '100%': {
                        transform: 'rotate(360deg)',
                      },
                    },
                  }} 
                />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      </Box>

      {/* Feed List */}
      <List dense>
        {feeds.length === 0 ? (
          <ListItem>
            <ListItemText 
              primary="No feeds yet" 
              secondary="Add your first RSS feed to get started"
              sx={{ 
                textAlign: 'center',
                '& .MuiListItemText-primary': { color: 'text.secondary' }
              }}
            />
          </ListItem>
        ) : (
          feeds.map((feed) => (
            <ListItem 
              key={feed.id} 
              disablePadding
              secondaryAction={
                <IconButton
                  edge="end"
                  aria-label="delete"
                  size="small"
                  onClick={(event) => handleDeleteFeed(feed.id, feed.title, event)}
                  sx={{ 
                    color: 'text.secondary',
                    '&:hover': { color: 'error.main' }
                  }}
                >
                  <Delete fontSize="small" />
                </IconButton>
              }
            >
              <ListItemButton
                selected={location.pathname === `/feeds/${feed.id}`}
                onClick={() => handleNavigation(`/feeds/${feed.id}`)}
                sx={{ pl: 3, pr: 6 }} // Add right padding to make room for delete button
              >
                <ListItemIcon>
                  <RssFeed fontSize="small" />
                </ListItemIcon>
                <ListItemText 
                  primary={feed.title}
                  secondary={`${feed.articleCount || 0} articles`}
                  primaryTypographyProps={{
                    variant: 'body2',
                    noWrap: true,
                  }}
                  secondaryTypographyProps={{
                    variant: 'caption',
                  }}
                />
              </ListItemButton>
            </ListItem>
          ))
        )}
      </List>
    </Box>
  );

  return (
    <Box
      component="nav"
      sx={{ width: { sm: drawerWidth }, flexShrink: { sm: 0 } }}
    >
      {/* Mobile drawer */}
      <Drawer
        variant="temporary"
        open={sidebarOpen}
        onClose={closeSidebar}
        ModalProps={{
          keepMounted: true, // Better open performance on mobile.
        }}
        sx={{
          display: { xs: 'block', sm: 'none' },
          '& .MuiDrawer-paper': {
            boxSizing: 'border-box',
            width: drawerWidth,
            mt: 8, // Account for AppBar height
          },
        }}
      >
        {drawer}
      </Drawer>

      {/* Desktop drawer */}
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: 'none', sm: 'block' },
          '& .MuiDrawer-paper': {
            boxSizing: 'border-box',
            width: drawerWidth,
            mt: 8, // Account for AppBar height
          },
        }}
        open
      >
        {drawer}
      </Drawer>
    </Box>
  );
}
