import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import {
  approvePendingOrder,
  requireAuthenticatedAgentUserId,
} from "@/services/AgentCommerceService";
import { tryGetUserIdFromToken } from "@/services/AuthService";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const token = await getAdminTokenFromCookies();
    const userId = requireAuthenticatedAgentUserId(await tryGetUserIdFromToken(token));
    const result = await approvePendingOrder(id, userId);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
