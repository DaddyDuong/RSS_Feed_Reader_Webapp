import { useState, useEffect } from 'react';
import { useFeedsDispatch } from '../contexts/FeedsContext';
import { useUI } from '../contexts/UIContext';
import { apiService } from '../services/api';

export function useFeeds() {
  const dispatch = useFeedsDispatch();
  const { showSnackbar } = useUI();
  const [loading, setLoading] = useState(false);

  const loadFeeds = async () => {
    try {
      setLoading(true);
      dispatch({ type: 'SET_LOADING', payload: true });
      
      const response = await apiService.getFeeds();
      
      if (response.success) {
        dispatch({ type: 'SET_FEEDS', payload: response.feeds || [] });
      } else {
        dispatch({ type: 'SET_ERROR', payload: response.message });
        showSnackbar('Failed to load feeds', 'error');
      }
    } catch (error) {
      console.error('Error loading feeds:', error);
      dispatch({ type: 'SET_ERROR', payload: error.message });
      showSnackbar('Failed to load feeds', 'error');
    } finally {
      setLoading(false);
    }
  };

  const addFeed = async (feedData) => {
    try {
      setLoading(true);
      dispatch({ type: 'SET_LOADING', payload: true });
      
      const response = await apiService.addFeed(feedData);
      
      if (response.success) {
        dispatch({ type: 'ADD_FEED', payload: response.feed });
        showSnackbar(`Successfully added feed: ${response.feed.title}`, 'success');
        return response.feed;
      } else {
        dispatch({ type: 'SET_ERROR', payload: response.message });
        showSnackbar(response.message || 'Failed to add feed', 'error');
        throw new Error(response.message);
      }
    } catch (error) {
      console.error('Error adding feed:', error);
      dispatch({ type: 'SET_ERROR', payload: error.message });
      showSnackbar(error.response?.data?.message || 'Failed to add feed', 'error');
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const deleteFeed = async (feedId, idToken) => {
    try {
      setLoading(true);
      dispatch({ type: 'SET_LOADING', payload: true });
      
      const response = await apiService.deleteFeed(feedId, idToken);
      
      if (response.success) {
        dispatch({ type: 'DELETE_FEED', payload: feedId });
        showSnackbar('Feed deleted successfully', 'success');
      } else {
        dispatch({ type: 'SET_ERROR', payload: response.message });
        showSnackbar(response.message || 'Failed to delete feed', 'error');
        throw new Error(response.message);
      }
    } catch (error) {
      console.error('Error deleting feed:', error);
      dispatch({ type: 'SET_ERROR', payload: error.message });
      showSnackbar(error.response?.data?.message || 'Failed to delete feed', 'error');
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const refreshFeed = async (feedId, idToken) => {
    try {
      setLoading(true);
      
      const response = await apiService.refreshFeed(feedId, idToken);
      
      if (response.success) {
        dispatch({ type: 'UPDATE_FEED', payload: response.feed });
        showSnackbar('Feed refreshed successfully', 'success');
        return response;
      } else {
        showSnackbar(response.message || 'Failed to refresh feed', 'error');
        throw new Error(response.message);
      }
    } catch (error) {
      console.error('Error refreshing feed:', error);
      showSnackbar(error.response?.data?.message || 'Failed to refresh feed', 'error');
      throw error;
    } finally {
      setLoading(false);
    }
  };

  return {
    loading,
    loadFeeds,
    addFeed,
    deleteFeed,
    refreshFeed,
  };
}
