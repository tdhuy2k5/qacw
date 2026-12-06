import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { ServiceError } from "@/lib/errors";
import {
  createRecurringRule,
  listRecurringRules,
  requireAuthenticatedAgentUserId,
} from "@/services/AgentCommerceService";
import { tryGetUserIdFromToken } from "@/services/AuthService";

type CreateRuleInput = Parameters<typeof createRecurringRule>[0];

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const userId = await tryGetUserIdFromToken(token);
    if (!userId) {
      return ok({ rules: [] });
    }
    return ok({ rules: await listRecurringRules(userId) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const userId = requireAuthenticatedAgentUserId(await tryGetUserIdFromToken(token));
    const body = (await request.json()) as Omit<CreateRuleInput, "userId">;
    const productId = (body.productId ?? "").trim();
    if (!productId) {
      throw new ServiceError(
        "VALIDATION_ERROR",
        "Thiếu productId cho quy tắc định kỳ.",
        400,
      );
    }

    const rule = await createRecurringRule({
      ...body,
      userId,
      productId,
    });
    return ok({ rule }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
