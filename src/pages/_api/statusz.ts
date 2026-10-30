export const GET = () =>
  Response.json({ build: process.env.BUILD_VERSION ?? "development" });
