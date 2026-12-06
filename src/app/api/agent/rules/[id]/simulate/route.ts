import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import {
  requireAuthenticatedAgentUserId,
  runRecurringCycle,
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
    const body = (await request.json().catch(() => ({}))) as {
      cycleKey?: string;
    };
    const result = await runRecurringCycle(id, body.cycleKey, userId);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
