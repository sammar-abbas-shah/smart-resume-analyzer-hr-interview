/**
 * Smart Resume Analyzer — React Native CLI (JSX)
 * Converted from flutter_app/lib/main.dart
 *
 * main():  ChangeNotifierProvider(AuthProvider()..tryRestoreSession())  ->  <AuthProvider>
 * home:    Consumer<AuthProvider> -> Login | HrWorkspace | JobseekerWorkspace
 *          (strict role separation: HR never accesses the Jobseeker workspace & vice versa)
 */
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { NavigatorHost } from './src/navigation/Navigator';
import { SnackbarProvider } from './src/components/Feedback';
import LoginScreen from './src/screens/auth/LoginScreen';
import HrWorkspace from './src/workspaces/HrWorkspace';
import JobseekerWorkspace from './src/workspaces/JobseekerWorkspace';

function Home() {
  const auth = useAuth();
  if (!auth.isAuthenticated) {
    return <LoginScreen />;
  }
  // Strict role separation: HR never accesses Jobseeker workspace & vice versa
  if (auth.isHr) {
    return <HrWorkspace />;
  }
  return <JobseekerWorkspace />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <SnackbarProvider>
          <NavigatorHost>
            <Home />
          </NavigatorHost>
        </SnackbarProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
