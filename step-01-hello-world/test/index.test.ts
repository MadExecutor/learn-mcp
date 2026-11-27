import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

const names = [
  "Ada",
  "Grace",
  "Linus",
  "Margaret",
  "Edsger",
  "Barbara",
  "Alan",
  "Jean",
  "Donald",
  "Katherine",
  "Radia",
  "Tim",
  "Frances",
  "James",
  "Annie",
  "Dorothy",
  "Ken",
  "Carol",
  "John",
  "Mary",
];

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

function resultText(body: Record<string, unknown>): string {
  const result = body.result as {
    content?: Array<{ type: string; text?: string }>;
  };
  return (result.content ?? [])
    .filter((item) => item.type === "text")
    .map((item) => item.text ?? "")
    .join("\n");
}

describe("learn-mcp-step-01", () => {
  it("handles 20 independent tools/call greet requests without mixing names", async () => {
    await Promise.all(
      names.map(async (name, index) => {
        const body = await callTool("greet", { name }, index + 1);
        expect(resultText(body), `request ${index + 1}`).toContain(
          `Hello, ${name}!`,
        );
      }),
    );
  });

  it("returns the current time when no timezone is supplied", async () => {
    const body = await callTool("get_time", {}, 21);
    expect(resultText(body).length).toBeGreaterThan(0);
  });

  it("returns the current time for a valid IANA timezone", async () => {
    const now = new Date();
    const expectedTimezone = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      timeZoneName: "short",
    })
      .formatToParts(now)
      .find((part) => part.type === "timeZoneName")?.value;

    if (expectedTimezone !== "EST" && expectedTimezone !== "EDT") {
      throw new Error(`Unexpected New York timezone abbreviation: ${expectedTimezone}`);
    }

    const body = await callTool(
      "get_time",
      { timezone: "America/New_York" },
      22,
    );
    expect(resultText(body)).toContain(expectedTimezone);
  });

  it("returns a recoverable MCP tool error for an invalid timezone", async () => {
    const body = await callTool(
      "get_time",
      { timezone: "Not/A_Real_Timezone" },
      23,
    );
    expect(body).toHaveProperty("result.isError", true);
    expect(resultText(body)).toContain("Invalid IANA timezone");
  });
});
