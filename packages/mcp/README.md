# @mandate/mcp

Model Context Protocol (stdio) server exposing MANDATE payment tools to AI agents.

```json
{
  "mcpServers": {
    "mandate": {
      "command": "node",
      "args": ["/absolute/path/to/mandate/packages/mcp/bin/mandate-mcp.mjs"],
      "env": {
        "MANDATE_API_URL": "https://your-mandate-host",
        "MANDATE_API_KEY": "mdt_live_..."
      }
    }
  }
}
```

Tools include identity lookup, mandate listing/creation, activation requests, charge submission,
agent budget checks and purchases, webhook inspection, and settlement automation status. Every
tool calls the live `/api/v1` REST API with the configured bearer key; no secrets are embedded in
the server.
