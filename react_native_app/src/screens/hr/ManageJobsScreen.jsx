import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { jobFromJson } from '../../models/models';
import {
  ApiService,
  encodeQuery,
  errorMessage,
} from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { logErrors } from '../../utils/async';
import T from '../../components/AppText';
import { ElevatedButton, OutlinedButton } from '../../components/Buttons';
import { ChoiceChip, Wrap } from '../../components/Chips';
import { BottomSheet } from '../../components/Dialogs';
import { LoadingCenter, useSnackbar } from '../../components/Feedback';
import { TextField } from '../../components/Inputs';
import { Gap } from '../../components/Layout';
import {
  CompanyLogoAvatar,
  KeyValueRow,
  SectionCard,
  StatusBadge,
} from '../../components/ui';

/** Returns true only if the logged-in HR belongs to the company that posted this job */
function isMyCompanyJob(user, job) {
  if (!user) {
    return false;
  }
  if (user.companyId != null && job.companyId != null) {
    return user.companyId === job.companyId;
  }
  return (
    user.companyName.trim().toLowerCase() ===
    job.companyName.trim().toLowerCase()
  );
}

/** Converted from flutter_app/lib/screens/hr/manage_jobs_screen.dart */
export default function ManageJobsScreen({
  onEditJob,
  onViewApplicants,
  onPostNew,
}) {
  const auth = useAuth();
  const { showSnackBar } = useSnackbar();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detailsJob, setDetailsJob] = useState(null);

  const load = useCallback(
    (statusValue, searchValue) =>
      logErrors(async () => {
        setLoading(true);
        try {
          const q = encodeQuery(searchValue.trim());
          const st = encodeQuery(statusValue);
          const res = await ApiService.get(`/api/jobs?q=${q}&status=${st}`);
          const rawList = Array.isArray(res.jobs) ? res.jobs : [];
          setJobs(rawList.map(jobFromJson));
        } finally {
          setLoading(false);
        }
      }),
    [],
  );

  useEffect(() => {
    load('All', '');
  }, [load]);

  const deleteJob = async id => {
    try {
      await ApiService.delete(`/api/jobs/${id}`);
      load(statusFilter, search);
    } catch (e) {
      showSnackBar(errorMessage(e), { backgroundColor: AppColors.dangerFg });
    }
  };

  const currentUser = auth.user;
  const j = detailsJob;

  return (
    <View>
      <View style={styles.row}>
        <T style={[styles.h23, styles.flex]}>Job listings</T>
        <ElevatedButton
          style={{ width: 140 }}
          label="Post new job"
          onPress={onPostNew}
        />
      </View>
      <Gap h={14} />
      <TextField
        value={search}
        onChangeText={setSearch}
        hint="Search job titles..."
        suffixIcon="search"
        onSuffixPress={() => load(statusFilter, search)}
        onSubmitted={() => load(statusFilter, search)}
      />
      <Gap h={12} />
      <Wrap spacing={8} runSpacing={8}>
        {['All', 'Open', 'Draft', 'Closed'].map(st => (
          <ChoiceChip
            key={st}
            label={st}
            selected={statusFilter === st}
            onSelected={() => {
              setStatusFilter(st);
              load(st, search);
            }}
          />
        ))}
      </Wrap>
      <Gap h={14} />
      {loading ? (
        <LoadingCenter padding={32} />
      ) : jobs.length === 0 ? (
        <SectionCard>
          <T>No job listings match your filters.</T>
        </SectionCard>
      ) : (
        jobs.map(job => {
          const isMyJob = isMyCompanyJob(currentUser, job);
          return (
            <View key={job.id} style={styles.cardWrap}>
              <SectionCard>
                <View style={styles.row}>
                  <CompanyLogoAvatar
                    companyName={job.companyName}
                    logoUrl={job.companyLogoUrl}
                    brandColor={job.companyBrandColor}
                    size={36}
                  />
                  <Gap w={10} />
                  <View style={styles.flex}>
                    <T style={styles.jobTitle}>{job.title}</T>
                    <T
                      style={styles.muted13}
                    >{`${job.companyName} · ${job.location}`}</T>
                  </View>
                  <StatusBadge label={job.status} />
                </View>
                <Gap h={10} />
                <KeyValueRow
                  label="Qualification"
                  value={job.requiredQualification}
                />
                <KeyValueRow
                  label="Required Subject"
                  value={job.requiredSubject}
                />
                <KeyValueRow
                  label="Required Experience"
                  value={job.requiredExperience}
                />
                <KeyValueRow
                  label="Gender / Age"
                  value={`${job.requiredGender} · ${job.requiredAge}`}
                />
                {isMyJob ? (
                  <KeyValueRow
                    label="Applications"
                    value={`${job.totalApplicants} total · ${job.eligibleApplicants} eligible · ${job.rejectedApplicants} rejected`}
                  />
                ) : null}
                <KeyValueRow label="Deadline" value={job.deadline} />
                <Gap h={12} />
                <Wrap spacing={8} runSpacing={8}>
                  {isMyJob
                    ? [
                        <ElevatedButton
                          key="a"
                          style={{ width: 135 }}
                          label="Analyze CVs"
                          onPress={() => onViewApplicants(job.id)}
                        />,
                        <OutlinedButton
                          key="e"
                          style={{ width: 105 }}
                          label="Edit Job"
                          onPress={() => onEditJob(job)}
                        />,
                        <OutlinedButton
                          key="d"
                          style={{ width: 100 }}
                          label="Delete"
                          color={AppColors.dangerFg}
                          onPress={() => deleteJob(job.id)}
                        />,
                        <OutlinedButton
                          key="v"
                          style={{ width: 120 }}
                          label="View Details"
                          onPress={() => setDetailsJob(job)}
                        />,
                      ]
                    : [
                        <OutlinedButton
                          key="v"
                          style={{ width: 140 }}
                          icon="visibility"
                          iconSize={16}
                          label="View Details"
                          onPress={() => setDetailsJob(job)}
                        />,
                      ]}
                </Wrap>
              </SectionCard>
            </View>
          );
        })
      )}

      {/* showModalBottomSheet -> job details */}
      <BottomSheet visible={j != null} onDismiss={() => setDetailsJob(null)}>
        {j ? (
          <View>
            <View style={styles.row}>
              <CompanyLogoAvatar
                companyName={j.companyName}
                logoUrl={j.companyLogoUrl}
                brandColor={j.companyBrandColor}
                size={40}
              />
              <Gap w={12} />
              <T style={[styles.sheetTitle, styles.flex]}>{j.title}</T>
              <StatusBadge label={j.status} />
            </View>
            <Gap h={6} />
            <T style={styles.muted}>{`${j.companyName} · ${j.location}`}</T>
            <Gap h={12} />
            <T style={styles.description}>{j.description}</T>
            <Gap h={12} />
            <KeyValueRow label="Employment" value={j.employmentType} />
            <KeyValueRow label="Salary" value={j.salaryRange} />
            <KeyValueRow
              label="Qualification"
              value={j.requiredQualification}
            />
            <KeyValueRow label="Subject" value={j.requiredSubject} />
            <KeyValueRow label="Experience" value={j.requiredExperience} />
            <KeyValueRow
              label="Gender / Age"
              value={`${j.requiredGender} · ${j.requiredAge}`}
            />
            <KeyValueRow
              label="Required Skills"
              value={j.requiredSkills.join(', ')}
            />
            <KeyValueRow label="Deadline" value={j.deadline} />
            <Gap h={16} />
            <OutlinedButton label="Close" onPress={() => setDetailsJob(null)} />
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  h23: { fontSize: 23, fontWeight: '700' },
  muted: { color: AppColors.textSecondary },
  muted13: { color: AppColors.textSecondary, fontSize: 13 },
  jobTitle: { fontSize: 16.5, fontWeight: '700' },
  sheetTitle: { fontSize: 20, fontWeight: '700' },
  description: { fontSize: 14, lineHeight: 14 * 1.4 },
  cardWrap: { marginBottom: 14 },
});
