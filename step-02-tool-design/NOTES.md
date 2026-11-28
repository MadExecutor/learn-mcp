# Step 02 — MCP Tool Design

**Live MCP Endpoint:**
https://learn-mcp-step-02.syedmuhammad1112005.workers.dev/mcp

## Project Overview

This project demonstrates good MCP tool design using a customer notes management system.

It uses Cloudflare Workers, the MCP SDK, Zod validation, and Cloudflare KV for persistent storage.

## Tools Implemented

1. **list_notes** — Lists saved customer notes with optional pagination.
2. **get_note** — Retrieves a customer note using its ID.
3. **create_note** — Creates and saves a new customer note.
4. **delete_note** — Deletes an existing customer note using its ID.

## Key MCP Concepts Practiced

- Clear and descriptive tool names.
- Detailed tool descriptions.
- Zod input and output schemas.
- Structured tool outputs.
- Tool annotations, including read-only and destructive hints.
- Input validation and recoverable error handling.
- Focused tools instead of one generic tool.
- Stateless MCP server design.
- Persistent storage using Cloudflare KV.

## Tool Design Comparison

A separate `tool-design-comparison.md` file compares a poorly designed generic tool with focused, well-designed MCP tools.

## Testing

- Automated tests: 7 passed.
- TypeScript type checking: passed.
- MCP Inspector: all four tools verified.
- ChatGPT: all four tool operations tested.
- Claude: all four tool operations tested.
- Deployed Cloudflare endpoint: successfully connected through MCP Inspector.

Note: Claude displayed simplified text responses, while MCP Inspector confirmed the structured data returned by the server.

## Deployment

- Platform: Cloudflare Workers
- Worker name: `learn-mcp-step-02`
- Storage: Cloudflare KV (`NOTES`)
- Transport: Streamable HTTP

## Screenshots

- `chatgpt.png` — ChatGPT integration.
- `claude.png` — Claude integration.
