import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppConstants } from '../../config/constants';
import { ApiService, errorMessage } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { logErrors, tryParseInt } from '../../utils/async';
import T from '../../components/AppText';
import { ElevatedButton } from '../../components/Buttons';
import { LoadingCenter } from '../../components/Feedback';
import { Dropdown, FieldLabel, TextField } from '../../components/Inputs';
import { Gap, ListTile } from '../../components/Layout';
import { InfoBanner, SectionCard, StatusBadge } from '../../components/ui';

/** Default schedule: the next full hour, written the way the server reads it. */
function nextHour() {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  const pad = n => String(n).padStart(2, '0');
  const h12 = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12;
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(h12)}:00 ${d.getHours() < 12 ? 'AM' : 'PM'}`,
  };
}

/** Converted from flutter_app/lib/screens/hr/hr_interviews_screen.dart */
export default function HrInterviewsScreen({
  preselectedApplicationId = null,
}) {
  const [eligibleApps, setEligibleApps] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [generatedInterview, setGeneratedInterview] = useState(null);

  const [selectedAppId, setSelectedAppId] = useState(preselectedApplicationId);
  const [difficulty, setDifficulty] = useState('Medium');
  const [numQuestions, setNumQuestions] = useState(5);
  const [interviewType, setInterviewType] = useState('Mixed');
  const [duration, setDuration] = useState('25');
  const [date, setDate] = useState(() => nextHour().date);
  const [time, setTime] = useState(() => nextHour().time);
  const [statusIsError, setStatusIsError] = useState(false);

  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState(null);

  const load = useCallback(
    () =>
      logErrors(async () => {
        setLoading(true);
        try {
          const appsRes = await ApiService.get(
            '/api/applications/hr?tab=eligible',
          );
          const ivRes = await ApiService.get('/api/interviews');
          const apps = Array.isArray(appsRes.applications)
            ? appsRes.applications
            : [];
          setEligibleApps(apps);
          setInterviews(
            Array.isArray(ivRes.interviews) ? ivRes.interviews : [],
          );
          setSelectedAppId(prev =>
            prev == null && apps.length > 0 ? apps[0].id : prev,
          );
        } finally {
          setLoading(false);
        }
      }),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  const generate = async () => {
    if (selectedAppId == null) {
      return;
    }
    setStatusMsg(null);
    setStatusIsError(false);
    try {
      const res = await ApiService.post('/api/interviews/configure', {
        application_id: selectedAppId,
        difficulty,
        num_questions: numQuestions,
        duration_minutes: tryParseInt(duration) ?? 25,
        interview_type: interviewType,
      });
      setGeneratedInterview(res.interview ?? {});
      setStatusMsg(res.message ?? null);
      load();
    } catch (e) {
      setStatusMsg(errorMessage(e));
      setStatusIsError(true);
    }
  };

  const scheduleAndInvite = async interviewId => {
    setStatusIsError(false);
    try {
      const res = await ApiService.post(
        `/api/interviews/${interviewId}/schedule`,
        {
          scheduled_date: date.trim(),
          scheduled_time: time.trim(),
          send_invitation: true,
        },
      );
      setGeneratedInterview(res.interview ?? {});
      setStatusMsg(res.message ?? null);
      load();
    } catch (e) {
      // e.g. a date in the wrong format, or an interview already in progress
      setStatusMsg(errorMessage(e));
      setStatusIsError(true);
    }
  };

  if (loading) {
    return <LoadingCenter padding={32} />;
  }

  const shownAppId =
    eligibleApps.length > 0
      ? eligibleApps.some(a => a.id === selectedAppId)
        ? selectedAppId
        : eligibleApps[0].id
      : null;
  const questions = Array.isArray(generatedInterview?.questions)
    ? generatedInterview.questions
    : [];

  return (
    <View>
      <T style={styles.h23}>Configure AI interview</T>
      <Gap h={4} />
      <T style={styles.muted13}>
        Only HR-approved Eligible candidates appear here.
      </T>
      <Gap h={14} />
      {statusMsg != null ? (
        <>
          <InfoBanner
            text={statusMsg}
            tone={statusIsError ? 'danger' : 'info'}
          />
          <Gap h={12} />
        </>
      ) : null}
      <SectionCard title="Interview configuration">
        {eligibleApps.length === 0 ? (
          <T>No eligible candidates available yet.</T>
        ) : (
          <View>
            <FieldLabel>{'Select Candidate & Job'}</FieldLabel>
            <Dropdown
              value={shownAppId}
              items={eligibleApps.map(a => ({
                value: a.id,
                label: `${a.candidate_name ?? ''} — ${a.job_title ?? ''}`,
              }))}
              onChange={setSelectedAppId}
            />
            <Gap h={12} />
            <FieldLabel>Interview Difficulty</FieldLabel>
            <Dropdown
              value={difficulty}
              items={AppConstants.interviewDifficulties}
              onChange={v => setDifficulty(v ?? 'Medium')}
            />
            <Gap h={12} />
            <View style={styles.row}>
              <View style={styles.flex}>
                <FieldLabel>Number of Questions</FieldLabel>
                <Dropdown
                  value={numQuestions}
                  items={AppConstants.interviewQuestionCounts.map(c => ({
                    value: c,
                    label: `${c}`,
                  }))}
                  onChange={v => setNumQuestions(v ?? 5)}
                />
              </View>
              <Gap w={12} />
              <View style={styles.flex}>
                <FieldLabel>Duration (minutes)</FieldLabel>
                <TextField
                  value={duration}
                  onChangeText={setDuration}
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <Gap h={12} />
            <FieldLabel>Interview Type</FieldLabel>
            <Dropdown
              value={interviewType}
              items={AppConstants.interviewTypes}
              onChange={v => setInterviewType(v ?? 'Mixed')}
            />
            <Gap h={16} />
            <ElevatedButton
              style={styles.start}
              label="Generate Interview"
              onPress={generate}
            />
          </View>
        )}
      </SectionCard>

      {generatedInterview != null ? (
        <>
          <Gap h={16} />
          <SectionCard title={'Generated questions preview & invitation'}>
            {questions.map((q, i) => (
              <View key={q.id ?? i} style={styles.qBox}>
                <T style={styles.qHead}>{`0${q.question_number ?? ''} · ${
                  q.category ?? ''
                } (${q.difficulty ?? ''})`}</T>
                <Gap h={3} />
                <T style={styles.t135}>{q.question_text ?? ''}</T>
              </View>
            ))}
            <Gap h={10} />
            <View style={styles.row}>
              <TextField
                style={styles.flex}
                value={date}
                onChangeText={setDate}
                label="Interview Date"
              />
              <Gap w={10} />
              <TextField
                style={styles.flex}
                value={time}
                onChangeText={setTime}
                label="Interview Time"
              />
            </View>
            <Gap h={6} />
            <T style={styles.hint}>
              Date as YYYY-MM-DD and time like 10:30 AM or 14:30, in the
              server's local time. The candidate can start from that moment.
            </T>
            <Gap h={12} />
            <ElevatedButton
              style={styles.start}
              label={'Schedule Interview & Send Invitation'}
              onPress={() => scheduleAndInvite(generatedInterview.id)}
            />
          </SectionCard>
        </>
      ) : null}

      <Gap h={16} />
      <SectionCard title="Interview management">
        {interviews.map((iv, i) => (
          <ListTile
            key={iv.id ?? i}
            title={`${iv.candidate_name ?? ''} · ${iv.job_title ?? ''}`}
            titleStyle={styles.w600}
            subtitle={`${iv.interview_type ?? ''} · ${iv.difficulty ?? ''} · ${
              iv.num_questions ?? ''
            } Qs · ${iv.duration_minutes ?? ''} min`}
            trailing={<StatusBadge label={iv.status ?? ''} />}
          />
        ))}
      </SectionCard>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hint: { fontSize: 12, color: AppColors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  start: { alignSelf: 'flex-start' },
  h23: { fontSize: 23, fontWeight: '700' },
  muted13: { color: AppColors.textSecondary, fontSize: 13 },
  w600: { fontWeight: '600' },
  t135: { fontSize: 13.5 },
  qBox: {
    marginBottom: 8,
    padding: 10,
    backgroundColor: AppColors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  qHead: { fontWeight: '700', fontSize: 12.5, color: AppColors.primaryDark },
});
