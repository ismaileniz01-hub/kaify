import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
    const { validateEnvAtBoot } = await import("./lib/startup/validate-env");
    validateEnvAtBoot();
    const { alertIfFieldEncryptionOff } = await import("./lib/startup/encryption-alert");
    await alertIfFieldEncryptionOff();
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

export const onRequestError = Sentry.captureRequestError;
