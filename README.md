# eruda-ai

Eruda + 开发 relay：把真机 console / network 推到本机，并通过 Cursor MCP 在页面里执行脚本。

**仅用于开发 / 测试环境，不要打入生产包。**

## 安装

```bash
npm install @liuxsen93/eruda-ai --save-dev
```

不要与官方 `eruda` 包同时安装。

## 启动 relay

```bash
npx eruda-ai relay start --port 9240
```

默认 token 为 `dev`（可用 `--token` 覆盖）。控制台：http://127.0.0.1:9240/?token=dev

relay 会把 console / network 事件追加到**按日 jsonl 文件**（默认 `~/.eruda-ai/logs/YYYY-MM-DD/<sessionId>.jsonl`）。启动时会删除超过保留期的日期目录（默认 **7 天**）。设置 `ERUDA_AI_LOG_DISABLE=1` 可关闭落盘。

## 手机页面

```ts
import eruda from '@liuxsen93/eruda-ai'

eruda.init()
// Eruda → **mcp** → **连接 MCP**（session 首次随机如 `h5-…`，写入 localStorage；再次进入同 ID；token `dev`）
```

用 **电脑局域网 IP** 打开 H5（不要用 `127.0.0.1`）时，relay 会连到同 IP 的 `:9240`，一般无需在代码里写 `bridge`。固定 session 名可用 query：`?sessionId=my-team&token=dev`（会写入 localStorage）；或 `bridge.sessionId`。

页面为 **HTTPS** 时，Eruda 会自动连 **`wss://<局域网IP>:9240/ws`**（同一端口）。relay 默认在 9240 上 **HTTP/HTTPS 双栈**：Cursor MCP 仍走 `http://127.0.0.1:9240`；真机 HTTPS 页走 `wss:`。默认用 openssl 生成自签证书（`~/.eruda-ai/tls/`，SAN 含本机局域网 IPv4）。可用 `--tls-cert` / `--tls-key` 换成 mkcert 证书；`--no-tls` 关闭 HTTPS。自签证书若被 WebView 拒绝，请用 mkcert 或仅用 HTTP 测试页。

## Cursor MCP

**不要**在终端里手动跑 `eruda-ai mcp`。在 Cursor MCP 配置里启用后，由 Cursor 拉起进程并保持运行。

`eruda-ai mcp` 启动时若 `http://127.0.0.1:9240/health` 不可用，会在后台**自动启动 relay**（token 一致，默认 `dev`）。日志只写到 stderr，避免污染 stdio MCP 协议。

推荐写在 **`~/.cursor/mcp.json`**。`eruda-ai/.cursor/` 下仅为模板；多根工作区时该文件**常被忽略**。

```json
{
  "mcpServers": {
    "eruda-ai": {
      "command": "npx",
      "args": ["-y", "@liuxsen93/eruda-ai@0.1.0", "mcp"],
      "env": {
        "ERUDA_AI_RELAY_URL": "http://127.0.0.1:9240",
        "ERUDA_AI_RELAY_TOKEN": "dev"
      }
    }
  }
}
```

`~/.cursor/mcp.json` 不在业务仓库里，**不要用**相对路径 `node_modules/...`（Cursor 工作目录不一定是装了包的项目）。`npx -y` 走已发布包；版本号与你们锁定的 npm 版本一致即可。

本地改 `eruda-ai` 源码联调时，可临时改成绝对路径，例如 `node` + `…/eruda-ai/dist/node/cli.js` + `mcp`（仓库内模板见 [`.cursor/mcp.json`](./.cursor/mcp.json)）。

工具：`list_sessions`、`get_events`、`get_network`、`get_session_summary`、`inspect_selector`（布局/样式探测，无任意 eval）、`execute_script`、`run_command`。

Cursor ↔ MCP ↔ 本机 relay 走 stdio / Node HTTP，**没有浏览器 CORS 问题**。手机 WebSocket 连 relay 是跨源连接，relay 不按 `Origin` 拒绝。HTTPS 页必须用 `wss://`（面板会按页面协议自动选）；真机不要填 `127.0.0.1`（那是手机自己）。若仍失败，多半是自签证书未被 WebView 信任，而不是混合内容。

详见 [`.cursor/skills/`](./.cursor/skills/README.md) — **eruda-mobile-inspect**（API console 解析、样式、Cookie 等）。

## Nuxt 示例（测试环境）

```ts
// plugins/eruda-ai.client.ts
import { isTestEnv } from '~/utils/runtimeEnv'

export default defineNuxtPlugin(() => {
  if (!isTestEnv()) return
  void import('@liuxsen93/eruda-ai').then(({ default: eruda }) => eruda.init())
})
```

## Playground

```bash
npm run build
npx eruda-ai relay start --port 9240 --token dev
# 打开 examples/playground/index.html — Eruda mcp 页 → 连接 MCP
```

## License

MIT。Eruda 署名见 [NOTICE](./NOTICE)。
