import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { ServiceError } from "@/lib/errors";
import {
  createRecurringRule,
  listRecurringRules,
} from "@/services/AgentCommerceService";
import { tryGetUserIdFromToken } from "@/services/AuthService";

type CreateRuleInput = Parameters<typeof createRecurringRule>[0];

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const userId = tryGetUserIdFromToken(token);
    return ok({ rules: listRecurringRules(userId) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const userId = tryGetUserIdFromToken(token);
    const body = (await request.json()) as Omit<CreateRuleInput, "userId">;
    const productId = (body.productId ?? "").trim();
    if (!productId) {
      throw new ServiceError(
        "VALIDATION_ERROR",
        "Thiếu productId cho quy tắc định kỳ.",
        400,
      );
    }

    const rule = createRecurringRule({
      ...body,
      userId,
      productId,
    });
    return ok({ rule }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
