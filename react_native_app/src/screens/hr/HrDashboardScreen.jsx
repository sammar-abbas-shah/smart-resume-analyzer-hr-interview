import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationsContext';
import { ApiService, errorMessage } from '../../services/apiService';
import { AppColors, withAlpha } from '../../theme/appTheme';
import { logErrors } from '../../utils/async';
import { pickSingleFile } from '../../utils/filePicker';
import T from '../../components/AppText';
import Icon from '../../components/Icon';
import { ElevatedButton, OutlinedButton } from '../../components/Buttons';
import { LoadingCenter } from '../../components/Feedback';
import {
  CircleAvatar,
  Gap,
  GridCount,
  ListTile,
  useContentWidth,
} from '../../components/Layout';
import {
  CompanyLogoAvatar,
  InfoBanner,
  KeyValueRow,
  MetricCard,
  NotificationCenterPanel,
  SectionCard,
  StatusBadge,
  fixed0,
} from '../../components/ui';

/** Converted from flutter_app/lib/screens/hr/hr_dashboard_screen.dart */
export default function HrDashboardScreen({ onNavigate }) {
  const auth = useAuth();
  const width = useContentWidth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const notif = useNotifications();
  const subscribeNotif = notif.subscribe;

  // quiet = refresh the numbers in place (used when a new notification arrives)
  const load = useCallback(async (quiet = false) => {
    if (!quiet) {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await ApiService.get('/api/dashboard/hr');
      setData(res);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => subscribeNotif(() => load(true)), [subscribeNotif, load]);

  const updateLogo = () =>
    logErrors(async () => {
      const picked = await pickSingleFile('image');
      if (!picked) {
        return;
      }
      await ApiService.uploadCompanyLogo({ file: picked });
      await auth.refreshUser();
      await load();
    });

  if (loading) {
    return <LoadingCenter padding={40} />;
  }
  if (error != null) {
    return <InfoBanner text={error} tone="danger" />;
  }

  const s = data?.summary ?? {};
  const ov = data?.cv_analyzer_overview ?? {};
  const stats = Array.isArray(data?.application_statistics)
    ? data.application_statistics
    : [];
  const recentJobs = Array.isArray(data?.recent_jobs) ? data.recent_jobs : [];
  const recentApps = Array.isArray(data?.recent_applicants)
    ? data.recent_applicants
    : [];
  const recentResults = Array.isArray(data?.recent_interview_results)
    ? data.recent_interview_results
    : [];
  const notifCenter = data?.notification_center ?? {};
  const notifications = Array.isArray(notifCenter.notifications)
    ? notifCenter.notifications
    : [];
  const unreadNotifs = notifCenter.unread_count ?? 0;

  const co = data?.company ?? null;
  const coName = String(co?.name ?? auth.user?.companyName ?? 'Company');
  const coLogo = String(co?.logo_url ?? auth.user?.companyLogoUrl ?? '');
  const coColor = String(
    co?.brand_color ?? auth.user?.companyBrandColor ?? '#2EB67D',
  );

  const dotRow = (label, count, color) => (
    <View style={styles.dotRow}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Gap w={10} />
      <T style={styles.dotLabel}>{label}</T>
      <T style={styles.dotCount}>{count}</T>
    </View>
  );

  const wide = width >= 750;
  const left = (
    <SectionCard title="CV Analyzer overview">
      {dotRow('Eligible', `${ov.eligible ?? 0}`, AppColors.primary)}
      {dotRow('Pending review', `${ov.pending_review ?? 0}`, '#D99B26')}
      {dotRow(
        'Ineligible / Rejected',
        `${ov.ineligible ?? 0}`,
        AppColors.dangerFg,
      )}
    </SectionCard>
  );
  const maxVal = stats.reduce(
    (m, e) => (Number(e.count) > m ? Number(e.count) : m),
    1,
  );
  const right = (
    <SectionCard title="Application statistics">
      <View style={styles.chart}>
        {stats.map((e, i) => {
          const h = (Number(e.count) / maxVal) * 70 + 12;
          return (
            <View key={`${e.day}_${i}`} style={styles.barCol}>
              <View style={[styles.bar, { height: h }]} />
              <Gap h={6} />
              <T style={styles.barLabel}>{e.day ?? ''}</T>
            </View>
          );
        })}
      </View>
    </SectionCard>
  );

  return (
    <View>
      <View style={styles.companyCard}>
        <CompanyLogoAvatar
          companyName={coName}
          logoUrl={coLogo}
          brandColor={coColor}
          size={48}
        />
        <Gap w={14} />
        <View style={styles.flex}>
          <T style={styles.companyName}>{coName}</T>
          <T style={styles.companyMeta}>
            {`${co?.industry ?? 'Technology'} · ${
              co?.location ?? 'Pakistan'
            } · ${s.company_posted_jobs ?? 0} company jobs`}
          </T>
        </View>
        <OutlinedButton
          icon="upload"
          iconSize={16}
          label="Update Logo"
          onPress={updateLogo}
        />
      </View>

      <View style={styles.row}>
        <View style={styles.flex}>
          <T style={styles.eyebrow}>HR DASHBOARD</T>
          <Gap h={2} />
          <T style={styles.h24}>Recruitment overview</T>
          <T style={styles.muted135}>
            Jobs, applications and interviews at a glance.
          </T>
        </View>
        <ElevatedButton
          label="Post new job"
          style={{ width: 145 }}
          onPress={() => onNavigate('post_job')}
        />
      </View>
      <Gap h={18} />

      <GridCount
        columns={w => (w >= 700 ? 4 : 2)}
        aspectRatio={w => (w >= 700 ? 1.55 : 1.3)}
        spacing={12}
        runSpacing={12}
      >
        <MetricCard
          value={`${s.total_posted_jobs ?? 0}`}
          label="Total posted jobs"
          icon="work-outline"
          highlight
        />
        <MetricCard
          value={`${s.total_applications ?? 0}`}
          label="Total applications"
          icon="assignment"
        />
        <MetricCard
          value={`${s.eligible_candidates ?? 0}`}
          label="Eligible candidates"
          icon="verified"
        />
        <MetricCard
          value={`${s.pending_applications ?? 0}`}
          label="Pending applications"
          icon="schedule"
        />
      </GridCount>
      <Gap h={16} />

      <NotificationCenterPanel
        notifications={notifications}
        unreadCount={unreadNotifs}
        onMarkAllRead={() => logErrors(() => notif.markAllRead())}
        onMarkOneRead={id => logErrors(() => notif.markRead(id))}
      />
      <Gap h={12} />

      <SectionCard padding={0}>
        <KeyValueRow
          label="Rejected / ineligible applications"
          value={`${s.rejected_applications ?? 0}`}
        />
        <KeyValueRow
          label="Scheduled interviews"
          value={`${s.scheduled_interviews ?? 0}`}
        />
        <KeyValueRow
          label="Completed interviews"
          value={`${s.completed_interviews ?? 0}`}
        />
      </SectionCard>
      <Gap h={16} />

      {wide ? (
        <View style={[styles.row, styles.alignStart]}>
          <View style={styles.flex}>{left}</View>
          <Gap w={14} />
          <View style={styles.flex}>{right}</View>
        </View>
      ) : (
        <View>
          {left}
          <Gap h={14} />
          {right}
        </View>
      )}
      <Gap h={16} />

      <SectionCard title="Recent job posts">
        {recentJobs.map((j, i) => (
          <ListTile
            key={j.id ?? i}
            leading={
              <View style={styles.jobIcon}>
                <Icon
                  name="work-outline"
                  color={AppColors.primaryDark}
                  size={20}
                />
              </View>
            }
            title={j.title ?? ''}
            titleStyle={styles.w600}
            subtitle={`${j.company_name ?? ''} · ${j.location ?? ''}`}
            subtitleStyle={styles.sub125}
            trailing={<StatusBadge label={j.status ?? 'Open'} />}
            onPress={() => onNavigate('manage_jobs')}
          />
        ))}
      </SectionCard>
      <Gap h={14} />

      <SectionCard title="Recent applicants">
        {recentApps.map((a, i) => (
          <ListTile
            key={a.id ?? i}
            leading={
              <CircleAvatar>
                <Icon name="person-outline" color={AppColors.primaryDark} />
              </CircleAvatar>
            }
            title={a.candidate_name ?? ''}
            titleStyle={styles.w600}
            subtitle={`${a.job_title ?? ''} · ${fixed0(
              a.overall_match,
            )}% match`}
            subtitleStyle={styles.sub125}
            trailing={
              <StatusBadge
                label={a.final_status ?? a.cv_analysis_status ?? ''}
              />
            }
            onPress={() => onNavigate('cv_analyzer')}
          />
        ))}
      </SectionCard>
      <Gap h={14} />

      <SectionCard title="Recent interview results">
        {recentResults.length === 0 ? (
          <T style={{ color: AppColors.textSecondary }}>
            No completed interviews yet.
          </T>
        ) : (
          recentResults.map((r, i) => (
            <ListTile
              key={r.id ?? i}
              title={`${r.candidate_name ?? ''} · ${r.job_title ?? ''}`}
              titleStyle={styles.w600}
              subtitle={`Answered ${r.answered_count ?? 0} of ${
                r.total_questions ?? 0
              } · Decision: ${r.hr_decision ?? ''}`}
              trailing={<StatusBadge label={`${r.overall_score ?? 0} / 10`} />}
              onPress={() => onNavigate('interview_results')}
            />
          ))
        )}
      </SectionCard>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  alignStart: { alignItems: 'flex-start' },
  companyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    padding: 14,
    backgroundColor: AppColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  companyName: { fontSize: 18, fontWeight: '700' },
  companyMeta: { color: AppColors.textSecondary, fontSize: 12.5 },
  eyebrow: { fontSize: 11.5, fontWeight: '700', color: AppColors.primaryDark },
  h24: { fontSize: 24, fontWeight: '700' },
  muted135: { color: AppColors.textSecondary, fontSize: 13.5 },
  dotRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  dotLabel: { flex: 1, fontSize: 14 },
  dotCount: { fontWeight: '700', fontSize: 15, color: AppColors.primaryDark },
  chart: {
    height: 110,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
  },
  barCol: { alignItems: 'center', justifyContent: 'flex-end' },
  bar: {
    width: 18,
    borderRadius: 5,
    backgroundColor: withAlpha(AppColors.primary, 0.75),
  },
  barLabel: { fontSize: 11.5, color: AppColors.textSecondary },
  jobIcon: {
    padding: 8,
    backgroundColor: AppColors.primarySoft,
    borderRadius: 8,
  },
  w600: { fontWeight: '600' },
  sub125: { fontSize: 12.5 },
});
