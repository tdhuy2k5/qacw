import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import {
  adminGrantCreditToUser,
  listAdminCreditAccounts,
} from "@/services/AgentCommerceService";

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const accounts = await listAdminCreditAccounts(token);
    return ok({ accounts });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const body = (await request.json()) as {
      userId?: string;
      amountVnd?: number | string;
      note?: string;
    };
    const wallet = await adminGrantCreditToUser(token, {
      userId: body.userId,
      amountVnd: Number(body.amountVnd),
      note: body.note,
    });
    return ok({ wallet });
  } catch (err) {
    return handleApiError(err);
  }
}
