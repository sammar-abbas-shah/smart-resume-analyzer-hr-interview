import next from "eslint-config-next/core-web-vitals";
const config = [
  ...next,
  {
    ignores: [
      "backend/**",
      "ml/**",
      "node_modules/**",
      ".next/**",
      "test-results/**",
    ],
  },
  { rules: { "@next/next/no-img-element": "off" } },
];
export default config;
