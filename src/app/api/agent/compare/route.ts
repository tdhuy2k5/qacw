import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api-response";
import { ServiceError } from "@/lib/errors";
import { compareProductOffers } from "@/services/AgentCommerceService";
import type { AgentPreference } from "@/types/domain";

function parseOptionalNumber(
  raw: string | number | null | undefined,
  fieldName: string,
): number | undefined {
  if (raw === undefined || raw === null || raw === "") {
    return undefined;
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new ServiceError("VALIDATION_ERROR", `${fieldName} không hợp lệ.`, 400);
  }
  return num;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = (searchParams.get("productId") ?? "").trim();
    if (!productId) {
      throw new ServiceError("VALIDATION_ERROR", "Thiếu productId để so sánh.", 400);
    }

    const preferenceRaw = searchParams.get("preference")?.trim();
    const preference = preferenceRaw ? (preferenceRaw as AgentPreference) : undefined;
    const minRating = parseOptionalNumber(searchParams.get("minRating"), "minRating");
    const maxTotalVnd = parseOptionalNumber(
      searchParams.get("maxTotalVnd"),
      "maxTotalVnd",
    );

    return ok(
      await compareProductOffers(productId, {
        preference,
        minRating,
        maxTotalVnd,
      }),
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      productId?: string;
      preference?: AgentPreference;
      minRating?: number | string;
      maxTotalVnd?: number | string | null;
    };
    const productId = (body.productId ?? "").trim();
    if (!productId) {
      throw new ServiceError("VALIDATION_ERROR", "Thiếu productId để so sánh.", 400);
    }

    const minRating = parseOptionalNumber(body.minRating, "minRating");
    const maxTotalVnd =
      body.maxTotalVnd === null
        ? null
        : parseOptionalNumber(body.maxTotalVnd, "maxTotalVnd");

    return ok(
      compareProductOffers(productId, {
        preference: body.preference,
        minRating,
        maxTotalVnd,
      }),
    );
  } catch (err) {
    return handleApiError(err);
  }
}
