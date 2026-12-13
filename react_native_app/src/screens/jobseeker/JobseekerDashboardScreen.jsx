import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationsContext';
import { ApiService, errorMessage } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { logErrors } from '../../utils/async';
import { pickSingleFile } from '../../utils/filePicker';
import T from '../../components/AppText';
import Icon from '../../components/Icon';
import {
  ElevatedButton,
  OutlinedButton,
  TextButton,
} from '../../components/Buttons';
import { ChoiceChip, Wrap } from '../../components/Chips';
import { AlertDialog } from '../../components/Dialogs';
import {
  LinearProgress,
  LoadingCenter,
  useSnackbar,
} from '../../components/Feedback';
import { CircleAvatar, Gap, GridCount } from '../../components/Layout';
import {
  CompanyLogoAvatar,
  InfoBanner,
  MatchProgressRow,
  MetricCard,
  NotificationCenterPanel,
  RequirementFulfillmentCard,
  StatusBadge,
} from '../../components/ui';

const arr = v => (Array.isArray(v) ? v : []);
const str = v => (v == null ? '' : String(v));

/** Converted from flutter_app/lib/screens/jobseeker/jobseeker_dashboard_screen.dart */
export default function JobseekerDashboardScreen({ onNavigate, onApplyJob }) {
  const auth = useAuth();
  const { showSnackBar } = useSnackbar();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploadingCv, setUploadingCv] = useState(false);
  const [showCvSections, setShowCvSections] = useState(true);
  const [selectedCompany, setSelectedCompany] = useState('All Companies');
  const [applyingJobId, setApplyingJobId] = useState(null);
  const [error, setError] = useState(null);
  const [bannerMsg, setBannerMsg] = useState(null);
  const [compareJob, setCompareJob] = useState(null);

  const notif = useNotifications();
  const subscribeNotif = notif.subscribe;

  // quiet = refresh the numbers in place (used when a new notification arrives)
  const load = useCallback(async (quiet = false) => {
    if (!quiet) {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await ApiService.get('/api/dashboard/jobseeker');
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

  const uploadAndAnalyzeUniversalCv = async () => {
    let picked;
    try {
      picked = await pickSingleFile('any');
    } catch (e) {
      console.warn(errorMessage(e));
      return;
    }
    if (!picked) {
      return;
    }
    setUploadingCv(true);
    setBannerMsg(null);
    try {
      const res = await ApiService.uploadUniversalCv({ file: picked });
      setBannerMsg(
        res.message != null
          ? String(res.message)
          : 'CV analyzed across all sections and matched with all platform jobs.',
      );
      setShowCvSections(true);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploadingCv(false);
    }
  };

  const applyToJob = async job => {
    const jobId = job.job_id;
    const hasCv = data?.active_cv != null;
    if (!hasCv) {
      onApplyJob(jobId);
      return;
    }
    setApplyingJobId(jobId);
    try {
      const res = await ApiService.post(`/api/cv/quick-apply/${jobId}`, {});
      showSnackBar(
        res.message != null ? String(res.message) : 'Application submitted!',
      );
      await load();
    } catch (e) {
      showSnackBar(errorMessage(e), { backgroundColor: AppColors.dangerFg });
    } finally {
      setApplyingJobId(null);
    }
  };

  const firstName = (auth.user?.fullName ?? '').split(' ')[0];
  const name = auth.user ? firstName : 'Applicant';

  if (loading) {
    return <LoadingCenter padding={40} />;
  }
  if (error != null) {
    return <InfoBanner text={error} tone="danger" />;
  }

  const s = data?.summary ?? {};
  const activeCv = data?.active_cv ?? null;
  const allJobMatches = arr(data?.all_job_matches);
  const companyNames = ['All Companies'];
  allJobMatches.forEach(j => {
    const cn = str(j.company_name).trim();
    if (cn.length > 0 && !companyNames.includes(cn)) {
      companyNames.push(cn);
    }
  });
  const filteredJobs =
    selectedCompany === 'All Companies'
      ? allJobMatches
      : allJobMatches.filter(j => j.company_name === selectedCompany);
  const recentApps = arr(data?.recent_applications);
  const upcoming = arr(data?.upcoming_interviews);
  const profile = data?.profile ?? {};
  const profileSkills = arr(profile.skills).map(String);
  const notifCenter = data?.notification_center ?? {};
  const notifications = arr(notifCenter.notifications);
  const unreadNotifs = notifCenter.unread_count ?? 0;
  const alertFlagOn = notifCenter.job_match_alert_enabled !== false;
  const alertMinScore = Number(notifCenter.job_match_alert_min_score ?? 60);

  const profileName = str(profile.full_name ?? name);
  const avatarLetter = (
    profileName.trim().length > 0 ? profileName.trim()[0] : 'U'
  ).toUpperCase();

  return (
    <View>
      <View style={styles.row}>
        <View style={styles.flex}>
          <T style={styles.eyebrow}>
            {'LINKEDIN-STYLE JOB FEED & AI CV ANALYZER'}
          </T>
          <Gap h={2} />
          <T style={styles.h24}>{`Welcome, ${name}`}</T>
          <T style={styles.muted135}>
            Upload any CV template to extract every section, compare against
            every company job, and apply.
          </T>
        </View>
        <Gap w={8} />
        <ElevatedButton
          icon={uploadingCv ? undefined : 'upload-file'}
          iconSize={17}
          disabled={uploadingCv}
          onPress={uploadAndAnalyzeUniversalCv}
        >
          {uploadingCv ? (
            <View style={styles.row}>
              <ActivityIndicator size="small" color={AppColors.white} />
              <Gap w={8} />
              <T style={styles.btnDisabledText}>Analyzing...</T>
            </View>
          ) : (
            <T style={styles.btnText}>{'Upload & Analyze CV'}</T>
          )}
        </ElevatedButton>
      </View>
      {bannerMsg != null ? (
        <>
          <Gap h={12} />
          <InfoBanner text={bannerMsg} tone="success" />
        </>
      ) : null}
      <Gap h={16} />

      {/* KPI Summary Cards */}
      <GridCount
        columns={w => (w >= 700 ? 4 : 2)}
        aspectRatio={w => (w >= 700 ? 1.65 : 1.35)}
        spacing={12}
        runSpacing={12}
      >
        <MetricCard
          value={`${s.available_jobs ?? 0}`}
          label="Available jobs"
          icon="work-outline"
          highlight
        />
        <MetricCard
          value={`${s.total_applications ?? 0}`}
          label="My applications"
          icon="assignment"
        />
        <MetricCard
          value={`${s.eligible_applications ?? 0}`}
          label="Eligible matches"
          icon="verified"
        />
        <MetricCard
          value={`${s.upcoming_interviews ?? 0}`}
          label="Upcoming interviews"
          icon="mic-none"
        />
      </GridCount>
      <Gap h={18} />

      {/* JOBSEEKER PROFILE CARD (Directly inside Dashboard) */}
      <View style={styles.card}>
        <View style={styles.row}>
          <CircleAvatar radius={24}>
            <T style={styles.avatarLetter}>{avatarLetter}</T>
          </CircleAvatar>
          <Gap w={12} />
          <View style={styles.flex}>
            <T style={styles.profileName}>{profileName}</T>
            <T style={styles.muted125}>
              {`${str(profile.email)}${
                str(profile.phone).length > 0 ? ` · ${profile.phone}` : ''
              }`}
            </T>
            {str(profile.qualification).length > 0 ||
            str(profile.subject).length > 0 ? (
              <T style={styles.profileEdu}>
                {`${str(profile.qualification)} · ${str(profile.subject)}${
                  str(profile.university).length > 0
                    ? ` · ${profile.university}`
                    : ''
                } · ${profile.experience_years ?? 0} yrs exp`}
              </T>
            ) : null}
          </View>
          <OutlinedButton
            icon="edit"
            iconSize={16}
            label="Edit Profile"
            onPress={() => onNavigate('my_profile')}
          />
        </View>
        {profileSkills.length > 0 ? (
          <>
            <Gap h={10} />
            <Wrap spacing={6} runSpacing={6}>
              {profileSkills.slice(0, 8).map((sk, i) => (
                <View key={`${sk}_${i}`} style={styles.skillPill}>
                  <T style={styles.skillPillText}>{sk}</T>
                </View>
              ))}
            </Wrap>
          </>
        ) : null}
      </View>
      <Gap h={16} />

      {/* JOBSEEKER NOTIFICATION CENTER + CV-MATCHING JOB ALERT FLAG */}
      <NotificationCenterPanel
        notifications={notifications}
        unreadCount={unreadNotifs}
        showMatchAlertToggle
        matchAlertEnabled={alertFlagOn}
        matchAlertMinScore={alertMinScore}
        onToggleMatchAlert={enabled =>
          logErrors(async () => {
            const res = await ApiService.put('/api/notifications/preferences', {
              job_match_alert_enabled: enabled,
              job_match_alert_min_score: alertMinScore,
            });
            showSnackBar(
              res.message != null
                ? String(res.message)
                : 'Alert preference saved.',
            );
            await load();
          })
        }
        onMarkAllRead={() => logErrors(() => notif.markAllRead())}
        onMarkOneRead={id => logErrors(() => notif.markRead(id))}
      />
      <Gap h={18} />

      {/* COMPLETE FETCHED CV RECORDS VIEWER (All 9 Normalized DB Tables) */}
      <View style={styles.card}>
        <View style={styles.row}>
          <Icon name="storage" color={AppColors.primaryDark} size={20} />
          <Gap w={8} />
          <T style={styles.recordsTitle}>
            All Fetched CV Records (9 Dedicated Database Sections)
          </T>
          {activeCv != null ? (
            <TextButton
              label={showCvSections ? 'Hide Full Records' : 'Show All Records'}
              onPress={() => setShowCvSections(v => !v)}
            />
          ) : null}
        </View>
        <Gap h={6} />
        {activeCv == null ? (
          <T style={styles.muted13}>
            Upload any CV template (PDF, DOCX, DOC, TXT, RTF) to parse all
            sections into dedicated database tables and compare with every open
            job.
          </T>
        ) : (
          <>
            <T style={styles.muted13}>
              {`Active File: ${str(
                activeCv.file_name,
              )}  ·  ML Predicted Category: ${
                activeCv.ml_category ?? 'GENERAL'
              }`}
            </T>
            <Gap h={10} />
            <Wrap spacing={8} runSpacing={8}>
              {tableCountChips(activeCv.table_counts ?? {})}
            </Wrap>
            {showCvSections ? (
              <>
                <Gap h={14} />
                <CompleteFetchedCvRecords sections={activeCv.sections ?? {}} />
              </>
            ) : null}
          </>
        )}
      </View>
      <Gap h={20} />

      {/* LINKEDIN-STYLE MULTI-COMPANY JOB FEED WITH MATCH % & ONE-TAP APPLY */}
      <View style={styles.row}>
        <T style={styles.feedTitle}>
          {`Platform Job Feed (${filteredJobs.length} Open Jobs) — Compare & Apply`}
        </T>
        <TextButton
          label="Advanced filters"
          onPress={() => onNavigate('browse_jobs')}
        />
      </View>
      <Gap h={8} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {companyNames.map(co => {
          const active = selectedCompany === co;
          return (
            <View key={co} style={styles.companyChip}>
              <ChoiceChip
                label={co}
                selected={active}
                selectedColor={AppColors.primarySoft}
                selectedTextColor={AppColors.primaryDark}
                fontSize={12.5}
                fontWeight="500"
                selectedFontWeight="700"
                onSelected={() => setSelectedCompany(co)}
              />
            </View>
          );
        })}
      </ScrollView>
      <Gap h={12} />
      {filteredJobs.length === 0 ? (
        <InfoBanner text="No open jobs found for this company filter." />
      ) : (
        filteredJobs.map((job, i) => (
          <MatchedJobCard
            key={job.job_id ?? i}
            job={job}
            applying={applyingJobId === job.job_id}
            onApply={() => applyToJob(job)}
            onCompare={() => setCompareJob(job)}
          />
        ))
      )}

      <Gap h={18} />
      {upcoming.length > 0 ? (
        <>
          <T style={styles.h16}>Upcoming AI Interviews</T>
          <Gap h={8} />
          {upcoming.map((iv, i) => (
            <View key={iv.id ?? i} style={[styles.card, styles.upcoming]}>
              <View style={styles.flex}>
                <T style={styles.w700}>{str(iv.job_title ?? iv.title)}</T>
                <T style={styles.muted125}>
                  {`${str(iv.company_name)} · ${str(iv.interview_type)} · ${str(
                    iv.difficulty,
                  )} · ${str(iv.num_questions)} Qs · ${str(
                    iv.duration_minutes,
                  )} min`}
                </T>
              </View>
              <ElevatedButton
                label="Open"
                onPress={() => onNavigate('ai_interview')}
              />
            </View>
          ))}
        </>
      ) : null}
      {recentApps.length > 0 ? (
        <>
          <Gap h={10} />
          <T style={styles.h16}>Recent Applications</T>
          <Gap h={8} />
          {recentApps.slice(0, 3).map((a, i) => (
            <View key={a.id ?? i} style={styles.recentApp}>
              <View style={styles.flex}>
                <T style={styles.w700}>{str(a.job_title)}</T>
                <T style={styles.muted12}>{str(a.company_name)}</T>
              </View>
              <StatusBadge label={str(a.cv_analysis_status ?? 'Submitted')} />
            </View>
          ))}
        </>
      ) : null}

      <CompareDialog job={compareJob} onClose={() => setCompareJob(null)} />
    </View>
  );
}

function tableCountChips(counts) {
  const items = [
    { label: 'Personal Info', count: counts.cv_personal_info ?? 0 },
    { label: 'Education', count: counts.cv_education ?? 0 },
    { label: 'Experiences', count: counts.cv_experiences ?? 0 },
    { label: 'Skills', count: counts.cv_skills ?? 0 },
    { label: 'Certifications', count: counts.cv_certifications ?? 0 },
    { label: 'Projects', count: counts.cv_projects ?? 0 },
    { label: 'Languages', count: counts.cv_languages ?? 0 },
    { label: 'Interests', count: counts.cv_interests ?? 0 },
    { label: 'Awards', count: counts.cv_awards ?? 0 },
  ];
  return items.map(it => (
    <View key={it.label} style={styles.countChip}>
      <T style={styles.countChipText}>{`${it.label}: ${it.count}`}</T>
    </View>
  ));
}

function SectionBox({ title, icon, children }) {
  return (
    <View style={styles.sectionBox}>
      <View style={styles.row}>
        <Icon name={icon} size={16} color={AppColors.primaryDark} />
        <Gap w={6} />
        <T style={styles.sectionBoxTitle}>{title}</T>
      </View>
      <Gap h={6} />
      {children}
    </View>
  );
}

function CompleteFetchedCvRecords({ sections }) {
  const pi = sections.personal_info ?? {};
  const edu = arr(sections.education);
  const exp = arr(sections.experiences);
  const skills = arr(sections.skills);
  const certs = arr(sections.certifications);
  const projs = arr(sections.projects);
  const langs = arr(sections.languages);
  const interests = arr(sections.interests);
  const awards = arr(sections.awards);

  return (
    <View>
      <SectionBox
        title="Personal Info & Profile (cv_personal_info)"
        icon="person-outline"
      >
        <T style={styles.t13b}>
          {`${pi.full_name ?? 'N/A'}${
            str(pi.headline).length > 0 ? ` — ${pi.headline}` : ''
          }`}
        </T>
        <T style={styles.muted12}>
          {[pi.email, pi.phone, pi.location]
            .filter(v => v != null && String(v).trim().length > 0)
            .join('  ·  ')}
        </T>
        {str(pi.summary).length > 0 ? (
          <>
            <Gap h={4} />
            <T style={styles.t125}>{str(pi.summary)}</T>
          </>
        ) : null}
      </SectionBox>
      {edu.length > 0 ? (
        <SectionBox
          title={`Education (${edu.length} record(s) · cv_education)`}
          icon="school"
        >
          {edu.map((e, i) => (
            <T key={i} style={[styles.t125, styles.mb4]}>
              {`• ${str(e.qualification)} — ${str(e.subject)} | ${str(
                e.institution,
              )} (${str(e.graduation_year)})${
                str(e.gpa_grade).length > 0 ? ` · GPA ${e.gpa_grade}` : ''
              }`}
            </T>
          ))}
        </SectionBox>
      ) : null}
      {exp.length > 0 ? (
        <SectionBox
          title={`Work Experience (${exp.length} record(s) · cv_experiences)`}
          icon="work-history"
        >
          {exp.map((e, i) => (
            <View key={i} style={styles.mb6}>
              <T style={styles.t125b}>
                {`• ${str(e.job_title)}${
                  str(e.company_name).length > 0 ? ` at ${e.company_name}` : ''
                } (${str(e.duration_text)})`}
              </T>
              {str(e.description).length > 0 ? (
                <T style={styles.muted12}>{`  ${e.description}`}</T>
              ) : null}
            </View>
          ))}
        </SectionBox>
      ) : null}
      {skills.length > 0 ? (
        <SectionBox
          title={`Skills (${skills.length} record(s) · cv_skills)`}
          icon="code"
        >
          <Wrap spacing={6} runSpacing={6}>
            {skills.map((sk, i) => (
              <View key={i} style={styles.skillOutline}>
                <T style={styles.skillOutlineText}>{`${str(
                  sk.skill_name,
                )} (${str(sk.category)})`}</T>
              </View>
            ))}
          </Wrap>
        </SectionBox>
      ) : null}
      {projs.length > 0 ? (
        <SectionBox
          title={`Projects (${projs.length} record(s) · cv_projects)`}
          icon="folder-open"
        >
          {projs.map((p, i) => (
            <T key={i} style={[styles.t125, styles.mb4]}>{`• ${str(
              p.project_title,
            )}: ${str(p.description)}`}</T>
          ))}
        </SectionBox>
      ) : null}
      {certs.length > 0 ? (
        <SectionBox
          title={`Certifications (${certs.length} record(s) · cv_certifications)`}
          icon="workspace-premium"
        >
          {certs.map((c, i) => (
            <T key={i} style={styles.t125}>{`• ${str(
              c.certification_name,
            )}`}</T>
          ))}
        </SectionBox>
      ) : null}
      {langs.length > 0 || interests.length > 0 || awards.length > 0 ? (
        <SectionBox
          title="Languages, Interests & Awards (cv_languages / cv_interests / cv_awards)"
          icon="translate"
        >
          {langs.length > 0 ? (
            <T style={styles.t125}>
              {`Languages: ${langs
                .map(l => `${str(l.language_name)} (${str(l.proficiency)})`)
                .join(', ')}`}
            </T>
          ) : null}
          {interests.length > 0 ? (
            <T style={styles.t125}>{`Interests: ${interests
              .map(x => str(x.interest_name))
              .join(', ')}`}</T>
          ) : null}
          {awards.length > 0 ? (
            <T style={styles.t125}>{`Awards: ${awards
              .map(a => str(a.award_title))
              .join('; ')}`}</T>
          ) : null}
        </SectionBox>
      ) : null}
    </View>
  );
}

function MatchedJobCard({ job, applying, onApply, onCompare }) {
  const match = Number(job.overall_match ?? 0) || 0;
  const hasMatch = job.has_cv_match === true;
  const fulfills = job.fulfills_requirements === true;
  const verdict = String(job.fulfillment_verdict ?? 'NO_CV');
  const passed = job.mandatory_passed ?? 0;
  const total = job.mandatory_total ?? 0;
  const alreadyApplied = job.already_applied === true;
  const skills = arr(job.required_skills).map(String);
  const matchColor =
    match >= 75
      ? AppColors.primary
      : match >= 50
      ? AppColors.warningFg
      : AppColors.dangerFg;
  const pending = verdict === 'PENDING_HR_VERIFICATION';
  const verdictColor = fulfills
    ? AppColors.primaryDark
    : pending
    ? AppColors.warningFg
    : AppColors.dangerFg;

  return (
    <View style={[styles.card, styles.jobCard]}>
      <View style={[styles.row, styles.alignStart]}>
        <CompanyLogoAvatar
          companyName={str(job.company_name ?? 'Company')}
          logoUrl={str(job.company_logo_url)}
          brandColor={str(job.company_brand_color ?? '#2EB67D')}
          size={44}
        />
        <Gap w={12} />
        <View style={styles.flex}>
          <T style={styles.jobTitle}>{str(job.title)}</T>
          <T style={styles.muted125}>{`${str(job.company_name)} · ${str(
            job.location,
          )} · ${str(job.employment_type)}`}</T>
          <Gap h={3} />
          <T style={styles.muted12}>
            {`${str(job.required_qualification)} (${str(
              job.required_subject,
            )}) · ${str(job.required_experience)} · ${str(job.salary_range)}`}
          </T>
        </View>
        {alreadyApplied ? (
          <StatusBadge label={str(job.application_status ?? 'Applied')} />
        ) : (
          <ElevatedButton
            label="Apply Now"
            loading={applying}
            disabled={applying}
            onPress={onApply}
          />
        )}
      </View>
      {skills.length > 0 ? (
        <>
          <Gap h={8} />
          <Wrap spacing={6} runSpacing={6}>
            {skills.map((sk, i) => (
              <View key={`${sk}_${i}`} style={styles.reqSkill}>
                <T style={styles.reqSkillText}>{sk}</T>
              </View>
            ))}
          </Wrap>
        </>
      ) : null}
      <Gap h={12} />
      {/* Matching Percentage Bar below EVERY job */}
      <View style={styles.row}>
        <T style={styles.matchLabel}>AI CV Match:</T>
        <Gap w={8} />
        <View style={styles.flex}>
          <LinearProgress
            value={hasMatch ? Math.max(0, Math.min(1, match / 100)) : 0}
            height={8}
            radius={6}
            backgroundColor={AppColors.neutralBg}
            color={matchColor}
          />
        </View>
        <Gap w={10} />
        <T style={[styles.matchPct, { color: matchColor }]}>
          {hasMatch ? `${match.toFixed(0)}%` : 'No CV'}
        </T>
      </View>
      <Gap h={8} />
      {/* Analyzer #2: Company Requirement Fulfillment Verdict + Compare Dialog Button */}
      <View style={styles.row}>
        <Icon
          name={fulfills ? 'verified-user' : pending ? 'policy' : 'cancel'}
          size={16}
          color={verdictColor}
        />
        <Gap w={6} />
        <T style={[styles.verdictText, { color: verdictColor }]}>
          {hasMatch
            ? fulfills
              ? `Fulfills Company Requirements (${passed}/${total})`
              : pending
              ? `Requirements Met (${passed}/${total}) · Needs HR Policy Review`
              : `Does Not Fulfill Company Requirements (${passed}/${total})`
            : 'Upload CV to check company requirement fulfillment'}
        </T>
        {hasMatch ? (
          <TextButton
            compact
            label="Compare CV vs Job"
            textStyle={{ fontSize: 12 }}
            onPress={onCompare}
          />
        ) : null}
      </View>
    </View>
  );
}

function CompareDialog({ job, onClose }) {
  if (!job) {
    return null;
  }
  const fulfillment = {
    fulfills_requirements: job.fulfills_requirements === true,
    fulfillment_verdict: job.fulfillment_verdict ?? 'DOES_NOT_FULFILL',
    mandatory_passed: job.mandatory_passed ?? 0,
    mandatory_total: job.mandatory_total ?? 0,
    passed_checks: job.passed_checks ?? [],
    failed_checks: job.failed_checks ?? [],
    review_flags: job.review_flags ?? [],
    summary: job.fulfillment_summary ?? '',
  };
  const matched = arr(job.matched_requirements);
  const missing = arr(job.missing_requirements);
  return (
    <AlertDialog
      visible
      onDismiss={onClose}
      scrollable
      title={
        <View style={styles.row}>
          <CompanyLogoAvatar
            companyName={str(job.company_name ?? 'Company')}
            logoUrl={str(job.company_logo_url)}
            brandColor={str(job.company_brand_color ?? '#2EB67D')}
            size={34}
          />
          <Gap w={10} />
          <T style={[styles.flex, { fontSize: 16 }]}>{`${str(
            job.title,
          )} · ${str(job.company_name)}`}</T>
        </View>
      }
      actions={<TextButton label="Close" onPress={onClose} />}
    >
      <MatchProgressRow
        label="Overall Match"
        percentage={job.overall_match ?? 0}
      />
      <MatchProgressRow
        label="Education Match"
        percentage={job.education_match ?? 0}
      />
      <MatchProgressRow
        label="Subject Match"
        percentage={job.subject_match ?? 0}
      />
      <MatchProgressRow
        label="Experience Match"
        percentage={job.experience_match ?? 0}
      />
      <MatchProgressRow
        label="Skills Match"
        percentage={job.skills_match ?? 0}
      />
      <Gap h={12} />
      <RequirementFulfillmentCard fulfillment={fulfillment} />
      {matched.length > 0 ? (
        <>
          <Gap h={12} />
          <T style={styles.t13b}>Matched Requirements</T>
          <Gap h={4} />
          {matched.map((m, i) => (
            <T
              key={`m${i}`}
              style={[styles.t125, { color: AppColors.primaryDark }]}
            >{`• ${m}`}</T>
          ))}
        </>
      ) : null}
      {missing.length > 0 ? (
        <>
          <Gap h={10} />
          <T style={styles.t13b}>Missing / Gap Requirements</T>
          <Gap h={4} />
          {missing.map((m, i) => (
            <T
              key={`x${i}`}
              style={[styles.t125, { color: AppColors.dangerFg }]}
            >{`• ${m}`}</T>
          ))}
        </>
      ) : null}
    </AlertDialog>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  alignStart: { alignItems: 'flex-start' },
  eyebrow: { fontSize: 11.5, fontWeight: '700', color: AppColors.primaryDark },
  h24: { fontSize: 24, fontWeight: '700' },
  h16: { fontSize: 16, fontWeight: '700' },
  muted135: { color: AppColors.textSecondary, fontSize: 13.5 },
  muted13: { color: AppColors.textSecondary, fontSize: 13 },
  muted125: { color: AppColors.textSecondary, fontSize: 12.5 },
  muted12: { color: AppColors.textSecondary, fontSize: 12 },
  btnText: { color: AppColors.white, fontSize: 15, fontWeight: '600' },
  btnDisabledText: {
    color: AppColors.disabledFg,
    fontSize: 15,
    fontWeight: '600',
  },
  card: {
    padding: 16,
    backgroundColor: AppColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  avatarLetter: {
    color: AppColors.primaryDark,
    fontWeight: '800',
    fontSize: 18,
  },
  profileName: { fontSize: 16.5, fontWeight: '700' },
  profileEdu: { color: AppColors.primaryDark, fontSize: 12, fontWeight: '600' },
  skillPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    backgroundColor: AppColors.primarySoft,
    borderRadius: 14,
  },
  skillPillText: {
    color: AppColors.primaryDark,
    fontSize: 11.5,
    fontWeight: '600',
  },
  recordsTitle: { flex: 1, fontWeight: '700', fontSize: 15 },
  countChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: AppColors.primarySoft,
    borderRadius: 20,
  },
  countChipText: {
    color: AppColors.primaryDark,
    fontWeight: '600',
    fontSize: 12,
  },
  sectionBox: {
    marginBottom: 10,
    padding: 12,
    backgroundColor: AppColors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  sectionBoxTitle: {
    flex: 1,
    fontWeight: '700',
    fontSize: 13,
    color: AppColors.primaryDark,
  },
  t13b: { fontWeight: '700', fontSize: 13 },
  t125: { fontSize: 12.5 },
  t125b: { fontWeight: '600', fontSize: 12.5 },
  mb4: { marginBottom: 4 },
  mb6: { marginBottom: 6 },
  skillOutline: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    backgroundColor: AppColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  skillOutlineText: { fontSize: 11.5, fontWeight: '600' },
  feedTitle: { flex: 1, fontSize: 17, fontWeight: '700' },
  companyChip: { marginRight: 8 },
  jobCard: { marginBottom: 12 },
  jobTitle: { fontWeight: '700', fontSize: 15.5 },
  reqSkill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: AppColors.neutralBg,
    borderRadius: 8,
  },
  reqSkillText: { fontSize: 11.5, fontWeight: '600' },
  matchLabel: { fontWeight: '700', fontSize: 12.5 },
  matchPct: { fontWeight: '800', fontSize: 13.5 },
  verdictText: { flex: 1, fontSize: 12, fontWeight: '600' },
  w700: { fontWeight: '700' },
  upcoming: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    padding: 14,
  },
  recentApp: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    padding: 12,
    backgroundColor: AppColors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
});
