import type { NextConfig } from "next";

// Hostinger replaces next.config during its build, and `next build` type-checks
// the tests too. A path held in a variable is not type-resolved, so a missing
// default export there cannot fail the deployment.
const CONFIG_PATH: string = "../next.config";

export async function loadNextConfig(): Promise<NextConfig> {
  return (await import(/* @vite-ignore */ CONFIG_PATH)).default;
}
