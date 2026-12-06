import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import {
  createAdminVoucher,
  deleteAdminVoucher,
  listAdminVouchers,
  updateAdminVoucher,
} from "@/services/VoucherService";
import type { GenerateVoucherInput } from "@/types/domain";

export async function GET(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query") ?? undefined;
    const status = searchParams.get("status") ?? undefined;
    return ok(await listAdminVouchers(token, { query, status }));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const body = (await request.json()) as GenerateVoucherInput;
    const voucher = await createAdminVoucher(token, body);
    return ok({ voucher }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const body = (await request.json()) as {
      id?: string;
      isActive?: boolean;
      note?: string;
      expiresAt?: string | null;
    };
    const voucher = await updateAdminVoucher(token, body.id ?? "", {
      isActive: body.isActive,
      note: body.note,
      expiresAt: body.expiresAt,
    });
    return ok({ voucher });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id") ?? "";
    const result = await deleteAdminVoucher(token, id);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
