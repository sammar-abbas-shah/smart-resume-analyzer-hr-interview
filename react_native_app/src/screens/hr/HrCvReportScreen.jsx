import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useNavigator } from '../../navigation/Navigator';
import { ApiService, errorMessage } from '../../services/apiService';
import { useSnackbar } from '../../components/Feedback';
import { AppColors } from '../../theme/appTheme';
import { logErrors, splitCsv, tryParseDouble } from '../../utils/async';
import { PageScaffold } from '../../components/AppBar';
import T from '../../components/AppText';
import Icon from '../../components/Icon';
import { ElevatedButton, OutlinedButton } from '../../components/Buttons';
import { TextField } from '../../components/Inputs';
import { Gap, ListTile } from '../../components/Layout';
import {
  InfoBanner,
  KeyValueRow,
  MatchProgressRow,
  RequirementFulfillmentCard,
  SectionCard,
  StatusBadge,
  fixed0,
  joinList,
} from '../../components/ui';

/** Converted from flutter_app/lib/screens/hr/hr_cv_report_screen.dart (pushed route) */
export default function HrCvReportScreen({
  applicationId,
  onInviteForInterview,
}) {
  const nav = useNavigator();
  const { showSnackBar } = useSnackbar();
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  const [qual, setQual] = useState('');
  const [subj, setSubj] = useState('');
  const [uni, setUni] = useState('');
  const [exp, setExp] = useState('');
  const [skills, setSkills] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(
    () =>
      logErrors(async () => {
        setLoading(true);
        try {
          const res = await ApiService.get(
            `/api/applications/${applicationId}`,
          );
          const a = res.application ?? {};
          const rep = a.latest_report ?? {};
          const ext = rep.extracted ?? {};
          setQual(ext.qualification ?? '');
          setSubj(ext.subject ?? '');
          setUni(ext.university ?? '');
          setExp(
            ext.experience_years != null ? String(ext.experience_years) : '',
          );
          setSkills(joinList(ext.skills));
          setApp(a);
        } finally {
          setLoading(false);
        }
      }),
    [applicationId],
  );

  useEffect(() => {
    load();
  }, [load]);

  const saveCorrection = () =>
    logErrors(async () => {
      await ApiService.put(`/api/applications/${applicationId}/correct`, {
        qualification: qual.trim(),
        subject: subj.trim(),
        university: uni.trim(),
        experience_years: tryParseDouble(exp),
        skills: splitCsv(skills),
        review_note:
          'HR corrected extracted CV fields and triggered reanalysis.',
      });
      setEditing(false);
      load();
    });

  const recordDecision = async decision => {
    const r =
      reason.trim().length === 0
        ? `Verified against original CV by HR (${decision}).`
        : reason.trim();
    try {
      const res = await ApiService.post(
        `/api/applications/${applicationId}/hr-decision`,
        { decision, reason: r },
      );
      setReason('');
      showSnackBar(res.message ?? 'Decision recorded.');
      load();
    } catch (e) {
      showSnackBar(errorMessage(e), { backgroundColor: AppColors.dangerFg });
    }
  };

  if (loading) {
    return (
      <PageScaffold title="CV analysis & audit">
        <View style={styles.center}>
          <ActivityIndicator size="large" color={AppColors.primary} />
        </View>
      </PageScaffold>
    );
  }
  if (app == null) {
    return (
      <PageScaffold title="CV analysis & audit">
        <View style={styles.center}>
          <T>Application not found.</T>
        </View>
      </PageScaffold>
    );
  }

  const rep = app.latest_report ?? {};
  const fulfillment = app.requirement_fulfillment ?? null;
  const ext = rep.extracted ?? {};
  const matched = Array.isArray(rep.matched_requirements)
    ? rep.matched_requirements
    : [];
  const missing = Array.isArray(rep.missing_requirements)
    ? rep.missing_requirements
    : [];
  const logs = Array.isArray(app.audit_logs) ? app.audit_logs : [];
  const policyStatus = rep.institution_policy_status ?? 'Clear';

  return (
    <PageScaffold title="CV analysis & audit" maxWidth={820} padding={16}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <T style={styles.h22}>{app.candidate_name ?? ''}</T>
          <T style={styles.muted}>{`${app.job_title ?? ''} · ${
            app.company_name ?? ''
          }`}</T>
        </View>
        <StatusBadge label={app.final_status ?? rep.status ?? ''} />
      </View>
      <Gap h={14} />
      {fulfillment != null ? (
        <>
          <RequirementFulfillmentCard fulfillment={fulfillment} />
          <Gap h={14} />
        </>
      ) : null}

      {/* Overall Match Highlight Card (Screens 17-19) */}
      <View style={styles.matchCard}>
        <View>
          <T style={styles.eyebrow}>OVERALL CV MATCH</T>
          <T style={styles.bigPct}>{`${fixed0(rep.overall_match)}%`}</T>
        </View>
        <View style={styles.matchRight}>
          <T style={styles.mlCat}>{`ML Category: ${
            rep.predicted_category ?? '—'
          }`}</T>
          <T style={styles.muted12}>{`Semantic Score: ${fixed0(
            rep.semantic_ml_score,
          )}%`}</T>
          <T style={styles.muted12}>{`Report v${rep.version ?? 1}`}</T>
        </View>
      </View>
      <Gap h={14} />
      {policyStatus !== 'Clear' ? (
        <>
          <InfoBanner text={rep.institution_policy_note ?? ''} tone="warning" />
          <Gap h={14} />
        </>
      ) : null}

      <SectionCard title="Matching breakdown">
        <MatchProgressRow
          label="Education Match"
          percentage={rep.education_match ?? 0}
        />
        <MatchProgressRow
          label="Subject Match"
          percentage={rep.subject_match ?? 0}
        />
        <MatchProgressRow
          label="Experience Match"
          percentage={rep.experience_match ?? 0}
        />
        <MatchProgressRow
          label="Skills Match"
          percentage={rep.skills_match ?? 0}
        />
        <MatchProgressRow
          label="Certifications Match"
          percentage={rep.certification_match ?? 100}
        />
        <Gap h={10} />
        <InfoBanner
          text={`${rep.eligibility_explanation ?? ''}\n${
            rep.ai_recommendation ?? ''
          }`}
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

      {matched.length > 0 || missing.length > 0 ? (
        <SectionCard title={'Matched & missing requirements'}>
          {matched.map((m, i) => (
            <T
              key={`m${i}`}
              style={[styles.reqLine, { color: AppColors.primaryDark }]}
            >{`✓ ${m}`}</T>
          ))}
          {missing.map((m, i) => (
            <T
              key={`x${i}`}
              style={[styles.reqLine, { color: AppColors.dangerFg }]}
            >{`✕ ${m}`}</T>
          ))}
        </SectionCard>
      ) : null}
      <Gap h={14} />

      {/* Extracted Information + Correct & Reanalyze (Screens 21-22) */}
      <SectionCard
        title={
          editing
            ? 'Correct extracted details (creates new analysis version)'
            : 'Extracted candidate information'
        }
      >
        {editing ? (
          <View>
            <TextField
              value={qual}
              onChangeText={setQual}
              label="Qualification"
            />
            <Gap h={10} />
            <TextField
              value={subj}
              onChangeText={setSubj}
              label="Subject / Degree"
            />
            <Gap h={10} />
            <TextField
              value={uni}
              onChangeText={setUni}
              label="University / Institution"
            />
            <Gap h={10} />
            <TextField
              value={exp}
              onChangeText={setExp}
              label="Years of Experience"
            />
            <Gap h={10} />
            <TextField
              value={skills}
              onChangeText={setSkills}
              label="Skills (comma separated)"
            />
            <Gap h={14} />
            <View style={styles.row}>
              <ElevatedButton
                style={styles.flex}
                label="Save & reanalyze"
                onPress={saveCorrection}
              />
              <Gap w={10} />
              <OutlinedButton
                style={styles.flex}
                label="Cancel"
                onPress={() => setEditing(false)}
              />
            </View>
          </View>
        ) : (
          <View>
            <KeyValueRow label="Email" value={ext.email ?? ''} />
            <KeyValueRow label="Phone" value={ext.phone ?? ''} />
            <KeyValueRow
              label="Qualification"
              value={ext.qualification ?? ''}
            />
            <KeyValueRow label="Subject" value={ext.subject ?? ''} />
            <KeyValueRow label="University" value={ext.university ?? ''} />
            <KeyValueRow
              label="Graduation Year"
              value={ext.graduation_year ?? ''}
            />
            <KeyValueRow
              label="Experience"
              value={
                ext.experience_years != null
                  ? `${ext.experience_years} years`
                  : 'Not identified'
              }
            />
            <KeyValueRow label="Skills" value={joinList(ext.skills)} />
            <KeyValueRow
              label="Projects"
              value={joinList(ext.projects, '; ')}
            />
            <Gap h={12} />
            <OutlinedButton
              style={styles.center0}
              label="Correct extracted information"
              onPress={() => setEditing(true)}
            />
          </View>
        )}
      </SectionCard>
      <Gap h={14} />

      {/* HR Override & Decision Controls (Screens 20, 24, 52, 62) */}
      <SectionCard title="HR decision & override (advisory AI)">
        <TextField
          value={reason}
          onChangeText={setReason}
          label="HR Review Reason / Decision Note"
          hint="Original CV verified; decision recorded."
        />
        <Gap h={12} />
        <View style={styles.row}>
          <ElevatedButton
            style={styles.flex}
            label="Approve / Move to Eligible"
            onPress={() => recordDecision('Eligible')}
          />
          <Gap w={10} />
          <OutlinedButton
            style={styles.flex}
            label="Shortlist"
            onPress={() => recordDecision('Shortlisted')}
          />
        </View>
        <Gap h={10} />
        <View style={styles.row}>
          <OutlinedButton
            style={styles.flex}
            label="Reconsider"
            onPress={() => recordDecision('Pending HR Review')}
          />
          <Gap w={10} />
          <ElevatedButton
            style={styles.flex}
            backgroundColor={AppColors.dangerFg}
            label="Confirm Rejection"
            onPress={() => recordDecision('Rejected')}
          />
        </View>
        {app.cv_analysis_status === 'Eligible' ? (
          <>
            <Gap h={10} />
            <OutlinedButton
              style={styles.start}
              label={'Configure & Invite for AI Interview'}
              onPress={() => {
                nav.pop();
                onInviteForInterview(applicationId);
              }}
            />
          </>
        ) : null}
      </SectionCard>
      <Gap h={14} />

      {/* Audit Trail (Screen 23) */}
      <SectionCard title={'Audit trail & history'}>
        {logs.map((l, i) => (
          <ListTile
            key={l.id ?? i}
            leading={<Icon name="history" color={AppColors.primaryDark} />}
            title={`${l.action ?? ''} · ${l.actor_name ?? ''}`}
            titleStyle={styles.logTitle}
            subtitle={l.reason ?? ''}
            subtitleStyle={styles.sub125}
            trailing={<StatusBadge label={l.new_status ?? ''} />}
          />
        ))}
      </SectionCard>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  center: {
    flex: 1,
    minHeight: 300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center0: { alignSelf: 'center' },
  start: { alignSelf: 'flex-start' },
  h22: { fontSize: 22, fontWeight: '700' },
  muted: { color: AppColors.textSecondary },
  muted12: { color: AppColors.textSecondary, fontSize: 12 },
  matchCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: AppColors.primarySoft,
    borderRadius: 14,
  },
  matchRight: { alignItems: 'flex-end', flexShrink: 1, marginLeft: 12 },
  eyebrow: { fontSize: 11.5, fontWeight: '700', color: AppColors.primaryDark },
  bigPct: { fontSize: 28, fontWeight: '800', color: AppColors.primaryDark },
  mlCat: {
    fontWeight: '600',
    color: AppColors.primaryDark,
    fontSize: 12.5,
    textAlign: 'right',
  },
  reqLine: { marginBottom: 4 },
  logTitle: { fontWeight: '600', fontSize: 14 },
  sub125: { fontSize: 12.5 },
});
