import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import './Auth.css';

const Signup = ({ onToggleMode }) => {
  const [formData, setFormData] = useState({
    displayName: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authenticationInProgress, setAuthenticationInProgress] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [passwordStrength, setPasswordStrength] = useState({ score: 0, text: '' });
  const { signup, signInWithGoogle, error, setError, clearError, currentUser } = useAuth();

  // Password strength calculation
  const calculatePasswordStrength = (password) => {
    let score = 0;
    let feedback = [];

    if (password.length >= 8) score++;
    else feedback.push('at least 8 characters');

    if (/[a-z]/.test(password)) score++;
    else feedback.push('lowercase letters');

    if (/[A-Z]/.test(password)) score++;
    else feedback.push('uppercase letters');

    if (/\d/.test(password)) score++;
    else feedback.push('numbers');

    if (/[^a-zA-Z0-9]/.test(password)) score++;
    else feedback.push('special characters');

    const strength = ['weak', 'weak', 'fair', 'good', 'strong'][Math.min(score, 4)];
    const text = score === 0 ? '' : 
                 score <= 1 ? 'Weak' :
                 score === 2 ? 'Fair' :
                 score === 3 ? 'Good' : 'Strong';

    return { score, text: text.toLowerCase(), feedback };
  };

  // Real-time validation
  useEffect(() => {
    const errors = {};
    
    if (touched.displayName && !formData.displayName.trim()) {
      errors.displayName = 'Display name is required';
    } else if (touched.displayName && formData.displayName.trim().length < 2) {
      errors.displayName = 'Display name must be at least 2 characters';
    }
    
    if (touched.email && formData.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email)) {
        errors.email = 'Please enter a valid email address';
      }
    } else if (touched.email && !formData.email) {
      errors.email = 'Email is required';
    }
    
    if (touched.password && formData.password) {
      const strength = calculatePasswordStrength(formData.password);
      setPasswordStrength(strength);
      
      if (formData.password.length < 6) {
        errors.password = 'Password must be at least 6 characters';
      }
    } else if (touched.password && !formData.password) {
      errors.password = 'Password is required';
    }
    
    if (touched.confirmPassword && formData.confirmPassword) {
      if (formData.password !== formData.confirmPassword) {
        errors.confirmPassword = 'Passwords do not match';
      }
    } else if (touched.confirmPassword && !formData.confirmPassword) {
      errors.confirmPassword = 'Please confirm your password';
    }
    
    setFieldErrors(errors);
  }, [formData, touched]);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleBlur = (field) => {
    setTouched(prev => ({
      ...prev,
      [field]: true
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Mark all fields as touched for validation
    setTouched({
      displayName: true,
      email: true,
      password: true,
      confirmPassword: true
    });
    
    // Check for empty fields
    if (!formData.displayName.trim() || !formData.email.trim() || !formData.password || !formData.confirmPassword) {
      setError('Please fill in all fields');
      return;
    }

    // Check for validation errors
    const errors = {};
    
    if (formData.displayName.trim().length < 2) {
      errors.displayName = 'Display name must be at least 2 characters';
    }
    
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      errors.email = 'Please enter a valid email address';
    }
    
    if (formData.password.length < 6) {
      errors.password = 'Password must be at least 6 characters';
    }
    
    if (formData.password !== formData.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError('Please fix the errors below');
      return;
    }

    try {
      setLoading(true);
      setAuthenticationInProgress(true);
      if (clearError && typeof clearError === 'function') {
        clearError();
      } else {
        setError(null);
      }
      await signup(formData.email, formData.password, formData.displayName);
      // Don't set loading to false here - let the auth state change handle the transition
    } catch (error) {
      console.error('Signup failed:', error);
      setLoading(false);
      setAuthenticationInProgress(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      setGoogleLoading(true);
      setAuthenticationInProgress(true);
      if (clearError && typeof clearError === 'function') {
        clearError();
      } else {
        setError(null);
      }
      await signInWithGoogle();
      // Don't set loading to false here - let the auth state change handle the transition
    } catch (error) {
      console.error('Google sign-in failed:', error);
      setGoogleLoading(false);
      setAuthenticationInProgress(false);
    }
  };

  // Reset loading states when user authentication is detected
  useEffect(() => {
    if (currentUser && authenticationInProgress) {
      setLoading(false);
      setGoogleLoading(false);
      setAuthenticationInProgress(false);
    }
  }, [currentUser, authenticationInProgress]);

  // Don't render the form if authentication is in progress to prevent flash
  if (authenticationInProgress) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <div className="auth-header">
            <h2>Creating Account...</h2>
            <p>Please wait while we create your account</p>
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
          <h2>Create Account</h2>
          <p>Join RSS Reader to start following your favorite feeds</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {error && (
            <div className="error-message">
              {error}
            </div>
          )}

          <div className={`form-group ${fieldErrors.displayName ? 'error' : ''} ${touched.displayName && !fieldErrors.displayName && formData.displayName ? 'success' : ''}`}>
            <label htmlFor="displayName">Display Name</label>
            <input
              id="displayName"
              name="displayName"
              type="text"
              value={formData.displayName}
              onChange={handleChange}
              onBlur={() => handleBlur('displayName')}
              placeholder="Enter your name"
              required
            />
            <div className={`input-feedback ${fieldErrors.displayName ? 'error' : 'success'}`}>
              {fieldErrors.displayName || (touched.displayName && formData.displayName && !fieldErrors.displayName ? '✓ Looks good' : '')}
            </div>
          </div>

          <div className={`form-group ${fieldErrors.email ? 'error' : ''} ${touched.email && !fieldErrors.email && formData.email ? 'success' : ''}`}>
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              name="email"
              type="email"
              value={formData.email}
              onChange={handleChange}
              onBlur={() => handleBlur('email')}
              placeholder="Enter your email"
              required
            />
            <div className={`input-feedback ${fieldErrors.email ? 'error' : 'success'}`}>
              {fieldErrors.email || (touched.email && formData.email && !fieldErrors.email ? '✓ Valid email' : '')}
            </div>
          </div>

          <div className={`form-group ${fieldErrors.password ? 'error' : ''} ${touched.password && !fieldErrors.password && formData.password ? 'success' : ''}`}>
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              value={formData.password}
              onChange={handleChange}
              onBlur={() => handleBlur('password')}
              placeholder="Enter your password (min 6 characters)"
              required
            />
            {touched.password && formData.password && (
              <div className="password-strength">
                <div className="password-strength-bar">
                  <div className={`password-strength-fill ${passwordStrength.text}`}></div>
                </div>
                <div className={`password-strength-text ${passwordStrength.text}`}>
                  {passwordStrength.text && `Password strength: ${passwordStrength.text.charAt(0).toUpperCase() + passwordStrength.text.slice(1)}`}
                </div>
              </div>
            )}
            <div className={`input-feedback ${fieldErrors.password ? 'error' : 'success'}`}>
              {fieldErrors.password || (touched.password && formData.password && !fieldErrors.password ? '✓ Password meets requirements' : '')}
            </div>
          </div>

          <div className={`form-group ${fieldErrors.confirmPassword ? 'error' : ''} ${touched.confirmPassword && !fieldErrors.confirmPassword && formData.confirmPassword ? 'success' : ''}`}>
            <label htmlFor="confirmPassword">Confirm Password</label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              value={formData.confirmPassword}
              onChange={handleChange}
              onBlur={() => handleBlur('confirmPassword')}
              placeholder="Confirm your password"
              required
            />
            <div className={`input-feedback ${fieldErrors.confirmPassword ? 'error' : 'success'}`}>
              {fieldErrors.confirmPassword || (touched.confirmPassword && formData.confirmPassword && !fieldErrors.confirmPassword ? '✓ Passwords match' : '')}
            </div>
          </div>

          <button 
            type="submit" 
            className="auth-button"
            disabled={loading || googleLoading}
          >
            {loading ? 'Creating Account...' : 'Create Account'}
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
            Already have an account?{' '}
            <button 
              type="button" 
              className="link-button"
              onClick={onToggleMode}
            >
              Sign in
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Signup;
