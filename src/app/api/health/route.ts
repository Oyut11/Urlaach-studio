import { NextResponse } from "next/server";

/**
 * Lightweight readiness endpoint polled by the Electron main process
 * (http://127.0.0.1:<port>/api/health) to know when the standalone
 * Next.js server is accepting connections.
 */
export async function GET() {
  return NextResponse.json({
    status: "ok",
    uptime: process.uptime(),
  });
}
