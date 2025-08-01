import { createContext, useContext, useReducer } from 'react';

// Create contexts
const FeedsContext = createContext(null);
const FeedsDispatchContext = createContext(null);

// Initial state
const initialState = {
  feeds: [],
  loading: false,
  error: null,
  selectedFeed: null,
};

// Feeds reducer
function feedsReducer(state, action) {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    
    case 'SET_ERROR':
      return { ...state, error: action.payload, loading: false };
    
    case 'SET_FEEDS':
      return { ...state, feeds: action.payload, loading: false, error: null };
    
    case 'ADD_FEED':
      return { 
        ...state, 
        feeds: [...state.feeds, action.payload], 
        loading: false, 
        error: null 
      };
    
    case 'UPDATE_FEED':
      return {
        ...state,
        feeds: state.feeds.map(feed => 
          feed.id === action.payload.id ? action.payload : feed
        ),
        loading: false,
        error: null
      };
    
    case 'DELETE_FEED':
      return {
        ...state,
        feeds: state.feeds.filter(feed => feed.id !== action.payload),
        selectedFeed: state.selectedFeed?.id === action.payload ? null : state.selectedFeed,
        loading: false,
        error: null
      };
    
    case 'SET_SELECTED_FEED':
      return { ...state, selectedFeed: action.payload };
    
    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}

// Provider component
export function FeedsProvider({ children }) {
  const [state, dispatch] = useReducer(feedsReducer, initialState);

  return (
    <FeedsContext.Provider value={state}>
      <FeedsDispatchContext.Provider value={dispatch}>
        {children}
      </FeedsDispatchContext.Provider>
    </FeedsContext.Provider>
  );
}

// Custom hooks for consuming context
export function useFeeds() {
  const context = useContext(FeedsContext);
  if (!context) {
    throw new Error('useFeeds must be used within a FeedsProvider');
  }
  return context;
}

export function useFeedsDispatch() {
  const context = useContext(FeedsDispatchContext);
  if (!context) {
    throw new Error('useFeedsDispatch must be used within a FeedsProvider');
  }
  return context;
}
