import Head from "next/head";
import "../styles/global.css";
export default function App({ Component, pageProps, router }) {
  return (
    <>
      <Head>
        <title>Smart Resume Analyzer</title>
        <meta name="viewport" content="width=device-width,initial-scale=1" />
      </Head>
      <Component key={router.asPath.split("?")[0]} {...pageProps} />
    </>
  );
}
