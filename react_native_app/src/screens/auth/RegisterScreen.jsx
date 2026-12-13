import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useNavigator } from '../../navigation/Navigator';
import { ApiService, errorMessage } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { pickSingleFile } from '../../utils/filePicker';
import { PageScaffold } from '../../components/AppBar';
import T from '../../components/AppText';
import { ElevatedButton, OutlinedButton } from '../../components/Buttons';
import { Wrap } from '../../components/Chips';
import { AlertDialog } from '../../components/Dialogs';
import { TextField } from '../../components/Inputs';
import { Gap } from '../../components/Layout';
import { InfoBanner, parseBrandColor } from '../../components/ui';
import AuthCard from './AuthCard';

const BRAND_COLORS = [
  { hex: '#137A4D', name: 'Emerald' },
  { hex: '#1D4ED8', name: 'Blue' },
  { hex: '#7C3AED', name: 'Violet' },
  { hex: '#B45309', name: 'Amber' },
  { hex: '#0F766E', name: 'Teal' },
];

/** Converted from flutter_app/lib/screens/auth/register_screen.dart */
export default function RegisterScreen({ initialRole = 'jobseeker' }) {
  const auth = useAuth();
  const nav = useNavigator();
  const [role, setRole] = useState(initialRole);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companyIndustry, setCompanyIndustry] = useState('Technology');
  const [companyLocation, setCompanyLocation] = useState('Islamabad');
  const [brandColor, setBrandColor] = useState('#137A4D');
  const [logoFile, setLogoFile] = useState(null);
  const [error, setError] = useState(null);
  const [recoveryCode, setRecoveryCode] = useState(null);
  const loading = auth.loading;

  const pickLogo = async () => {
    try {
      const f = await pickSingleFile('image');
      if (f) {
        setLogoFile(f);
      }
    } catch (e) {
      console.warn(errorMessage(e));
    }
  };

  const submit = async () => {
    setError(null);
    if (
      name.trim().length === 0 ||
      email.trim().length === 0 ||
      password.length < 6
    ) {
      setError('Please fill all fields (password at least 6 characters).');
      return;
    }
    if (role === 'hr' && companyName.trim().length === 0) {
      setError(
        'Please enter your Company Name to register as an HR / Recruiter.',
      );
      return;
    }
    try {
      const code = await auth.register({
        fullName: name.trim(),
        email: email.trim(),
        password,
        role,
        companyName: role === 'hr' ? companyName.trim() : null,
        companyIndustry: role === 'hr' ? companyIndustry.trim() : null,
        companyLocation: role === 'hr' ? companyLocation.trim() : null,
        companyBrandColor: role === 'hr' ? brandColor : null,
      });
      if (role === 'hr' && logoFile) {
        try {
          await ApiService.uploadCompanyLogo({ file: logoFile });
          await auth.refreshUser();
        } catch (_) {}
      }
      // showDialog(barrierDismissible: false) -> 'Save recovery code'
      setRecoveryCode(code);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const roleToggle = (value, label) => {
    const active = role === value;
    return (
      <Pressable
        onPress={() => setRole(value)}
        style={[
          styles.toggle,
          { backgroundColor: active ? AppColors.primary : AppColors.neutralBg },
        ]}
      >
        <T
          style={[
            styles.toggleText,
            { color: active ? AppColors.white : AppColors.textPrimary },
          ]}
        >
          {label}
        </T>
      </Pressable>
    );
  };

  return (
    <PageScaffold
      title="Create account"
      centerTitle
      maxWidth={460}
      padding={20}
      centerVertically
    >
      <AuthCard>
        <T style={styles.title}>Sign up</T>
        <Gap h={18} />
        <View style={styles.row}>
          <View style={styles.flex}>
            {roleToggle('jobseeker', 'Jobseeker')}
          </View>
          <Gap w={8} />
          <View style={styles.flex}>{roleToggle('hr', 'Company / HR')}</View>
        </View>
        <Gap h={16} />
        {error != null ? (
          <>
            <InfoBanner text={error} tone="danger" />
            <Gap h={12} />
          </>
        ) : null}
        <T style={styles.label}>Full name</T>
        <Gap h={6} />
        <TextField
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          hint="Ayesha Khan"
        />
        <Gap h={12} />
        <T style={styles.label}>Email</T>
        <Gap h={6} />
        <TextField
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          hint="hr@company.com"
        />
        <Gap h={12} />
        <T style={styles.label}>Password</T>
        <Gap h={6} />
        <TextField
          value={password}
          onChangeText={setPassword}
          secure
          hint="At least 6 characters"
        />
        {role === 'hr' ? (
          <>
            <Gap h={16} />
            <View style={styles.companyBox}>
              <T style={styles.companyTitle}>{'Company Branding & Logo'}</T>
              <Gap h={10} />
              <T style={styles.smallLabel}>Company Name *</T>
              <Gap h={4} />
              <TextField
                value={companyName}
                onChangeText={setCompanyName}
                hint="e.g., TechLogix Systems"
              />
              <Gap h={10} />
              <View style={styles.row}>
                <TextField
                  style={styles.flex}
                  value={companyIndustry}
                  onChangeText={setCompanyIndustry}
                  label="Industry"
                />
                <Gap w={10} />
                <TextField
                  style={styles.flex}
                  value={companyLocation}
                  onChangeText={setCompanyLocation}
                  label="City / Location"
                />
              </View>
              <Gap h={10} />
              <T style={[styles.smallLabel, { fontSize: 12.5 }]}>
                {'Company Logo & Brand Color'}
              </T>
              <Gap h={6} />
              <View style={styles.row}>
                <OutlinedButton
                  icon="upload-file"
                  iconSize={16}
                  label={logoFile?.name ?? 'Upload Logo (PNG/JPG/SVG)'}
                  onPress={pickLogo}
                />
              </View>
              <Gap h={8} />
              <Wrap spacing={8}>
                {BRAND_COLORS.map(c => {
                  const selected = brandColor === c.hex;
                  return (
                    <Pressable
                      key={c.hex}
                      onPress={() => setBrandColor(c.hex)}
                      style={[
                        styles.colorDot,
                        { backgroundColor: parseBrandColor(c.hex) },
                        selected && styles.colorDotSelected,
                      ]}
                    />
                  );
                })}
              </Wrap>
            </View>
          </>
        ) : null}
        <Gap h={18} />
        <ElevatedButton
          label="Create account"
          disabled={loading}
          onPress={submit}
        />
      </AuthCard>

      <AlertDialog
        visible={recoveryCode != null}
        dismissible={false}
        title="Save recovery code"
        actions={
          <ElevatedButton
            label="I have saved it"
            onPress={() => {
              setRecoveryCode(null);
              nav.popToTop();
            }}
          />
        }
      >
        <InfoBanner text="Save this code securely. It is needed to reset your password." />
        <Gap h={12} />
        <T selectable style={styles.code}>
          {recoveryCode}
        </T>
      </AlertDialog>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  title: { textAlign: 'center', fontSize: 24, fontWeight: '700' },
  toggle: { paddingVertical: 11, borderRadius: 10 },
  toggleText: { textAlign: 'center', fontWeight: '600' },
  label: { fontWeight: '600', fontSize: 13.5 },
  smallLabel: { fontWeight: '600', fontSize: 13 },
  companyBox: {
    padding: 14,
    backgroundColor: AppColors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  companyTitle: { fontWeight: '700', fontSize: 14 },
  colorDot: { width: 28, height: 28, borderRadius: 14 },
  colorDotSelected: { borderWidth: 2.5, borderColor: AppColors.textPrimary },
  code: { fontSize: 18, fontWeight: '700', letterSpacing: 1.2 },
});
