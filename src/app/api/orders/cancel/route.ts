import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { tryGetUserIdFromToken } from "@/services/AuthService";
import { cancelCustomerOrder } from "@/services/OrderService";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      orderIdOrCode?: string;
      orderCode?: string;
      phone?: string;
    };
    const token = await getAdminTokenFromCookies();
    const userId = await tryGetUserIdFromToken(token);
    const order = await cancelCustomerOrder({
      orderIdOrCode: body.orderIdOrCode ?? body.orderCode ?? "",
      userId,
      phone: body.phone,
    });
    return ok({ order });
  } catch (err) {
    return handleApiError(err);
  }
}
