import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api-response";
import { ServiceError } from "@/lib/errors";
import { manageRecurringRule } from "@/services/AgentCommerceService";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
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

    const rule = await manageRecurringRule(id, body.action);
    return ok({ rule });
  } catch (err) {
    return handleApiError(err);
  }
}
