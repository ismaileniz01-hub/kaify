/**
 * Builds the local native UI, then runs Capacitor sync.
 *
 * Usage:
 *   node scripts/cap-sync.mjs
 *   CAPACITOR_SERVER_URL=http://10.0.2.2:3000 node scripts/cap-sync.mjs
 *   node scripts/cap-sync.mjs http://10.0.2.2:3000
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const argUrl = process.argv[2]?.trim();
const requestedUrl = argUrl || process.env.CAPACITOR_SERVER_URL?.trim();
if (requestedUrl && !requestedUrl.startsWith("http://")) {
  throw new Error(
    "CAPACITOR_SERVER_URL is development-only and must use http://. Production builds always use native-dist.",
  );
}

console.log(
  requestedUrl
    ? `[cap-sync] development server=${requestedUrl}`
    : "[cap-sync] production local bundle=native-dist",
);

execSync("npm run native:build", { stdio: "inherit" });

const syncEnv = { ...process.env };
if (requestedUrl) syncEnv.CAPACITOR_SERVER_URL = requestedUrl;
else delete syncEnv.CAPACITOR_SERVER_URL;

execSync("npx cap sync", {
  stdio: "inherit",
  env: syncEnv,
});

// On Windows the CLI writes "..\\..\\node_modules" into the Swift package file,
// which is not a valid Swift string.
const swiftPackage = "ios/App/CapApp-SPM/Package.swift";
if (existsSync(swiftPackage)) {
  const source = readFileSync(swiftPackage, "utf8");
  const fixed = source.replace(/path: "([^"]+)"/g, (_, path) => `path: "${path.replaceAll("\\", "/")}"`);
  if (fixed !== source) writeFileSync(swiftPackage, fixed);
}

if (!requestedUrl) {
  execSync("node scripts/native/verify-native-bundle.mjs", {
    stdio: "inherit",
    env: syncEnv,
  });
} else {
  console.log(
    "[cap-sync] skipped release verify while CAPACITOR_SERVER_URL is set",
  );
}
