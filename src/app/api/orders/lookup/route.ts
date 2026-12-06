import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api-response";
import { lookupOrderPublic } from "@/services/OrderService";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orderCode = searchParams.get("orderCode") ?? "";
    const phone = searchParams.get("phone") ?? "";
    const order = await lookupOrderPublic(orderCode, phone);
    return ok(order);
  } catch (err) {
    return handleApiError(err);
  }
}
