import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ServiceError } from "@/lib/errors";
import { ADMIN_COOKIE_NAME } from "@/services/AuthService";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(code: string, message: string, status = 400) {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export function handleApiError(err: unknown) {
  if (err instanceof ServiceError) {
    return fail(err.code, err.message, err.status);
  }
  const message = err instanceof Error ? err.message : "Lỗi hệ thống nội bộ.";
  return fail("INTERNAL_ERROR", message, 500);
}

export async function getAdminTokenFromCookies(): Promise<string> {
  const store = await cookies();
  return store.get(ADMIN_COOKIE_NAME)?.value ?? "";
}
