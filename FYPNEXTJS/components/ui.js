import Link from "next/link";
import { FileCheck2, Building2 } from "lucide-react";
import { human } from "../lib/client";
export function Brand() {
  return (
    <span className="brand">
      <FileCheck2 aria-hidden="true" />
      Smart Resume Analyzer
    </span>
  );
}
export function Logo({ url, name }) {
  return /^\/logos\/[\w.-]+$/.test(url || "") ? (
    <img className="logo" src={url} alt={name + " logo"} />
  ) : (
    <Building2 className="logo" aria-hidden="true" />
  );
}
export function Card({ title, children }) {
  return (
    <section className="card">
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}
export function Notice({ state }) {
  return state?.error ? (
    <p className="error" role="alert">
      {state.error}
    </p>
  ) : state?.message ? (
    <p className="success" role="status">
      {state.message}
    </p>
  ) : state?.busy ? (
    <p role="status">Working…</p>
  ) : null;
}
export function Load({ resource, children }) {
  return resource.error ? (
    <div role="alert" className="error">
      {resource.error} <button onClick={resource.refresh}>Retry</button>
    </div>
  ) : resource.data ? (
    children(resource.data)
  ) : (
    <p role="status">Loading…</p>
  );
}
export function Field({
  name,
  label,
  type = "text",
  options,
  area = false,
  ...rest
}) {
  return (
    <label>
      {label || human(name)}
      {options ? (
        <select name={name} {...rest}>
          {options.map((o) => (
            <option key={String(o.value ?? o)} value={o.value ?? o}>
              {o.label ?? o}
            </option>
          ))}
        </select>
      ) : area ? (
        <textarea name={name} rows={3} {...rest} />
      ) : (
        <input name={name} type={type} {...rest} />
      )}
    </label>
  );
}
export function Go({ href, children, primary = false }) {
  return (
    <Link className={"button " + (primary ? "primary" : "")} href={href}>
      {children}
    </Link>
  );
}
export function Badge({ children }) {
  return <span className="badge">{children}</span>;
}
export function Facts({ data, keys }) {
  return (
    <dl className="facts">
      {(keys || Object.keys(data || {}))
        .filter(
          (k) =>
            data?.[k] != null &&
            data[k] !== "" &&
            ![
              "id",
              "user_id",
              "candidate_id",
              "hr_id",
              "cv_id",
              "application_id",
              "job_id",
              "interview_id",
              "company_id",
              "notification_id",
            ].includes(k),
        )
        .map((k) => (
          <div key={k}>
            <dt>{human(k)}</dt>
            <dd>
              <Value value={data[k]} />
            </dd>
          </div>
        ))}
    </dl>
  );
}
export function Value({ value }) {
  if (Array.isArray(value))
    return value.length ? (
      value.some((v) => v && typeof v === "object") ? (
        <ul>
          {value.map((v, i) => (
            <li key={i}>
              <Value value={v} />
            </li>
          ))}
        </ul>
      ) : (
        value.join(", ")
      )
    ) : (
      "None"
    );
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value && typeof value === "object") return <Facts data={value} />;
  return String(value ?? "—");
}
export function Scores({ data }) {
  return (
    <div className="scores">
      {[
        "overall_match",
        "education_match",
        "subject_match",
        "experience_match",
        "skills_match",
        "certification_match",
      ]
        .filter((k) => data[k] != null)
        .map((k) => (
          <label key={k}>
            {human(k)} <b>{Math.round(data[k])}%</b>
            <progress value={data[k]} max={100} />
          </label>
        ))}
    </div>
  );
}
