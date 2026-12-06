/**
 * Splits text into word spans so the motion layer can light it up word by
 * word as it scrolls past. Whitespace stays as real text, so copy, search,
 * screen readers and line breaking behave as with a plain paragraph. Scripts
 * without spaces (CJK, Thai) stay one span and simply fade as a block.
 */
export function SplitWords({ text }: { text: string }) {
  const parts = text.split(/(\s+)/);
  return (
    <>
      {parts.map((part, i) =>
        /^\s+$/.test(part) || part === "" ? (
          part
        ) : (
          <span key={i} className="home-word">
            {part}
          </span>
        ),
      )}
    </>
  );
}
