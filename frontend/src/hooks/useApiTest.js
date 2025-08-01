import { useState, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { apiService } from '../services/api';

export const useApiTest = () => {
  const [testResult, setTestResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const { getIdToken } = useAuth();

  const testHealthCheck = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await apiService.healthCheck();
      setTestResult({ type: 'health', data: result });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const testAuthentication = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await getIdToken();
      const result = await apiService.verifyToken(token);
      setTestResult({ type: 'auth', data: result });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  const testUserProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await getIdToken();
      const result = await apiService.getUserProfile(token);
      setTestResult({ type: 'profile', data: result });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  const testOptionalAuth = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await getIdToken();
      const result = await apiService.testEndpoint(token);
      setTestResult({ type: 'optional', data: result });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  const clearResults = useCallback(() => {
    setTestResult(null);
    setError(null);
  }, []);

  return {
    testResult,
    loading,
    error,
    testHealthCheck,
    testAuthentication,
    testUserProfile,
    testOptionalAuth,
    clearResults
  };
};
