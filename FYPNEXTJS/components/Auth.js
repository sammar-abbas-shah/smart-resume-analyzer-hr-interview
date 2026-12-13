import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { BriefcaseBusiness, ContactRound, FileCheck2 } from "lucide-react";
import { api, useAction } from "../lib/client";
import { Brand, Field, Notice, Go } from "./ui";
export default function Auth({ mode = "login" }) {
  const router = useRouter(),
    action = useAction();
  const [role, setRole] = useState(
    router.query.role === "hr" ? "hr" : "jobseeker",
  );
  const [account, setAccount] = useState(null);
  const [replacement, setReplacement] = useState(null);
  const home = (u) => "/" + u.role + "/dashboard";
  function demo(role, company_name) {
    action.run(async () => {
      const result = await api("auth/demo-login", "POST", {
        role,
        company_name,
      });
      await router.push(home(result.user));
    });
  }
  function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      body = Object.fromEntries(f);
    delete body.logo;
    action.run(async () => {
      if (mode === "forgot") {
        if (body.new_password !== body.confirm)
          throw Error("Passwords must match.");
        delete body.confirm;
        const result = await api("auth/forgot-password", "POST", body);
        setReplacement(result.recovery_code);
        return result.message;
      }
      if (mode === "register") {
        if (body.password !== body.confirm)
          throw Error("Passwords must match.");
        delete body.confirm;
        const result = await api("auth/register", "POST", { ...body, role });
        setAccount(result);
        if (role === "hr" && f.get("logo")?.size) {
          const logo = new FormData();
          logo.set("file", f.get("logo"));
          await api("auth/company-logo", "POST", logo);
        }
      } else {
        const result = await api("auth/login", "POST", body);
        await router.push(home(result.user));
      }
    });
  }
  return (
    <>
      <header className="authbar">
        <Brand />
      </header>
      <main className="authwrap">
        <section className="authcard">
          <div className="emblem">
            <FileCheck2 size={34} />
          </div>
          <h1>
            {replacement
              ? "Save your new recovery code"
              : account
                ? "Save your recovery code"
              : {
                  login: "Sign in",
                  roles: "Choose your role",
                  register: "Create an account",
                  forgot: "Reset your password",
                }[mode]}
          </h1>
          <Notice state={action} />
          {replacement ? (
            <>
              <output className="recovery" aria-label="New recovery code">
                {replacement}
              </output>
              <Go primary href="/">Back to sign in</Go>
            </>
          ) : account ? (
            <>
              <p>
                Keep this one-time code somewhere private. You’ll need it to
                reset your password.
              </p>
              <output className="recovery">{account.recovery_code}</output>
              <Go primary href={home(account.user)}>
                Continue to dashboard
              </Go>
            </>
          ) : mode === "roles" ? (
            <div className="stack">
              {[
                [
                  "jobseeker",
                  "Jobseeker",
                  "Find jobs and track applications.",
                  ContactRound,
                ],
                [
                  "hr",
                  "HR / Recruiter",
                  "Post jobs and review candidates.",
                  BriefcaseBusiness,
                ],
              ].map(([key, title, sub, Icon]) => (
                <Link
                  className="rolecard"
                  key={key}
                  href={"/register?role=" + key}
                >
                  <Icon />
                  <strong>{title}</strong>
                  <span>{sub}</span>
                </Link>
              ))}
              <Link href="/">Back to sign in</Link>
            </div>
          ) : (
            <>
              {mode === "login" && (
                <p className="muted center">
                  Access your Smart Resume Analyzer workspace.
                </p>
              )}
              <form onSubmit={submit}>
                <fieldset disabled={action.busy} className="stack">
                  {mode === "register" && (
                    <>
                      <Field
                        name="role"
                        label="Account type"
                        options={[
                          { value: "hr", label: "HR / Recruiter" },
                          { value: "jobseeker", label: "Jobseeker" },
                        ]}
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                      />
                      <Field name="full_name" required minLength={2} />
                    </>
                  )}
                  <Field
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                  />
                  {mode === "forgot" && <Field name="recovery_code" required />}
                  <Field
                    name={mode === "forgot" ? "new_password" : "password"}
                    type="password"
                    required
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    minLength={mode === "login" ? 1 : mode === "forgot" ? 8 : 6}
                  />
                  {mode !== "login" && (
                    <Field
                      name="confirm"
                      label="Confirm password"
                      autoComplete="new-password"
                      type="password"
                      required
                    />
                  )}
                  {mode === "register" && role === "hr" && (
                    <>
                      <Field name="company_name" required />
                      <Field
                        name="company_industry"
                        defaultValue="Technology"
                      />
                      <Field name="company_location" />
                      <Field
                        name="company_brand_color"
                        type="color"
                        defaultValue="#2eb67d"
                      />
                      <Field
                        name="logo"
                        label="Company logo (optional, up to 5 MB)"
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,.svg"
                      />
                    </>
                  )}
                  {mode === "login" && (
                    <Link className="right" href="/forgot-password">
                      Forgot password?
                    </Link>
                  )}
                  <button className="primary">
                    {mode === "login"
                      ? "Sign in"
                      : mode === "register"
                        ? "Create account"
                        : "Reset password"}
                  </button>
                </fieldset>
              </form>
              {mode === "login" ? (
                <>
                  <p className="center">
                    Don’t have an account? <Link href="/roles">Sign up</Link>
                  </p>
                  <hr />
                  <h2>Explore a company or jobseeker demo</h2>
                  <div className="demogrid">
                    {["TechLogix", "CodeWorks", "Insight Labs"].map((c) => (
                      <button
                        key={c}
                        disabled={action.busy}
                        onClick={() => demo("hr", c)}
                      >
                        {c} HR
                      </button>
                    ))}
                    <button
                      disabled={action.busy}
                      onClick={() => demo("jobseeker")}
                    >
                      Jobseeker Demo
                    </button>
                  </div>
                </>
              ) : (
                <p>
                  <Link href="/">Back to sign in</Link>
                </p>
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}
