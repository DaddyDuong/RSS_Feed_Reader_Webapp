import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult
} from 'firebase/auth';
import { auth } from '../firebase';

// Create Auth Context
const AuthContext = createContext({});

// Auth Provider Component
export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Sign up function
  const signup = async (email, password, displayName) => {
    try {
      setError(null);
      console.log('🚀 Starting signup process...');
      
      // Create user account
      const { user } = await createUserWithEmailAndPassword(auth, email, password);
      console.log('✅ User account created:', user.uid);
      
      // Update profile with display name
      await updateProfile(user, { displayName });
      console.log('✅ Profile updated with display name:', displayName);
      
      return user;
    } catch (error) {
      console.error('❌ Signup error:', error);
      
      // Provide user-friendly error messages
      let userFriendlyMessage = error.message;
      if (error.code === 'auth/email-already-in-use') {
        userFriendlyMessage = 'An account with this email already exists. Please try logging in instead.';
      } else if (error.code === 'auth/weak-password') {
        userFriendlyMessage = 'Password is too weak. Please use at least 6 characters.';
      } else if (error.code === 'auth/invalid-email') {
        userFriendlyMessage = 'Please enter a valid email address.';
      }
      
      setError(userFriendlyMessage);
      throw error;
    }
  };

  // Sign in function
  const signin = useCallback(async (email, password) => {
    try {
      setError(null);
      console.log('🚀 Starting signin process...');
      const { user } = await signInWithEmailAndPassword(auth, email, password);
      console.log('✅ User signed in:', user.uid);
      return user;
    } catch (error) {
      console.error('❌ Signin error:', error);
      
      // Provide user-friendly error messages
      let userFriendlyMessage = error.message;
      if (error.code === 'auth/invalid-credential') {
        userFriendlyMessage = 'Invalid email or password. Please check your credentials or create an account if you don\'t have one.';
      } else if (error.code === 'auth/user-not-found') {
        userFriendlyMessage = 'No account found with this email. Please create an account first.';
      } else if (error.code === 'auth/wrong-password') {
        userFriendlyMessage = 'Incorrect password. Please try again.';
      } else if (error.code === 'auth/too-many-requests') {
        userFriendlyMessage = 'Too many failed login attempts. Please try again later.';
      }
      
      setError(userFriendlyMessage);
      throw error;
    }
  }, []);

  // Google Sign-In function
  const signInWithGoogle = useCallback(async () => {
    try {
      setError(null);
      console.log('🚀 Starting Google sign-in...');
      
      // Create GoogleAuthProvider with proper configuration
      const provider = new GoogleAuthProvider();
      
      // Add additional scopes if needed
      provider.addScope('email');
      provider.addScope('profile');
      
      // Set custom parameters to force account selection
      provider.setCustomParameters({
        prompt: 'select_account'
      });
      
      console.log('📱 Opening Google sign-in popup...');
      
      // Only use popup method - don't fallback to redirect automatically
      const result = await signInWithPopup(auth, provider);
      console.log('✅ Google sign-in successful (popup):', result.user.uid);
      console.log('👤 User info:', {
        email: result.user.email,
        displayName: result.user.displayName,
        photoURL: result.user.photoURL
      });
      
      return result.user;
    } catch (error) {
      console.error('❌ Google sign-in error:', error);
      
      // Provide user-friendly error messages
      let userFriendlyMessage = error.message;
      if (error.code === 'auth/popup-blocked') {
        userFriendlyMessage = 'Popup was blocked by your browser. Please allow popups for this site and try again.';
      } else if (error.code === 'auth/popup-closed-by-user') {
        userFriendlyMessage = 'Sign-in was cancelled. Please try again.';
      } else if (error.code === 'auth/network-request-failed') {
        userFriendlyMessage = 'Network error. Please check your connection and try again.';
      } else if (error.code === 'auth/configuration-not-found') {
        userFriendlyMessage = 'Google sign-in is not properly configured. Please contact support.';
      } else if (error.code === 'auth/cancelled-popup-request') {
        userFriendlyMessage = 'Sign-in request was cancelled. Please try again.';
      }
      
      setError(userFriendlyMessage);
      throw error;
    }
  }, []);

  // Sign out function
  const logout = useCallback(async () => {
    try {
      setError(null);
      console.log('🚀 Signing out...');
      await signOut(auth);
      console.log('✅ User signed out');
    } catch (error) {
      console.error('❌ Logout error:', error);
      setError(error.message);
      throw error;
    }
  }, []);

  // Get ID Token for API authentication
  const getIdToken = useCallback(async (forceRefresh = false) => {
    if (currentUser) {
      try {
        console.log('🔑 Getting ID token for user:', currentUser.uid, forceRefresh ? '(force refresh)' : '');
        const token = await currentUser.getIdToken(forceRefresh);
        console.log('✅ ID token obtained successfully');
        return token;
      } catch (error) {
        console.error('❌ Failed to get ID token:', error);
        setError(`Authentication error: ${error.message}`);
        throw error;
      }
    }
    console.log('❌ No current user - cannot get ID token');
    return null;
  }, [currentUser]);

  // Clear error function
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // Listen for auth state changes and handle redirect result
  useEffect(() => {
    // Handle redirect result first
    const handleRedirectResult = async () => {
      try {
        const result = await getRedirectResult(auth);
        if (result) {
          console.log('✅ Google sign-in successful (redirect):', result.user.uid);
          console.log('👤 User info:', {
            email: result.user.email,
            displayName: result.user.displayName,
            photoURL: result.user.photoURL
          });
        }
      } catch (error) {
        console.error('❌ Redirect result error:', error);
        setError(`Sign-in failed: ${error.message}`);
      }
    };

    handleRedirectResult();

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      console.log('🔥 Auth state changed:', user ? 'User logged in' : 'User logged out', user?.uid);
      setCurrentUser(user);
      setLoading(false);
      
      if (user) {
        console.log('✅ User set in context:', {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName
        });
      } else {
        console.log('❌ User cleared from context');
      }
    });

    return () => unsubscribe();
  }, []);

  // Memoize the context value to prevent unnecessary rerenders
  const value = useMemo(() => ({
    currentUser,
    signup,
    signin,
    signInWithGoogle,
    logout,
    getIdToken,
    loading,
    error,
    setError,
    clearError
  }), [
    currentUser,
    signin,
    signInWithGoogle,
    logout,
    getIdToken,
    loading,
    error,
    clearError
  ]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use auth context
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// Hook to check authentication status
export const useAuthStatus = () => {
  const { currentUser, loading } = useAuth();
  
  return useMemo(() => ({
    isAuthenticated: !!currentUser,
    isLoading: loading,
    user: currentUser
  }), [currentUser, loading]);
};

export default AuthContext;
