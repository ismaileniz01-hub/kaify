"use client";

import { useReportWebVitals } from "next/web-vitals";
import { RUM_SAMPLE_RATE } from "@/lib/observability/rum-sample";

// One sampling decision per page load, so a sampled visit reports all vitals.
const sampled = typeof window !== "undefined" && Math.random() < RUM_SAMPLE_RATE;
const REPORTED = new Set(["LCP", "INP", "CLS", "FCP", "TTFB"]);

/** K-117: sends sampled Core Web Vitals to /api/rum. Renders nothing. */
export function WebVitalsBeacon() {
  useReportWebVitals((metric) => {
    if (!sampled || !REPORTED.has(metric.name)) return;
    const body = JSON.stringify({
      name: metric.name,
      value: metric.value,
      rating: metric.rating,
      path: window.location.pathname,
      navigationType: metric.navigationType,
    });
    try {
      const blob = new Blob([body], { type: "application/json" });
      if (!navigator.sendBeacon?.("/api/rum", blob)) {
        void fetch("/api/rum", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } });
      }
    } catch {
      // Telemetry must never affect the page.
    }
  });
  return null;
}
