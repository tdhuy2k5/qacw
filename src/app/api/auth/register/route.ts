import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { ADMIN_COOKIE_NAME, registerCustomer } from "@/services/AuthService";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      username?: string;
      email?: string;
      password?: string;
      displayName?: string;
      phone?: string;
      shippingAddress?: string;
    };
    const session = await registerCustomer({
      username: body.username,
      email: body.email,
      password: body.password ?? "",
      displayName: body.displayName ?? "",
      phone: body.phone,
      shippingAddress: body.shippingAddress,
    });
    const response = NextResponse.json(
      {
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
      },
      { status: 201 },
    );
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
