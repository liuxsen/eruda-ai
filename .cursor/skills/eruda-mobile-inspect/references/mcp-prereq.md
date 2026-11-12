# eruda-ai MCP（接线 + 工具）

## 接线

1. `npx eruda-ai relay start --port 9240 --token dev`（包名 `@liuxsen93/eruda-ai`，CLI 仍为 `eruda-ai`）。默认同端口支持 `ws://` 与 `wss://`（HTTPS H5 自动走 wss）。
2. 真机/H5：`eruda-ai` → Eruda **mcp** → **连接 MCP**（session 见面板状态 / `list_sessions`，默认 localStorage 稳定随机 `h5-…`）。地址填电脑局域网 `IP:9240`，不要填手机上的 `127.0.0.1`。
3. Cursor：`eruda-ai` MCP，`ERUDA_AI_RELAY_URL` 保持 **`http://127.0.0.1:9240`**（本机 HTTP）；`ERUDA_AI_RELAY_TOKEN` 与 relay 一致。

## 与本 skill 相关的工具

| 工具 | 用途 |
| --- | --- |
| `list_sessions` | 选在线 session |
| `get_events` | **console**（API 解析主数据源） |
| `get_network` | 仅辅助：URL、status、耗时；body 常为密文 |
| `inspect_selector` | 布局 / computed 样式 / 遮挡栈（推荐，无任意 eval） |
| `execute_script` | Cookie 等需脚本时；复杂探测备用 |
| `run_command` | 需要复现前 `reload` |

`get_session_summary` 可作入门扫一眼，不能替代 console 明文解析。
