import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api-response";
import { getProductBySlug } from "@/services/CatalogService";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const result = await getProductBySlug(slug);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
