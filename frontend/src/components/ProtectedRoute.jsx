import { useAuth } from '../contexts/AuthContext';
import { Alert, Box, Button } from '@mui/material';

const ProtectedRoute = ({ children }) => {
  const { currentUser, loading, logout } = useAuth();

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="warning" sx={{ mb: 2 }}>
          You need to be logged in to access this page.
        </Alert>
        <Button variant="contained" onClick={() => window.location.href = '/'}>
          Go to Login
        </Button>
      </Box>
    );
  }

  return children;
};

export default ProtectedRoute;
