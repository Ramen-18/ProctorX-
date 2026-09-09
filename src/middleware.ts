import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session-token";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProtectedRoute =
    (pathname === "/admin" || pathname.startsWith("/admin/")) ||
    (pathname === "/student" || pathname.startsWith("/student/"));

  if (!isProtectedRoute) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (!session) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const expectedRole = pathname.startsWith("/admin") ? "admin" : "student";
  if (session.role !== expectedRole) {
    return NextResponse.redirect(new URL(session.role === "admin" ? "/admin" : "/student", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/student/:path*"],
};
