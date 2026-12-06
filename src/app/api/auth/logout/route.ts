import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, logoutAdmin } from "@/services/AuthService";

export async function POST() {
  const data = logoutAdmin();
  const response = NextResponse.json({ ok: true, data });
  response.cookies.delete(ADMIN_COOKIE_NAME);
  return response;
}
