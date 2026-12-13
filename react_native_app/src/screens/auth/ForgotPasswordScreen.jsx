import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useNavigator } from '../../navigation/Navigator';
import { errorMessage } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { PageScaffold } from '../../components/AppBar';
import T from '../../components/AppText';
import { ElevatedButton, OutlinedButton } from '../../components/Buttons';
import { TextField } from '../../components/Inputs';
import { Gap } from '../../components/Layout';
import { InfoBanner } from '../../components/ui';
import AuthCard from './AuthCard';

/** Converted from flutter_app/lib/screens/auth/forgot_password_screen.dart */
export default function ForgotPasswordScreen() {
  const auth = useAuth();
  const nav = useNavigator();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPass, setNewPass] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);
  const [isError, setIsError] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [busy, setBusy] = useState(false);

  const reset = async () => {
    setStatusMsg(null);
    setIsError(false);
    setNewCode('');
    setBusy(true);
    try {
      const res = await auth.forgotPassword({
        email: email.trim(),
        recoveryCode: code.trim(),
        newPassword: newPass,
      });
      setStatusMsg(res.message);
      setNewCode(res.recoveryCode);
      // The old code is used up; clear the form so it is not tried again.
      setCode('');
      setNewPass('');
    } catch (e) {
      setStatusMsg(errorMessage(e));
      setIsError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageScaffold
      title="Account recovery"
      centerTitle
      maxWidth={420}
      padding={20}
      centerVertically
    >
      <AuthCard>
        <T style={styles.title}>Forgot password</T>
        <Gap h={6} />
        <T style={styles.subtitle}>Use the recovery code from registration.</T>
        <Gap h={18} />
        {statusMsg != null ? (
          <>
            <InfoBanner text={statusMsg} tone={isError ? 'danger' : 'info'} />
            <Gap h={12} />
          </>
        ) : null}
        {newCode ? (
          <>
            <View style={styles.codeBox}>
              <T style={styles.codeLabel}>YOUR NEW RECOVERY CODE</T>
              <T selectable style={styles.code}>
                {newCode}
              </T>
              <T style={styles.codeHint}>
                Write this down now. The code you just used no longer works,
                and this one is shown only once.
              </T>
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
          hint="hamza.tariq@example.com"
        />
        <Gap h={12} />
        <T style={styles.label}>Recovery code</T>
        <Gap h={6} />
        <TextField
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          hint="Enter your recovery code"
        />
        <Gap h={12} />
        <T style={styles.label}>New password</T>
        <Gap h={6} />
        <TextField
          value={newPass}
          onChangeText={setNewPass}
          secure
          hint="At least 8 characters"
        />
        <Gap h={18} />
        <ElevatedButton
          label="Reset password"
          loading={busy}
          disabled={busy || !email.trim() || !code.trim() || newPass.length < 8}
          onPress={reset}
        />
        <Gap h={10} />
        <OutlinedButton label="Back to sign in" onPress={() => nav.pop()} />
      </AuthCard>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  title: { textAlign: 'center', fontSize: 22, fontWeight: '700' },
  subtitle: {
    textAlign: 'center',
    color: AppColors.textSecondary,
    fontSize: 13,
  },
  label: { fontWeight: '600', fontSize: 13.5 },
  codeBox: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: AppColors.primarySoft,
    borderWidth: 1,
    borderColor: AppColors.primary,
    alignItems: 'center',
  },
  codeLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: AppColors.primaryDark,
    letterSpacing: 0.6,
  },
  code: {
    fontSize: 22,
    fontWeight: '800',
    color: AppColors.primaryDark,
    letterSpacing: 1.5,
    marginVertical: 6,
  },
  codeHint: {
    fontSize: 12.5,
    color: AppColors.textSecondary,
    textAlign: 'center',
  },
});
