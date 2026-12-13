import { useState } from "react";
import { useRouter } from "next/router";
import { api, useData, useAction, splitList } from "../lib/client";
import { Card, Facts, Field, Notice, Load, Go } from "./ui";
import { skills, ListInput } from "./Jobs";
export function Profile() {
  const res = useData("profile"),
    options = useData("jobs/metadata/options");
  return (
    <Load resource={res}>
      {({ profile }) => (
        <Load resource={options}>
          {(m) => (
            <ProfileEditor profile={profile} meta={m} refresh={res.refresh} />
          )}
        </Load>
      )}
    </Load>
  );
}
function ProfileEditor({ profile: p, meta, refresh }) {
  const [edit, setEdit] = useState(false),
    [selected, setSelected] = useState(p.skills),
    [qual, setQual] = useState(p.qualification);
  const act = useAction(),
    router = useRouter();
  function save(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    Object.assign(body, {
      skills: selected,
      certifications: splitList(body.certifications),
      projects: splitList(body.projects),
      experience_years: Number(body.experience_years || 0),
    });
    act.run(async () => {
      const r = await api("profile", "PUT", body);
      refresh();
      setEdit(false);
      await router.replace(router.asPath);
      return r.message;
    });
  }
  return (
    <Card title={p.full_name}>
      <Notice state={act} />
      {edit ? (
        <form onSubmit={save}>
          <div className="fields">
            {["full_name", "phone", "graduation_year", "experience_years"].map(
              (k) => (
                <Field
                  key={k}
                  name={k}
                  defaultValue={p[k]}
                  {...(k === "full_name"
                    ? { required: true }
                    : k === "experience_years"
                      ? { type: "number", min: 0, step: "any" }
                      : {})}
                />
              ),
            )}
            <Field
              name="qualification"
              value={qual}
              list="quals"
              onChange={(e) => setQual(e.target.value)}
            />
            <datalist id="quals">
              {meta.qualifications.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
            <Field name="subject" list="subjects" defaultValue={p.subject} />
            <datalist id="subjects">
              {meta.qualification_subjects[qual]?.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
            <Field
              name="university"
              list="universities"
              defaultValue={p.university}
            />
            <datalist id="universities">
              {meta.universities.map((x) => (
                <option key={x.name}>{x.name}</option>
              ))}
            </datalist>
          </div>
          <Field name="work_experience" area defaultValue={p.work_experience} />
          <ListInput
            label="Skills"
            items={selected}
            setItems={setSelected}
            options={skills}
          />
          {["certifications", "projects"].map((k) => (
            <Field
              key={k}
              name={k}
              label={k + " (comma-separated)"}
              defaultValue={p[k].join(", ")}
            />
          ))}
          <div className="actions">
            <button className="primary" disabled={act.busy}>
              Save profile
            </button>
            <button type="button" onClick={() => setEdit(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <Facts data={p} />
          <button
            onClick={() => {
              setSelected(p.skills);
              setQual(p.qualification);
              setEdit(true);
            }}
          >
            Edit profile
          </button>
        </>
      )}
    </Card>
  );
}
export function Settings({ user }) {
  const router = useRouter(),
    act = useAction();
  return (
    <>
      <Card title="Account">
        <Facts
          data={user}
          keys={["full_name", "email", "role", "company_name"]}
        />
        <div className="actions">
          {user.role === "jobseeker" && (
            <Go href="/jobseeker/profile">Edit profile</Go>
          )}
          <button
            disabled={act.busy}
            onClick={() =>
              act.run(async () => {
                await api("session/logout", "POST");
                await router.replace("/");
              })
            }
          >
            Sign out
          </button>
        </div>
        <Notice state={act} />
      </Card>
      <Card title="University projects and portals">
        <p>
          Workflow references include NUML, FAST-NUCES, NUST, LUMS, AKU, GIKI,
          COMSATS, Air University, UET Lahore and PIEAS.
        </p>
      </Card>
    </>
  );
}
