import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import {
  requireAuthenticatedAgentUserId,
  simulateMarketChange,
} from "@/services/AgentCommerceService";
import { tryGetUserIdFromToken } from "@/services/AuthService";

type SimulateMarketInput = Parameters<typeof simulateMarketChange>[0];

export async function POST(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    requireAuthenticatedAgentUserId(await tryGetUserIdFromToken(token));
    const body = (await request.json()) as SimulateMarketInput;
    const result = await simulateMarketChange(body);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
