/**
 * K-110: big components were split into a main file and the modules taken out
 * of it. Source-contract tests read a component back as one text (main file
 * first, then its parts), so they do not care which file a line lives in.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SPLIT_PARTS: Record<string, string[]> = {
  "components/chat/LiveChatPanel.tsx": [
    "components/chat/live-chat-message.tsx",
    "components/chat/LiveChatMessageRow.tsx",
    "components/chat/live-chat-send.ts",
  ],
  "components/auth/SignupWizard.tsx": ["components/auth/signup-wizard-steps.tsx"],
  "components/StreakRoad.tsx": ["components/streak/KaiEvolutionOverlay.tsx"],
};

/** A source file, followed by the files split out of it, in one text. */
export function componentSource(path: string): string {
  return [path, ...(SPLIT_PARTS[path] ?? [])]
    .map((file) => readFileSync(join(process.cwd(), file), "utf8"))
    .join("\n");
}

/** The live chat panel and the modules split out of it. */
export function liveChatSource(): string {
  return componentSource("components/chat/LiveChatPanel.tsx");
}
