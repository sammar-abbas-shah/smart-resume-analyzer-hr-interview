import { useState } from "react";
import Link from "next/link";
import { api, useAction, useData, splitList } from "../lib/client";
import {
  Card,
  Go,
  Field,
  Facts,
  Value,
  Scores,
  Badge,
  Load,
  Notice,
  Logo,
} from "./ui";
const tabs = {
  "all-applicants": "all",
  "eligible-cvs": "eligible",
  "cv-analyzer": "eligible",
  "rejected-cvs": "rejected",
  "pending-review": "pending",
};
export function Applications({ user, screen, job }) {
  const hr = user.role === "hr",
    audit = screen === "manual-audit";
  const [q, setQ] = useState(""),
    [filter, setFilter] = useState("rejected");
  const params = new URLSearchParams({
    q,
    ...(job ? { job_id: job } : {}),
    ...(audit ? { filter } : { tab: tabs[screen] || "all" }),
  });
  const res = useData(
    hr
      ? "applications/hr" + (audit ? "/manual-audit" : "") + "?" + params
      : "applications/my",
  );
  return (
    <>
      {hr && (
        <Card>
          <div className="stack">
            <Field
              label="Search candidates or jobs"
              name="search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {audit ? (
              <Field
                name="filter"
                label="Audit queue"
                value={filter}
                options={["rejected", "restored", "all"]}
                onChange={(e) => setFilter(e.target.value)}
              />
            ) : (
              <nav className="tabs" aria-label="Applicant status">
                {Object.entries(tabs)
                  .filter(([k]) => k !== "cv-analyzer")
                  .map(([k, v]) => (
                    <Link
                      key={k}
                      href={"/hr/" + k + (job ? "?job=" + job : "")}
                      aria-current={tabs[screen] === v ? "page" : undefined}
                    >
                      {v}
                    </Link>
                  ))}
              </nav>
            )}
          </div>
        </Card>
      )}
      <Load resource={res}>
        {({ applications }) => (
          <div className="grid">
            {!applications.length && <p>No applications in this view.</p>}
            {applications.map((a) => (
              <article key={a.id} className="item stack">
                <div className="row">
                  <Logo url={a.company_logo_url} name={a.company_name} />
                  <div>
                    <small>{a.company_name}</small>
                    <h2>{hr ? a.candidate_name : a.job_title}</h2>
                  </div>
                </div>
                {hr && <p>{a.job_title}</p>}
                <div>
                  <Badge>{a.cv_analysis_status}</Badge> ·{" "}
                  {Math.round(a.latest_report?.overall_match || 0)}% match
                </div>
                <Facts
                  data={a}
                  keys={[
                    "cv_filename",
                    "final_status",
                    "interview_status",
                    "applied_at",
                  ]}
                />
                <div className="actions">
                  <Go
                    href={
                      "/" +
                      user.role +
                      "/report?id=" +
                      a.id +
                      (audit ? "&audit=1" : "")
                    }
                  >
                    {audit ? "Audit evidence" : "View report"}
                  </Go>
                  {hr && a.cv_analysis_status === "Eligible" && (
                    <Go href={"/hr/ai-interviews?application=" + a.id}>
                      Invite to interview
                    </Go>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </Load>
    </>
  );
}
export function Report({ id, user, audit }) {
  const res = useData(id ? "applications/" + id : null),
    hr = user.role === "hr",
    act = useAction();
  const [fulfillment, setFulfillment] = useState(null);
  if (!id) return <p>Select an application to open its report.</p>;
  return (
    <Load resource={res}>
      {({ application: a }) => {
        const r = a.latest_report || {},
          x = r.extracted || {};
        const endpoint = "applications/" + a.id + "/";
        function send(e, path, method, transform) {
          e.preventDefault();
          let body = Object.fromEntries(new FormData(e.currentTarget));
          if (transform) body = transform(body);
          act.run(async () => {
            const d = await api(endpoint + path, method, body);
            res.refresh();
            return d.message;
          });
        }
        return (
          <>
            <Card title={a.job_title}>
              <p>
                {a.company_name} · {a.candidate_name}
              </p>
              <Badge>{a.final_status}</Badge>
              <p>{a.cv_filename}</p>
              <a className="button" href={"/api/" + endpoint + "cv"} download>
                Download original CV
              </a>
            </Card>
            <Card title="CV analysis">
              <Scores data={r} />
              <Facts
                data={r}
                keys={[
                  "status",
                  "predicted_category",
                  "semantic_ml_score",
                  "ai_recommendation",
                  "eligibility_explanation",
                  "matched_requirements",
                  "missing_requirements",
                  "institution_policy_status",
                  "institution_policy_note",
                ]}
              />
            </Card>
            <Card title="Company requirement fulfillment">
              <Value
                value={
                  fulfillment ||
                  a.requirement_fulfillment ||
                  "No stored checklist."
                }
              />
              <button
                disabled={act.busy}
                onClick={() =>
                  act.run(async () => {
                    const v = await api("cv/check-fulfillment", "POST", {
                      job_id: a.job_id,
                      application_id: a.id,
                    });
                    setFulfillment(v.requirement_fulfillment);
                    return "Requirement check complete.";
                  })
                }
              >
                Check requirements
              </button>
            </Card>
            <Card title="Extracted CV evidence">
              <Facts data={x} />
            </Card>
            {hr ? (
              <>
                <Card title="Correct extracted fields">
                  <form
                    key={r.version}
                    onSubmit={(e) =>
                      send(e, "correct", "PUT", (body) => {
                        for (const k of [
                          "skills",
                          "certifications",
                          "projects",
                        ])
                          body[k] = splitList(body[k]);
                        body.experience_years =
                          body.experience_years === ""
                            ? null
                            : Number(body.experience_years);
                        return body;
                      })
                    }
                  >
                    <div className="fields">
                      {[
                        "candidate_name",
                        "email",
                        "phone",
                        "qualification",
                        "subject",
                        "university",
                        "graduation_year",
                        "experience_years",
                        "skills",
                        "certifications",
                        "projects",
                      ].map((k) => (
                        <Field
                          key={k}
                          name={k}
                          label={
                            k.replaceAll("_", " ") +
                            (Array.isArray(x[k]) ? " (comma-separated)" : "")
                          }
                          defaultValue={
                            Array.isArray(x[k]) ? x[k].join(", ") : (x[k] ?? "")
                          }
                          {...(k === "experience_years"
                            ? { type: "number", min: 0, step: "any" }
                            : {})}
                        />
                      ))}
                    </div>
                    <Field
                      name="review_note"
                      label="Review note"
                      required
                      defaultValue="HR verified and updated extracted CV fields."
                    />
                    <button disabled={act.busy}>
                      Save correction and reanalyze
                    </button>
                  </form>
                </Card>
                <Card
                  title={
                    audit ? "Manual audit decision" : "HR decision and override"
                  }
                >
                  <form onSubmit={(e) => send(e, "hr-decision", "POST")}>
                    <Field
                      name="decision"
                      options={
                        audit
                          ? ["Eligible", "Rejected", "Pending HR Review"]
                          : [
                              "Eligible",
                              "Rejected",
                              "Pending HR Review",
                              "Shortlisted",
                              "Request Updated CV",
                            ]
                      }
                    />
                    <Field
                      name="reason"
                      label="Review reason"
                      required
                      minLength={3}
                      area
                    />
                    <button className="primary" disabled={act.busy}>
                      Record decision
                    </button>
                  </form>
                  {a.cv_analysis_status === "Eligible" && (
                    <Go href={"/hr/ai-interviews?application=" + a.id}>
                      Configure interview
                    </Go>
                  )}
                </Card>
              </>
            ) : (
              <Card title="Request a correction">
                <form onSubmit={(e) => send(e, "correction-request", "POST")}>
                  <Field
                    name="message"
                    label="What should HR check against your original CV?"
                    minLength={5}
                    required
                    area
                  />
                  <button disabled={act.busy}>Send correction request</button>
                </form>
              </Card>
            )}
            <Notice state={act} />
            <Card title="Audit trail and history">
              {[
                ["Status history", a.audit_logs],
                ["Report versions", a.report_history],
                ["Correction requests", a.correction_requests],
              ].map(([title, rows]) => (
                <details key={title}>
                  <summary>
                    {title} ({rows?.length || 0})
                  </summary>
                  <Value value={rows || []} />
                </details>
              ))}
            </Card>
            <div>
              <Go
                href={
                  hr
                    ? audit
                      ? "/hr/manual-audit"
                      : "/hr/all-applicants"
                    : "/jobseeker/my-applications"
                }
              >
                Back to applications
              </Go>
            </div>
          </>
        );
      }}
    </Load>
  );
}
