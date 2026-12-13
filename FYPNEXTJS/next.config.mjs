const config = {
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/logos/:file", destination: "/api/company-logo/:file" }];
  },
  async headers() {
    return [
      {
        source: "/logos/:file",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; sandbox",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};
export default config;
