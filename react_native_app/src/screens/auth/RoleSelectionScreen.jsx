import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNavigator } from '../../navigation/Navigator';
import { AppColors } from '../../theme/appTheme';
import { PageScaffold } from '../../components/AppBar';
import T from '../../components/AppText';
import Icon from '../../components/Icon';
import { ElevatedButton } from '../../components/Buttons';
import { Gap } from '../../components/Layout';
import AuthCard from './AuthCard';
import RegisterScreen from './RegisterScreen';

/** Converted from flutter_app/lib/screens/auth/role_selection_screen.dart */
export default function RoleSelectionScreen() {
  const nav = useNavigator();
  const [selectedRole, setSelectedRole] = useState('jobseeker');

  const roleCard = ({ role, title, subtitle, icon }) => {
    const selected = selectedRole === role;
    return (
      <Pressable
        onPress={() => setSelectedRole(role)}
        style={[
          styles.roleCard,
          {
            borderColor: selected ? AppColors.primary : AppColors.border,
            borderWidth: selected ? 1.6 : 1,
          },
        ]}
      >
        <View style={styles.iconBox}>
          <Icon name={icon} color={AppColors.primaryDark} />
        </View>
        <Gap w={12} />
        <View style={styles.flex}>
          <T style={styles.roleTitle}>{title}</T>
          <T style={styles.roleSubtitle}>{subtitle}</T>
        </View>
        {selected ? (
          <View style={styles.selectedPill}>
            <T style={styles.selectedText}>Selected</T>
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <PageScaffold
      title="Create account"
      centerTitle
      maxWidth={420}
      padding={20}
      centerVertically
    >
      <AuthCard>
        <T style={styles.title}>Choose your role</T>
        <Gap h={22} />
        {roleCard({
          role: 'jobseeker',
          title: 'Jobseeker',
          subtitle: 'Find jobs and track applications.',
          icon: 'person-outline',
        })}
        <Gap h={12} />
        {roleCard({
          role: 'hr',
          title: 'HR / Recruiter',
          subtitle: 'Post jobs and review candidates.',
          icon: 'work-outline',
        })}
        <Gap h={20} />
        <ElevatedButton
          label="Continue"
          onPress={() =>
            nav.push(() => <RegisterScreen initialRole={selectedRole} />)
          }
        />
      </AuthCard>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  title: { textAlign: 'center', fontSize: 22, fontWeight: '700' },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: AppColors.surface,
    borderRadius: 12,
  },
  iconBox: {
    padding: 10,
    backgroundColor: AppColors.primarySoft,
    borderRadius: 10,
  },
  roleTitle: { fontWeight: '700', fontSize: 15 },
  roleSubtitle: { color: AppColors.textSecondary, fontSize: 12.5 },
  selectedPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: AppColors.primarySoft,
    borderRadius: 20,
  },
  selectedText: {
    color: AppColors.primaryDark,
    fontSize: 12,
    fontWeight: '600',
  },
});
