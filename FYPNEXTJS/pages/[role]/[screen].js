import Head from "next/head";
import Shell from "../../components/Shell";
import Dashboard, { UploadPage } from "../../components/Dashboard";
import { Jobs, JobEditor } from "../../components/Jobs";
import { Applications, Report } from "../../components/Applications";
import Interviews from "../../components/Interviews";
import { Profile, Settings } from "../../components/Account";
import { getUser } from "../../lib/session";
import { navigation } from "../../lib/navigation";
export async function getServerSideProps({ params, query, req, res }) {
  res.setHeader("Cache-Control", "private, no-store");
  const { role, screen } = params;
  if (
    !Object.hasOwn(navigation, role) ||
    (!navigation[role].some(([k]) => k === screen) && screen !== "report")
  )
    return { notFound: true };
  let user;
  try {
    user = await getUser(req);
  } catch {
    return { props: { offline: true } };
  }
  if (!user || user.role !== role)
    return {
      redirect: {
        destination: user ? "/" + user.role + "/dashboard" : "/",
        permanent: false,
      },
    };
  const number = (k) =>
    typeof query[k] === "string" && /^\d+$/.test(query[k]) ? query[k] : "";
  return {
    props: {
      user,
      screen,
      id: number("id"),
      job: number("job"),
      application: number("application"),
      interview: number("interview"),
      audit: query.audit === "1",
    },
  };
}
export default function Workspace(props) {
  if (props.offline)
    return (
      <main className="authwrap">
        <section className="card">
          <h1>Analysis service unavailable</h1>
          <p>Start the backend using guide.txt, then reload this page.</p>
        </section>
      </main>
    );
  const { user, screen, id, job, application, interview, audit } = props;
  let title =
      navigation[user.role].find((n) => n[0] === screen)?.[1] || "CV report",
    body;
  if (screen === "dashboard") {
    title = user.role === "hr" ? "HR Dashboard" : "Applicant Home";
    body = <Dashboard user={user} />;
  } else if (screen === "settings") body = <Settings user={user} />;
  else if (screen === "post-job") {
    if (id) title = "Edit job";
    body = <JobEditor user={user} id={id} />;
  } else if (["browse-jobs", "manage-jobs"].includes(screen))
    body = <Jobs user={user} />;
  else if (screen === "upload-cv") body = <UploadPage job={job} />;
  else if (screen === "profile") body = <Profile />;
  else if (screen === "report")
    body = <Report key={id} id={id} user={user} audit={audit} />;
  else if (
    [
      "ai-interviews",
      "ai-interview",
      "interview-history",
      "interview-results",
    ].includes(screen)
  )
    body = <Interviews key={interview} user={user} screen={screen} application={application} interview={interview} />;
  else body = <Applications user={user} screen={screen} job={job} />;
  return (
    <Shell user={user} screen={screen} title={title}>
      <Head>
        <title>{title + " | Smart Resume Analyzer"}</title>
      </Head>
      {body}
    </Shell>
  );
}
