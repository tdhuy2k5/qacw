import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import {
  deleteAdminProduct,
  listAdminProducts,
  upsertAdminProduct,
} from "@/services/AdminService";
import type { UpsertProductInput } from "@/types/domain";

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const items = await listAdminProducts(token);
    return ok({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const body = (await request.json()) as UpsertProductInput;
    const result = await upsertAdminProduct(token, body);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id") ?? "";
    const result = await deleteAdminProduct(token, id);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
