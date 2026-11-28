import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

type Note = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
};

const noteSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).max(120),
  body: z.string().min(1).max(5_000),
  createdAt: z.string().datetime(),
});

const NOTE_PREFIX = "note:";

function noteKey(id: string): string {
  return `${NOTE_PREFIX}${id}`;
}

function createServer(): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-02",
    version: "1.0.0",
  });

  server.registerTool(
    "list_notes",
    {
      description:
        "List saved customer notes. Use this to review available notes or find a note before retrieving or deleting it.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .default(20)
          .describe("Maximum number of notes to return."),
        cursor: z
          .string()
          .trim()
          .min(1)
          .max(500)
          .optional()
          .describe("Cursor from a previous list_notes result."),
      }),
      outputSchema: z.object({
        notes: z.array(noteSchema),
        cursor: z.string().nullable(),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
      },
    },
    async ({ limit, cursor }) => {
      const result = await env.NOTES.list({
        prefix: NOTE_PREFIX,
        limit,
        ...(cursor ? { cursor } : {}),
      });

      const notes = await Promise.all(
        result.keys.map(async (key) => {
          const value = await env.NOTES.get(key.name);
          return value ? (JSON.parse(value) as Note) : null;
        }),
      );

      const foundNotes = notes.filter((note): note is Note => note !== null);

      const output = {
        notes: foundNotes,
        cursor: result.list_complete ? null : result.cursor,
      };

      return {
        content: [
          {
            type: "text",
            text: `Found ${foundNotes.length} note${foundNotes.length === 1 ? "" : "s"}${output.cursor ? ". More results are available." : "."}`,
          },
        ],
        structuredContent: output,
      };
    },
  );

  server.registerTool(
    "get_note",
    {
      description:
        "Retrieve one saved customer note by its ID. Use this only when the exact note ID is known.",
      inputSchema: z.object({
        id: z
          .string()
          .trim()
          .uuid()
          .describe("UUID of the note to retrieve."),
      }),
      outputSchema: noteSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
      },
    },
    async ({ id }) => {
      const value = await env.NOTES.get(noteKey(id));

      if (!value) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Note ${id} was not found. Use list_notes to find available note IDs.`,
            },
          ],
        };
      }

      const note = JSON.parse(value) as Note;
      return {
        content: [{ type: "text", text: `Retrieved note ${note.id}: ${note.title}` }],
        structuredContent: note,
      };
    },
  );

  server.registerTool(
    "create_note",
    {
      description:
        "Create a new customer note for a sales interaction. Use this after the customer or sales rep provides note-worthy follow-up information.",
      inputSchema: z.object({
        title: z
          .string()
          .trim()
          .min(1)
          .max(120)
          .describe("Short summary of the note."),
        body: z
          .string()
          .trim()
          .min(1)
          .max(5_000)
          .describe("Customer or sales follow-up details."),
      }),
      outputSchema: noteSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
      },
    },
    async ({ title, body }) => {
      const note: Note = {
        id: crypto.randomUUID(),
        title,
        body,
        createdAt: new Date().toISOString(),
      };

      await env.NOTES.put(noteKey(note.id), JSON.stringify(note));

      return {
        content: [
          {
            type: "text",
            text: `Created note ${note.id}.`,
          },
        ],
        structuredContent: note,
      };
    },
  );

  server.registerTool(
    "delete_note",
    {
      description:
        "Delete one saved customer note by its exact ID. Use this when the user explicitly asks to remove an identified note.",
      inputSchema: z.object({
        id: z
          .string()
          .trim()
          .uuid()
          .describe("UUID of the note to delete."),
      }),
      outputSchema: z.object({
        id: z.string().uuid(),
        deleted: z.literal(true),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
      },
    },
    async ({ id }) => {
      const key = noteKey(id);
      const existing = await env.NOTES.get(key);

      if (!existing) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Note ${id} was not found, so nothing was deleted. Use list_notes to find available note IDs.`,
            },
          ],
        };
      }

      await env.NOTES.delete(key);

      return {
        content: [
          {
            type: "text",
            text: `Deleted note ${id}.`,
          },
        ],
        structuredContent: {
          id,
          deleted: true,
        },
      };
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
