import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { getWallet, topUpWallet } from "@/services/AgentCommerceService";
import { tryGetUserIdFromToken, verifyAdminSession } from "@/services/AuthService";

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const userId = await tryGetUserIdFromToken(token);
    if (!userId) {
      return ok({
        authenticated: false,
        userId: null,
        balanceVnd: 0,
        updatedAt: null,
        transactions: [],
      });
    }
    const wallet = await getWallet(userId);
    return ok({ authenticated: true, ...wallet });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    await verifyAdminSession(token, true);
    const body = (await request.json()) as {
      userId?: string;
      targetUserId?: string;
      amountVnd?: number | string;
      note?: string;
    };
    const targetUid = body.targetUserId ?? body.userId;
    const wallet = await topUpWallet(targetUid, Number(body.amountVnd), body.note);
    return ok(wallet);
  } catch (err) {
    return handleApiError(err);
  }
}
