/**
 * Replies travel as plain text so the coach reads what is being answered: a
 * first line "> quoted snippet", then the message. The thread shows that
 * line as a quote block above the text.
 */
const QUOTE_MAX = 120;

export function replySnippet(text: string): string {
  const flat = splitReplyQuote(text).body.replace(/\s+/g, " ").trim();
  return flat.length > QUOTE_MAX ? `${flat.slice(0, QUOTE_MAX - 1).trimEnd()}…` : flat;
}

export function buildReplyText(quoted: string, message: string): string {
  const snippet = replySnippet(quoted);
  return snippet ? `> ${snippet}\n${message}` : message;
}

export function splitReplyQuote(text: string): { quote: string | null; body: string } {
  const match = /^> ([^\n]+)\n([\s\S]*)$/.exec(text);
  if (!match || !match[2].trim()) return { quote: null, body: text };
  return { quote: match[1].trim(), body: match[2] };
}
