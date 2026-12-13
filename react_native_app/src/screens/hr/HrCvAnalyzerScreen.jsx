import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigator } from '../../navigation/Navigator';
import { ApiService, encodeQuery } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { logErrors } from '../../utils/async';
import T from '../../components/AppText';
import Icon from '../../components/Icon';
import { ElevatedButton, OutlinedButton } from '../../components/Buttons';
import { ChoiceChip, Wrap } from '../../components/Chips';
import { LoadingCenter } from '../../components/Feedback';
import { TextField } from '../../components/Inputs';
import { CircleAvatar, Gap } from '../../components/Layout';
import {
  InfoBanner,
  KeyValueRow,
  SectionCard,
  StatusBadge,
  fixed0,
} from '../../components/ui';
import HrCvReportScreen from './HrCvReportScreen';

/** Converted from flutter_app/lib/screens/hr/hr_cv_analyzer_screen.dart */
export default function HrCvAnalyzerScreen({
  initialTab = 'eligible',
  filterJobId = null,
  onInviteForInterview,
}) {
  const nav = useNavigator();
  const [tab, setTab] = useState(initialTab); // 'all' | 'eligible' | 'rejected' | 'pending'
  const [search, setSearch] = useState('');
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const tabRef = useRef(tab);
  const searchRef = useRef(search);
  tabRef.current = tab;
  searchRef.current = search;

  const load = useCallback(
    (tabValue = tabRef.current) =>
      logErrors(async () => {
        setLoading(true);
        try {
          const q = encodeQuery(searchRef.current.trim());
          const jobParam = filterJobId != null ? `&job_id=${filterJobId}` : '';
          const res = await ApiService.get(
            `/api/applications/hr?tab=${tabValue}&q=${q}${jobParam}`,
          );
          setApps(Array.isArray(res.applications) ? res.applications : []);
        } finally {
          setLoading(false);
        }
      }),
    [filterJobId],
  );

  // initState + didUpdateWidget(initialTab / filterJobId changed)
  useEffect(() => {
    setTab(initialTab);
    tabRef.current = initialTab;
    load(initialTab);
  }, [initialTab, filterJobId, load]);

  const openReport = async appId => {
    await nav.push(() => (
      <HrCvReportScreen
        applicationId={appId}
        onInviteForInterview={onInviteForInterview}
      />
    ));
    load();
  };

  const tabBtn = (key, label) => (
    <ChoiceChip
      key={key}
      label={label}
      selected={tab === key}
      onSelected={() => {
        setTab(key);
        tabRef.current = key;
        load(key);
      }}
    />
  );

  return (
    <View>
      <T style={styles.h23}>
        {tab === 'all'
          ? 'All applicants'
          : tab === 'eligible'
          ? 'Eligible CVs'
          : tab === 'rejected'
          ? 'Rejected / ineligible CVs'
          : 'Pending HR review'}
      </T>
      <Gap h={4} />
      <T style={styles.muted13}>
        Original CV files and analysis history are retained for HR verification
        and override.
      </T>
      <Gap h={14} />
      <TextField
        value={search}
        onChangeText={setSearch}
        hint="Search candidates or jobs..."
        suffixIcon="search"
        onSuffixPress={() => load()}
        onSubmitted={() => load()}
      />
      <Gap h={12} />
      {/* 3 Tabs + All matching Screens 13-16 */}
      <Wrap spacing={8} runSpacing={8}>
        {tabBtn('eligible', 'Eligible')}
        {tabBtn('rejected', 'Rejected')}
        {tabBtn('pending', 'Pending Review')}
        {tabBtn('all', 'All Applicants')}
      </Wrap>
      <Gap h={14} />
      {loading ? (
        <LoadingCenter padding={32} />
      ) : apps.length === 0 ? (
        <SectionCard>
          <T>No candidate applications in this category.</T>
        </SectionCard>
      ) : (
        apps.map((a, i) => {
          const rep = a.latest_report ?? {};
          const ext = rep.extracted ?? {};
          const policyFlag = rep.institution_policy_status ?? 'Clear';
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
                    label={a.final_status ?? a.cv_analysis_status ?? ''}
                  />
                </View>
                <Gap h={10} />
                {policyFlag !== 'Clear' ? (
                  <>
                    <InfoBanner
                      text={rep.institution_policy_note ?? policyFlag}
                      tone="warning"
                    />
                    <Gap h={10} />
                  </>
                ) : null}
                <KeyValueRow
                  label="Qualification"
                  value={ext.qualification ?? 'Not identified'}
                />
                <KeyValueRow
                  label="Subject"
                  value={ext.subject ?? 'Not identified'}
                />
                <KeyValueRow label="CV File" value={a.cv_filename ?? ''} />
                <KeyValueRow
                  label="ML Category"
                  value={rep.predicted_category ?? '—'}
                />
                <KeyValueRow label="Institution Flag" value={policyFlag} />
                <Gap h={12} />
                <View style={styles.row}>
                  <ElevatedButton
                    style={styles.flex}
                    label="View Analysis & Audit"
                    onPress={() => openReport(a.id)}
                  />
                  {a.cv_analysis_status === 'Eligible' ? (
                    <>
                      <Gap w={10} />
                      <OutlinedButton
                        style={styles.flex}
                        label="Invite for Interview"
                        onPress={() => onInviteForInterview(a.id)}
                      />
                    </>
                  ) : null}
                </View>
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
  h23: { fontSize: 23, fontWeight: '700' },
  muted13: { color: AppColors.textSecondary, fontSize: 13 },
  name: { fontWeight: '700', fontSize: 15.5 },
  cardWrap: { marginBottom: 12 },
});
