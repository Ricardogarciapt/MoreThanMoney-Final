import { NextRequest, NextResponse } from "next/server"
import { isCronAuthorized } from "@/lib/cron-auth"
import { publicarFlyerDiario } from "@/lib/mtm-flyer/daily-publish"

/** Flyer diário → MTM Chat. Disparo manual com `?force=1` (CRON_SECRET). O automático vive em ig-curation (hora a hora). */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"
export const maxDuration = 60

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const force = request.nextUrl.searchParams.get("force") === "1"
  const r = await publicarFlyerDiario({ force })
  return NextResponse.json(r, { status: r.status })
}
