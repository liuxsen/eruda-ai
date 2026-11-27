# Eruda MCP — 前置条件（本机 / 测试机）

## Relay

1. 运行 **eruda-server**：`npx @eruda-mcp/eruda-server start --port 3080`（或本仓库 `eruda-server` 的 `npm run dev`）。Dashboard：`http://127.0.0.1:3080/eruda-mcp/`。
2. 设备/H5：Eruda **MCP** 面板 → 连接 `http://<LAN-IP>:3080/eruda-mcp`（或测试机 `https://<host>/eruda-mcp`）。`list_sessions` 可见 `sessionId`（常 `h5-…`）。真机不要用 `127.0.0.1`。
3. 若 3080 上仍是已移除的 `eruda-ai relay`，先结束该进程再起 eruda-server。

## Cursor MCP

4. 推荐 `eruda-server mcp` 或 `.cursor/mcp.json` 里 `ERUDA_AI_RELAY_URL=http://127.0.0.1:3080`、`ERUDA_AI_RELAY_SPAWN=server`。