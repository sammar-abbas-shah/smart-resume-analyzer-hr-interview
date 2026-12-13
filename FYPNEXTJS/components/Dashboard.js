import { useRouter } from "next/router";
import { useState } from "react";
import { api, human, useAction, useData } from "../lib/client";
import { markNotifications, notificationDestination, useNotifications } from "../lib/notifications";
import {
  Card,
  Go,
  Badge,
  Facts,
  Logo,
  Notice,
  Load,
  Scores,
  Value,
  Field,
} from "./ui";

function Alerts({ initialData, hr }) {
  const resource = useNotifications();
  const data = resource.data ?? initialData;
  const action = useAction();
  function mark(id) {
    action.run(async () => {
      await markNotifications(id);
      resource.refresh();
      return "Notifications updated.";
    });
  }
  function save(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    action.run(async () => {
      const r = await api("notifications/preferences", "PUT", {
        job_match_alert_enabled: form.has("enabled"),
        job_match_alert_min_score: Number(form.get("threshold")),
      });
      resource.refresh();
      return r.message;
    });
  }
  return (
    <Card title={"Notifications (" + data.unread_count + " unread)"}>
      <div className="stack">
        <div>
          {!!data.unread_count && (
            <button disabled={action.busy} onClick={() => mark()}>
              Mark all as read
            </button>
          )}
        </div>
        {!hr && (
          <details>
            <summary>Job match alerts</summary>
            <form onSubmit={save}>
              <label className="check">
                <input
                  type="checkbox"
                  name="enabled"
                  defaultChecked={data.job_match_alert_enabled}
                />
                Enable CV match alerts
              </label>
              <Field
                name="threshold"
                label="Minimum match (%)"
                type="number"
                min={0}
                max={100}
                defaultValue={data.job_match_alert_min_score}
              />
              <button disabled={action.busy}>Save preferences</button>
            </form>
          </details>
        )}
        {data.notifications.length ? (
          data.notifications.map((n) => {
            const destination = notificationDestination(n, hr);
            return <article key={n.id}>
              <strong>{n.title}</strong>
              <p>{n.message}</p>
              <small>{n.created_at}</small>
              {!n.is_read && (
                <button
                  disabled={action.busy}
                  onClick={() => mark(n.id)}
                >
                  Mark as read
                </button>
              )}{" "}
              {destination && <Go href={destination.href}>{destination.label}</Go>}
            </article>;
          })
        ) : (
          <p>No notifications yet.</p>
        )}
        <Notice state={action} />
      </div>
    </Card>
  );
}
export function UploadForm({
  universal = false,
  jobOptions = [],
  jobId = "",
  onDone,
}) {
  const action = useAction();
  function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      file = f.get(universal ? "file" : "cv_file");
    action.run(async () => {
      if (!file?.size || file.size > 10 * 1024 * 1024)
        throw Error("Choose a nonempty CV up to 10 MB.");
      const result = await api(
        universal ? "cv/upload-and-analyze" : "applications/apply",
        "POST",
        f,
      );
      await onDone(result);
      return result.message;
    });
  }
  return (
    <form onSubmit={submit}>
      <fieldset className="stack" disabled={action.busy}>
        {!universal && (
          <Field
            name="job_id"
            label="Open job"
            required
            defaultValue={jobId}
            options={[
              { value: "", label: "Choose a job" },
              ...jobOptions.map((j) => ({
                value: j.id,
                label: j.title + " · " + j.company_name,
              })),
            ]}
          />
        )}
        <Field
          name={universal ? "file" : "cv_file"}
          label="CV file (up to 10 MB)"
          type="file"
          required
        />
        <button className="primary">
          {universal ? "Upload and analyze CV" : "Apply and analyze CV"}
        </button>
      </fieldset>
      <Notice state={action} />
    </form>
  );
}
export function UploadPage({ job }) {
  const resource = useData("jobs"),
    router = useRouter();
  return (
    <Card title="Apply to a job with your CV">
      <Load resource={resource}>
        {({ jobs }) => (
          <UploadForm
            jobId={job}
            jobOptions={jobs}
            onDone={({ application }) =>
              router.push("/jobseeker/report?id=" + application.id)
            }
          />
        )}
      </Load>
    </Card>
  );
}
function JobMatches({ data, refresh }) {
  const action = useAction(),
    [company, setCompany] = useState("");
  const companies = [
    ...new Set(data.all_job_matches.map((j) => j.company_name)),
  ].sort();
  const jobs = data.all_job_matches.filter(
    (j) => !company || j.company_name === company,
  );
  return (
    <Card title="Open jobs and CV matches">
      <div className="actions">
        <Field
          name="company"
          label="Filter by company"
          value={company}
          options={[{ value: "", label: "All companies" }, ...companies]}
          onChange={(e) => setCompany(e.target.value)}
        />
        <Go href="/jobseeker/browse-jobs">Advanced filters</Go>
      </div>
      <Notice state={action} />
      <div className="grid">
        {!jobs.length && <p>No open jobs.</p>}
        {jobs.map((j) => (
          <article key={j.job_id} className="item stack">
            <div className="row">
              <Logo url={j.company_logo_url} name={j.company_name} />
              <div>
                <small>{j.company_name}</small>
                <h3>{j.title}</h3>
              </div>
            </div>
            <div>
              {j.location} · {j.employment_type}
            </div>
            {j.has_cv_match ? (
              <>
                <Badge>{Math.round(j.overall_match)}% CV match</Badge>
                <details>
                  <summary>Compare requirements</summary>
                  <Scores data={j} />
                  <Facts
                    data={j}
                    keys={[
                      "required_qualification",
                      "required_subject",
                      "required_experience",
                      "required_skills",
                      "matched_requirements",
                      "missing_requirements",
                      "fulfillment_summary",
                      "passed_checks",
                      "failed_checks",
                    ]}
                  />
                </details>
              </>
            ) : (
              <small>Upload your CV to see your match.</small>
            )}
            {j.already_applied ? (
              <Go href={"/jobseeker/report?id=" + j.application_id}>
                View application
              </Go>
            ) : j.has_cv_match ? (
              <button
                className="primary"
                disabled={action.busy}
                onClick={() =>
                  action.run(async () => {
                    const r = await api(
                      "cv/quick-apply/" + j.job_id,
                      "POST",
                      {},
                    );
                    refresh();
                    return r.message;
                  })
                }
              >
                Apply with saved CV
              </button>
            ) : (
              <Go href={"/jobseeker/upload-cv?job=" + j.job_id}>
                Apply with CV
              </Go>
            )}
          </article>
        ))}
      </div>
    </Card>
  );
}
function Recent({ title, items, href, link }) {
  return (
    <Card title={title}>
      {!items?.length ? (
        <p>No records yet.</p>
      ) : (
        items.map((r, i) => (
          <details className="item" key={r.id || i}>
            <summary>
              {r.title ||
                r.job_title ||
                r.candidate_name ||
                "Record " + (i + 1)}{" "}
              {r.final_status && " · " + r.final_status}
            </summary>
            <Facts data={r} />
          </details>
        ))
      )}
      <Go href={href}>{link}</Go>
    </Card>
  );
}
export default function Dashboard({ user }) {
  const hr = user.role === "hr",
    res = useData("dashboard/" + user.role),
    logoAction = useAction(),
    router = useRouter();
  return (
    <Load resource={res}>
      {(d) => (
        <>
          <div className="metrics">
            {Object.entries(d.summary).map(([k, v]) => (
              <div className="metric" key={k}>
                <strong>{v}</strong>
                {human(k)}
              </div>
            ))}
          </div>
          {hr ? (
            <>
              <Card title={d.company?.name || "Company profile"}>
                <div className="row">
                  <Logo
                    url={d.company?.logo_url}
                    name={d.company?.name || "Company"}
                  />
                  <p>
                    {[d.company?.industry, d.company?.location]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <details>
                  <summary>Change company logo</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      logoAction.run(async () => {
                        const r = await api("auth/company-logo", "POST", fd);
                        res.refresh();
                        await router.replace(router.asPath);
                        return r.message;
                      });
                    }}
                  >
                    <Field
                      name="file"
                      label="Company logo (up to 5 MB)"
                      type="file"
                      accept=".png,.jpg,.jpeg,.svg,.webp"
                      required
                    />
                    <button disabled={logoAction.busy}>Upload logo</button>
                    <Notice state={logoAction} />
                  </form>
                </details>
              </Card>
              <div className="actions">
                <Go primary href="/hr/post-job">
                  Post a job
                </Go>
                <Go href="/hr/cv-analyzer">Review CVs</Go>
                <Go href="/hr/ai-interviews">Manage interviews</Go>
              </div>
              <div className="grid">
                <Card title="CV analyzer overview">
                  <Facts data={d.cv_analyzer_overview} />
                </Card>
                <Card title="Application statistics">
                  <small>Illustrative week from the source dashboard</small>
                  {d.application_statistics.map((r) => (
                    <div className="barrow" key={r.day}>
                      {r.day}
                      <progress
                        max={Math.max(
                          ...d.application_statistics.map((x) => x.count),
                          1,
                        )}
                        value={r.count}
                      />
                      {r.count}
                    </div>
                  ))}
                </Card>
              </div>
              <Recent
                title="Recent job posts"
                items={d.recent_jobs}
                href="/hr/manage-jobs"
                link="Manage jobs"
              />
              <Recent
                title="Recent applicants"
                items={d.recent_applicants}
                href="/hr/all-applicants"
                link="All applicants"
              />
              <Recent
                title="Recent interview results"
                items={d.recent_interview_results}
                href="/hr/interview-results"
                link="Interview results"
              />
            </>
          ) : (
            <>
              <Card title={d.profile?.full_name || "My profile"}>
                <Facts
                  data={d.profile}
                  keys={[
                    "email",
                    "phone",
                    "qualification",
                    "subject",
                    "university",
                    "experience_years",
                    "skills",
                  ]}
                />
                <Go href="/jobseeker/profile">Edit profile</Go>
              </Card>
              <Card title="Universal CV analyzer">
                <UploadForm universal onDone={() => res.refresh()} />
                {d.active_cv && (
                  <details>
                    <summary>
                      Extracted CV records · {d.active_cv.file_name}
                    </summary>
                    <p>{d.active_cv.ml_category}</p>
                    <Value value={d.active_cv.sections} />
                  </details>
                )}
              </Card>
              <JobMatches data={d} refresh={res.refresh} />
              <Recent
                title="Recent applications"
                items={d.recent_applications}
                href="/jobseeker/my-applications"
                link="My applications"
              />
              <Recent
                title="Upcoming interviews"
                items={d.upcoming_interviews}
                href="/jobseeker/ai-interview"
                link="AI interview"
              />
            </>
          )}
          <Alerts hr={hr} initialData={d.notification_center} />
        </>
      )}
    </Load>
  );
}
