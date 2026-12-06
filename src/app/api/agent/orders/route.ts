import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { ServiceError } from "@/lib/errors";
import {
  listAgentDecisionLogs,
  listAgentOrders,
  placeCreditOrder,
  requireAuthenticatedAgentUserId,
} from "@/services/AgentCommerceService";
import { tryGetUserIdFromToken } from "@/services/AuthService";

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const userId = await tryGetUserIdFromToken(token);
    if (!userId) {
      return ok({ orders: [], logs: [] });
    }
    return ok({
      orders: await listAgentOrders(userId),
      logs: await listAgentDecisionLogs(userId),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const userId = requireAuthenticatedAgentUserId(await tryGetUserIdFromToken(token));
    const body = (await request.json()) as {
      offerId?: string;
      quantity?: number | string;
      idempotencyKey?: string;
      voucherCode?: string;
    };
    const offerId = (body.offerId ?? "").trim();
    if (!offerId) {
      throw new ServiceError("VALIDATION_ERROR", "Thiếu offerId để đặt hàng.", 400);
    }

    const result = await placeCreditOrder({
      userId,
      offerId,
      quantity: Number(body.quantity ?? 1),
      idempotencyKey: body.idempotencyKey,
      voucherCode: typeof body.voucherCode === "string" ? body.voucherCode : undefined,
    });
    return ok(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
