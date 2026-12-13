import { useState } from "react";
import { useRouter } from "next/router";
import { api, useAction, useData, splitList } from "../lib/client";
import { Card, Go, Badge, Field, Facts, Logo, Notice, Load } from "./ui";
export const skills = [
  "Python",
  "JavaScript",
  "TypeScript",
  "React",
  "Flutter",
  "Dart",
  "FastAPI",
  "Django",
  "Flask",
  "Node.js",
  "SQL",
  "MySQL",
  "PostgreSQL",
  "MongoDB",
  "Git",
  "Docker",
  "Kubernetes",
  "AWS",
  "Azure",
  "GCP",
  "HTML",
  "CSS",
  "Tailwind",
  "Java",
  "C++",
  "C#",
  "PHP",
  "Laravel",
  "Angular",
  "Vue",
  "Next.js",
  "REST API",
  "Machine Learning",
  "Deep Learning",
  "NLP",
  "TensorFlow",
  "PyTorch",
  "Scikit-learn",
  "Pandas",
  "NumPy",
  "Power BI",
  "Tableau",
  "Excel",
  "Data Analysis",
  "Accounting",
  "Financial Modeling",
  "Auditing",
  "QuickBooks",
  "SAP",
  "UI/UX",
  "Figma",
  "SEO",
  "Digital Marketing",
  "Agile",
  "Scrum",
  "Linux",
  "Cybersecurity",
  "Networking",
  "Communication",
  "Project Management",
];
export function ListInput({ label, items, setItems, options = [] }) {
  const [entry, setEntry] = useState("");
  const listId = label.replaceAll(" ", "-");
  function add() {
    const values = splitList(entry);
    setItems([...new Set([...items, ...values])]);
    setEntry("");
  }
  return (
    <div className="stack">
      <label>
        {label}
        <input
          list={listId}
          value={entry}
          onChange={(e) => setEntry(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
      </label>
      <datalist id={listId}>
        {options
          .filter((o) => !items.includes(o))
          .map((o) => (
            <option key={o} value={o} />
          ))}
      </datalist>
      <div className="actions">
        <button type="button" disabled={!entry.trim()} onClick={add}>
          Add to {label.toLowerCase()}
        </button>
        <div className="tags">
          {items.map((v) => (
            <button
              key={v}
              aria-label={"Remove " + v}
              type="button"
              onClick={() => setItems(items.filter((x) => x !== v))}
            >
              {v} ×
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
export function Jobs({ user }) {
  const hr = user.role === "hr",
    meta = useData("jobs/metadata/options"),
    [filters, setFilters] = useState({}),
    [qual, setQual] = useState("");
  const jobs = useData("jobs?" + new URLSearchParams(filters)),
    action = useAction();
  function filter(e) {
    e.preventDefault();
    setFilters(Object.fromEntries(new FormData(e.currentTarget)));
  }
  return (
    <>
      <Card title={hr ? "Job listings" : "Find an open job"}>
        <form
          onSubmit={filter}
          onReset={() => {
            setQual("");
            setFilters({});
          }}
        >
          <div className="fields">
            <Field
              name="q"
              label="Search title, company or skill"
              type="search"
            />
            {hr ? (
              <Field
                name="status"
                options={["All", "Open", "Draft", "Closed"]}
              />
            ) : (
              <>
                <Field
                  name="qualification"
                  options={["All", ...(meta.data?.qualifications || [])]}
                  onChange={(e) => setQual(e.target.value)}
                />
                <Field
                  key={qual}
                  name="subject"
                  options={[
                    "All",
                    ...(meta.data?.qualification_subjects?.[qual] || []),
                  ]}
                />
                <Field
                  name="experience"
                  options={["All", ...(meta.data?.experience_options || [])]}
                />
                <Field name="location" />
              </>
            )}
          </div>
          <div className="actions">
            <button className="primary">Search jobs</button>
            <button type="reset">Clear filters</button>
            {hr && <Go href="/hr/post-job">Post a job</Go>}
          </div>
        </form>
      </Card>
      <Notice state={action} />
      <Load resource={jobs}>
        {({ jobs: list }) => (
          <div className="grid">
            {!list.length && <p>No jobs match these filters.</p>}
            {list.map((j) => (
              <article className="item stack" key={j.id}>
                <div className="row">
                  <Logo url={j.company_logo_url} name={j.company_name} />
                  <div>
                    <small>{j.company_name}</small>
                    <h2>{j.title}</h2>
                  </div>
                </div>
                <div>
                  <Badge>{j.status}</Badge> · {j.location} · {j.employment_type}
                </div>
                <Facts
                  data={j}
                  keys={[
                    "required_qualification",
                    "required_subject",
                    "required_experience",
                    "deadline",
                    ...(hr ? ["total_applicants"] : []),
                  ]}
                />
                <details>
                  <summary>Job details</summary>
                  <p>{j.description}</p>
                  <Facts
                    data={j}
                    keys={[
                      "salary_range",
                      "required_skills",
                      "required_certifications",
                      "required_universities",
                      "required_gender",
                      "required_age",
                      "other_requirements",
                      "restricted_institutions",
                      "eligible_applicants",
                      "pending_applicants",
                      "rejected_applicants",
                    ]}
                  />
                </details>
                <div className="actions">
                  {hr ? (
                    <>
                      <Go href={"/hr/all-applicants?job=" + j.id}>
                        Applicants
                      </Go>
                      <Go href={"/hr/post-job?id=" + j.id}>Edit</Go>
                      <button
                        className="danger"
                        disabled={action.busy}
                        onClick={() => {
                          if (
                            confirm(
                              "Delete “" +
                                j.title +
                                "” and its associated records?",
                            )
                          )
                            action.run(async () => {
                              const r = await api("jobs/" + j.id, "DELETE");
                              jobs.refresh();
                              return r.message;
                            });
                        }}
                      >
                        Delete
                      </button>
                    </>
                  ) : (
                    <Go primary href={"/jobseeker/upload-cv?job=" + j.id}>
                      Apply with CV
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
export function JobEditor({ user, id }) {
  const meta = useData("jobs/metadata/options"),
    data = useData(id ? "jobs/" + id : null);
  return (
    <Load resource={meta}>
      {(options) =>
        id ? (
          <Load resource={data}>
            {({ job }) => (
              <JobForm key={job.id} user={user} options={options} job={job} />
            )}
          </Load>
        ) : (
          <JobForm user={user} options={options} job={{}} />
        )
      }
    </Load>
  );
}
function JobForm({ user, options: m, job: j }) {
  const router = useRouter(),
    action = useAction();
  const [qualification, setQual] = useState(
    j.required_qualification &&
      !m.qualifications.includes(j.required_qualification)
      ? "Other"
      : j.required_qualification || "Bachelor's Degree",
  );
  const [subject, setSubject] = useState(
    j.required_subject &&
      !m.qualification_subjects[qualification]?.includes(j.required_subject)
      ? "Other"
      : j.required_subject || m.qualification_subjects[qualification][0],
  );
  const [age, setAge] = useState(
    j.required_age && !m.age_range_options.includes(j.required_age)
      ? "Custom"
      : j.required_age || "Any",
  );
  const [selected, setSelected] = useState(j.required_skills || []),
    [universities, setUnis] = useState(j.required_universities || []),
    [restricted, setRestricted] = useState(j.restricted_institutions || []);
  const [rule, setRule] = useState({
    institution_name: "",
    location: "",
    reason: "",
  });
  const unis = m.universities.map((x) => x.name);
  function save(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    body.required_qualification =
      qualification === "Other" ? body.custom_qualification : qualification;
    body.required_subject = subject === "Other" ? body.custom_subject : subject;
    body.required_age = age === "Custom" ? body.custom_age || "Any" : age;
    delete body.custom_qualification;
    delete body.custom_subject;
    delete body.custom_age;
    Object.assign(body, {
      location: body.location || "Islamabad",
      required_skills: selected,
      required_universities: universities,
      restricted_institutions: restricted,
      required_certifications: splitList(body.required_certifications),
    });
    action.run(async () => {
      await api(j.id ? "jobs/" + j.id : "jobs", j.id ? "PUT" : "POST", body);
      await router.push("/hr/manage-jobs");
    });
  }
  function addRule() {
    const name = rule.institution_name.trim();
    if (
      !name ||
      [...universities, ...restricted.map((r) => r.institution_name)].some(
        (n) => n.toLowerCase() === name.toLowerCase(),
      )
    )
      return;
    setRestricted([
      ...restricted,
      {
        ...rule,
        institution_name: name,
        reason:
          rule.reason || "Company recruitment policy verification required.",
      },
    ]);
    setRule({ institution_name: "", location: "", reason: "" });
  }
  return (
    <form onSubmit={save}>
      <Card title="Basic job information">
        <div className="fields">
          <Field
            name="title"
            label="Job title"
            required
            defaultValue={j.title}
          />
          <Field
            name="company_name"
            required
            defaultValue={j.company_name || user.company_name}
          />
          <Field name="location" defaultValue={j.location} />
          <Field
            name="employment_type"
            options={m.employment_types}
            defaultValue={j.employment_type}
          />
          <Field name="salary_range" defaultValue={j.salary_range} />
          <Field name="deadline" type="date" defaultValue={j.deadline} />
        </div>
        <Field
          name="description"
          label="Job description"
          area
          defaultValue={j.description}
        />
      </Card>
      <Card title="Skills and education">
        <div className="stack">
          <ListInput
            label="Required skills"
            items={selected}
            setItems={setSelected}
            options={skills}
          />
          <Field
            name="required_certifications"
            label="Required certifications (comma-separated)"
            defaultValue={j.required_certifications?.join(", ")}
          />
          <div className="fields">
            <Field
              name="required_qualification"
              value={qualification}
              options={m.qualifications}
              onChange={(e) => {
                setQual(e.target.value);
                setSubject(m.qualification_subjects[e.target.value][0]);
              }}
            />
            {qualification === "Other" && (
              <Field
                name="custom_qualification"
                defaultValue={j.required_qualification}
                required
              />
            )}
            <Field
              name="required_subject"
              value={subject}
              options={[
                ...new Set([
                  ...m.qualification_subjects[qualification],
                  "Other",
                ]),
              ]}
              onChange={(e) => setSubject(e.target.value)}
            />
            {subject === "Other" && (
              <Field
                name="custom_subject"
                defaultValue={j.required_subject}
                required
              />
            )}
            <Field
              name="required_experience"
              options={m.experience_options}
              defaultValue={j.required_experience || m.experience_options[1]}
            />
            <Field
              name="required_gender"
              options={m.gender_options}
              defaultValue={j.required_gender}
            />
            <Field
              name="required_age"
              value={age}
              options={m.age_range_options}
              onChange={(e) => setAge(e.target.value)}
            />
            {age === "Custom" && (
              <Field name="custom_age" defaultValue={j.required_age} />
            )}
          </div>
          <Field
            name="other_requirements"
            area
            defaultValue={j.other_requirements}
          />
          <ListInput
            label="Required universities"
            items={universities}
            options={unis}
            setItems={(names) => {
              setUnis(names);
              setRestricted(
                restricted.filter(
                  (r) =>
                    !names.some(
                      (n) =>
                        n.toLowerCase() === r.institution_name.toLowerCase(),
                    ),
                ),
              );
            }}
          />
        </div>
      </Card>
      <Card title="Restricted institutions">
        <div className="fields">
          <label>
            Institution name
            <input
              list="university-options"
              value={rule.institution_name}
              onChange={(e) =>
                setRule({
                  ...rule,
                  institution_name: e.target.value,
                  location:
                    m.universities.find((u) => u.name === e.target.value)
                      ?.city || "",
                })
              }
            />
          </label>
          <datalist id="university-options">
            {unis
              .filter((n) => !universities.includes(n))
              .map((n) => (
                <option key={n} value={n} />
              ))}
          </datalist>
          {["location", "reason"].map((k) => (
            <Field
              key={k}
              name={"institution_" + k}
              value={rule[k]}
              onChange={(e) => setRule({ ...rule, [k]: e.target.value })}
            />
          ))}
        </div>
        <button type="button" onClick={addRule}>
          Add restriction
        </button>
        {restricted.map((r) => (
          <p key={r.institution_name}>
            {r.institution_name} · {r.location} · {r.reason}{" "}
            <button
              type="button"
              onClick={() => setRestricted(restricted.filter((x) => x !== r))}
            >
              Remove
            </button>
          </p>
        ))}
      </Card>
      <Card>
        <Field
          name="status"
          options={["Open", "Draft", "Closed"]}
          defaultValue={j.status || "Open"}
        />
        <Notice state={action} />
        <div className="actions">
          <button className="primary" disabled={action.busy}>
            {j.id ? "Save changes" : "Save job"}
          </button>
          <Go href="/hr/manage-jobs">Cancel</Go>
        </div>
      </Card>
    </form>
  );
}
