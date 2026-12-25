import type { NextRequest } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { recordMenuEvents } from "@/lib/menu-tracking";
import { getClientIp, getCountryCode, isAllowedCountry, isAnyBot, recordRateLimitHit } from "@/lib/security";
import { trackingEvents, type TrackingEvent } from "@/lib/tracking-data";
import { OPTOUT_KEY } from "@/lib/tracking-optout";

const allowedEvents = new Set<string>(trackingEvents);

export async function POST(request: NextRequest) {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (
    request.headers.get("origin") !== request.nextUrl.origin ||
    (secFetchSite && secFetchSite !== "same-origin")
  ) {
    return new Response(null, { status: 403 });
  }

  // Bỏ qua nếu thiết bị đã bật chế độ loại trừ qua cookie
  if (request.cookies.get(OPTOUT_KEY)?.value === "1") {
    return new Response(null, { status: 204 });
  }

  // Bỏ qua bot và truy cập ngoài Việt Nam để tránh làm sai lệch số liệu
  const country = getCountryCode(request.headers);
  if (isAnyBot(request.headers.get("user-agent")) || (country !== null && !isAllowedCountry(country))) {
    return new Response(null, { status: 204 });
  }

  const rate = recordRateLimitHit(`track:${getClientIp(request.headers)}`, 40, 60_000);
  if (!rate.allowed) {
    return new Response(null, { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } });
  }

  const events = request.nextUrl.searchParams.getAll("event");
  if (events.length < 1 || events.length > 4 || new Set(events).size !== events.length ||
    !events.every((event): event is TrackingEvent => allowedEvents.has(event))) {
    return new Response(null, { status: 400 });
  }

  const environment = process.env.VERCEL_ENV;
  try {
    if (environment !== "preview" && (environment !== "production" || !await isAdmin())) {
      await recordMenuEvents(events);
    }
  } catch {
    return new Response(null, { status: 503 });
  }

  return new Response(null, { status: 204 });
}
