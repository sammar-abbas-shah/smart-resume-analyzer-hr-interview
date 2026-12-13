import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import T from '../../components/AppText';
import { ElevatedButton, OutlinedButton } from '../../components/Buttons';
import { Gap } from '../../components/Layout';
import { InfoBanner, KeyValueRow, SectionCard } from '../../components/ui';

/** Converted from flutter_app/lib/screens/shared/settings_screen.dart */
export default function SettingsScreen({ onEditProfile }) {
  const auth = useAuth();
  const user = auth.user;
  return (
    <View>
      <T style={styles.title}>
        {auth.isHr ? 'Recruiter settings' : 'Account settings'}
      </T>
      <Gap h={14} />
      <SectionCard padding={0}>
        <KeyValueRow label="Full name" value={user?.fullName ?? ''} />
        <KeyValueRow label="Email" value={user?.email ?? ''} />
        <KeyValueRow
          label="Role"
          value={auth.isHr ? 'HR / Recruiter' : 'Jobseeker'}
        />
        <KeyValueRow label="Workspace" value="Smart Resume Analyzer" />
      </SectionCard>
      <Gap h={14} />
      {onEditProfile ? (
        <>
          <OutlinedButton
            label="Edit profile"
            onPress={onEditProfile}
            style={styles.start}
          />
          <Gap h={10} />
        </>
      ) : null}
      <ElevatedButton
        label="Sign out"
        onPress={() => auth.logout()}
        style={styles.start}
      />
      <Gap h={20} />
      <SectionCard title={'University projects & portals'}>
        <InfoBanner text="Workflow references: NUML, FAST-NUCES, NUST, LUMS, AKU, GIKI, COMSATS, Air University, UET Lahore, PIEAS." />
      </SectionCard>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '700' },
  start: { alignSelf: 'flex-start' },
});
