import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api-response";
import { simulateMarketChange } from "@/services/AgentCommerceService";

type SimulateMarketInput = Parameters<typeof simulateMarketChange>[0];

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as SimulateMarketInput;
    const result = await simulateMarketChange(body);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
