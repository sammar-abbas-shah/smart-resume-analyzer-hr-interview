import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { userFromJson } from '../models/models';
import { ApiService } from '../services/apiService';

/**
 * Converted from flutter_app/lib/providers/auth_provider.dart
 * (ChangeNotifier + Provider  ->  React Context)
 */
const TOKEN_KEY = 'sra_token';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);

  const saveSession = useCallback(async (token, userJson) => {
    ApiService.setToken(token);
    setUser(userFromJson(userJson));
    await AsyncStorage.setItem(TOKEN_KEY, token);
  }, []);

  const logout = useCallback(async () => {
    setUser(null);
    ApiService.setToken(null);
    await AsyncStorage.removeItem(TOKEN_KEY);
  }, []);

  const tryRestoreSession = useCallback(async () => {
    let savedToken = null;
    try {
      savedToken = await AsyncStorage.getItem(TOKEN_KEY);
    } catch (_) {
      savedToken = null;
    }
    if (!savedToken) {
      return;
    }
    ApiService.setToken(savedToken);
    try {
      const res = await ApiService.get('/api/auth/me');
      setUser(userFromJson(res.user));
    } catch (_) {
      await logout();
    }
  }, [logout]);

  const refreshUser = useCallback(async () => {
    try {
      const res = await ApiService.get('/api/auth/me');
      setUser(userFromJson(res.user));
    } catch (_) {}
  }, []);

  const login = useCallback(
    async (email, password) => {
      setLoading(true);
      try {
        const res = await ApiService.post('/api/auth/login', {
          email,
          password,
        });
        await saveSession(res.access_token, res.user);
      } finally {
        setLoading(false);
      }
    },
    [saveSession],
  );

  const demoLogin = useCallback(
    async (role, companyName) => {
      setLoading(true);
      try {
        const payload = { role };
        if (companyName) {
          payload.company_name = companyName;
        }
        const res = await ApiService.post('/api/auth/demo-login', payload);
        await saveSession(res.access_token, res.user);
      } finally {
        setLoading(false);
      }
    },
    [saveSession],
  );

  const register = useCallback(
    async ({
      fullName,
      email,
      password,
      role,
      companyName,
      companyIndustry,
      companyLocation,
      companyBrandColor,
    }) => {
      setLoading(true);
      try {
        const payload = { full_name: fullName, email, password, role };
        if (role === 'hr') {
          if (companyName) {
            payload.company_name = companyName;
          }
          if (companyIndustry) {
            payload.company_industry = companyIndustry;
          }
          if (companyLocation) {
            payload.company_location = companyLocation;
          }
          if (companyBrandColor) {
            payload.company_brand_color = companyBrandColor;
          }
        }
        const res = await ApiService.post('/api/auth/register', payload);
        await saveSession(res.access_token, res.user);
        return res.recovery_code ?? '';
      } finally {
        setLoading(false);
      }
    },
    [saveSession],
  );

  const forgotPassword = useCallback(
    async ({ email, recoveryCode, newPassword }) => {
      const res = await ApiService.post('/api/auth/forgot-password', {
        email,
        recovery_code: recoveryCode,
        new_password: newPassword,
      });
      return {
        message: res.message ?? 'Password reset successfully.',
        recoveryCode: res.recovery_code ?? '',
      };
    },
    [],
  );

  // main(): AuthProvider()..tryRestoreSession()
  useEffect(() => {
    tryRestoreSession();
  }, [tryRestoreSession]);

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: user != null,
      isHr: user?.role === 'hr',
      isJobseeker: user?.role === 'jobseeker',
      tryRestoreSession,
      refreshUser,
      login,
      demoLogin,
      register,
      forgotPassword,
      logout,
    }),
    [
      user,
      loading,
      tryRestoreSession,
      refreshUser,
      login,
      demoLogin,
      register,
      forgotPassword,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
