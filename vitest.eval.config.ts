import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Live coach eval only (calls the Anthropic API). Not part of `npm test`.
 * Run with `npm run eval:coaches`; set EVAL_COACH=maya to run one coach.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: [
      "tests/kaios/live/coach-human-feel.live.test.ts",
      "tests/kaios/live/coach-safety-facts.live.test.ts",
      "tests/kaios/live/coach-long-chat.live.test.ts",
    ],
    globals: true,
    testTimeout: 3_600_000,
    setupFiles: ["tests/setup/web-storage.ts"],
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
