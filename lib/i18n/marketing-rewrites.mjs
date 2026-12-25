/**
 * The landing and pricing pages are prerendered once per finished language
 * under /l/<lang> (app/(marketing)/l). Visitors never see that address: these
 * rules serve the right file behind "/" and "/pricing". Crawlers send no
 * Accept-Language and get the English original, so the public URL stays single.
 *
 * Rules live in next.config, not in middleware: a middleware rewrite needs an
 * absolute URL, and behind a proxy a host mismatch turns it into a loop.
 */
export const MARKETING_LANGS = ["tr", "de", "fr", "es", "es-mx", "es-ar", "it", "ar"];

const COOKIE = "kaify-lang";
const PAGES = [
  ["/", ""],
  ["/pricing", "/pricing"],
];

/** Regular expression for an Accept-Language whose first choice is this language. */
function firstChoice(code) {
  const [language, region] = code.split("-");
  const tag = region ? `${language}-(?:${region}|${region.toUpperCase()})` : `${language}(?:-[A-Za-z0-9]+)*`;
  return `${tag}(?:[,;].*)?`;
}

export function marketingRewrites() {
  // Regional variants first: "es-MX" also matches plain "es".
  const byHeader = [...MARKETING_LANGS].sort((a, b) => b.length - a.length);
  return PAGES.flatMap(([source, suffix]) => [
    ...MARKETING_LANGS.map((code) => ({
      source,
      has: [{ type: "cookie", key: COOKIE, value: code }],
      destination: `/l/${code}${suffix}`,
    })),
    ...byHeader.map((code) => ({
      source,
      missing: [{ type: "cookie", key: COOKIE }],
      has: [{ type: "header", key: "accept-language", value: firstChoice(code) }],
      destination: `/l/${code}${suffix}`,
    })),
  ]);
}
