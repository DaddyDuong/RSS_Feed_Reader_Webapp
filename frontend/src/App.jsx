import { AuthProvider } from './contexts/AuthContext';
import { FeedsProvider } from './contexts/FeedsContext';
import { ArticlesProvider } from './contexts/ArticlesContext';
import { UIProvider } from './contexts/UIContext';
import { useAuth } from './contexts/AuthContext';
import { useState, useEffect } from 'react';
import { BrowserRouter as Router } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import AppRoutes from './components/AppRoutes';
import Login from './components/Login';
import Signup from './components/Signup';
import LoadingSpinner from './components/common/LoadingSpinner';
import { useFeedOperations } from './hooks/useFeedOperations';
import './App.css';
import './components/enhanced-styles.css';

function DataLoader({ children }) {
  const { loadFeeds } = useFeedOperations();
  const { currentUser } = useAuth();

  useEffect(() => {
    console.log('DataLoader: currentUser changed', !!currentUser);
    if (currentUser) {
      console.log('DataLoader: Loading feeds...');
      loadFeeds();
    }
  }, [currentUser, loadFeeds]);

  return children;
}

function AppContent() {
  const { currentUser, loading } = useAuth();
  const [authMode, setAuthMode] = useState('login'); // 'login' or 'signup'

  console.log('🎯 App state:', { currentUser: !!currentUser, loading, authMode });

  if (loading) {
    return <LoadingSpinner message="Initializing application..." />;
  }

  if (!currentUser) {
    return (
      <Router>
        {authMode === 'login' ? (
          <Login onToggleMode={() => setAuthMode('signup')} />
        ) : (
          <Signup onToggleMode={() => setAuthMode('login')} />
        )}
      </Router>
    );
  }

  return (
    <UIProvider>
      <FeedsProvider>
        <ArticlesProvider>
          <DataLoader>
            <AppLayout>
              <AppRoutes />
            </AppLayout>
          </DataLoader>
        </ArticlesProvider>
      </FeedsProvider>  
    </UIProvider>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
