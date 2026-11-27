# eruda-ai

Eruda + 开发 relay：把真机 console / network 推到本机，并通过 Cursor MCP 在页面里执行脚本。

**仅用于开发 / 测试环境，不要打入生产包。**

## 安装

```bash
npm install @eruda-mcp/eruda-ai --save-dev
```

不要与官方 `eruda` 包同时安装。

## 启动 relay（eruda-server）

本包**不再**自带 `eruda-ai relay`。请用团队 relay **`@eruda-mcp/eruda-server`**：

```bash
npx @eruda-mcp/eruda-server start --port 3080
```

Dashboard：`http://127.0.0.1:3080/eruda-mcp/`。H5 上报：MCP 面板连接 `ws://<局域网IP>:3080/eruda-mcp/ws`（HTTPS 页用 `wss://`）。

## 手机页面

```ts
import eruda from '@eruda-mcp/eruda-ai'

eruda.init()
// Console 页：与 Eruda 自带 Console 同一条日志流；MCP 连接后 WebSocket 推到 relay。
// MCP 页：仅 relay 地址 / 连接状态（默认可 `init` 时自动连接）。
```

**数据流：** `console` / `fetch` / `XHR` / 未捕获错误 →（Eruda Console 展示）→ 已连接时 **WebSocket batch 上报** → relay / MCP / Dashboard。

用 **电脑局域网 IP** 打开 H5（不要用 `127.0.0.1`）时，默认连 **`ws://<IP>:3080/eruda-mcp/ws`**（Nuxt `:3000` 可走 devProxy 到同主机 `:3080`），一般无需在代码里写 `bridge`。固定 session 名可用 query：`?sessionId=my-team&token=dev`（会写入 localStorage）；或 `bridge.sessionId`。

测试域名 HTTPS 走 nginx 反代时，使用 **`wss://<host>/eruda-mcp/ws`**；本机 dev 直连 `eruda-server` 为 `ws:`。TLS / mkcert 由 **eruda-server 部署或 nginx** 侧配置，见 [eruda-server docs](https://github.com/liuxsen93/eruda-mcp-server)。

## Cursor MCP

**不要**在终端里手动跑 `eruda-ai mcp`。在 Cursor MCP 配置里启用后，由 Cursor 拉起进程并保持运行。

`eruda-ai mcp` 或 `eruda-server mcp` 会在 `ERUDA_AI_RELAY_SPAWN=server`（默认）时探测 `GET /api/ai/capabilities`，不可用时后台启动 **eruda-server**。日志只写到 stderr，避免污染 stdio MCP 协议。

推荐写在 **`~/.cursor/mcp.json`**。`eruda-ai/.cursor/` 下仅为模板；多根工作区时该文件**常被忽略**。

```json
{
  "mcpServers": {
    "eruda-ai": {
      "command": "npx",
      "args": ["-y", "@eruda-mcp/eruda-ai@0.2.0", "mcp"],
      "env": {
        "ERUDA_AI_RELAY_URL": "http://127.0.0.1:3080",
        "ERUDA_AI_RELAY_TOKEN": "dev",
        "ERUDA_AI_RELAY_SPAWN": "server"
      }
    }
  }
}
```

`~/.cursor/mcp.json` 不在业务仓库里，**不要用**相对路径 `node_modules/...`（Cursor 工作目录不一定是装了包的项目）。`npx -y` 走已发布包；版本号与你们锁定的 npm 版本一致即可。

本地改 `eruda-ai` 源码联调时，可临时改成绝对路径，例如 `node` + `…/eruda-ai/dist/node/cli.js` + `mcp`（仓库内模板见 [`.cursor/mcp.json`](./.cursor/mcp.json)）。

工具：`list_sessions`、`get_events`（含 `q` / `before`）、`get_network`、`get_session_summary`、`inspect_selector`（布局/样式探测，无任意 eval）、`execute_script`、`run_command`、`query_app_logs`（relay Winston）、`clear_session_events`。

搭配 **eruda-server**（`@eruda-mcp/eruda-server`）时：

- **测试环境部署**：`eruda-server start --port 3080` 常驻 relay；Cursor 用 `ERUDA_AI_RELAY_URL=http://<host>:3080` 且 `ERUDA_AI_RELAY_SPAWN=off`。
- **本机联调**：`mcp.json` 可直接用 `eruda-server mcp`（缺 relay 时会后台起 `eruda-server start`），或 `eruda-ai mcp` + `ERUDA_AI_RELAY_SPAWN=server`。

完整能力见 relay `GET /api/ai/capabilities`。

Cursor ↔ MCP ↔ 本机 relay 走 stdio / Node HTTP，**没有浏览器 CORS 问题**。手机 WebSocket 连 relay 是跨源连接，relay 不按 `Origin` 拒绝。HTTPS 页必须用 `wss://`（面板会按页面协议自动选）；真机不要填 `127.0.0.1`（那是手机自己）。若仍失败，多半是手机还没安装 mkcert 的 `rootCA.pem`，而不是混合内容。

**Skill** 从 eruda-server Dashboard → `#/skills` 下载安装：支持 **Cursor / Claude Code / Codex / Copilot / Windsurf / .agents** 等平台路径（`GET /api/ai/agents`）。见 [`.cursor/skills/README.md`](./.cursor/skills/README.md)。

## Nuxt 示例（测试环境）

```ts
// plugins/eruda-ai.client.ts
import { isTestEnv } from '~/utils/runtimeEnv'

export default defineNuxtPlugin(() => {
  if (!isTestEnv()) return
  void import('@eruda-mcp/eruda-ai').then(({ default: eruda }) => eruda.init())
})
```

## Playground

```bash
npm run build
npx @eruda-mcp/eruda-server start --port 3080
# 打开 examples/playground/index.html — Eruda mcp 页 → 连接 MCP
```

## License

MIT。Eruda 署名见 [NOTICE](./NOTICE)。
