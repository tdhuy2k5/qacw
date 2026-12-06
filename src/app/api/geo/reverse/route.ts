import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api-response";
import { reverseGeocodeCoords } from "@/services/GeoService";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const lat = Number(sp.get("lat"));
    const lng = Number(sp.get("lng"));
    const result = await reverseGeocodeCoords(lat, lng);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
