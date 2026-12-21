import "server-only";

import type { DecodedIdToken } from "firebase-admin/auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getAdminAuth } from "./firebase-admin";
import { SESSION_COOKIE_NAME } from "./session";
import { isAdminToken } from "./validation";

// cache(): the layout and the page of one request share a single verification.
export const getAdminSession = cache(async (): Promise<DecodedIdToken | null> => {
  const adminAuth = getAdminAuth();
  if (!adminAuth) return null;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) return null;

  try {
    const token = await adminAuth.verifySessionCookie(sessionCookie, true);
    return isAdminToken(token) ? token : null;
  } catch {
    return null;
  }
});

// Every admin page calls this itself, before reading data. Server actions check
// getAdminSession() instead, so that an open form is not lost.
export async function requireAdmin(): Promise<DecodedIdToken> {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  return session;
}
