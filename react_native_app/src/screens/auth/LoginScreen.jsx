import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useNavigator } from '../../navigation/Navigator';
import { errorMessage } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { PageScaffold } from '../../components/AppBar';
import T from '../../components/AppText';
import {
  ElevatedButton,
  OutlinedButton,
  TextButton,
} from '../../components/Buttons';
import { Wrap } from '../../components/Chips';
import { TextField } from '../../components/Inputs';
import { Gap } from '../../components/Layout';
import AuthCard from './AuthCard';
import ForgotPasswordScreen from './ForgotPasswordScreen';
import RoleSelectionScreen from './RoleSelectionScreen';

/** Converted from flutter_app/lib/screens/auth/login_screen.dart */
export default function LoginScreen() {
  const auth = useAuth();
  const nav = useNavigator();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const loading = auth.loading;

  const submit = async () => {
    setError(null);
    try {
      await auth.login(email.trim(), password);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const demo = async (role, companyName) => {
    setError(null);
    try {
      await auth.demoLogin(role, companyName);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <PageScaffold
      title="Smart Resume Analyzer"
      centerTitle
      maxWidth={440}
      padding={20}
      centerVertically
    >
      <AuthCard>
        <T style={styles.title}>Sign in</T>
        <Gap h={6} />
        <T style={styles.subtitle}>
          {'Multi-Company HR Recruitment & AI CV Analyzer'}
        </T>
        <Gap h={20} />
        {error != null ? (
          <>
            <View style={styles.errorBox}>
              <T style={styles.errorText}>{error}</T>
            </View>
            <Gap h={14} />
          </>
        ) : null}
        <T style={styles.label}>Email</T>
        <Gap h={6} />
        <TextField
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          hint="name@company.com"
        />
        <Gap h={14} />
        <T style={styles.label}>Password</T>
        <Gap h={6} />
        <TextField
          value={password}
          onChangeText={setPassword}
          secure
          hint="••••••••"
        />
        <View style={styles.alignLeft}>
          <TextButton
            label="Forgot password?"
            color={AppColors.textPrimary}
            textStyle={styles.forgotText}
            onPress={() => nav.push(() => <ForgotPasswordScreen />)}
          />
        </View>
        <Gap h={6} />
        <ElevatedButton
          label="Sign in"
          loading={loading}
          disabled={loading}
          onPress={submit}
        />
        <Gap h={14} />
        <View style={styles.signupRow}>
          <T>{"Don't have an account? "}</T>
          <Pressable onPress={() => nav.push(() => <RoleSelectionScreen />)}>
            <T style={styles.signupLink}>Sign up</T>
          </Pressable>
        </View>
        <Gap h={22} />
        <T style={styles.demoTitle}>Explore a company or jobseeker demo</T>
        <Gap h={8} />
        <Wrap spacing={8} runSpacing={8}>
          <ElevatedButton
            icon="business"
            iconSize={16}
            label="TechLogix HR"
            disabled={loading}
            onPress={() => demo('hr', 'TechLogix')}
          />
          <ElevatedButton
            icon="business"
            iconSize={16}
            label="CodeWorks HR"
            backgroundColor="#1D4ED8"
            disabled={loading}
            onPress={() => demo('hr', 'CodeWorks')}
          />
          <ElevatedButton
            icon="business"
            iconSize={16}
            label="Insight Labs HR"
            backgroundColor="#7C3AED"
            disabled={loading}
            onPress={() => demo('hr', 'Insight Labs')}
          />
          <OutlinedButton
            icon="person-outline"
            iconSize={16}
            label="Jobseeker Demo"
            disabled={loading}
            onPress={() => demo('jobseeker')}
          />
        </Wrap>
      </AuthCard>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  title: { textAlign: 'center', fontSize: 24, fontWeight: '700' },
  subtitle: {
    textAlign: 'center',
    fontSize: 12.5,
    color: AppColors.textSecondary,
  },
  errorBox: {
    padding: 10,
    backgroundColor: AppColors.dangerBg,
    borderRadius: 8,
  },
  errorText: { color: AppColors.dangerFg, fontSize: 13 },
  label: { fontWeight: '600', fontSize: 13.5 },
  alignLeft: { alignItems: 'flex-start' },
  forgotText: { fontWeight: '500' },
  signupRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  signupLink: { color: AppColors.primaryDark, fontWeight: '700' },
  demoTitle: { fontWeight: '700', fontSize: 14 },
});
