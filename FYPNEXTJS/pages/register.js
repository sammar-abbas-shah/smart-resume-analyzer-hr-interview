import Auth from "../components/Auth";
export default function Page() {
  return <Auth mode="register" />;
}
export async function getServerSideProps() {
  return { props: {} };
}
