import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiService, errorMessage } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import { logErrors } from '../../utils/async';
import T from '../../components/AppText';
import {
  ElevatedButton,
  OutlinedButton,
  TextButton,
} from '../../components/Buttons';
import { LoadingCenter, useSnackbar } from '../../components/Feedback';
import { Gap } from '../../components/Layout';
import {
  InfoBanner,
  MatchProgressRow,
  SectionCard,
  StatusBadge,
} from '../../components/ui';

/** Converted from flutter_app/lib/screens/hr/hr_interview_results_screen.dart */
export default function HrInterviewResultsScreen() {
  const [completed, setCompleted] = useState([]);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const { showSnackBar } = useSnackbar();

  const load = useCallback(
    () =>
      logErrors(async () => {
        setLoading(true);
        try {
          const res = await ApiService.get('/api/interviews');
          const all = Array.isArray(res.interviews) ? res.interviews : [];
          setCompleted(all.filter(i => i.status === 'Completed'));
        } finally {
          setLoading(false);
        }
      }),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = id =>
    logErrors(async () => {
      const res = await ApiService.get(`/api/interviews/${id}`);
      setSelectedDetail(res.interview ?? {});
    });

  // decision must be one the API accepts: Approved | Shortlisted | Rejected | Hold
  const recordDecision = async (id, decision, note) => {
    try {
      const res = await ApiService.post(`/api/interviews/${id}/hr-decision`, {
        decision,
        note:
          note ??
          `HR reviewed candidate answers and AI evaluation (${decision}).`,
      });
      setSelectedDetail(res.interview ?? {});
      showSnackBar(res.message ?? 'Decision recorded.');
      load();
    } catch (e) {
      showSnackBar(errorMessage(e), { backgroundColor: AppColors.dangerFg });
    }
  };

  if (loading) {
    return <LoadingCenter padding={32} />;
  }

  if (selectedDetail != null) {
    const iv = selectedDetail;
    const res = iv.result ?? {};
    const qs = Array.isArray(iv.questions) ? iv.questions : [];
    return (
      <View>
        <TextButton
          style={styles.start}
          icon="arrow-back"
          label="Back to completed interviews"
          onPress={() => setSelectedDetail(null)}
        />
        <T style={styles.h22}>{`Recruiter report · ${
          iv.candidate_name ?? ''
        }`}</T>
        <T style={styles.muted}>{`${iv.job_title ?? ''} · Decision: ${
          res.hr_decision ?? 'Pending Review'
        }`}</T>
        <Gap h={14} />
        <SectionCard
          title={`AI-assisted evaluation summary (${
            res.overall_score ?? 0
          } / 10)`}
        >
          <MatchProgressRow
            label="Technical Knowledge"
            percentage={res.technical_score ?? 0}
          />
          <MatchProgressRow
            label="Communication"
            percentage={res.communication_score ?? 0}
          />
          <MatchProgressRow
            label="Problem-Solving"
            percentage={res.problem_solving_score ?? 0}
          />
          <MatchProgressRow
            label="Relevant Skills"
            percentage={res.relevant_skills_score ?? 0}
          />
          <Gap h={10} />
          <T style={styles.t135}>{`Strengths: ${res.strengths ?? ''}`}</T>
          <Gap h={4} />
          <T style={styles.t135}>{`Areas for improvement: ${
            res.areas_for_improvement ?? ''
          }`}</T>
        </SectionCard>
        <Gap h={14} />
        <SectionCard title="Question-wise evaluation">
          {qs.map((q, i) => (
            <View key={q.id ?? i} style={styles.qBox}>
              <View style={styles.spaceBetween}>
                <T style={styles.qHead}>{`Question ${
                  q.question_number ?? ''
                } · ${q.category ?? ''}`}</T>
                <StatusBadge label={`${q.ai_score ?? 0} / 10`} />
              </View>
              <Gap h={4} />
              <T style={styles.w600}>{q.question_text ?? ''}</T>
              <Gap h={6} />
              <T style={styles.t135}>{`Answer: ${
                q.answer_text ?? 'No answer'
              }`}</T>
              <Gap h={6} />
              <InfoBanner text={q.ai_feedback ?? ''} />
            </View>
          ))}
        </SectionCard>
        <Gap h={14} />
        <View style={styles.row}>
          <ElevatedButton
            style={styles.flex}
            label="Approve Candidate"
            onPress={() => recordDecision(iv.id, 'Approved')}
          />
          <Gap w={10} />
          <ElevatedButton
            style={styles.flex}
            backgroundColor={AppColors.dangerFg}
            label="Reject Candidate"
            onPress={() => recordDecision(iv.id, 'Rejected')}
          />
        </View>
        <Gap h={10} />
        <OutlinedButton
          style={styles.start}
          label="Schedule Next Interview"
          onPress={() =>
            recordDecision(
              iv.id,
              'Shortlisted',
              'Moved to the next interview round after reviewing the AI interview.',
            )
          }
        />
      </View>
    );
  }

  return (
    <View>
      <T style={styles.h23}>Completed interviews</T>
      <Gap h={4} />
      <T style={styles.muted13}>
        AI scores support HR review. Final employment decisions are recorded by
        HR.
      </T>
      <Gap h={14} />
      {completed.length === 0 ? (
        <SectionCard>
          <T>No completed AI interviews yet.</T>
        </SectionCard>
      ) : (
        completed.map((iv, i) => {
          const res = iv.result ?? {};
          return (
            <View key={iv.id ?? i} style={styles.cardWrap}>
              <SectionCard>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <T style={styles.name}>{iv.candidate_name ?? ''}</T>
                    <T style={styles.muted13}>
                      {`${iv.job_title ?? ''} · ${res.answered_count ?? 0} of ${
                        res.total_questions ?? 0
                      } answered`}
                    </T>
                  </View>
                  <StatusBadge label={res.hr_decision ?? 'Pending Review'} />
                </View>
                <Gap h={12} />
                <View style={styles.scoreBox}>
                  <T style={styles.eyebrow}>INTERVIEW SCORE</T>
                  <T style={styles.score}>{`${res.overall_score ?? 0} / 10`}</T>
                </View>
                <Gap h={12} />
                <ElevatedButton
                  style={styles.start}
                  label={'View Evaluation & Answers'}
                  onPress={() => openDetail(iv.id)}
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
  spaceBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  start: { alignSelf: 'flex-start' },
  h22: { fontSize: 22, fontWeight: '700' },
  h23: { fontSize: 23, fontWeight: '700' },
  muted: { color: AppColors.textSecondary },
  muted13: { color: AppColors.textSecondary, fontSize: 13 },
  name: { fontWeight: '700', fontSize: 16 },
  t135: { fontSize: 13.5 },
  w600: { fontWeight: '600' },
  cardWrap: { marginBottom: 12 },
  scoreBox: {
    padding: 14,
    backgroundColor: AppColors.primarySoft,
    borderRadius: 12,
  },
  eyebrow: { fontSize: 11, fontWeight: '700', color: AppColors.primaryDark },
  score: { fontSize: 24, fontWeight: '800', color: AppColors.primaryDark },
  qBox: {
    marginBottom: 12,
    padding: 12,
    backgroundColor: AppColors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  qHead: {
    fontWeight: '700',
    color: AppColors.primaryDark,
    flexShrink: 1,
    marginRight: 8,
  },
});
