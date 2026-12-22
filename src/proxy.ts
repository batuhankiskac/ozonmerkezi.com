import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/session";

export function proxy(request: NextRequest) {
  // Bu yalnız erken yönlendirme optimizasyonudur; gerçek doğrulama her
  // admin sayfasında ve server action'da yapılır.
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME);
  // Server actions answer an expired session themselves; a redirect here would
  // break the call and discard the form the admin is filling in.
  const isAction =
    request.method === "POST" && request.headers.has("next-action");
  if (!sessionCookie && !isAction) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
