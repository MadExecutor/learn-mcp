https://learn-mcp-step-01.syedmuhammad1112005.workers.dev/mcp

# Step 01 Notes

## Run locally

```text
cd step-01-hello-world
npm install
npm run dev
```

Open the MCP Inspector and connect to the local `/mcp` URL reported by Wrangler.

## Test

```text
npm test
npm run typecheck
```

The concurrency test sends 20 independent MCP `tools/call` requests with different names and verifies that each greeting contains the correct name.

## Deploy

Deployment is intentional and is not performed automatically:

```text
npx wrangler login
npm run deploy
```

After deployment, update this file's live MCP URL and test it in Claude and ChatGPT.

## Troubleshooting

- **Local Worker will not start:** Run the commands from `step-01-hello-world/`, confirm dependencies are installed with `npm install`, and read Wrangler's error message.
- **MCP Inspector cannot connect:** Confirm `npm run dev` is still running and connect to the local URL Wrangler reports.
- **Incorrect endpoint:** Use the `/mcp` endpoint, not the site's root `/` URL.
- **Invalid timezone:** For `get_time`, provide a valid IANA timezone such as `America/New_York`. The tool reports invalid timezone input as a recoverable error.
- **Typecheck or tests fail:** Run `npm run typecheck` or `npm test` from this folder, read the first reported error, and resolve it before continuing.

## Claude and ChatGPT testing

When you test the deployed server, save the screenshots in this folder as `claude.png` and `chatgpt.png`.

- `claude.png` should show Claude calling the `greet` tool and returning a greeting with the requested name.
- `chatgpt.png` should show ChatGPT calling the `greet` tool and returning a greeting with the requested name.

Before saving either screenshot, crop or hide credentials, private account details, and secrets. Record test results only after you have performed the tests.
