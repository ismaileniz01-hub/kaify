import { HomePage } from "@/components/site/home/HomePage";
import { MarketingJsonLd } from "@/components/seo/MarketingJsonLd";
import { DEFAULT_SEO_DESCRIPTION, DEFAULT_SEO_TITLE, publicPageMetadata } from "@/lib/seo/metadata";
import { NativeEntryRedirect } from "@/components/native/NativeEntryRedirect";

export const metadata = publicPageMetadata({
  title: DEFAULT_SEO_TITLE,
  description: DEFAULT_SEO_DESCRIPTION,
  path: "/",
});

export default function Page() {
  return (
    <>
      <NativeEntryRedirect />
      <MarketingJsonLd />
      <HomePage />
    </>
  );
}
