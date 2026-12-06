import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { getMyProfileAndOrders, updateMyProfile } from "@/services/AuthService";

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const data = await getMyProfileAndOrders(token);
    return ok(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const body = (await request.json()) as {
      displayName?: string;
      email?: string;
      phone?: string;
      shippingAddress?: string;
      currentPassword?: string;
      newPassword?: string;
    };
    const profile = await updateMyProfile(token, {
      displayName: body.displayName ?? "",
      email: body.email,
      phone: body.phone,
      shippingAddress: body.shippingAddress,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });
    return ok({ profile });
  } catch (err) {
    return handleApiError(err);
  }
}
