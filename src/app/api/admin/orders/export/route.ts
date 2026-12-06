import { NextRequest, NextResponse } from "next/server";
import { getAdminTokenFromCookies, handleApiError } from "@/lib/api-response";
import { exportOrdersCsv } from "@/services/AdminService";

export async function GET(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") ?? undefined;
    const csv = await exportOrdersCsv(token, status);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="qacw-orders.csv"',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
