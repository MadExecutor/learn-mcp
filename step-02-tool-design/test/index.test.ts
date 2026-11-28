import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

async function callTool(
  toolName: string,
  argumentsValue: Record<string, unknown>,
  requestId: number,
): Promise<Record<string, unknown>> {
  const response = await SELF.fetch("http://localhost/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      host: "localhost",
      "mcp-method": "tools/call",
      "mcp-name": toolName,
      "mcp-protocol-version": "2026-07-28",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: requestId,
      method: "tools/call",
      params: {
        name: toolName,
        arguments: argumentsValue,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": {
            name: "step-01-vitest",
            version: "1.0.0",
          },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });

  if (response.status !== 200) {
    const errorText = await response.text();
    throw new Error(
      `request ${requestId} (${toolName}) returned ${response.status}: ${errorText}`,
    );
  }

  return (await response.json()) as Record<string, unknown>;
}

async function listTools(requestId: number): Promise<Record<string, unknown>> {
  const response = await SELF.fetch("http://localhost/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      host: "localhost",
      "mcp-method": "tools/list",
      "mcp-protocol-version": "2026-07-28",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: requestId,
      method: "tools/list",
      params: {
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": {
            name: "step-02-vitest",
            version: "1.0.0",
          },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });

  if (response.status !== 200) {
    const errorText = await response.text();
    throw new Error(
      `request ${requestId} (tools/list) returned ${response.status}: ${errorText}`,
    );
  }

  return (await response.json()) as Record<string, unknown>;
}

function resultText(body: Record<string, unknown>): string {
  const result = body.result as {
    content?: Array<{ type: string; text?: string }>;
  };
  return (result.content ?? [])
    .filter((item) => item.type === "text")
    .map((item) => item.text ?? "")
    .join("\n");
}

function resultStructuredContent(
  body: Record<string, unknown>,
): Record<string, unknown> {
  return (body.result as { structuredContent: Record<string, unknown> })
    .structuredContent;
}

describe("learn-mcp-step-02", () => {
  it("advertises output schemas and accurate tool annotations", async () => {
    const body = await listTools(10);
    const result = body.result as {
      tools: Array<{
        name: string;
        outputSchema?: {
          type: string;
          properties?: Record<string, unknown>;
        };
        annotations?: {
          readOnlyHint?: boolean;
          destructiveHint?: boolean;
        };
      }>;
    };
    const tools = new Map(result.tools.map((tool) => [tool.name, tool]));

    expect(tools.get("list_notes")?.outputSchema).toMatchObject({
      type: "object",
      properties: {
        notes: { type: "array" },
        cursor: { type: ["string", "null"] },
      },
    });
    expect(tools.get("list_notes")?.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
    });

    expect(tools.get("get_note")?.outputSchema).toMatchObject({
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        title: { type: "string" },
        body: { type: "string" },
        createdAt: { type: "string", format: "date-time" },
      },
    });
    expect(tools.get("get_note")?.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
    });

    expect(tools.get("create_note")?.outputSchema).toMatchObject({
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        title: { type: "string" },
        body: { type: "string" },
        createdAt: { type: "string", format: "date-time" },
      },
    });
    expect(tools.get("create_note")?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
    });

    expect(tools.get("delete_note")?.outputSchema).toMatchObject({
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        deleted: { const: true },
      },
    });
    expect(tools.get("delete_note")?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
    });
  });

  it("creates and lists a customer note", async () => {
    const created = await callTool(
      "create_note",
      {
        title: "Karachi Foods follow-up",
        body: "Called Ali; send a price list on Friday.",
      },
      1,
    );
    const createdText = resultText(created);
    expect(createdText).toContain("Created note");

    const createdNote = resultStructuredContent(created);
    expect(createdNote).toMatchObject({
      title: "Karachi Foods follow-up",
      body: "Called Ali; send a price list on Friday.",
    });
    expect(createdNote.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );

    const listed = await callTool("list_notes", { limit: 20 }, 2);
    expect(resultText(listed)).toContain("Found");
    expect(resultStructuredContent(listed).notes).toEqual(
      expect.arrayContaining([expect.objectContaining(createdNote)]),
    );
    expect(resultStructuredContent(listed)).toHaveProperty("cursor", null);
  });

  it("gets an existing note", async () => {
    const created = await callTool(
      "create_note",
      {
        title: "Inventory reminder",
        body: "Check stock for the next sales visit.",
      },
      3,
    );
    const createdNote = resultStructuredContent(created);
    expect(resultText(created)).toContain("Created note");

    const body = await callTool("get_note", { id: createdNote.id }, 4);
    expect(resultText(body)).toContain("Retrieved note");
    expect(resultStructuredContent(body)).toEqual(createdNote);
  });

  it("deletes an existing note", async () => {
    const created = await callTool(
      "create_note",
      {
        title: "Temporary note",
        body: "Delete this note after verification.",
      },
      5,
    );
    const createdNote = resultStructuredContent(created);

    const deleted = await callTool("delete_note", { id: createdNote.id }, 6);
    expect(resultText(deleted)).toContain("Deleted note");
    expect(resultStructuredContent(deleted)).toEqual({
      id: createdNote.id,
      deleted: true,
    });
  });

  it("returns a recoverable MCP tool error for a missing note", async () => {
    const body = await callTool(
      "get_note",
      { id: "00000000-0000-4000-8000-000000000000" },
      7,
    );
    expect(body).toHaveProperty("result.isError", true);
    expect(resultText(body)).toContain("was not found");
  });

  it("rejects invalid create_note input", async () => {
    const body = await callTool(
      "create_note",
      { title: " ", body: "Missing a valid title" },
      8,
    );
    expect(body).toHaveProperty("result.isError", true);
  });

  it("rejects malformed note IDs", async () => {
    const body = await callTool(
      "get_note",
      { id: "not-a-uuid" },
      9,
    );
    expect(body).toHaveProperty("result.isError", true);
  });
});
