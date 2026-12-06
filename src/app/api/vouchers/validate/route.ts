import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api-response";
import { previewVoucher } from "@/services/VoucherService";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      code?: string;
      subtotalVnd?: number | string;
    };
    const result = await previewVoucher(
      String(body.code ?? ""),
      Number(body.subtotalVnd ?? 0),
    );
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
