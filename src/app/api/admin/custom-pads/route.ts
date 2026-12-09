import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import {
  listAdminCustomPadOrders,
  updateAdminCustomPadOrder,
} from "@/services/CustomPadService";
import type { CustomPadOrderStatus } from "@/types/domain";

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const items = await listAdminCustomPadOrders(token ?? "");
    return ok({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const body = (await request.json()) as {
      customPadId?: string;
      status?: CustomPadOrderStatus;
      quotedPriceVnd?: number | null;
      isPublic?: boolean;
    };
    const item = await updateAdminCustomPadOrder(token ?? "", {
      customPadId: body.customPadId ?? "",
      status: body.status,
      quotedPriceVnd: body.quotedPriceVnd,
      isPublic: body.isPublic,
    });
    return ok({ item });
  } catch (err) {
    return handleApiError(err);
  }
}
