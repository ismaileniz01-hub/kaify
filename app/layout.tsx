import type { Viewport } from "next";
import "./globals.css";
import { ThemeProvider } from "@/lib/theme-context";
import { LangProvider } from "@/lib/lang-context";
import { LANG_BOOT_SCRIPT } from "@/lib/i18n/lang-boot";
import { rootMetadata } from "@/lib/seo/metadata";
import { SkipToContent } from "@/components/a11y/SkipToContent";
import { WebVitalsBeacon } from "@/components/observability/WebVitalsBeacon";

export const metadata = rootMetadata();

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#0a0a0a",
};

/** Cookie-free root so marketing routes can be statically generated (PERF-004). */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LANG_BOOT_SCRIPT }} />
      </head>
      <body className="antialiased">
        <ThemeProvider>
          <LangProvider initialLang="en">
            <SkipToContent />
            <WebVitalsBeacon />
            {children}
          </LangProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
