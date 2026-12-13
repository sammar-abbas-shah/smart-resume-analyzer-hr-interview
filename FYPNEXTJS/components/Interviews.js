import { useEffect, useState } from "react";
import { api, useAction, useData } from "../lib/client";
import { useInterviewDraft } from "../lib/interviewDraft";
import { Card, Field, Facts, Notice, Load, Badge, Go } from "./ui";
function Configure({ application, onOpen }) {
  const apps = useData("applications/hr?tab=eligible"),
    options = useData("jobs/metadata/options"),
    act = useAction();
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    for (const k of ["application_id", "duration_minutes", "num_questions"])
      data[k] = Number(data[k]);
    act.run(async () => {
      const result = await api("interviews/configure", "POST", data);
      onOpen(result.interview);
      return result.message;
    });
  }
  return (
    <Card title="Interview configuration">
      <Load resource={apps}>
        {(d) => (
          <Load resource={options}>
            {(m) =>
              d.applications.length ? (
                <form onSubmit={submit}>
                  <Field
                    name="application_id"
                    label="Eligible applicant"
                    defaultValue={application || ""}
                    options={[
                      { value: "", label: "Choose an applicant" },
                      ...d.applications.map((a) => ({
                        value: a.id,
                        label: a.candidate_name + " · " + a.job_title,
                      })),
                    ]}
                    required
                  />
                  <div className="fields">
                    <Field
                      name="difficulty"
                      options={m.interview_difficulties}
                      defaultValue="Medium"
                    />
                    <Field
                      name="interview_type"
                      options={m.interview_types}
                      defaultValue="Mixed"
                    />
                    <Field
                      name="num_questions"
                      label="Number of questions"
                      options={m.interview_question_counts}
                    />
                    <Field
                      name="duration_minutes"
                      type="number"
                      required
                      min={5}
                      max={120}
                      defaultValue={25}
                    />
                  </div>
                  <button className="primary" disabled={act.busy}>
                    Generate questions
                  </button>
                  <Notice state={act} />
                </form>
              ) : (
                <p>No eligible applicants are available to interview.</p>
              )
            }
          </Load>
        )}
      </Load>
    </Card>
  );
}
function Schedule({ iv, onUpdate }) {
  const act = useAction();
  function save(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    act.run(async () => {
      const d = await api("interviews/" + iv.id + "/schedule", "POST", {
        scheduled_date: f.get("date"),
        scheduled_time: f.get("time"),
        send_invitation: f.has("invite"),
      });
      onUpdate(d.interview);
      return d.message;
    });
  }
  return (
    <Card title="Schedule interview">
      <form onSubmit={save}>
        <p>Enter the date and time in the server’s local time zone.</p>
        <div className="fields">
          <Field
            name="date"
            type="date"
            defaultValue={iv.scheduled_date}
            required
          />
          <Field
            name="time"
            type="time"
            defaultValue={iv.scheduled_time}
            required
          />
        </div>
        <label className="check">
          <input type="checkbox" name="invite" defaultChecked />
          Send in-app invitation
        </label>
        <button className="primary" disabled={act.busy}>
          Save schedule
        </button>
        <Notice state={act} />
      </form>
    </Card>
  );
}
function Detail({ iv, hr, onUpdate, close }) {
  const act = useAction();
  return (
    <>
      <div>
        <button onClick={close}>Back to interviews</button>
      </div>
      <Card title={iv.title}>
        <Badge>{iv.status}</Badge>
        <Facts
          data={iv}
          keys={[
            "candidate_name",
            "company_name",
            "difficulty",
            "interview_type",
            "duration_minutes",
            "scheduled_date",
            "scheduled_time",
          ]}
        />
      </Card>
      {iv.result && (
        <Card title="AI-assisted evaluation">
          <h3>Overall score · {iv.result.overall_score} / 10</h3>
          <Facts
            data={iv.result}
            keys={[
              "technical_score",
              "communication_score",
              "problem_solving_score",
              "relevant_skills_score",
              "answered_count",
              "total_questions",
              "strengths",
              "areas_for_improvement",
              "hr_decision",
              "hr_note",
              "evaluated_at",
            ]}
          />
        </Card>
      )}
      <Card
        title={
          iv.result ? "Question-wise evaluation" : "Generated questions preview"
        }
      >
        {iv.questions?.map((q) => (
          <article className="item" key={q.id}>
            <small>
              Question {q.question_number} · {q.category} · {q.difficulty}
            </small>
            <h3>{q.question_text}</h3>
            {iv.result && (
              <Facts
                data={q}
                keys={["answer_text", "ai_score", "ai_feedback"]}
              />
            )}
          </article>
        ))}
      </Card>
      {hr && ["Generated", "Scheduled", "Invited"].includes(iv.status) && (
        <Schedule iv={iv} onUpdate={onUpdate} />
      )}
      {hr && iv.result && (
        <Card title="Recruiter decision">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const body = Object.fromEntries(new FormData(e.currentTarget));
              act.run(async () => {
                const r = await api(
                  "interviews/" + iv.id + "/hr-decision",
                  "POST",
                  body,
                );
                onUpdate(r.interview);
                return r.message;
              });
            }}
          >
            <Field
              name="decision"
              options={["Approved", "Shortlisted", "Rejected", "Hold"]}
            />
            <Field name="note" area />
            <button disabled={act.busy}>Record interview decision</button>
            <Notice state={act} />
          </form>
        </Card>
      )}
    </>
  );
}
function useInterviewClock(serverNow) {
  const [anchor] = useState(() => ({
    time: Date.parse(serverNow) || Date.now(),
    local: performance.now(),
  }));
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setElapsed(performance.now() - anchor.local), 500);
    return () => clearInterval(timer);
  }, [anchor]);
  return anchor.time + elapsed;
}

function StartInterview({ iv, busy, onStart }) {
  const now = useInterviewClock(iv.server_now);
  const started = iv.status === "In Progress";
  const availableAt = Date.parse(iv.scheduled_at);
  const enabled = started ? now < Date.parse(iv.expires_at) : now >= availableAt;
  return (
    <>
      {!enabled && (
        <p>{started ? "Interview time limit expired." : "Available at the scheduled start time."}</p>
      )}
      <button className="primary" disabled={busy || !enabled} onClick={onStart}>
        {started ? "Resume interview" : "Start interview"}
      </button>
    </>
  );
}

function Runner({ iv, onDone }) {
  const qs = iv.questions,
    [index, setIndex] = useState(0),
    [confirm, setConfirm] = useState(false),
    act = useAction();
  const now = useInterviewClock(iv.server_now);
  const deadline = Date.parse(iv.expires_at);
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000)) || 0;
  const expired = remaining === 0;
  const draft = useInterviewDraft(iv, expired);
  const { answers } = draft;
  const q = qs[index],
    missing = qs.filter((x) => !answers[x.id]?.trim());
  function send() {
    if (expired) return;
    act.run(async () => {
      const r = await api("interviews/" + iv.id + "/submit", "POST", {
        answers: qs.map((q) => ({
          question_id: q.id,
          answer_text: answers[q.id]?.trim() || "",
        })),
      });
      draft.clear();
      onDone(r.interview);
    });
  }
  return (
    <Card title={iv.title}>
      <div className="rowhead">
        <Badge>
          Question {index + 1} of {qs.length}
        </Badge>
        <span className="timer">
          Time remaining {Math.floor(remaining / 60)}:
          {String(remaining % 60).padStart(2, "0")}
        </span>
      </div>
      <progress value={index + 1} max={qs.length} />
      <div className="stack">
        <h2>{q.question_text}</h2>
        <small>
          {q.category} · {q.difficulty}
        </small>
        <Field
          name="answer"
          label="Your answer"
          area
          value={answers[q.id] || ""}
          disabled={expired || act.busy}
          onChange={(e) => draft.edit(q.id, e.target.value)}
        />
        {expired ? (
          <p role="alert">The time limit expired. This interview can no longer be submitted.</p>
        ) : draft.saveError ? (
          <div>
            <p role="alert">Could not save the draft. {draft.saveError}</p>
            <button onClick={draft.retry}>Retry draft save</button>
          </div>
        ) : draft.saving ? (
          <p role="status">Saving interview draft…</p>
        ) : null}
        <div className="actions">
          <button disabled={index === 0} onClick={() => setIndex(index - 1)}>
            Previous
          </button>
          {index < qs.length - 1 && (
            <button onClick={() => setIndex(index + 1)}>Next</button>
          )}
          <button disabled={expired} onClick={() => setConfirm(true)}>Review submission</button>
        </div>
        {confirm && (
          <section className="item">
            <h3>Submit interview?</h3>
            <p>
              Answered {qs.length - missing.length} of {qs.length}. Unanswered
              questions:{" "}
              {missing.map((x) => x.question_number).join(", ") || "None"}.
            </p>
            <div className="actions">
              <button onClick={() => setConfirm(false)}>Review answers</button>
              <button className="primary" disabled={act.busy || expired} onClick={send}>
                Confirm submission
              </button>
            </div>
          </section>
        )}
        <Notice state={act} />
      </div>
    </Card>
  );
}
export default function Interviews({ user, screen, application, interview }) {
  const hr = user.role === "hr",
    history = ["interview-history", "interview-results"].includes(screen);
  const res = useData("interviews"),
    act = useAction(),
    [detail, setDetail] = useState(null),
    [running, setRunning] = useState(null);
  function open(iv) {
    setDetail(iv);
    res.refresh();
  }
  function load(id) {
    act.run(async () => {
      open((await api("interviews/" + id)).interview);
    });
  }
  function start(iv) {
    act.run(async () => {
      const d = await api("interviews/" + iv.id + "/start", "POST", {});
      setRunning(d.interview);
    });
  }
  if (running)
    return (
      <Runner
        iv={running}
        onDone={(iv) => {
          setRunning(null);
          open(iv);
        }}
      />
    );
  if (detail)
    return (
      <Detail
        iv={detail}
        hr={hr}
        onUpdate={open}
        close={() => setDetail(null)}
      />
    );
  return (
    <>
      {hr && !history && <Configure application={application} onOpen={open} />}
      <Notice state={act} />
      <Load resource={res}>
        {({ interviews }) => {
          const list = interviews.filter(
            (i) => (!history || i.status === "Completed") && (!interview || String(i.id) === interview),
          );
          return (
            <Card
              title={history ? "Completed interviews" : "Interview management"}
            >
              {interview && <Go href={"/" + user.role + "/" + screen}>Show all interviews in this view</Go>}
              <div className="grid">
                {!list.length && <p>No interviews in this view.</p>}
                {list.map((iv) => (
                  <article className="item stack" key={iv.id}>
                    <div>
                      <small>{iv.company_name}</small>
                      <h3>{iv.job_title}</h3>
                      <Badge>{iv.status}</Badge>
                    </div>
                    <Facts
                      data={iv}
                      keys={[
                        "candidate_name",
                        "interview_type",
                        "difficulty",
                        "num_questions",
                        "duration_minutes",
                        "scheduled_date",
                        "scheduled_time",
                      ]}
                    />
                    {hr || iv.status === "Completed" ? (
                      <button disabled={act.busy} onClick={() => load(iv.id)}>
                        {iv.status === "Completed"
                          ? "View evaluation"
                          : "Preview and schedule"}
                      </button>
                    ) : (
                      <StartInterview iv={iv} busy={act.busy} onStart={() => start(iv)} />
                    )}
                  </article>
                ))}
              </div>
            </Card>
          );
        }}
      </Load>
    </>
  );
}
