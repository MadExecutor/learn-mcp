import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

const requestMeta = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientInfo": {
    name: "step-03-vitest",
    version: "1.0.0",
  },
  "io.modelcontextprotocol/clientCapabilities": {},
};

async function callMcp(
  method: string,
  params: Record<string, unknown>,
  requestId: number,
): Promise<Record<string, unknown>> {
  const methodName =
    typeof params.name === "string"
      ? params.name
      : typeof params.uri === "string"
        ? params.uri
        : method;
  const response = await SELF.fetch("http://localhost/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      host: "localhost",
      "mcp-method": method,
      "mcp-name": methodName,
      "mcp-protocol-version": "2026-07-28",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: requestId,
      params: {
        ...params,
        _meta: requestMeta,
      },
      method,
    }),
  });

  if (response.status !== 200) {
    const errorText = await response.text();
    throw new Error(
      `request ${requestId} (${method}) returned ${response.status}: ${errorText}`,
    );
  }

  return (await response.json()) as Record<string, unknown>;
}

function callTool(
  toolName: string,
  argumentsValue: Record<string, unknown>,
  requestId: number,
): Promise<Record<string, unknown>> {
  return callMcp(
    "tools/call",
    { name: toolName, arguments: argumentsValue },
    requestId,
  );
}

function listTools(requestId: number): Promise<Record<string, unknown>> {
  return callMcp("tools/list", {}, requestId);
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

function resultErrorMessage(body: Record<string, unknown>): string {
  return (body.error as { message: string }).message;
}

describe("learn-mcp-step-03", () => {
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
    const listedOutput = resultStructuredContent(listed);
    expect(resultText(listed)).toBe(JSON.stringify(listedOutput, null, 2));
    expect(listedOutput.notes).toEqual(
      expect.arrayContaining([expect.objectContaining(createdNote)]),
    );
    expect(listedOutput).toHaveProperty("cursor", null);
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
    expect(resultText(body)).toBe(JSON.stringify(createdNote, null, 2));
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

  it("lists notes as resources and reads note text by URI", async () => {
    const created = await callTool(
      "create_note",
      {
        title: "Resource test note",
        body: "A resource exposes this note text to the host.",
      },
      20,
    );
    const note = resultStructuredContent(created);

    const listed = await callMcp("resources/list", {}, 21);
    const resources = (listed.result as {
      resources: Array<{ uri: string; name: string }>;
    }).resources;
    expect(resources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          uri: `note://${note.id}`,
          name: `note-${note.id}`,
        }),
      ]),
    );

    const read = await callMcp(
      "resources/read",
      { uri: `note://${note.id}` },
      22,
    );
    const contents = (read.result as {
      contents: Array<{ uri: string; mimeType: string; text: string }>;
    }).contents;
    expect(contents[0]).toMatchObject({
      uri: `note://${note.id}`,
      mimeType: "text/plain",
      text: "Title: Resource test note\n\nA resource exposes this note text to the host.",
    });
  });

  it("advertises the note resource template", async () => {
    const response = await callMcp("resources/templates/list", {}, 23);
    const templates = (response.result as {
      resourceTemplates: Array<{ uriTemplate: string }>;
    }).resourceTemplates;
    expect(templates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ uriTemplate: "note://{id}" }),
      ]),
    );
  });

  it("returns clear errors for invalid and missing note resources", async () => {
    const invalid = await callMcp(
      "resources/read",
      { uri: "note://not-a-uuid" },
      24,
    );
    expect(resultErrorMessage(invalid)).toContain("valid UUID");

    const missing = await callMcp(
      "resources/read",
      { uri: "note://00000000-0000-4000-8000-000000000000" },
      25,
    );
    expect(resultErrorMessage(missing)).toContain("was not found");
  });

  it("returns summarize_notes messages with and without a tag", async () => {
    const promptList = await callMcp("prompts/list", {}, 26);
    const prompts = (promptList.result as {
      prompts: Array<{
        name: string;
        arguments: Array<{ name: string; required: boolean }>;
      }>;
    }).prompts;
    expect(prompts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "summarize_notes",
          arguments: [expect.objectContaining({ name: "tag", required: false })],
        }),
      ]),
    );

    const allNotes = await callMcp(
      "prompts/get",
      { name: "summarize_notes", arguments: {} },
      27,
    );
    const allNotesText = (allNotes.result as {
      messages: Array<{ content: { text: string } }>;
    }).messages[0].content.text;
    expect(allNotesText).toContain("Summarize the saved customer notes.");
    expect(allNotesText).toContain("list_notes");
    expect(allNotesText).toContain("note://{id}");
    expect(allNotesText).toContain("get_note");

    const tagged = await callMcp(
      "prompts/get",
      { name: "summarize_notes", arguments: { tag: "follow-up" } },
      28,
    );
    const taggedText = (tagged.result as {
      messages: Array<{ content: { text: string } }>;
    }).messages[0].content.text;
    expect(taggedText).toContain('relevant to "follow-up"');
    expect(taggedText).toContain("case-insensitive keyword");
  });

  it("rejects a blank summarize_notes tag", async () => {
    const response = await callMcp(
      "prompts/get",
      { name: "summarize_notes", arguments: { tag: " " } },
      29,
    );
    expect(response).toHaveProperty("error");
  });

  it("updates the resource list after note creation and deletion", async () => {
    const created = await callTool(
      "create_note",
      {
        title: "Notification test",
        body: "Create and delete should update the resource list.",
      },
      30,
    );
    const note = resultStructuredContent(created);

    const afterCreate = await callMcp("resources/list", {}, 31);
    const createdResources = (afterCreate.result as {
      resources: Array<{ uri: string }>;
    }).resources;
    expect(createdResources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ uri: `note://${note.id}` }),
      ]),
    );

    await callTool("delete_note", { id: note.id }, 32);
    const afterDelete = await callMcp("resources/list", {}, 33);
    const remainingResources = (afterDelete.result as {
      resources: Array<{ uri: string }>;
    }).resources;
    expect(remainingResources).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ uri: `note://${note.id}` }),
      ]),
    );
  });
});
