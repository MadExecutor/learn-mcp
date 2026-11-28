import {
  McpServer,
  ResourceNotFoundError,
  ResourceTemplate,
} from "@modelcontextprotocol/server";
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

const noteIdSchema = z.string().uuid();

function noteKey(id: string): string {
  return `${NOTE_PREFIX}${id}`;
}

async function listStoredNotes(): Promise<Note[]> {
  const keys: string[] = [];
  let cursor: string | undefined;

  while (true) {
    const page = await env.NOTES.list({
      prefix: NOTE_PREFIX,
      limit: 1_000,
      ...(cursor ? { cursor } : {}),
    });
    keys.push(...page.keys.map((key) => key.name));

    if (page.list_complete) {
      break;
    }

    if (!page.cursor) {
      throw new Error("Workers KV returned an incomplete note list without a cursor.");
    }
    cursor = page.cursor;
  }

  const notes = await Promise.all(
    keys.map(async (key) => {
      const value = await env.NOTES.get(key);
      return value ? (JSON.parse(value) as Note) : null;
    }),
  );

  return notes.filter((note): note is Note => note !== null);
}

function noteResourceText(note: Note): string {
  return `Title: ${note.title}\n\n${note.body}`;
}

function createServer(): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-03",
    version: "1.0.0",
  });

  const noteResourceTemplate = new ResourceTemplate("note://{id}", {
    list: async () => ({
      resources: (await listStoredNotes()).map((note) => ({
        uri: `note://${note.id}`,
        name: `note-${note.id}`,
        title: note.title,
        description: "Customer note for a sales interaction.",
        mimeType: "text/plain",
      })),
    }),
  });

  server.registerResource(
    "customer-note",
    noteResourceTemplate,
    {
      title: "Customer note",
      description: "Read a customer note by its UUID.",
      mimeType: "text/plain",
    },
    async (uri, variables) => {
      const id = variables.id;
      if (typeof id !== "string" || !noteIdSchema.safeParse(id).success) {
        throw new ResourceNotFoundError(
          uri.href,
          "The note resource ID must be a valid UUID.",
        );
      }

      const value = await env.NOTES.get(noteKey(id));
      if (!value) {
        throw new ResourceNotFoundError(
          uri.href,
          `Note ${id} was not found.`,
        );
      }

      const note = JSON.parse(value) as Note;
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/plain",
            text: noteResourceText(note),
          },
        ],
      };
    },
  );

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
            text: JSON.stringify(output, null, 2),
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
        content: [
          {
            type: "text",
            text: JSON.stringify(note, null, 2),
          },
        ],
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
      handler.notify.resourcesChanged();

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
      handler.notify.resourcesChanged();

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

  server.registerPrompt(
    "summarize_notes",
    {
      title: "Summarize customer notes",
      description:
        "Prepare a concise summary of saved customer notes, optionally focused on a tag or keyword.",
      argsSchema: z.object({
        tag: z
          .string()
          .trim()
          .min(1)
          .max(80)
          .optional()
          .describe("Optional tag or keyword to focus the summary on."),
      }),
    },
    ({ tag }) => ({
      description:
        "Summarize relevant customer notes using the notes tools and note resources.",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: tag
              ? `Summarize the saved customer notes relevant to "${tag}". Use list_notes to find candidate notes, then read their note://{id} resources when available; if a resource is not available, use get_note. Notes do not have a separate tag field, so treat "${tag}" as a case-insensitive keyword and match it against each note's title and body. Do not invent details, and identify any follow-up actions.`
              : "Summarize the saved customer notes. Use list_notes to find the notes, then read their note://{id} resources when available; if a resource is not available, use get_note. Do not invent details, and identify any follow-up actions.",
          },
        },
      ],
    }),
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
