import { getAdminTokenFromCookies, ok } from "@/lib/api-response";
import { verifyAnySession } from "@/services/AuthService";

export async function GET() {
  try {
    const token = await getAdminTokenFromCookies();
    const session = await verifyAnySession(token);
    return ok({
      authenticated: true,
      userId: session.userId,
      username: session.username,
      email: session.email,
      role: session.role,
      displayName: session.displayName,
      adminName: session.adminName,
      phone: session.phone,
      shippingAddress: session.shippingAddress,
      addresses: session.addresses,
    });
  } catch {
    return ok({
      authenticated: false,
      userId: null,
      username: null,
      email: "",
      role: null,
      displayName: null,
      adminName: null,
      phone: "",
      shippingAddress: "",
      addresses: [],
    });
  }
}
