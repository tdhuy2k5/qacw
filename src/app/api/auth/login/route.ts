import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { ADMIN_COOKIE_NAME, loginAdmin } from "@/services/AuthService";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      username?: string;
      email?: string;
      identifier?: string;
      password?: string;
    };
    const identifier = body.identifier ?? body.email ?? body.username;
    const session = await loginAdmin(body.password ?? "", identifier);
    const response = NextResponse.json({
      ok: true,
      data: {
        authenticated: session.authenticated,
        userId: session.userId,
        username: session.username,
        email: session.email,
        role: session.role,
        displayName: session.displayName,
        adminName: session.adminName,
        phone: session.phone,
        shippingAddress: session.shippingAddress,
      },
    });
    response.cookies.set(ADMIN_COOKIE_NAME, session.token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
