import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiService, errorMessage } from '../../services/apiService';
import { AppColors } from '../../theme/appTheme';
import T from '../../components/AppText';
import {
  ElevatedButton,
  OutlinedButton,
  TextButton,
} from '../../components/Buttons';
import { AlertDialog } from '../../components/Dialogs';
import { LoadingCenter } from '../../components/Feedback';
import { TextField } from '../../components/Inputs';
import { Gap, ListTile } from '../../components/Layout';
import {
  InfoBanner,
  KeyValueRow,
  MatchProgressRow,
  SectionCard,
  StatusBadge,
} from '../../components/ui';

const SERVER_SAVE_DELAY_MS = 1500; // send answers to the server this long after the last keystroke
const AUTO_SUBMIT_AT_SECONDS = 3; // submit by itself just before the server closes the interview
const draftKey = id => `sra_interview_draft_${id}`;

function formatTime(sec) {
  const s = Math.max(0, sec);
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
}

function formatClock(ms) {
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function opensInText(ms) {
  const min = Math.ceil(ms / 60000);
  if (min <= 1) {
    return 'Opens in less than a minute';
  }
  if (min < 60) {
    return `Opens in ${min} minutes`;
  }
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `Opens in ${h} h${m ? ` ${m} min` : ''}`;
}

async function readLocalDraft(id) {
  try {
    const raw = await AsyncStorage.getItem(draftKey(id));
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function writeLocalDraft(id, answers) {
  AsyncStorage.setItem(
    draftKey(id),
    JSON.stringify({ answers, updatedAt: Date.now() }),
  ).catch(() => {});
}

function clearLocalDraft(id) {
  AsyncStorage.removeItem(draftKey(id)).catch(() => {});
}

/**
 * Jobseeker AI interview.
 *  - Answers autosave (to the phone at once, and to the server shortly after), so they come back
 *    after the app is closed or the screen is left; resuming keeps the original timer.
 *  - The countdown comes from the server's deadline, not the phone clock.
 *  - Editing and submitting stop at zero; the app submits by itself just before that.
 *  - A scheduled interview cannot be opened before its time.
 */
export default function JobseekerInterviewScreen({ showHistoryOnly = false }) {
  const [interviews, setInterviews] = useState([]);
  const [clockOffset, setClockOffset] = useState(0); // server time minus phone time, in ms
  const [activeSession, setActiveSession] = useState(null);
  const [viewingResult, setViewingResult] = useState(null);
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [deadlineMs, setDeadlineMs] = useState(null); // in phone time
  const [now, setNow] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [notice, setNotice] = useState(null);
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | offline
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [startingId, setStartingId] = useState(null);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const sessionRef = useRef(activeSession);
  sessionRef.current = activeSession;
  const dirty = useRef(false);
  const saveTimer = useRef(null);
  const autoSubmitted = useRef(false);

  /* ------------------------------ data loading ------------------------------ */
  const load = useCallback(async (quiet = false) => {
    if (!quiet) {
      setLoading(true);
    }
    try {
      const res = await ApiService.get('/api/interviews');
      setInterviews(Array.isArray(res.interviews) ? res.interviews : []);
      const serverMs = Date.parse(res.server_time ?? '');
      if (!Number.isNaN(serverMs)) {
        setClockOffset(serverMs - Date.now());
      }
    } catch (e) {
      setErrorMsg(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // One clock for the countdown and for "opens in" labels.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  /* ------------------------------ saving answers ------------------------------ */
  const syncToServer = useCallback(async () => {
    const session = sessionRef.current;
    if (!session || !dirty.current) {
      return;
    }
    dirty.current = false;
    setSaveState('saving');
    try {
      const payload = (session.questions ?? []).map(q => ({
        question_id: q.id,
        answer_text: String(answersRef.current[q.id] ?? ''),
      }));
      const res = await ApiService.put(`/api/interviews/${session.id}/draft`, {
        answers: payload,
      });
      setSaveState('saved');
      setLastSavedAt(Date.now());
      if (typeof res.remaining_seconds === 'number') {
        setDeadlineMs(Date.now() + res.remaining_seconds * 1000);
      }
    } catch (e) {
      if (e && e.statusCode === 409) {
        // The server has closed the interview (time ran out).
        await finishAfterTimeout(session.id, errorMessage(e));
        return;
      }
      dirty.current = true; // try again later; the answers are safe on this phone
      setSaveState('offline');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scheduleServerSave = useCallback(() => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
    }
    saveTimer.current = setTimeout(syncToServer, SERVER_SAVE_DELAY_MS);
  }, [syncToServer]);

  const onAnswerChange = (questionId, text) => {
    const session = sessionRef.current;
    const next = { ...answersRef.current, [questionId]: text };
    setAnswers(next);
    if (session) {
      writeLocalDraft(session.id, next);
    }
    dirty.current = true;
    scheduleServerSave();
  };

  // Save when leaving the screen or when the app goes to the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        syncToServer();
      } else if (sessionRef.current) {
        // Back in the app: ask the server how much time is really left.
        refreshSession(sessionRef.current.id);
      }
    });
    return () => {
      sub.remove();
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
      }
      syncToServer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncToServer]);

  /* ------------------------------ session control ------------------------------ */
  const applySession = async iv => {
    const qs = Array.isArray(iv.questions) ? iv.questions : [];
    const merged = {};
    qs.forEach(q => {
      merged[q.id] = q.answer_text ?? '';
    });
    // Edits typed on this phone that may not have reached the server yet.
    const local = await readLocalDraft(iv.id);
    if (local && local.answers) {
      qs.forEach(q => {
        const v = local.answers[q.id];
        if (typeof v === 'string') {
          merged[q.id] = v;
        }
      });
      dirty.current = true;
    }
    setAnswers(merged);
    if (typeof iv.remaining_seconds === 'number') {
      setDeadlineMs(Date.now() + iv.remaining_seconds * 1000);
    }
    autoSubmitted.current = false;
    setActiveSession(iv);
    if (dirty.current) {
      scheduleServerSave();
    }
  };

  const refreshSession = async id => {
    try {
      const res = await ApiService.get(`/api/interviews/${id}`);
      const iv = res.interview ?? {};
      if (iv.status === 'Completed') {
        clearLocalDraft(id);
        setActiveSession(null);
        setNotice('Time is up. The answers you had saved were submitted.');
        setViewingResult(iv);
        load(true);
      } else if (typeof iv.remaining_seconds === 'number') {
        setDeadlineMs(Date.now() + iv.remaining_seconds * 1000);
      }
    } catch (_) {
      // keep the local countdown
    }
  };

  const startSession = async interviewId => {
    setErrorMsg(null);
    setNotice(null);
    setStartingId(interviewId);
    try {
      const res = await ApiService.post(
        `/api/interviews/${interviewId}/start`,
        {},
      );
      await applySession(res.interview ?? {});
      setQIndex(0);
    } catch (e) {
      setErrorMsg(errorMessage(e));
      load(true);
    } finally {
      setStartingId(null);
    }
  };

  const finishAfterTimeout = async (id, message) => {
    clearLocalDraft(id);
    setActiveSession(null);
    setNotice(message || 'Time is up. The answers you had saved were submitted.');
    try {
      const res = await ApiService.get(`/api/interviews/${id}`);
      setViewingResult(res.interview ?? null);
    } catch (_) {
      // the list below still shows the result
    }
    load(true);
  };

  const submitAnswers = async ({ auto = false } = {}) => {
    const session = sessionRef.current;
    if (!session || submitting) {
      return;
    }
    setConfirmOpen(false);
    setSubmitting(true);
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
    }
    try {
      const payload = (session.questions ?? []).map(q => ({
        question_id: q.id,
        answer_text: String(answersRef.current[q.id] ?? '').trim(),
      }));
      const res = await ApiService.post(
        `/api/interviews/${session.id}/submit`,
        { answers: payload },
      );
      clearLocalDraft(session.id);
      dirty.current = false;
      setActiveSession(null);
      setNotice(
        auto
          ? 'Time was almost up, so your answers were submitted for you.'
          : 'Interview submitted.',
      );
      setViewingResult(res.interview ?? {});
      load(true);
    } catch (e) {
      if (e && e.statusCode === 409) {
        await finishAfterTimeout(session.id, errorMessage(e));
      } else {
        setErrorMsg(errorMessage(e));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const remainingSeconds =
    deadlineMs != null ? Math.max(0, Math.ceil((deadlineMs - now) / 1000)) : 0;
  const timeUp = activeSession != null && deadlineMs != null && remainingSeconds <= 0;

  // Submit by itself just before the deadline; at zero everything is locked.
  useEffect(() => {
    if (
      activeSession &&
      deadlineMs != null &&
      remainingSeconds <= AUTO_SUBMIT_AT_SECONDS &&
      !autoSubmitted.current
    ) {
      autoSubmitted.current = true;
      submitAnswers({ auto: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSeconds, activeSession, deadlineMs]);

  // If the automatic submit could not get through, ask the server, which closes it at the deadline.
  useEffect(() => {
    if (!timeUp || submitting || !activeSession) {
      return undefined;
    }
    const t = setInterval(() => refreshSession(activeSession.id), 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeUp, submitting, activeSession]);

  const viewCompletedResult = async interviewId => {
    setErrorMsg(null);
    try {
      const res = await ApiService.get(`/api/interviews/${interviewId}`);
      setViewingResult(res.interview ?? {});
    } catch (e) {
      setErrorMsg(errorMessage(e));
    }
  };

  const sessionQuestions = Array.isArray(activeSession?.questions)
    ? activeSession.questions
    : [];
  const isBlank = q => String(answers[q.id] ?? '').trim().length === 0;
  const unansweredNumbers = sessionQuestions
    .filter(isBlank)
    .map(q => q.question_number);

  if (loading) {
    return <LoadingCenter padding={32} />;
  }

  /* --------------------------- Active interview runner --------------------------- */
  if (activeSession != null) {
    const qs = sessionQuestions;
    const cur = qs[qIndex] ?? {};
    const progress = qs.length > 0 ? (qIndex + 1) / qs.length : 0;
    const locked = timeUp || submitting;
    const lowTime = remainingSeconds <= 60;
    let saveText = '';
    if (saveState === 'saving') {
      saveText = 'Saving…';
    } else if (saveState === 'saved' && lastSavedAt) {
      saveText = `All changes saved · ${formatClock(lastSavedAt)}`;
    } else if (saveState === 'offline') {
      saveText = 'Saved on this phone · will sync when back online';
    }
    return (
      <View>
        <SectionCard>
          <T style={styles.h20}>{activeSession.title ?? ''}</T>
          <T style={styles.muted13}>
            {`${activeSession.candidate_name ?? ''} · ${
              activeSession.difficulty ?? ''
            } · ${activeSession.interview_type ?? ''}`}
          </T>
          <Gap h={14} />
          <View style={styles.spaceBetween}>
            <T style={styles.qCounter}>{`QUESTION ${qIndex + 1} OF ${
              qs.length
            }`}</T>
            <T
              accessibilityLabel={`Time left ${formatTime(remainingSeconds)}`}
              style={[
                styles.timer,
                lowTime && { color: AppColors.dangerFg },
              ]}
            >
              {formatTime(remainingSeconds)}
            </T>
          </View>
          <Gap h={8} />
          <MatchProgressRow
            label="Interview progress"
            percentage={progress * 100}
          />
          {timeUp ? (
            <>
              <Gap h={10} />
              <InfoBanner
                tone="danger"
                text="Time is up. Editing and submission are closed; your saved answers are being submitted."
              />
            </>
          ) : null}
          <Gap h={16} />
          <StatusBadge label={cur.category ?? 'Technical'} />
          <Gap h={10} />
          <T style={styles.question}>{cur.question_text ?? ''}</T>
          <Gap h={14} />
          <TextField
            value={answers[cur.id] ?? ''}
            onChangeText={t => onAnswerChange(cur.id, t)}
            maxLines={6}
            editable={!locked}
            hint="Write your answer clearly with concrete examples..."
          />
          <Gap h={6} />
          <T style={styles.saveText}>{saveText}</T>
          <Gap h={10} />
          <View style={styles.row}>
            <OutlinedButton
              style={styles.flex}
              label="Previous question"
              disabled={qIndex <= 0 || locked}
              onPress={() => {
                syncToServer();
                setQIndex(i => i - 1);
              }}
            />
            <Gap w={10} />
            {qIndex < qs.length - 1 ? (
              <ElevatedButton
                style={styles.flex}
                label="Next question"
                disabled={locked}
                onPress={() => {
                  syncToServer();
                  setQIndex(i => i + 1);
                }}
              />
            ) : (
              <ElevatedButton
                style={styles.flex}
                label="Submit interview"
                disabled={locked}
                loading={submitting}
                onPress={() => setConfirmOpen(true)}
              />
            )}
          </View>
          <Gap h={10} />
          <T
            style={{
              fontSize: 12.5,
              color:
                unansweredNumbers.length === 0
                  ? AppColors.primaryDark
                  : AppColors.textSecondary,
            }}
          >
            {unansweredNumbers.length === 0
              ? 'All questions answered.'
              : `Unanswered · ${unansweredNumbers.join(', ')}`}
          </T>
          {errorMsg ? (
            <>
              <Gap h={10} />
              <InfoBanner tone="danger" text={errorMsg} />
            </>
          ) : null}
        </SectionCard>

        <AlertDialog
          visible={confirmOpen && !timeUp}
          onDismiss={() => setConfirmOpen(false)}
          title="Submit interview?"
          actions={
            <>
              <TextButton
                label="Review answers"
                onPress={() => setConfirmOpen(false)}
              />
              <Gap w={8} />
              <ElevatedButton
                label="Confirm submission"
                disabled={locked}
                onPress={() => submitAnswers()}
              />
            </>
          }
        >
          <T>{`Answered questions: ${qs.length - unansweredNumbers.length} of ${
            qs.length
          }`}</T>
          <Gap h={6} />
          <T
            style={{
              color:
                unansweredNumbers.length === 0
                  ? AppColors.primaryDark
                  : AppColors.dangerFg,
              fontWeight: '600',
            }}
          >
            {unansweredNumbers.length === 0
              ? 'Unanswered: None'
              : `Unanswered questions: ${unansweredNumbers.join(', ')}`}
          </T>
          <Gap h={10} />
          <InfoBanner text="Review your answers before confirming final submission." />
        </AlertDialog>
      </View>
    );
  }

  /* ------------------------------- Result view -------------------------------- */
  if (viewingResult != null) {
    const iv = viewingResult;
    const res = iv.result ?? {};
    const qs = Array.isArray(iv.questions) ? iv.questions : [];
    return (
      <View>
        <TextButton
          style={styles.start}
          icon="arrow-back"
          label="Back to interviews"
          onPress={() => {
            setViewingResult(null);
            setNotice(null);
          }}
        />
        {notice ? (
          <>
            <InfoBanner text={notice} />
            <Gap h={12} />
          </>
        ) : null}
        <T style={styles.h22}>{`Interview report · ${iv.job_title ?? ''}`}</T>
        <Gap h={14} />
        <View style={styles.scoreCard}>
          <T style={styles.eyebrow}>OVERALL INTERVIEW SCORE</T>
          <T style={styles.score}>{`${res.overall_score ?? 0} / 10`}</T>
        </View>
        <Gap h={14} />
        <SectionCard>
          <MatchProgressRow
            label="Technical knowledge"
            percentage={res.technical_score ?? 0}
          />
          <MatchProgressRow
            label="Communication"
            percentage={res.communication_score ?? 0}
          />
          <MatchProgressRow
            label="Problem-solving"
            percentage={res.problem_solving_score ?? 0}
          />
          <MatchProgressRow
            label="Relevant skills"
            percentage={res.relevant_skills_score ?? 0}
          />
          <Gap h={10} />
          <T>{`Strengths: ${res.strengths ?? ''}`}</T>
          <Gap h={4} />
          <T>{`Areas for improvement: ${res.areas_for_improvement ?? ''}`}</T>
        </SectionCard>
        <Gap h={14} />
        <SectionCard title="Question-wise evaluation">
          {qs.map((q, i) => (
            <ListTile
              key={q.id ?? i}
              title={`Q${q.question_number ?? ''}: ${q.question_text ?? ''}`}
              titleStyle={styles.qTitle}
              subtitle={`${q.answer_text ?? ''}\n${q.ai_feedback ?? ''}`}
              trailing={<StatusBadge label={`${q.ai_score ?? 0}/10`} />}
            />
          ))}
        </SectionCard>
      </View>
    );
  }

  /* ------------------------------ Interview list ------------------------------ */
  const list = showHistoryOnly
    ? interviews.filter(i => i.status === 'Completed')
    : interviews;
  const serverNow = now + clockOffset;

  return (
    <View>
      <T style={styles.h23}>
        {showHistoryOnly ? 'Interview history' : 'My AI interviews'}
      </T>
      <Gap h={14} />
      {errorMsg ? (
        <>
          <InfoBanner tone="danger" text={errorMsg} />
          <Gap h={12} />
        </>
      ) : null}
      {notice ? (
        <>
          <InfoBanner text={notice} />
          <Gap h={12} />
        </>
      ) : null}
      {list.length === 0 ? (
        <SectionCard>
          <T>
            No AI interviews available yet. Eligible candidates receive
            invitations here.
          </T>
        </SectionCard>
      ) : (
        list.map((iv, i) => {
          const isCompleted = iv.status === 'Completed';
          const inProgress = iv.status === 'In Progress';
          const availableMs = Date.parse(iv.available_at ?? '');
          const waitMs = Number.isNaN(availableMs)
            ? 0
            : availableMs - serverNow;
          // The server's answer, refreshed locally once the scheduled time passes.
          const canStart =
            inProgress ||
            (iv.can_start === true && waitMs <= 0) ||
            (iv.can_start === false &&
              !Number.isNaN(availableMs) &&
              waitMs <= 0 &&
              iv.status !== 'Generated');
          let blockedText = '';
          if (!canStart && !isCompleted) {
            blockedText =
              waitMs > 0 ? opensInText(waitMs) : iv.start_blocked_reason || '';
          }
          return (
            <View key={iv.id ?? i} style={styles.cardWrap}>
              <SectionCard>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <T style={styles.jobTitle}>{iv.job_title ?? ''}</T>
                    <T style={styles.muted13}>{`${iv.company_name ?? ''} · ${
                      iv.candidate_name ?? ''
                    }`}</T>
                  </View>
                  <StatusBadge label={iv.status ?? ''} />
                </View>
                <Gap h={10} />
                <KeyValueRow label="Difficulty" value={iv.difficulty ?? ''} />
                <KeyValueRow
                  label="Interview Type"
                  value={iv.interview_type ?? ''}
                />
                <KeyValueRow
                  label="Questions"
                  value={`${iv.num_questions ?? 0}`}
                />
                <KeyValueRow
                  label="Duration"
                  value={`${iv.duration_minutes ?? 25} minutes`}
                />
                {String(iv.scheduled_date ?? '').length > 0 ? (
                  <KeyValueRow
                    label="Scheduled For"
                    value={`${iv.scheduled_date} · ${iv.scheduled_time ?? ''}`}
                  />
                ) : null}
                {inProgress && typeof iv.remaining_seconds === 'number' ? (
                  <KeyValueRow
                    label="Time Left"
                    value={formatTime(iv.remaining_seconds)}
                  />
                ) : null}
                <Gap h={12} />
                {isCompleted ? (
                  <OutlinedButton
                    style={styles.start}
                    label={'View Interview Report & Answers'}
                    onPress={() => viewCompletedResult(iv.id)}
                  />
                ) : (
                  <>
                    <ElevatedButton
                      style={styles.start}
                      label={inProgress ? 'Resume Interview' : 'Start Interview'}
                      disabled={!canStart}
                      loading={startingId === iv.id}
                      onPress={() => startSession(iv.id)}
                    />
                    {blockedText ? (
                      <>
                        <Gap h={6} />
                        <T style={styles.muted13}>{blockedText}</T>
                      </>
                    ) : null}
                    {inProgress ? (
                      <>
                        <Gap h={6} />
                        <T style={styles.muted13}>
                          Your saved answers and the original timer carry on
                          when you resume.
                        </T>
                      </>
                    ) : null}
                  </>
                )}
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
  h20: { fontSize: 20, fontWeight: '700' },
  h22: { fontSize: 22, fontWeight: '700' },
  h23: { fontSize: 23, fontWeight: '700' },
  muted13: { color: AppColors.textSecondary, fontSize: 13 },
  saveText: { color: AppColors.textSecondary, fontSize: 12 },
  qCounter: { fontWeight: '700', color: AppColors.primaryDark },
  timer: { fontWeight: '700', fontSize: 15, color: AppColors.primaryDark },
  question: { fontSize: 16.5, fontWeight: '700', lineHeight: 16.5 * 1.35 },
  scoreCard: {
    padding: 16,
    backgroundColor: AppColors.primarySoft,
    borderRadius: 14,
  },
  eyebrow: { fontSize: 11.5, fontWeight: '700', color: AppColors.primaryDark },
  score: { fontSize: 28, fontWeight: '800', color: AppColors.primaryDark },
  qTitle: { fontWeight: '600', fontSize: 13.5 },
  jobTitle: { fontWeight: '700', fontSize: 16 },
  cardWrap: { marginBottom: 12 },
});
