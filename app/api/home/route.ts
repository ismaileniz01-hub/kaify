import { defineRoute } from "@/lib/api/route-handler";
import { resolveLocale } from "@/lib/i18n/dictionary";
import {
  getHomeCoreData,
  localizeHomeData,
} from "@/lib/services/home.service";

export const dynamic = "force-dynamic";

/** GET /api/home — welcome screen bundle (motivation, tip, stats). */
export const GET = defineRoute(
  {
    route: "GET /api/home",
    rateLimit: "session",
  },
  async ({ user, request }) => {
    const localeParam = new URL(request.url).searchParams.get("locale");
    const locale = localeParam ? resolveLocale(localeParam) : null;
    // Holds meals, water and steps: health values stay out of the outside cache.
    return localizeHomeData(await getHomeCoreData(user.id), locale);
  },
);
