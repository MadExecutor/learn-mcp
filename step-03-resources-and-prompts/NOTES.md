**Live MCP URL:** https://learn-mcp-step-03.syedmuhammad1112005.workers.dev/mcp

# Step 03: Resources and Prompts

## What controls each MCP feature

- **Tools** are model-controlled: the model chooses when to call `list_notes`, `get_note`, `create_note` or `delete_note`. They represent explicit operations, with input schemas and structured results.
- **Resources** are application-controlled: the host decides when to list and read `note://{id}` data, which the user can attach to a conversation. A resource is read-only context; it does not create or delete notes.
- **Prompts** are user-controlled: a person selects `summarize_notes` and may provide a `tag`. The prompt returns instructions for the model; it does not fetch or change notes itself.

## Why these features use these primitives

- The four notes tools remain separate because listing, retrieving, creating and deleting are distinct operations that the model should choose explicitly.
- Each saved note is also exposed as a `text/plain` resource. The `note://{id}` template provides one stable URI pattern for reading individual notes, and `resources/list` enumerates the currently stored notes.
- The `summarize_notes` prompt gives the user a reusable starting instruction for a common task. Notes do not have a separate tag field, so the optional tag is treated as a case-insensitive keyword in note titles and bodies.
- Customer notes live in the `NOTES` Workers KV binding rather than Worker memory. The MCP handler is stateless and may serve requests in different Worker isolates.

## Resource-list notifications

After a note is created or deleted, the Worker calls `handler.notify.resourcesChanged()`. The installed Agents handler uses an in-memory notification bus: a notification reaches open `subscriptions/listen` streams registered on the same handler instance that publishes it. It is not a cross-isolate broadcast. Cloudflare may route another request to a different Worker isolate, so this is a best-effort update signal, not durable delivery. Hosts can refresh `resources/list` when they need current data.

The automated Worker test runtime does not allow a stream reader created by one request handler to be consumed while another request handler is running. Automated tests therefore check that `resources/list` reflects create and delete operations; they do not claim to verify delivery over a live `subscriptions/listen` stream. Verify notifications manually with the MCP Inspector or a supporting client when the Worker is running.

## Prompts and MCP skills

Prompts remain in the MCP specification, but many clients do not make them easy to discover or use, and reusable procedures are now commonly provided as skills instead. A prompt is a fixed message template that a user explicitly selects. A skill is reusable procedural guidance that a compatible client can discover or load when it is relevant to the task. In this bootcamp, Step 10 serves shared and per-company skills over MCP as `skill://` resources; the model can use that guidance without the user choosing a prompt for every run. Client support for prompts and skills can vary.

## Tests and client compatibility

- Automated tests: `npm.cmd test` — 13 tests passed.
- Type checking: `npm.cmd run typecheck` — passed.
- All four tools (`list_notes`, `get_note`, `create_note` and `delete_note`) were tested successfully in Claude. After updating the text content responses, Claude displayed complete note details, including the body and timestamps.
- In the MCP Inspector, the Karachi Foods resource at `note://ce92d57a-1e91-4652-bf22-f8c474e9a521` was read successfully. The `summarize_notes` prompt was generated successfully both without a tag and with the optional `Karachi` tag.
- Claude exposed the four tools in our testing, but did not expose the resources or prompts. This is a client-compatibility observation, not evidence of a server implementation failure.
- Resource change notifications have not been independently verified through a live subscription test. The automated tests verify that `resources/list` reflects note creation and deletion, but do not test delivery over a live `subscriptions/listen` stream.
- The testing targets are claude.ai and Claude Desktop, plus ChatGPT connected as a custom MCP server. Resource and prompt interfaces differ by host; use the MCP Inspector to check protocol behavior when a client does not expose them.
