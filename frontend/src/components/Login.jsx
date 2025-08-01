import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import './Auth.css';

const Login = ({ onToggleMode }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authenticationInProgress, setAuthenticationInProgress] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});
  const { signin, signInWithGoogle, error, setError, clearError, currentUser } = useAuth();

  // Real-time validation
  useEffect(() => {
    const errors = {};
    
    if (touched.email && email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        errors.email = 'Please enter a valid email address';
      }
    } else if (touched.email && !email) {
      errors.email = 'Email is required';
    }
    
    if (touched.password && password) {
      if (password.length < 6) {
        errors.password = 'Password must be at least 6 characters';
      }
    } else if (touched.password && !password) {
      errors.password = 'Password is required';
    }
    
    setFieldErrors(errors);
  }, [email, password, touched]);

  const handleBlur = (field) => {
    setTouched(prev => ({
      ...prev,
      [field]: true
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Mark fields as touched for validation
    setTouched({
      email: true,
      password: true
    });

    // Check for empty fields
    if (!email.trim() || !password) {
      setError('Please fill in all fields');
      return;
    }

    // Check for validation errors
    const errors = {};
    
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      errors.email = 'Please enter a valid email address';
    }
    
    if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError('Please fix the errors below');
      return;
    }

    try {
      setLoading(true);
      setAuthenticationInProgress(true);
      clearError();

      // Add a timeout for authentication
      const authPromise = signin(email, password);
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Authentication is taking longer than expected. Please try again.')), 15000);
      });

      await Promise.race([authPromise, timeoutPromise]);
      // Don't set loading to false here - let the auth state change handle the transition
    } catch (error) {
      console.error('Login failed:', error);
      setLoading(false);
      setAuthenticationInProgress(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {      
      setGoogleLoading(true);
      setAuthenticationInProgress(true);
      clearError();

      // Call Google sign-in directly without timeout race
      await signInWithGoogle();
      // Don't set loading to false here - let the auth state change handle the transition
    } catch (error) {
      console.error('Google sign-in failed:', error);
      if (error.code === 'auth/popup-blocked') {
        setError('Popup was blocked by browser. Please allow popups or try email/password sign-in.');
      } else if (error.code === 'auth/popup-closed-by-user') {
        setError('Sign-in was cancelled. Please try again.');
      } else {
        setError(`Google sign-in failed: ${error.message}`);
      }
      setGoogleLoading(false);
      setAuthenticationInProgress(false);
    }
  };  // Reset loading states when user authentication is detected
  useEffect(() => {
    if (currentUser && authenticationInProgress) {
      setLoading(false);
      setGoogleLoading(false);
      setAuthenticationInProgress(false);
    }
  }, [currentUser, authenticationInProgress]);

  // Add a fallback timeout for authentication progress
  useEffect(() => {
    if (authenticationInProgress) {
      const fallbackTimeout = setTimeout(() => {
        if (authenticationInProgress && !currentUser) {
          console.warn('Authentication timeout - resetting state');
          setLoading(false);
          setGoogleLoading(false);
          setAuthenticationInProgress(false);
          setError('Authentication timed out. Please try again.');
        }
      }, 20000); // 20 second fallback

      return () => clearTimeout(fallbackTimeout);
    }
  }, [authenticationInProgress, currentUser]);

  // Don't render the form if authentication is in progress to prevent flash
  if (authenticationInProgress) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <div className="auth-header">
            <h2>Signing In...</h2>
            <p>Please wait while we sign you in</p>
          </div>
          <div style={{ textAlign: 'center', padding: '2rem' }}>
            <div className="loading-spinner" style={{ 
              width: '40px', 
              height: '40px', 
              border: '4px solid #f3f3f3', 
              borderTop: '4px solid #667eea', 
              borderRadius: '50%', 
              animation: 'spin 1s linear infinite',
              margin: '0 auto'
            }}></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <h2>Welcome Back</h2>
          <p>Sign in to your RSS Reader account</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {error && (
            <div className="error-message">
              {error}
            </div>
          )}

          <div className={`form-group ${fieldErrors.email ? 'error' : ''} ${touched.email && !fieldErrors.email && email ? 'success' : ''}`}>
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => handleBlur('email')}
              placeholder="Enter your email"
              required
              aria-describedby={fieldErrors.email ? 'email-error' : undefined}
            />
            <div className={`input-feedback ${fieldErrors.email ? 'error' : 'success'}`}>
              {fieldErrors.email || (touched.email && email && !fieldErrors.email ? '✓ Valid email' : '')}
            </div>
          </div>

          <div className={`form-group ${fieldErrors.password ? 'error' : ''} ${touched.password && !fieldErrors.password && password ? 'success' : ''}`}>
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() => handleBlur('password')}
              placeholder="Enter your password"
              required
              aria-describedby={fieldErrors.password ? 'password-error' : undefined}
            />
            <div className={`input-feedback ${fieldErrors.password ? 'error' : 'success'}`}>
              {fieldErrors.password || (touched.password && password && !fieldErrors.password ? '✓ Password looks good' : '')}
            </div>
          </div>

          <button 
            type="submit" 
            className="auth-button"
            disabled={loading || googleLoading}
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="auth-divider">
          <span>or</span>
        </div>

        <button 
          type="button"
          className="google-button"
          onClick={handleGoogleSignIn}
          disabled={loading || googleLoading}
        >
          {googleLoading ? 'Signing In...' : 'Continue with Google'}
        </button>

        <div className="auth-footer">
          <p>
            Don't have an account?{' '}
            <button 
              type="button" 
              className="link-button"
              onClick={onToggleMode}
            >
              Sign up
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
