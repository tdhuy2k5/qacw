import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { tryGetUserIdFromToken } from "@/services/AuthService";
import {
  createCustomPadOrder,
  listPublicPlacedOrdersAndSizes,
} from "@/services/CustomPadService";
import type { CreateCustomPadOrderInput } from "@/types/domain";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sizeCode = searchParams.get("sizeCode") ?? "all";
    const sortParam = searchParams.get("sort");
    const sort = sortParam === "popular" ? "popular" : "recent";
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : undefined;

    const data = await listPublicPlacedOrdersAndSizes({ sizeCode, sort, limit });
    return ok(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as CreateCustomPadOrderInput;
    const token = await getAdminTokenFromCookies();
    const userId = await tryGetUserIdFromToken(token);
    const result = await createCustomPadOrder({
      ...body,
      userId,
    });
    return ok(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
