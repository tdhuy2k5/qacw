import { NextRequest, NextResponse } from "next/server";
import { MCP_TOOLS_CATALOG } from "@/services/AdminService";
import { handleMcpJsonRpc, type JsonRpcRequest } from "@/services/McpService";

export const maxDuration = 60;

export async function GET() {
  return NextResponse.json({
    name: "qacw-nullh2o-gear-mcp",
    protocol: "JSON-RPC 2.0",
    endpoint: "/api/mcp",
    tools: MCP_TOOLS_CATALOG,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as JsonRpcRequest;
    const response = await handleMcpJsonRpc(body);
    return NextResponse.json(response, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error: invalid JSON" },
      },
      { status: 400 },
    );
  }
}
