import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import {
  deleteMyAddress,
  getMyProfileAndOrders,
  upsertMyAddress,
} from "@/services/AuthService";

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const { addresses } = await getMyProfileAndOrders(token);
    return ok({ items: addresses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const body = (await request.json()) as {
      id?: string;
      label: string;
      recipientName: string;
      phone: string;
      province: string;
      district: string;
      ward?: string;
      streetAddress: string;
      lat?: number | null;
      lng?: number | null;
      isDefault?: boolean;
    };
    const items = await upsertMyAddress(token, body);
    return ok({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const id = request.nextUrl.searchParams.get("id") ?? "";
    const items = await deleteMyAddress(token, id);
    return ok({ items });
  } catch (err) {
    return handleApiError(err);
  }
}
