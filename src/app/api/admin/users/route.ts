import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { listAdminUsers, upsertAdminUser } from "@/services/AdminService";
import type { UserRole } from "@/types/domain";

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const items = await listAdminUsers(token);
    return ok({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const body = (await request.json()) as {
      id?: string;
      username: string;
      displayName: string;
      role: UserRole;
      password?: string;
      isActive: boolean;
    };
    const user = await upsertAdminUser(token, body);
    return ok({ user });
  } catch (err) {
    return handleApiError(err);
  }
}
