import { z } from "zod";

export const badlyDesignedTool = {
  name: "manage_data",
  description: "Manage customer data using the supplied fields.",
  inputSchema: z.object({
    action: z.string().optional().describe("What to do with the data."),
    id: z.string().optional().describe("An optional record ID."),
    title: z.string().optional().describe("An optional title."),
    body: z.string().optional().describe("Optional text for the record."),
    searchTerm: z.string().optional().describe("Optional text to search for."),
  }),
};

export const wellDesignedTools = [
  {
    name: "list_notes",
    description:
      "List saved customer notes. Use this to review available notes or find a note before retrieving or deleting it.",
    inputSchema: z.object({
      limit: z.number().int().min(1).max(100).default(20),
      cursor: z.string().trim().min(1).max(500).optional(),
    }),
    annotations: { readOnlyHint: true, destructiveHint: false },
  },
  {
    name: "get_note",
    description:
      "Retrieve one saved customer note by its ID. Use this only when the exact note ID is known.",
    inputSchema: z.object({ id: z.string().trim().uuid() }),
    annotations: { readOnlyHint: true, destructiveHint: false },
  },
  {
    name: "create_note",
    description:
      "Create a new customer note for a sales interaction. Use this after the customer or sales rep provides note-worthy follow-up information.",
    inputSchema: z.object({
      title: z.string().trim().min(1).max(120),
      body: z.string().trim().min(1).max(5_000),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
  {
    name: "delete_note",
    description:
      "Delete one saved customer note by its exact ID. Use this when the user explicitly asks to remove an identified note.",
    inputSchema: z.object({ id: z.string().trim().uuid() }),
    annotations: { readOnlyHint: false, destructiveHint: true },
  },
] as const;
