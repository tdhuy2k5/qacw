import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { getMcpConsoleStatus } from "@/services/AdminService";

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const status = await getMcpConsoleStatus(token);
    return ok(status);
  } catch (err) {
    return handleApiError(err);
  }
}
