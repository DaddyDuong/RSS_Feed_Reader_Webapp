import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';

// Page imports
import AllArticles from '../pages/AllArticles';
import AddFeed from '../pages/AddFeed';
import FeedView from '../pages/FeedView';
import ArticleView from '../pages/ArticleView';
import Settings from '../pages/Settings';

export default function AppRoutes() {
  return (
    <Routes>
      {/* Default redirect to articles */}
      <Route path="/" element={<Navigate to="/articles" replace />} />
      
      {/* Main application routes */}
      <Route path="/articles" element={
        <ProtectedRoute>
          <AllArticles />
        </ProtectedRoute>
      } />
      
      <Route path="/articles/:articleId" element={
        <ProtectedRoute>
          <ArticleView />
        </ProtectedRoute>
      } />
      
      <Route path="/feeds/add" element={
        <ProtectedRoute>
          <AddFeed />
        </ProtectedRoute>
      } />
      
      <Route path="/feeds/:feedId" element={
        <ProtectedRoute>
          <FeedView />
        </ProtectedRoute>
      } />
      
      <Route path="/settings" element={
        <ProtectedRoute>
          <Settings />
        </ProtectedRoute>
      } />
      
      {/* Catch all route */}
      <Route path="*" element={<Navigate to="/articles" replace />} />
    </Routes>
  );
}
