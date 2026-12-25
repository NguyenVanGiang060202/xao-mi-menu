import { NextResponse, type NextRequest } from "next/server";
import {
  GEO_COOKIE,
  getCountryCode,
  isAiOrBadBot,
  isAllowedCountry,
  isAnyBot,
  isSearchOrSocialPreviewBot,
  isSuspiciousProbePath,
} from "@/lib/security";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ua = request.headers.get("user-agent");
  const country = getCountryCode(request.headers);

  if (isSuspiciousProbePath(pathname)) {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (pathname.startsWith("/admin")) {
    if (isAnyBot(ua)) {
      return new NextResponse("Forbidden", {
        status: 403,
        headers: {
          "X-Robots-Tag": "noindex, nofollow, noai, noimageai",
          "Cache-Control": "no-store",
        },
      });
    }
    if (process.env.ADMIN_ONLY_VN === "true" && country !== null && !isAllowedCountry(country)) {
      return new NextResponse("Forbidden", {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      });
    }
  } else {
    if (isAiOrBadBot(ua)) {
      return new NextResponse("Forbidden", {
        status: 403,
        headers: {
          "X-Robots-Tag": "noindex, nofollow, noai, noimageai",
          "Cache-Control": "no-store",
        },
      });
    }
    if (
      process.env.BLOCK_FOREIGN_TRAFFIC === "true" &&
      country !== null &&
      !isAllowedCountry(country) &&
      !isSearchOrSocialPreviewBot(ua)
    ) {
      return new NextResponse("Dịch vụ chỉ phục vụ tại Việt Nam / Service available in Vietnam only.", {
        status: 403,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }
  }

  const response = NextResponse.next();

  if (country !== null) {
    response.cookies.set(GEO_COOKIE, isAllowedCountry(country) ? "VN" : "OTHER", {
      path: "/",
      sameSite: "lax",
      maxAge: 3600,
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
    });
  }

  const isPrivatePath = pathname.startsWith("/admin") || pathname.startsWith("/api/");
  response.headers.set(
    "X-Robots-Tag",
    isPrivatePath ? "noindex, nofollow, noarchive, nosnippet, noai, noimageai" : "noai, noimageai",
  );

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_vercel|favicon\\.ico|robots\\.txt|sitemap\\.xml|manifest\\.webmanifest|apple-icon\\.png|icon\\.png|og-image\\.png|xao-mi-logo\\.png|icons/).*)",
  ],
};
