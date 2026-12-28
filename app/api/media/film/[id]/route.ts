import { defineDynamicRouteRaw } from "@/lib/api/route-handler";
import { isFilmId } from "@/lib/exercise-films";
import { filmLink } from "@/lib/services/film-media.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/media/film/:id — sends signed in people on to the film in the private bucket. */
export const GET = defineDynamicRouteRaw<{ id: string }>(
  { route: "GET /api/media/film/[id]", rateLimit: "film" },
  async ({ params }) => {
    const link = isFilmId(params.id) ? filmLink(params.id) : null;
    if (!link) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
    return new Response(null, {
      status: 302,
      // Shorter than the link lives.
      headers: { Location: link, "Cache-Control": "private, max-age=1800" },
    });
  },
);
