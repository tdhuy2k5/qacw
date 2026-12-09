import { NextRequest } from "next/server";
import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { updateCustomPadVisibility } from "@/services/CustomPadService";

export async function PATCH(request: NextRequest) {
  try {
    const token = await getAdminTokenFromCookies();
    const body = (await request.json()) as {
      customPadId?: string;
      isPublic?: boolean;
    };
    const res = await updateCustomPadVisibility(
      token ?? "",
      body.customPadId ?? "",
      Boolean(body.isPublic),
    );
    return ok(res);
  } catch (err) {
    return handleApiError(err);
  }
}
