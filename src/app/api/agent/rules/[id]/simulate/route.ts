import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api-response";
import { runRecurringCycle } from "@/services/AgentCommerceService";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as {
      cycleKey?: string;
    };
    const result = await runRecurringCycle(id, body.cycleKey);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
