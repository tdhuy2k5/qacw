import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api-response";
import { listVnAdminUnits } from "@/services/GeoService";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const pRaw = sp.get("provinceCode");
    const dRaw = sp.get("districtCode");
    const level = sp.get("level") === "wards" ? "wards" : undefined;
    const provinceCode = pRaw ? Number(pRaw) : undefined;
    const districtCode = dRaw ? Number(dRaw) : undefined;
    const items = await listVnAdminUnits({ provinceCode, districtCode, level });
    return ok({ items });
  } catch (err) {
    return handleApiError(err);
  }
}
