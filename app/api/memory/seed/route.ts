import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/server/auth/guard";
import { seedDemoScenarios } from "@/data/seed-deals";
import { handleApiError } from "@/lib/utils/api-error";

export async function POST(request: NextRequest) {
  const denied = requireApiAuth(request);
  if (denied) return denied;
  try {
    let syncToHindsight = true;
    try {
      const body = (await request.json()) as { syncToHindsight?: boolean };
      if (typeof body.syncToHindsight === "boolean") {
        syncToHindsight = body.syncToHindsight;
      }
    } catch {
      // Optional JSON body
    }

    const report = await seedDemoScenarios({ syncToHindsight });
    return NextResponse.json({ ok: true, report });
  } catch (err) {
    return handleApiError(err);
  }
}
