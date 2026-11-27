import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

function createServer(): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-01",
    version: "1.0.0",
  });

  server.registerTool(
    "greet",
    {
      description: "Return a friendly greeting for a supplied name.",
      inputSchema: z.object({
        name: z.string().trim().min(1).describe("Name to include in the greeting"),
      }),
      annotations: {
        title: "Greet a person",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ name }) => ({
      content: [{ type: "text", text: `Hello, ${name}!` }],
    }),
  );

  server.registerTool(
    "get_time",
    {
      description: "Return the current time in an optional IANA timezone.",
      inputSchema: z.object({
        timezone: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe("IANA timezone, for example America/New_York"),
      }),
      annotations: {
        title: "Get the current time",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ timezone }) => {
      try {
        const formatter = new Intl.DateTimeFormat("en-US", {
          ...(timezone ? { timeZone: timezone } : {}),
          dateStyle: "full",
          timeStyle: "long",
        });

        return {
          content: [{ type: "text", text: formatter.format(new Date()) }],
        };
      } catch (error) {
        const message =
          error instanceof RangeError
            ? `Invalid IANA timezone: ${timezone}. Use a timezone such as America/New_York.`
            : "Unable to get the current time. Please try again.";

        return {
          isError: true,
          content: [
            {
              type: "text",
              text: message,
            },
          ],
        };
      }
    },
  );

  return server;
}

const handler = createMcpHandler(createServer, {
  route: "/mcp",
  legacy: "stateless",
});

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
