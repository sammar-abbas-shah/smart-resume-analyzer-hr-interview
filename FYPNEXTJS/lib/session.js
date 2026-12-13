export async function getUser(req) {
  if (!req.cookies.sra_session) return null;
  const res = await fetch(
    new URL("/api/auth/me", process.env.BACKEND_URL || "http://127.0.0.1:8000"),
    {
      headers: { Authorization: "Bearer " + req.cookies.sra_session },
      cache: "no-store",
    },
  );
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw Error("Analysis service unavailable");
  return (await res.json()).user;
}
export async function loginProps({ req, res }) {
  res.setHeader("Cache-Control", "private, no-store");
  const user = await getUser(req).catch(() => null);
  return user
    ? {
        redirect: {
          destination: "/" + user.role + "/dashboard",
          permanent: false,
        },
      }
    : { props: {} };
}
