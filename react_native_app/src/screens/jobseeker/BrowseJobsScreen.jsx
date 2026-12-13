import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppConstants } from '../../config/constants';
import { jobFromJson } from '../../models/models';
import { ApiService, encodeQuery } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { logErrors } from '../../utils/async';
import T from '../../components/AppText';
import { ElevatedButton, OutlinedButton } from '../../components/Buttons';
import { Wrap } from '../../components/Chips';
import { BottomSheet } from '../../components/Dialogs';
import { LoadingCenter } from '../../components/Feedback';
import { Dropdown, TextField } from '../../components/Inputs';
import { Gap } from '../../components/Layout';
import {
  CompanyLogoAvatar,
  KeyValueRow,
  SectionCard,
  StatusBadge,
} from '../../components/ui';

/** Converted from flutter_app/lib/screens/jobseeker/browse_jobs_screen.dart */
export default function BrowseJobsScreen({ onApplyJob }) {
  const [search, setSearch] = useState('');
  const [loc, setLoc] = useState('');
  const [qualFilter, setQualFilter] = useState('All');
  const [subjFilter, setSubjFilter] = useState('All');
  const [expFilter, setExpFilter] = useState('All');
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detailsJob, setDetailsJob] = useState(null);

  // Latest filter values (the Flutter screen read them from its controllers/state)
  const f = useRef({ search, loc, qualFilter, subjFilter, expFilter });
  f.current = { search, loc, qualFilter, subjFilter, expFilter };

  const load = useCallback(
    (overrides = {}) =>
      logErrors(async () => {
        const v = { ...f.current, ...overrides };
        setLoading(true);
        try {
          const params = [];
          if (v.search.trim().length > 0) {
            params.push(`q=${encodeQuery(v.search.trim())}`);
          }
          if (v.qualFilter !== 'All') {
            params.push(`qualification=${encodeQuery(v.qualFilter)}`);
          }
          if (v.subjFilter !== 'All') {
            params.push(`subject=${encodeQuery(v.subjFilter)}`);
          }
          if (v.expFilter !== 'All') {
            params.push(`experience=${encodeQuery(v.expFilter)}`);
          }
          if (v.loc.trim().length > 0) {
            params.push(`location=${encodeQuery(v.loc.trim())}`);
          }
          const query = params.length === 0 ? '' : `?${params.join('&')}`;
          const res = await ApiService.get(`/api/jobs${query}`);
          setJobs((Array.isArray(res.jobs) ? res.jobs : []).map(jobFromJson));
        } finally {
          setLoading(false);
        }
      }),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  const resetFilters = () => {
    setSearch('');
    setLoc('');
    setQualFilter('All');
    setSubjFilter('All');
    setExpFilter('All');
    load({
      search: '',
      loc: '',
      qualFilter: 'All',
      subjFilter: 'All',
      expFilter: 'All',
    });
  };

  const subjects =
    qualFilter === 'All'
      ? ['All']
      : ['All', ...(AppConstants.qualificationSubjects[qualFilter] ?? [])];
  const subjEff = subjects.includes(subjFilter) ? subjFilter : 'All';

  const qualItems = ['All', ...AppConstants.qualificationLevels];
  const expItems = ['All', ...AppConstants.experienceOptions];
  const j = detailsJob;

  return (
    <View>
      <T style={styles.h23}>Jobs for you</T>
      <Gap h={12} />
      <SectionCard>
        <TextField
          value={search}
          onChangeText={setSearch}
          hint="Search jobs, companies, or skills..."
          suffixIcon="search"
          onSuffixPress={() => load()}
          onSubmitted={() => load()}
        />
        <Gap h={10} />
        <Wrap spacing={10} runSpacing={10}>
          <Dropdown
            style={styles.w190}
            label="Qualification"
            value={qualFilter}
            items={qualItems}
            onChange={v => {
              const q = v ?? 'All';
              setQualFilter(q);
              setSubjFilter('All');
              load({ qualFilter: q, subjFilter: 'All' });
            }}
          />
          <Dropdown
            style={styles.w190}
            label="Subject"
            value={subjEff}
            items={subjects}
            onChange={v => {
              const s = v ?? 'All';
              setSubjFilter(s);
              load({ subjFilter: s });
            }}
          />
          <Dropdown
            style={styles.w190}
            label="Experience"
            value={expFilter}
            items={expItems}
            onChange={v => {
              const e = v ?? 'All';
              setExpFilter(e);
              load({ expFilter: e });
            }}
          />
          <TextField
            style={styles.w170}
            value={loc}
            onChangeText={setLoc}
            label="Location"
            hint="City"
            onSubmitted={() => load()}
          />
        </Wrap>
      </SectionCard>
      <Gap h={14} />
      {loading ? (
        <LoadingCenter padding={32} />
      ) : jobs.length === 0 ? (
        <SectionCard>
          <T style={styles.emptyTitle}>No matching jobs</T>
          <Gap h={4} />
          <T style={styles.muted}>Try another search or filter.</T>
          <Gap h={12} />
          <OutlinedButton
            style={styles.start}
            label="Reset filters"
            onPress={resetFilters}
          />
        </SectionCard>
      ) : (
        jobs.map(job => (
          <View key={job.id} style={styles.cardWrap}>
            <SectionCard>
              <View style={styles.row}>
                <CompanyLogoAvatar
                  companyName={job.companyName}
                  logoUrl={job.companyLogoUrl}
                  brandColor={job.companyBrandColor}
                  size={38}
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
              <KeyValueRow label="Salary" value={job.salaryRange} />
              <KeyValueRow
                label="Qualification"
                value={job.requiredQualification}
              />
              <KeyValueRow label="Subject" value={job.requiredSubject} />
              <KeyValueRow label="Experience" value={job.requiredExperience} />
              <KeyValueRow
                label="Gender / Age"
                value={`${job.requiredGender} · ${job.requiredAge}`}
              />
              <KeyValueRow
                label="Skills"
                value={job.requiredSkills.join(', ')}
              />
              <KeyValueRow label="Deadline" value={job.deadline} />
              <Gap h={12} />
              <View style={styles.row}>
                <ElevatedButton
                  style={styles.flex}
                  label="Apply now"
                  onPress={() => onApplyJob(job.id)}
                />
                <Gap w={10} />
                <OutlinedButton
                  style={styles.flex}
                  label="View details"
                  onPress={() => setDetailsJob(job)}
                />
              </View>
            </SectionCard>
          </View>
        ))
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
            <Gap h={4} />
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
            <ElevatedButton
              label="Apply Now"
              onPress={() => {
                setDetailsJob(null);
                onApplyJob(j.id);
              }}
            />
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  start: { alignSelf: 'flex-start' },
  h23: { fontSize: 23, fontWeight: '700' },
  muted: { color: AppColors.textSecondary },
  muted13: { color: AppColors.textSecondary, fontSize: 13 },
  emptyTitle: { fontWeight: '700', fontSize: 16 },
  jobTitle: { fontWeight: '700', fontSize: 16.5 },
  sheetTitle: { fontSize: 20, fontWeight: '700' },
  description: { fontSize: 14, lineHeight: 14 * 1.4 },
  cardWrap: { marginBottom: 14 },
  w190: { width: 190 },
  w170: { width: 170 },
});
