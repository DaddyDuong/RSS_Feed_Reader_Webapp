import { createContext, useContext, useReducer } from 'react';

// Create contexts
const ArticlesContext = createContext(null);
const ArticlesDispatchContext = createContext(null);

// Initial state
const initialState = {
  articles: [],
  loading: false,
  error: null,
  filters: {
    feedId: null,
    isRead: null,
  },
  pagination: {
    currentPage: 1,
    totalPages: 1,
    totalItems: 0,
    itemsPerPage: 20,
  },
};

// Articles reducer
function articlesReducer(state, action) {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    
    case 'SET_ERROR':
      return { ...state, error: action.payload, loading: false };
    
    case 'SET_ARTICLES':
      return { 
        ...state, 
        articles: action.payload, 
        loading: false, 
        error: null 
      };
    
    case 'ADD_ARTICLES':
      return {
        ...state,
        articles: [...state.articles, ...action.payload],
        loading: false,
        error: null
      };
    
    case 'UPDATE_ARTICLE':
      return {
        ...state,
        articles: state.articles.map(article => 
          article.id === action.payload.id ? action.payload : article
        ),
        loading: false,
        error: null
      };
    
    case 'MARK_AS_READ':
      return {
        ...state,
        articles: state.articles.map(article => 
          article.id === action.payload ? { ...article, isRead: true } : article
        )
      };
    
    case 'REMOVE_ARTICLES_BY_FEED':
      return {
        ...state,
        articles: state.articles.filter(article => article.feedId !== action.payload)
      };
    
    case 'SET_FILTERS':
      return { ...state, filters: { ...state.filters, ...action.payload } };
    
    case 'SET_PAGINATION':
      return { ...state, pagination: { ...state.pagination, ...action.payload } };
    
    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}

// Provider component
export function ArticlesProvider({ children }) {
  const [state, dispatch] = useReducer(articlesReducer, initialState);

  return (
    <ArticlesContext.Provider value={state}>
      <ArticlesDispatchContext.Provider value={dispatch}>
        {children}
      </ArticlesDispatchContext.Provider>
    </ArticlesContext.Provider>
  );
}

// Custom hooks for consuming context
export function useArticles() {
  const context = useContext(ArticlesContext);
  if (!context) {
    throw new Error('useArticles must be used within an ArticlesProvider');
  }
  return context;
}

export function useArticlesDispatch() {
  const context = useContext(ArticlesDispatchContext);
  if (!context) {
    throw new Error('useArticlesDispatch must be used within an ArticlesProvider');
  }
  return context;
}
