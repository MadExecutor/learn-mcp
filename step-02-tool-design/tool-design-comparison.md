# Comparing MCP tool designs

The model chooses tools from their names, descriptions and input schemas. A tool that combines unrelated actions makes that choice harder.

## Poor design: `manage_data`

`manage_data` has a vague name and description. Its optional `action`, `id`, `title`, `body` and `searchTerm` fields could describe listing, searching, reading, creating or deleting. The schema does not say which fields go with which action, which are required, or what happens when fields conflict. The model may select it for the wrong intent or construct an incomplete or contradictory call. With no annotations, the host also gets no explicit read-only or destructive hints.

## Better design: one tool per note action

| Tool | Purpose and focused input | Safety hint |
| --- | --- | --- |
| `list_notes` | List notes; optional bounded `limit` and pagination `cursor`. | Read-only; not destructive. |
| `get_note` | Retrieve one note; requires a UUID `id`. | Read-only; not destructive. |
| `create_note` | Create one note; requires a bounded `title` and `body`. | Not read-only; not destructive. |
| `delete_note` | Delete one identified note; requires a UUID `id`. | Not read-only; destructive. |

Each name and description communicates one operation, and its schema constrains inputs for that operation. The host can also use annotations to make better permission and confirmation choices. These examples are design references only; the working registrations remain in `src/index.ts`.
