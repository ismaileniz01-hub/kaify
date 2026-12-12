import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api/response";
import {
  BILLING_WEBHOOK_MAX_BYTES,
  readTextBodyWithLimit,
  RequestBodyTooLargeError,
} from "@/lib/api/request-body-limit";
import {
  handleRevenueCatEvent,
  webhookAuthorized,
  type RevenueCatEvent,
} from "@/lib/services/gem-purchase.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/webhooks/revenuecat
 * RevenueCat events for gem packs bought in the App Store / Google Play.
 * RevenueCat sends the Authorization header set in its dashboard; it must
 * equal REVENUECAT_WEBHOOK_AUTH. Non-2xx answers make RevenueCat retry.
 */
export async function POST(request: NextRequest) {
  try {
    const secret = process.env.REVENUECAT_WEBHOOK_AUTH?.trim();
    if (!secret) return NextResponse.json({ error: "webhook_not_configured" }, { status: 503 });
    if (!webhookAuthorized(request.headers.get("authorization"), secret)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const raw = await readTextBodyWithLimit(request, BILLING_WEBHOOK_MAX_BYTES);
    let event: RevenueCatEvent | undefined;
    try {
      event = (JSON.parse(raw) as { event?: RevenueCatEvent }).event;
    } catch {
      return NextResponse.json({ error: "invalid_json" }, { status: 400 });
    }
    if (!event) return NextResponse.json({ error: "missing_event" }, { status: 400 });

    const result = await handleRevenueCatEvent(event);
    if (!result.ok) {
      return NextResponse.json({ error: result.reason }, { status: result.retryable ? 503 : 422 });
    }
    return NextResponse.json({ received: true, handled: result.handled });
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
    }
    return handleApiError(error, {
      route: "POST /api/webhooks/revenuecat",
      requestId: request.headers.get("x-request-id"),
    });
  }
}
