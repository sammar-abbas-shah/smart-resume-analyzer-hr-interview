import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./client";

function readPending(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}

export function useInterviewDraft(interview, expired) {
  const cacheKey = "sra-interview-draft:" + [
    interview.candidate_id, interview.id, interview.started_at,
  ].join(":");
  const [pending, setPending] = useState(() => readPending(cacheKey));
  const latest = useRef(pending);
  const [answers, setAnswers] = useState(() => ({
    ...Object.fromEntries(interview.questions.map((question) => [question.id, question.answer_text || ""])),
    ...pending,
  }));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  // Keep edits made just before a refresh until the server confirms the save.
  const stage = useCallback((edits) => {
    latest.current = edits;
    setPending(edits);
    try {
      if (Object.keys(edits).length) sessionStorage.setItem(cacheKey, JSON.stringify(edits));
      else sessionStorage.removeItem(cacheKey);
    } catch {
      // Server saves still work when browser storage is unavailable.
    }
  }, [cacheKey]);

  useEffect(() => {
    if (expired || saving || saveError || !Object.keys(pending).length) return;
    const timer = setTimeout(async () => {
      const batch = latest.current;
      if (!Object.keys(batch).length) return;
      setSaving(true);
      try {
        await api("interviews/" + interview.id + "/draft", "PUT", {
          answers: Object.entries(batch).map(([id, answer_text]) => ({
            question_id: Number(id), answer_text,
          })),
        });
        stage(Object.fromEntries(Object.entries(latest.current).filter(
          ([id, text]) => batch[id] !== text,
        )));
      } catch (error) {
        setSaveError(error.message);
      } finally {
        setSaving(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [expired, interview.id, pending, saveError, saving, stage]);

  function edit(id, text) {
    setAnswers((current) => ({ ...current, [id]: text }));
    stage({ ...latest.current, [id]: text });
    setSaveError("");
  }

  return {
    answers, edit, saving, saveError,
    retry: () => setSaveError(""),
    clear: () => stage({}),
  };
}
