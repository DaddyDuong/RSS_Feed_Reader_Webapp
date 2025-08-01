import { useState, useCallback } from 'react';
import { apiService } from '../services/api';
import { useFeedsDispatch } from '../contexts/FeedsContext';
import { useArticlesDispatch } from '../contexts/ArticlesContext';
import { useAuth } from '../contexts/AuthContext';
import { useUI } from '../contexts/UIContext';

export function useFeedOperations() {
  const dispatch = useFeedsDispatch();
  const articlesDispatch = useArticlesDispatch();
  const { getIdToken } = useAuth();
  const { showSnackbar } = useUI();
  const [loading, setLoading] = useState(false);

  const loadFeeds = useCallback(async () => {
    try {
      console.log('🔄 Loading feeds...');
      setLoading(true);
      dispatch({ type: 'SET_LOADING', payload: true });
      
      // Get authentication token (optional for feeds)
      let idToken = null;
      try {
        idToken = await getIdToken();
        console.log('✅ Got ID token:', !!idToken);
      } catch (error) {
        console.warn('Could not get ID token, proceeding without auth:', error);
      }

      console.log('📡 Making API request to get feeds...');
      const response = await apiService.getFeeds(idToken);
      console.log('📡 API response:', response);
      
      if (response.success && response.feeds) {
        console.log(`✅ Loaded ${response.feeds.length} feeds`);
        dispatch({ type: 'SET_FEEDS', payload: response.feeds });
      } else {
        console.error('❌ Failed to load feeds:', response.error);
        dispatch({ type: 'SET_ERROR', payload: response.error || 'Failed to load feeds' });
      }
    } catch (error) {
      console.error('❌ Error loading feeds:', error);
      dispatch({ type: 'SET_ERROR', payload: error.message });
    } finally {
      setLoading(false);
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  }, [dispatch, getIdToken, setLoading]);

  const refreshAllFeeds = useCallback(async (feeds) => {
    try {
      console.log('🔄 Refreshing all feeds...', feeds?.length);
      setLoading(true);
      dispatch({ type: 'SET_LOADING', payload: true });
      
      // Get authentication token (required for refresh)
      let idToken = null;
      try {
        idToken = await getIdToken();
        console.log('✅ Got ID token for refresh:', !!idToken);
      } catch (error) {
        console.error('❌ Could not get ID token for refresh:', error);
        dispatch({ type: 'SET_LOADING', payload: false });
        return { success: false, error: 'Authentication required for refresh' };
      }

      // Get all feed IDs
      const feedIds = feeds.map(feed => feed.id);
      console.log('📋 Feed IDs to refresh:', feedIds);
      
      if (feedIds.length === 0) {
        console.log('⚠️ No feeds to refresh');
        dispatch({ type: 'SET_LOADING', payload: false });
        return { success: true, message: 'No feeds to refresh' };
      }

      console.log('📡 Making bulk refresh API request...');
      const response = await apiService.refreshFeeds(feedIds, idToken);
      console.log('📡 Bulk refresh response:', response);
      
      if (response.success) {
        // Reload feeds to get updated data
        console.log('🔄 Reloading feeds after refresh...');
        await loadFeeds();
        
        // Also trigger articles refresh to show newly fetched articles
        console.log('🔄 Triggering articles refresh after feed refresh...');
        articlesDispatch({ type: 'SET_LOADING', payload: true });
        
        // Clear current articles to force a fresh load
        articlesDispatch({ type: 'SET_ARTICLES', payload: [] });
        
        return {
          success: true,
          message: response.message,
          summary: response.summary,
          shouldRefreshArticles: true // Flag to indicate articles should be refreshed
        };
      } else {
        console.error('❌ Failed to refresh feeds:', response.error);
        dispatch({ type: 'SET_ERROR', payload: response.error || 'Failed to refresh feeds' });
        return { success: false, error: response.error };
      }
    } catch (error) {
      console.error('❌ Error refreshing feeds:', error);
      dispatch({ type: 'SET_ERROR', payload: error.message });
      return { success: false, error: error.message };
    } finally {
      setLoading(false);
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  }, [dispatch, getIdToken, setLoading, loadFeeds]);

  const deleteFeed = useCallback(async (feedId) => {
    try {
      console.log('🗑️ Deleting feed:', feedId);
      setLoading(true);
      dispatch({ type: 'SET_LOADING', payload: true });
      
      // Get authentication token (optional for delete)
      let idToken = null;
      try {
        idToken = await getIdToken();
        console.log('✅ Got ID token for delete:', !!idToken);
      } catch (error) {
        console.warn('Could not get ID token for delete, proceeding without auth:', error);
      }

      console.log('📡 Making delete API request...');
      const response = await apiService.deleteFeed(feedId, idToken);
      console.log('📡 Delete response:', response);
      
      if (response.success) {
        console.log('✅ Feed deleted successfully');
        
        // Remove feed from feeds context
        dispatch({ type: 'DELETE_FEED', payload: feedId });
        
        // Note: We DON'T remove articles from ArticlesContext because
        // "All Articles" should show articles from all feeds, including deleted ones
        // Instead, we could trigger a refresh of articles to update feed info
        // This will show deleted feed articles with "Deleted Feed" as the feed name
        
        return { success: true, message: 'Feed deleted successfully' };
      } else {
        console.error('❌ Failed to delete feed:', response.error);
        dispatch({ type: 'SET_ERROR', payload: response.error || 'Failed to delete feed' });
        return { success: false, error: response.error };
      }
    } catch (error) {
      console.error('❌ Error deleting feed:', error);
      dispatch({ type: 'SET_ERROR', payload: error.message });
      return { success: false, error: error.message };
    } finally {
      setLoading(false);
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  }, [dispatch, articlesDispatch, getIdToken, setLoading]);

  return {
    loading,
    loadFeeds,
    refreshAllFeeds,
    deleteFeed
  };
}
