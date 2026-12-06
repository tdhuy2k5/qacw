import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api-response";
import { listProducts } from "@/services/CatalogService";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query") ?? undefined;
    const category = searchParams.get("category") ?? undefined;
    const videoOnly = searchParams.get("videoOnly") === "true";
    const items = await listProducts({ query, category, videoOnly });
    return ok({ items });
  } catch (err) {
    return handleApiError(err);
  }
}
