import { NextResponse } from "next/server"
import { marcarUso } from '@/lib/rotas-uso'

export async function GET() {
  marcarUso('/api/health', 'GET')
  return NextResponse.json({ status: "ok" })
}
