const EMOJI_PARTS = /^[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Emoji_Component}\u200d\ufe0f\s]+$/u;
const PICTOGRAPH = /\p{Extended_Pictographic}/u;
const NOT_EMOJI = /[0-9#*]/;

/**
 * How many emoji a message is made of, when it is nothing but one to three
 * of them (spaces allowed); 0 otherwise. Such messages are shown large and
 * without a bubble, as in most messengers.
 */
export function emojiOnlyCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 40) return 0;
  if (!EMOJI_PARTS.test(trimmed) || !PICTOGRAPH.test(trimmed) || NOT_EMOJI.test(trimmed)) return 0;
  const compact = trimmed.replace(/\s+/g, "");
  const count =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(compact)].length
      : [...compact].filter((ch) => PICTOGRAPH.test(ch)).length;
  return count >= 1 && count <= 3 ? count : 0;
}
