import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { tryGetUserIdFromToken } from "@/services/AuthService";
import { createOrder } from "@/services/OrderService";
import type { CreateOrderInput } from "@/types/domain";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as CreateOrderInput;
    const token = await getAdminTokenFromCookies();
    const userId = await tryGetUserIdFromToken(token);
    const order = await createOrder({ ...body, userId });
    return ok({ order }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
