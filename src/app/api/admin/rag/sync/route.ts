import { getAdminTokenFromCookies, handleApiError, ok } from "@/lib/api-response";
import { verifyAdminSession } from "@/services/AuthService";
import { syncAllProductEmbeddings } from "@/services/EmbeddingService";

export async function POST() {
  try {
    const token = await getAdminTokenFromCookies();
    verifyAdminSession(token);
    const result = await syncAllProductEmbeddings();
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
