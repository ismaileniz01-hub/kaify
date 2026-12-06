import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * Coverage philosophy (TEST-001 / Wave 2):
 * Report coverage over the critical application surface (lib + API routes),
 * not a cherry-picked 5% subset. Thresholds are an honest regression floor —
 * ratchet upward over time; do not exclude critical untested files to inflate %.
 */
export default defineConfig({
  test: {
    environment: "node",
    // Live RLS/RPC suites skip unless KAIFY_DB_TESTS=1 (see vitest.db.config.ts).
    // Static migration-reproducibility checks in tests/db always run.
    include: ["tests/**/*.test.ts"],
    exclude: [
      "tests/db/rls-authorization.test.ts",
      "tests/db/rpc-authorization.test.ts",
      "tests/kaios/live/**",
    ],
    globals: true,
    setupFiles: ["tests/setup/web-storage.ts"],
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts", "app/api/**/*.ts"],
      exclude: [
        "lib/types/**",
        "lib/**/*.d.ts",
        "lib/lang/**",
        // Heavy Next/server entry glue with little unit-testable logic:
        "lib/supabase/client.ts",
        "lib/supabase/server.ts",
        "lib/supabase/middleware.ts",
        "lib/supabase/admin.ts",
        "lib/supabase/route-handler.ts",
        // Capacitor / native bridges — not exercised in node vitest:
        "lib/native/**",
        "lib/capacitor/**",
      ],
      // K-032 ratchet. Measured 2026-12-06: statements 63.8%, branches 59.2%,
      // functions 68.4%, lines 65.5%. The floor sits just below; raise it when
      // coverage grows. tests/architecture/coverage-scope.test.ts fails if
      // anyone lowers it.
      thresholds: {
        statements: 63,
        branches: 58,
        functions: 67,
        lines: 65,
      },
    },
  },
  define: {
    __KAIFY_API_BASE__: JSON.stringify("https://kaifyai.org"),
    __SUPABASE_URL__: JSON.stringify("https://example.supabase.co"),
    __SUPABASE_ANON_KEY__: JSON.stringify("test-anon-key-for-vitest"),
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
    },
  },
});
