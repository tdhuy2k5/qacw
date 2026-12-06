import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { tryGetUserIdFromToken } from "@/services/AuthService";
import { chatWithHerbalist } from "@/services/McpService";
import type { AiQuickOrderInput, ChatMessage } from "@/types/domain";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      message?: string;
      history?: ChatMessage[];
      quickOrder?: AiQuickOrderInput;
    };
    const token = await getAdminTokenFromCookies();
    const userId = tryGetUserIdFromToken(token);
    const result = await chatWithHerbalist(
      body.message ?? "",
      body.history,
      body.quickOrder,
      userId,
    );
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
