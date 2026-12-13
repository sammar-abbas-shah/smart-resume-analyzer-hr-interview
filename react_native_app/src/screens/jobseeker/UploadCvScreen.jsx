import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { jobFromJson } from '../../models/models';
import { ApiService, errorMessage } from '../../services/apiService';
import { AppColors, withAlpha } from '../../theme/appTheme';
import { logErrors } from '../../utils/async';
import { pickSingleFile } from '../../utils/filePicker';
import T from '../../components/AppText';
import Icon from '../../components/Icon';
import {
  ElevatedButton,
  OutlinedButton,
  TextButton,
} from '../../components/Buttons';
import { LinearProgress } from '../../components/Feedback';
import { Dropdown, SwitchListTile } from '../../components/Inputs';
import { Gap } from '../../components/Layout';
import {
  InfoBanner,
  KeyValueRow,
  MatchProgressRow,
  SectionCard,
  StatusBadge,
  fixed0,
  joinList,
} from '../../components/ui';

const MAX_BYTES = 15 * 1024 * 1024;

/** Converted from flutter_app/lib/screens/jobseeker/upload_cv_screen.dart */
export default function UploadCvScreen({
  preselectedJobId = null,
  onAnalysisCompleted,
}) {
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState(preselectedJobId);
  const [file, setFile] = useState(null); // { uri, name, type, size }
  const [uploadProgress, setUploadProgress] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [autoAnalyzeOnUpload, setAutoAnalyzeOnUpload] = useState(true);
  const [error, setError] = useState(null);
  const [analysisApp, setAnalysisApp] = useState(null);

  useEffect(() => {
    logErrors(async () => {
      const res = await ApiService.get('/api/jobs');
      const list = (Array.isArray(res.jobs) ? res.jobs : []).map(jobFromJson);
      setJobs(list);
      setSelectedJobId(prev =>
        prev == null && list.length > 0 ? list[0].id : prev,
      );
    });
  }, []);

  const analyze = async (fileArg = file, jobIdArg = selectedJobId) => {
    if (jobIdArg == null || fileArg == null) {
      setError('Please select a job and upload your CV first.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const res = await ApiService.uploadCv({ jobId: jobIdArg, file: fileArg });
      setAnalysisApp(res.application ?? null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setAnalyzing(false);
    }
  };

  const pickFile = async () => {
    setError(null);
    // Allows uploading CV in ANY format (PDF, DOC, DOCX, TXT, RTF, ODT, HTML, MD, images, etc.)
    let f;
    try {
      f = await pickSingleFile('any');
    } catch (e) {
      setError(errorMessage(e));
      return;
    }
    if (!f) {
      return;
    }
    if (f.size > MAX_BYTES) {
      setError('File exceeds 15 MB limit.');
      return;
    }
    setFile(f);
    setUploadProgress(1);
    setAnalysisApp(null);
    // Automatically run AI CV Analyzer upon upload
    if (autoAnalyzeOnUpload && selectedJobId != null) {
      await analyze(f, selectedJobId);
    }
  };

  const selectedJob = jobs.find(j => j.id === selectedJobId) ?? null;
  const shownJobId = jobs.some(j => j.id === selectedJobId)
    ? selectedJobId
    : jobs.length > 0
    ? jobs[0].id
    : null;

  return (
    <View>
      <T style={styles.h23}>Upload your CV</T>
      <Gap h={4} />
      <T style={styles.muted135}>
        Upload your CV in any format. AI automatically extracts requirements and
        evaluates eligibility (one CV submission per job).
      </T>
      <Gap h={14} />
      {error != null ? (
        <>
          <InfoBanner text={error} tone="danger" />
          <Gap h={12} />
        </>
      ) : null}
      <SectionCard>
        <T style={styles.label}>Select job</T>
        <Gap h={6} />
        <Dropdown
          value={shownJobId}
          items={jobs.map(j => ({
            value: j.id,
            label: `${j.title} · ${j.companyName}`,
          }))}
          onChange={setSelectedJobId}
        />
        <Gap h={10} />
        <SwitchListTile
          contentPadding={0}
          title="Analyze CV automatically upon upload"
          titleStyle={styles.switchTitle}
          value={autoAnalyzeOnUpload}
          onChange={setAutoAnalyzeOnUpload}
        />
        <Gap h={8} />
        <Pressable
          onPress={analyzing ? undefined : pickFile}
          style={styles.dropZone}
        >
          <Icon name="upload-file" size={32} color={AppColors.primaryDark} />
          <Gap h={8} />
          <T style={styles.dropTitle}>Drop your CV here or Browse Files</T>
          <Gap h={4} />
          <T style={styles.dropSub}>
            Any format supported (PDF, DOCX, DOC, RTF, ODT, TXT, HTML, MD, etc.)
            · Up to 15 MB
          </T>
        </Pressable>
        {file != null ? (
          <>
            <Gap h={14} />
            <View style={styles.fileBox}>
              <View style={styles.row}>
                <Icon name="description" color={AppColors.primaryDark} />
                <Gap w={10} />
                <View style={styles.flex}>
                  <T style={styles.w600}>{file.name}</T>
                  <T style={styles.muted12}>
                    {`${(file.size / 1024).toFixed(1)} KB · ${
                      analyzing ? 'Analyzing...' : 'Uploaded'
                    }`}
                  </T>
                </View>
                <StatusBadge label={`${Math.trunc(uploadProgress * 100)}%`} />
              </View>
              <Gap h={8} />
              <LinearProgress
                value={analyzing ? null : uploadProgress}
                color={AppColors.primary}
                backgroundColor={AppColors.border}
              />
              <Gap h={8} />
              <View style={styles.row}>
                <TextButton
                  label="Replace CV"
                  disabled={analyzing}
                  onPress={pickFile}
                />
                <TextButton
                  label="Remove CV"
                  color={AppColors.dangerFg}
                  disabled={analyzing}
                  onPress={() => {
                    setFile(null);
                    setUploadProgress(0);
                    setAnalysisApp(null);
                  }}
                />
              </View>
            </View>
          </>
        ) : null}
        {!autoAnalyzeOnUpload ? (
          <>
            <Gap h={14} />
            <ElevatedButton
              style={styles.start}
              label={analyzing ? 'Analyzing CV...' : 'Analyze CV'}
              disabled={analyzing}
              onPress={() => analyze()}
            />
          </>
        ) : null}
        {selectedJob != null ? (
          <>
            <Gap h={12} />
            <T style={styles.muted125}>
              {`Selected criteria: ${selectedJob.requiredQualification} · ${
                selectedJob.requiredSubject
              } · ${
                selectedJob.requiredExperience
              } · ${selectedJob.requiredSkills.join(', ')}`}
            </T>
          </>
        ) : null}
      </SectionCard>
      {analysisApp != null ? (
        <>
          <Gap h={16} />
          <InstantReport
            app={analysisApp}
            onAnalysisCompleted={onAnalysisCompleted}
          />
        </>
      ) : null}
    </View>
  );
}

function InstantReport({ app, onAnalysisCompleted }) {
  const rep = app.latest_report ?? {};
  const ext = rep.extracted ?? {};
  const missing = Array.isArray(rep.missing_requirements)
    ? rep.missing_requirements
    : [];
  const isRejected = rep.status === 'Ineligible' || rep.status === 'Rejected';

  return (
    <SectionCard title="Automatic AI CV Analysis Result">
      <View style={styles.spaceBetween}>
        <T style={styles.overall}>{`Overall Match: ${fixed0(
          rep.overall_match,
        )}%`}</T>
        <StatusBadge label={rep.status ?? ''} />
      </View>
      <Gap h={10} />
      <MatchProgressRow
        label="Education Match"
        percentage={rep.education_match ?? 0}
      />
      <MatchProgressRow
        label="Subject / Degree Match"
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
      <Gap h={12} />
      <InfoBanner
        text={rep.eligibility_explanation ?? ''}
        tone={
          isRejected
            ? 'danger'
            : rep.status === 'Pending HR Review'
            ? 'warning'
            : 'info'
        }
      />
      {isRejected && missing.length > 0 ? (
        <>
          <Gap h={12} />
          <T style={styles.rejectTitle}>Why your CV was rejected:</T>
          <Gap h={6} />
          {missing.map((m, i) => (
            <T key={i} style={styles.rejectLine}>{`✕ ${m}`}</T>
          ))}
        </>
      ) : null}
      <Gap h={12} />
      <T style={styles.extractTitle}>Extracted from your CV:</T>
      <KeyValueRow
        label="Qualification"
        value={ext.qualification ?? 'Not detected'}
      />
      <KeyValueRow
        label="Subject / Degree"
        value={ext.subject ?? 'Not detected'}
      />
      <KeyValueRow
        label="University"
        value={ext.university ?? 'Not detected'}
      />
      <KeyValueRow
        label="Experience"
        value={
          ext.experience_years != null
            ? `${ext.experience_years} years`
            : 'Not detected'
        }
      />
      <KeyValueRow label="Skills" value={joinList(ext.skills)} />
      <Gap h={12} />
      <OutlinedButton
        style={styles.start}
        label="Track application in My Applications"
        onPress={onAnalysisCompleted}
      />
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  spaceBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  start: { alignSelf: 'flex-start' },
  h23: { fontSize: 23, fontWeight: '700' },
  muted135: { color: AppColors.textSecondary, fontSize: 13.5 },
  muted125: { color: AppColors.textSecondary, fontSize: 12.5 },
  muted12: { color: AppColors.textSecondary, fontSize: 12 },
  label: { fontWeight: '600', fontSize: 13.5 },
  switchTitle: { fontSize: 13.5, fontWeight: '600' },
  dropZone: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 16,
    backgroundColor: withAlpha(AppColors.primarySoft, 0.55),
    borderRadius: 12,
    borderWidth: 1,
    borderColor: withAlpha(AppColors.primary, 0.5),
  },
  dropTitle: { fontWeight: '700', fontSize: 15, textAlign: 'center' },
  dropSub: {
    color: AppColors.textSecondary,
    fontSize: 12.5,
    textAlign: 'center',
  },
  fileBox: {
    padding: 12,
    backgroundColor: AppColors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  w600: { fontWeight: '600' },
  overall: {
    fontSize: 20,
    fontWeight: '800',
    color: AppColors.primaryDark,
    flexShrink: 1,
  },
  rejectTitle: { fontWeight: '700', color: AppColors.dangerFg, fontSize: 14 },
  rejectLine: { color: AppColors.dangerFg, fontSize: 13, marginBottom: 4 },
  extractTitle: { fontWeight: '700', fontSize: 14 },
});
