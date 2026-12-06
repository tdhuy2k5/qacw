import { AdminWorkspaceShell } from "@/components/features/AdminWorkspaceShell";
import { getAdminTokenFromCookies } from "@/lib/api-response";
import { verifyAdminSession, verifyAnySession } from "@/services/AuthService";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  let authenticated = false;
  let adminName: string | null = null;
  let role: "ADMIN" | "STAFF" | null = null;
  let customerDenied = false;

  try {
    const token = await getAdminTokenFromCookies();
    const session = await verifyAdminSession(token);
    authenticated = session.authenticated;
    adminName = session.adminName;
    role = session.role;
  } catch {
    authenticated = false;
    try {
      const token = await getAdminTokenFromCookies();
      const anySession = await verifyAnySession(token);
      if (anySession.role === "CUSTOMER") {
        customerDenied = true;
      }
    } catch {
      customerDenied = false;
    }
  }

  return (
    <AdminWorkspaceShell
      initialAuthenticated={authenticated}
      initialAdminName={adminName}
      initialRole={role}
      initialCustomerDenied={customerDenied}
    />
  );
}
