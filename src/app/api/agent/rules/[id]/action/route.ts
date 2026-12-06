import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { ServiceError } from "@/lib/errors";
import {
  manageRecurringRule,
  requireAuthenticatedAgentUserId,
} from "@/services/AgentCommerceService";
import { tryGetUserIdFromToken } from "@/services/AuthService";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const token = await getAdminTokenFromCookies();
    const userId = requireAuthenticatedAgentUserId(await tryGetUserIdFromToken(token));
    const body = (await request.json()) as {
      action?: "pause" | "resume" | "cancel";
    };
    if (
      body.action !== "pause" &&
      body.action !== "resume" &&
      body.action !== "cancel"
    ) {
      throw new ServiceError(
        "VALIDATION_ERROR",
        "Hành động không hợp lệ. Chỉ chấp nhận pause, resume hoặc cancel.",
        400,
      );
    }

    const rule = await manageRecurringRule(id, body.action, userId);
    return ok({ rule });
  } catch (err) {
    return handleApiError(err);
  }
}
