import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { DEVICE_COOKIE, DEVICE_COOKIE_OPTIONS, resolveDeviceId } from "./generation/device";

const DESKTOP_TOKEN_HEADER = "x-urlaach-desktop-token";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  // Desktop mode: the Electron shell injects a per-launch token into every
  // /api/* request. Reject anything without it so other local processes or
  // cross-origin pages cannot drive the loopback server.
  if (process.env.URLAACH_DESKTOP === "1" && isApi) {
    const expected = process.env.URLAACH_DESKTOP_TOKEN;
    const provided = request.headers.get(DESKTOP_TOKEN_HEADER);
    if (!expected || provided !== expected) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  if (isApi) return NextResponse.next();

  const { deviceId, minted } = resolveDeviceId(request.cookies.get(DEVICE_COOKIE)?.value);
  if (!minted) return NextResponse.next();
  const response = NextResponse.next();
  response.cookies.set(DEVICE_COOKIE, deviceId, DEVICE_COOKIE_OPTIONS);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
