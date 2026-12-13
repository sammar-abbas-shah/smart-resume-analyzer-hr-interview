import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigator } from '../../navigation/Navigator';
import {
  ApiService,
  encodeQuery,
  errorMessage,
} from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { logErrors } from '../../utils/async';
import T from '../../components/AppText';
import Icon from '../../components/Icon';
import {
  ElevatedButton,
  OutlinedButton,
  TextButton,
} from '../../components/Buttons';
import { ChoiceChip, Wrap } from '../../components/Chips';
import { LoadingCenter } from '../../components/Feedback';
import { TextField } from '../../components/Inputs';
import { CircleAvatar, Gap, ListTile } from '../../components/Layout';
import {
  InfoBanner,
  KeyValueRow,
  SectionCard,
  StatusBadge,
  fixed0,
  joinList,
} from '../../components/ui';
import HrCvReportScreen from './HrCvReportScreen';

/**
 * Converted from flutter_app/lib/screens/hr/hr_manual_audit_screen.dart
 * Dedicated Manual Audit screen (Screens 51, 52, 61, 62):
 * Allows HR to inspect model-rejected CVs, compare job requirements vs. CV evidence,
 * and record an Accept (Restore Eligibility) or Confirm Rejection decision with a mandatory reason.
 */
export default function HrManualAuditScreen({ onInviteForInterview }) {
  const nav = useNavigator();
  const [filter, setFilter] = useState('rejected'); // 'rejected' | 'restored' | 'all'
  const [search, setSearch] = useState('');
  const [reason, setReason] = useState('');

  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const loadQueue = useCallback(
    (filterValue, searchValue) =>
      logErrors(async () => {
        setLoading(true);
        try {
          const q = encodeQuery(searchValue.trim());
          const res = await ApiService.get(
            `/api/applications/hr/manual-audit?filter=${filterValue}&q=${q}`,
          );
          setItems(Array.isArray(res.applications) ? res.applications : []);
        } finally {
          setLoading(false);
        }
      }),
    [],
  );

  useEffect(() => {
    loadQueue('rejected', '');
  }, [loadQueue]);

  const openAuditDetail = appId =>
    logErrors(async () => {
      setLoading(true);
      setValidationError(null);
      setSuccessMsg(null);
      setReason('');
      try {
        const res = await ApiService.get(`/api/applications/${appId}`);
        setSelected(res.application ?? {});
      } finally {
        setLoading(false);
      }
    });

  const submitDecision = async decision => {
    const r = reason.trim();
    if (r.length < 3) {
      setValidationError(
        'A blank reason cannot be submitted. Please enter your audit reason (at least 3 characters).',
      );
      return;
    }
    setSubmitting(true);
    setValidationError(null);
    setSuccessMsg(null);
    try {
      const appId = selected.id;
      const res = await ApiService.post(
        `/api/applications/${appId}/hr-decision`,
        { decision, reason: r },
      );
      setSelected(res.application ?? {});
      setSuccessMsg(
        decision === 'Eligible'
          ? 'Eligibility accepted and restored. Original rejection & CV remain saved in the audit trail.'
          : decision === 'Rejected'
          ? 'Rejection confirmed by HR. Actor, timestamp, and reason saved.'
          : 'Moved to Pending HR Review for further verification.',
      );
      setReason('');
      loadQueue(filter, search);
    } catch (e) {
      setValidationError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && selected == null) {
    return <LoadingCenter padding={32} />;
  }

  /* ----------------------------- Audit detail ----------------------------- */
  if (selected != null) {
    const app = selected;
    const rep = app.latest_report ?? {};
    const ext = rep.extracted ?? {};
    const logs = Array.isArray(app.audit_logs) ? app.audit_logs : [];
    const missing = Array.isArray(rep.missing_requirements)
      ? rep.missing_requirements
      : [];
    const currentStatus =
      app.final_status ?? app.cv_analysis_status ?? 'Rejected';

    return (
      <View>
        <TextButton
          style={styles.start}
          icon="arrow-back"
          label="Back to Audit Queue"
          onPress={() => setSelected(null)}
        />
        <View style={styles.row}>
          <View style={styles.flex}>
            <T style={styles.h22}>Audit application</T>
            <T style={styles.muted}>{`${app.candidate_name ?? ''} · ${
              app.job_title ?? ''
            }`}</T>
          </View>
          <StatusBadge label={currentStatus} />
        </View>
        <Gap h={14} />
        {successMsg != null ? (
          <>
            <InfoBanner text={successMsg} tone="info" />
            <Gap h={12} />
          </>
        ) : null}
        {validationError != null ? (
          <>
            <InfoBanner text={validationError} tone="danger" />
            <Gap h={12} />
          </>
        ) : null}

        {/* Model rejection reason & CV evidence comparison (Screens 52, 61) */}
        <SectionCard title="CV evidence vs. model rejection reason">
          <InfoBanner
            text={rep.eligibility_explanation ?? 'Flagged by AI CV Analyzer.'}
            tone={
              currentStatus === 'Eligible' || currentStatus === 'Shortlisted'
                ? 'info'
                : 'danger'
            }
          />
          <Gap h={12} />
          <KeyValueRow
            label="Original CV"
            value={`${app.cv_filename ?? ''} · retained`}
          />
          <KeyValueRow
            label="Overall Match"
            value={`${fixed0(rep.overall_match)}%`}
          />
          <KeyValueRow
            label="Qualification in CV"
            value={ext.qualification ?? 'Not identified'}
          />
          <KeyValueRow
            label="Subject in CV"
            value={ext.subject ?? 'Not identified'}
          />
          <KeyValueRow
            label="University in CV"
            value={ext.university ?? 'Not identified'}
          />
          <KeyValueRow
            label="Experience in CV"
            value={
              ext.experience_years != null
                ? `${ext.experience_years} years`
                : 'Not identified'
            }
          />
          <KeyValueRow label="Skills in CV" value={joinList(ext.skills)} />
          {missing.length > 0 ? (
            <>
              <Gap h={10} />
              <T style={styles.missingTitle}>Missing / Failed Criteria:</T>
              <Gap h={4} />
              {missing.map((m, i) => (
                <T key={i} style={styles.missingLine}>{`• ${m}`}</T>
              ))}
            </>
          ) : null}
          <Gap h={12} />
          <OutlinedButton
            style={styles.start}
            label={'Open Full Analysis Report & Correct Extracted Info'}
            onPress={async () => {
              await nav.push(() => (
                <HrCvReportScreen
                  applicationId={app.id}
                  onInviteForInterview={onInviteForInterview}
                />
              ));
              openAuditDetail(app.id);
            }}
          />
        </SectionCard>
        <Gap h={14} />

        {/* HR Manual Audit Decision Form (Screen 52 & 62) */}
        <SectionCard title="Manual audit decision (Accept or Reject)">
          <T style={styles.label}>Review reason (required)</T>
          <Gap h={6} />
          <TextField
            value={reason}
            onChangeText={setReason}
            maxLines={3}
            hint="e.g. Original CV verified; HR exception approved (or rejection confirmed)."
          />
          <Gap h={10} />
          <InfoBanner text="A blank reason cannot be submitted. The HR actor, timestamp, and reason are saved permanently while retaining the original CV and report." />
          <Gap h={14} />
          <ElevatedButton
            style={styles.start}
            label={'Accept & Restore Eligibility'}
            disabled={submitting}
            onPress={() => submitDecision('Eligible')}
          />
          <Gap h={10} />
          <ElevatedButton
            style={styles.start}
            backgroundColor={AppColors.dangerFg}
            label="Confirm Rejection"
            disabled={submitting}
            onPress={() => submitDecision('Rejected')}
          />
          <Gap h={10} />
          <OutlinedButton
            style={styles.start}
            label="Move to Further Review"
            disabled={submitting}
            onPress={() => submitDecision('Pending HR Review')}
          />
          {app.cv_analysis_status === 'Eligible' ? (
            <>
              <Gap h={10} />
              <OutlinedButton
                style={styles.start}
                label="Proceed to Invite for AI Interview"
                onPress={() => onInviteForInterview(app.id)}
              />
            </>
          ) : null}
        </SectionCard>
        <Gap h={14} />

        {/* Audit Trail (Screen 52) */}
        <SectionCard title="Audit trail">
          {logs.map((l, i) => (
            <ListTile
              key={l.id ?? i}
              leading={
                <Icon name="verified-user" color={AppColors.primaryDark} />
              }
              title={`${l.action ?? ''} · ${l.actor_name ?? ''}`}
              titleStyle={styles.logTitle}
              subtitle={`${l.reason ?? ''}\n${l.created_at ?? ''}`}
              subtitleStyle={styles.sub125}
              trailing={<StatusBadge label={l.new_status ?? ''} />}
            />
          ))}
        </SectionCard>
      </View>
    );
  }

  /* ------------------------------ Audit queue ----------------------------- */
  const filterChip = (value, label) => (
    <ChoiceChip
      key={value}
      label={label}
      selected={filter === value}
      onSelected={() => {
        setFilter(value);
        loadQueue(value, search);
      }}
    />
  );

  return (
    <View>
      <T style={styles.h23}>Audit queue</T>
      <Gap h={4} />
      <T style={styles.muted13}>
        Model-rejected CVs remain retained here for manual HR verification,
        acceptance (eligibility restoration), or final rejection.
      </T>
      <Gap h={14} />
      <TextField
        value={search}
        onChangeText={setSearch}
        hint="Search candidates or jobs..."
        suffixIcon="search"
        onSuffixPress={() => loadQueue(filter, search)}
        onSubmitted={() => loadQueue(filter, search)}
      />
      <Gap h={12} />
      <Wrap spacing={8} runSpacing={8}>
        {filterChip('rejected', 'Rejected')}
        {filterChip('restored', 'Restored')}
        {filterChip('all', 'All')}
      </Wrap>
      <Gap h={14} />
      {items.length === 0 ? (
        <SectionCard>
          <T>No applications in this audit queue.</T>
        </SectionCard>
      ) : (
        items.map((a, i) => {
          const rep = a.latest_report ?? {};
          const explanation = String(rep.eligibility_explanation ?? '');
          const isRestored = a.was_restored === true;
          return (
            <View key={a.id ?? i} style={styles.cardWrap}>
              <SectionCard>
                <View style={styles.row}>
                  <CircleAvatar>
                    <Icon name="person-outline" color={AppColors.primaryDark} />
                  </CircleAvatar>
                  <Gap w={10} />
                  <View style={styles.flex}>
                    <T style={styles.name}>{a.candidate_name ?? ''}</T>
                    <T style={styles.muted13}>{`${a.job_title ?? ''} · ${fixed0(
                      rep.overall_match,
                    )}% match`}</T>
                  </View>
                  <StatusBadge
                    label={
                      isRestored
                        ? `Restored · ${a.final_status ?? ''}`
                        : a.final_status ?? 'Rejected'
                    }
                  />
                </View>
                <Gap h={10} />
                {explanation.length > 0 ? (
                  <>
                    <InfoBanner
                      text={explanation}
                      tone={isRestored ? 'info' : 'danger'}
                    />
                    <Gap h={10} />
                  </>
                ) : null}
                <KeyValueRow
                  label="Original CV"
                  value={`${a.cv_filename ?? ''} · retained`}
                />
                <KeyValueRow
                  label="ML Category"
                  value={rep.predicted_category ?? '—'}
                />
                <Gap h={12} />
                <ElevatedButton
                  style={styles.start}
                  label="Audit application"
                  onPress={() => openAuditDetail(a.id)}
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
  name: { fontWeight: '700', fontSize: 15.5 },
  label: { fontWeight: '600', fontSize: 13.5 },
  missingTitle: { fontWeight: '700', fontSize: 13, color: AppColors.dangerFg },
  missingLine: { color: AppColors.dangerFg, fontSize: 13, marginBottom: 3 },
  logTitle: { fontWeight: '600', fontSize: 14 },
  sub125: { fontSize: 12.5 },
  cardWrap: { marginBottom: 12 },
});
