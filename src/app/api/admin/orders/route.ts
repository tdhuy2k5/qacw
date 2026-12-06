import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import {
  getDashboardKpis,
  listAdminOrders,
  updateOrderStatus,
} from "@/services/AdminService";
import type { OrderStatus, PaymentStatus } from "@/types/domain";

export async function GET(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query") ?? undefined;
    const status = searchParams.get("status") ?? undefined;
    const page = Number(searchParams.get("page") ?? 1);
    const pageSize = Number(searchParams.get("pageSize") ?? 10);

    const kpis = await getDashboardKpis(token);
    const ordersPage = await listAdminOrders(token, { query, status, page, pageSize });
    return ok({ kpis, ordersPage });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const body = (await request.json()) as {
      orderId?: string;
      orderStatus?: OrderStatus;
      paymentStatus?: PaymentStatus;
    };
    const order = await updateOrderStatus(token, {
      orderId: body.orderId ?? "",
      orderStatus: (body.orderStatus ?? "new") as OrderStatus,
      paymentStatus: body.paymentStatus,
    });
    return ok({ order });
  } catch (err) {
    return handleApiError(err);
  }
}
