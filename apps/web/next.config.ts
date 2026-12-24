import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  // Browser tests must not share generated files with the user's dev server.
  distDir: process.env.CHATOPS_TEST_OUTPUT === "1" ? ".next-test" : ".next",
};
export default config;
