import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiService, errorMessage } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { logErrors } from '../../utils/async';
import T from '../../components/AppText';
import Icon from '../../components/Icon';
import {
  ElevatedButton,
  OutlinedButton,
  TextButton,
} from '../../components/Buttons';
import { LoadingCenter } from '../../components/Feedback';
import { TextField } from '../../components/Inputs';
import { Gap, ListTile } from '../../components/Layout';
import {
  InfoBanner,
  KeyValueRow,
  MatchProgressRow,
  SectionCard,
  StatusBadge,
  fixed0,
} from '../../components/ui';

/** Converted from flutter_app/lib/screens/jobseeker/my_applications_screen.dart */
export default function MyApplicationsScreen() {
  const [apps, setApps] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [correction, setCorrection] = useState('');
  const [feedback, setFeedback] = useState(null);

  const load = useCallback(
    () =>
      logErrors(async () => {
        setLoading(true);
        try {
          const res = await ApiService.get('/api/applications/my');
          setApps(Array.isArray(res.applications) ? res.applications : []);
        } finally {
          setLoading(false);
        }
      }),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = (id, keepFeedback = false) =>
    logErrors(async () => {
      const res = await ApiService.get(`/api/applications/${id}`);
      setSelected(res.application ?? {});
      if (!keepFeedback) {
        setFeedback(null);
      }
    });

  const sendCorrection = appId =>
    logErrors(async () => {
      if (correction.trim().length < 5) {
        return;
      }
      let res;
      try {
        res = await ApiService.post(
          `/api/applications/${appId}/correction-request`,
          {
            message: correction.trim(),
          },
        );
      } catch (e) {
        // e.g. a request is already waiting for HR
        setFeedback(errorMessage(e));
        return;
      }
      setCorrection('');
      setFeedback(res.message ?? null);
      // keep the confirmation visible while the details reload
      openDetail(appId, true);
      load();
    });

  if (loading) {
    return <LoadingCenter padding={32} />;
  }

  if (selected != null) {
    const app = selected;
    const rep = app.latest_report ?? {};
    const logs = Array.isArray(app.audit_logs) ? app.audit_logs : [];
    return (
      <View>
        <TextButton
          style={styles.start}
          icon="arrow-back"
          label="Back to My Applications"
          onPress={() => setSelected(null)}
        />
        <View style={styles.row}>
          <View style={styles.flex}>
            <T style={styles.h22}>{app.job_title ?? ''}</T>
            <T style={styles.muted}>{`${app.company_name ?? ''} · ${
              app.cv_filename ?? ''
            }`}</T>
          </View>
          <StatusBadge label={app.final_status ?? ''} />
        </View>
        <Gap h={14} />
        {feedback != null ? (
          <>
            <InfoBanner text={feedback} />
            <Gap h={12} />
          </>
        ) : null}
        <SectionCard
          title={`CV Analysis Results (${fixed0(rep.overall_match)}% match)`}
        >
          <MatchProgressRow
            label="Education"
            percentage={rep.education_match ?? 0}
          />
          <MatchProgressRow
            label="Subject"
            percentage={rep.subject_match ?? 0}
          />
          <MatchProgressRow
            label="Experience"
            percentage={rep.experience_match ?? 0}
          />
          <MatchProgressRow label="Skills" percentage={rep.skills_match ?? 0} />
          <Gap h={8} />
          <KeyValueRow
            label="Institution Policy"
            value={rep.institution_policy_status ?? 'Clear'}
          />
          <Gap h={10} />
          <InfoBanner
            text={rep.eligibility_explanation ?? ''}
            tone={
              rep.status === 'Ineligible'
                ? 'danger'
                : rep.status === 'Pending HR Review'
                ? 'warning'
                : 'info'
            }
          />
        </SectionCard>
        <Gap h={14} />
        <SectionCard title="Request a correction">
          <T style={styles.muted13}>
            If your CV information was extracted incorrectly, notify HR to
            compare against your original CV.
          </T>
          <Gap h={10} />
          <TextField
            value={correction}
            onChangeText={setCorrection}
            maxLines={3}
            hint="Describe what was read incorrectly..."
          />
          <Gap h={10} />
          <ElevatedButton
            style={styles.start}
            label="Send Correction Request"
            onPress={() => sendCorrection(app.id)}
          />
        </SectionCard>
        <Gap h={14} />
        <SectionCard title="Status history">
          {logs.map((l, i) => (
            <ListTile
              key={l.id ?? i}
              leading={
                <Icon
                  name="check-circle-outline"
                  color={AppColors.primaryDark}
                />
              }
              title={l.action ?? ''}
              titleStyle={styles.w600}
              subtitle={`${l.actor_name ?? ''} · ${l.reason ?? ''}`}
              trailing={<StatusBadge label={l.new_status ?? ''} />}
            />
          ))}
        </SectionCard>
      </View>
    );
  }

  return (
    <View>
      <T style={styles.h23}>My applications</T>
      <Gap h={14} />
      {apps.length === 0 ? (
        <SectionCard>
          <T>No applications submitted yet. Browse jobs to apply.</T>
        </SectionCard>
      ) : (
        apps.map((a, i) => {
          const rep = a.latest_report ?? {};
          return (
            <View key={a.id ?? i} style={styles.cardWrap}>
              <SectionCard>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <T style={styles.jobTitle}>{a.job_title ?? ''}</T>
                    <T style={styles.muted125}>
                      {`${a.company_name ?? ''} · Applied ${
                        String(a.applied_at ?? '').split('T')[0]
                      }`}
                    </T>
                  </View>
                  <StatusBadge label={a.final_status ?? ''} />
                </View>
                <Gap h={10} />
                <KeyValueRow
                  label="CV Analysis Status"
                  value={a.cv_analysis_status ?? ''}
                />
                <KeyValueRow
                  label="Matching Percentage"
                  value={`${fixed0(rep.overall_match)}%`}
                />
                <KeyValueRow
                  label="Interview Status"
                  value={a.interview_status ?? 'Not Scheduled'}
                />
                <Gap h={10} />
                <OutlinedButton
                  style={styles.start}
                  label={'View CV Analysis & Status Timeline'}
                  onPress={() => openDetail(a.id)}
                />
              </SectionCard>
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  start: { alignSelf: 'flex-start' },
  h22: { fontSize: 22, fontWeight: '700' },
  h23: { fontSize: 23, fontWeight: '700' },
  muted: { color: AppColors.textSecondary },
  muted13: { color: AppColors.textSecondary, fontSize: 13 },
  muted125: { color: AppColors.textSecondary, fontSize: 12.5 },
  jobTitle: { fontWeight: '700', fontSize: 16 },
  w600: { fontWeight: '600' },
  cardWrap: { marginBottom: 12 },
});
