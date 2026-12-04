import { NextRequest, NextResponse } from "next/server";
import {
  handleCreemEvent,
  verifyAndParseCreemWebhook,
} from "@/lib/services/creem-billing.service";
import { handleApiError } from "@/lib/api/response";
import {
  BILLING_WEBHOOK_MAX_BYTES,
  readTextBodyWithLimit,
  RequestBodyTooLargeError,
} from "@/lib/api/request-body-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/webhooks/creem
 * Creem subscription lifecycle (HMAC-verified raw body, `creem-signature`).
 * Non-2xx answers make Creem retry with the same event id.
 */
export async function POST(request: NextRequest) {
  try {
    const rawBody = await readTextBodyWithLimit(request, BILLING_WEBHOOK_MAX_BYTES);
    const signature = request.headers.get("creem-signature");

    let event;
    try {
      event = verifyAndParseCreemWebhook(rawBody, signature);
    } catch (error) {
      const message = error instanceof Error ? error.message : "invalid_signature";
      if (message === "webhook_not_configured") {
        return NextResponse.json({ error: message }, { status: 503 });
      }
      if (message === "invalid_json" || message === "missing_event_id" || message === "missing_data") {
        return NextResponse.json({ error: message }, { status: 400 });
      }
      return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
    }

    const result = await handleCreemEvent(event);
    if (!result.ok) {
      return NextResponse.json({ error: result.reason }, { status: result.retryable ? 503 : 422 });
    }
    return NextResponse.json({ received: true, skipped: result.skipped ?? false });
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
    }
    return handleApiError(error, {
      route: "POST /api/webhooks/creem",
      requestId: request.headers.get("x-request-id"),
    });
  }
}
