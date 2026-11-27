---
name: eruda-mobile-inspect
description: >-
  通过 eruda-ai MCP 拉真机 console，解析印尼信贷 H5/App 内网通明参/响应（Network 多为密文）、
  样式错位、Cookie。用户说加密接口、decrypted data、Native-HTTP、console 请求参数、
  手机样式调试、cookie session、真机 eruda、MCP 看日志时务必用本 skill。
disable-model-invocation: true
---

# 真机调试 · Console 解析（eruda-ai MCP）

## 何时用本 skill

| 需求 | 走哪条 |
| --- | --- |
| **接口明文入参/出参**（App 内 AES，Network 不可读） | **API 模式** |
| **元素样式 / 布局** | **Style 模式** |
| **Cookie / session 是否带上** | **Cookie 模式** |

MCP 工具与接线见 [references/mcp-prereq.md](references/mcp-prereq.md)。Console 文案约定见 [references/console-markers.md](references/console-markers.md)。

## 通用前置

1. `list_sessions` → 选 **connected** 的 `sessionId`
2. 让用户在真机**再操作一次**目标接口/页面（否则没有新 console）
3. `get_events`：`types=console`，`limit` 200～500；增量用 `since`（上一轮最大 `ts`）

`get_network` 已返回 **Native-HTTP** console 配对明文；复杂 H5 老日志仍可用 `parse-console-api.mjs` 解析 `get_events`。

---

## API 模式（加密请求）

### 目标输出（固定模板）

向用户交付 **Markdown 表格 + 每接口一节**，不要整页 dump 原始 events：

```markdown
# 接口快照 · {sessionId} · {pageUrl 若有}

| 时间 | 接口 | 业务 code | 摘要 |
| --- | --- | --- | --- |
| … | /loan/… | 0 | … |

## `{path 或 url}`

### 请求参数（明文）
（JSON 或表格，来自 request config / Native-HTTP input.params）

### 响应（明文）
（`decrypted data` / Native-HTTP output，含 `code`、`msg`、`data`）

### 备注
（403 session、加密跳过白名单等）
```

### 解析步骤

1. 拉 `get_events`（console）
2. 优先用脚本（字段稳定、少漏）：

```bash
node .cursor/skills/eruda-mobile-inspect/scripts/parse-console-api.mjs \
  --stdin < events.json
```

`events.json` 为 MCP `get_events` 返回里 `events` 数组所在对象的**完整 JSON**（或仅 `{ "events": [...] }`）。

3. 脚本输出不够时，按 [console-markers.md](console-markers.md) 手工补条目
4. **脱敏**：`session`、token、手机号、证件号 → 截断或 `[redacted]`；完整值仅写「存在 / 长度」

### 识别要点

- **legacy axios**（`app-h5/request.js`）：`request config:` → `decrypted data:`
- **Nuxt nativeHttp**（`indonesia-ssr`）：`[Native-HTTP]` 分组 → `input` / `output`

---

## Style 模式

1. 向用户确认选择器或「点哪个控件」
2. **`inspect_selector`**（推荐，无任意 eval）：

```json
{
  "sessionId": "<connected>",
  "selector": ".your-selector",
  "index": 0
}
```

返回含 `rect`、`computed`（布局相关字段）、`ancestors`、`children`、`stackAtCenter`（中心点命中栈，查遮挡）、`matchCount` / `matchesPreview`。

3. 输出：**设计意图 vs 实际 computed** + 一条改法（class / token / 安全区）；`stackAtCenter[0]` 不是目标元素时说明被遮挡
4. 多个匹配时用 `index` 或先看 `matchesPreview`；仍不够再用 `execute_script`

---

## Cookie 模式

1. `execute_script`：

```javascript
return (() => {
  const raw = document.cookie || ''
  const pairs = raw.split(';').map((s) => s.trim()).filter(Boolean)
  const keys = pairs.map((p) => p.split('=')[0])
  return { cookieCount: pairs.length, keys, documentCookieLength: raw.length }
})()
```

2. 若页面有 bridge 读的 session：只在非生产且用户同意时，用项目已有 bridge 方法；**禁止**在对话贴完整 session 字符串
3. `get_network` 里 Cookie 头常被 relay **脱敏**，勿指望 network 看 Cookie 明文

---

## 禁止

- 未连 session 就编造接口参数
- 把加密 wire body 当明文展示
- 一次回复贴超过 3 个接口的完整 JSON（用表格 + 展开一节）

## 自测提示（skill 维护者）

见 `evals/evals.json` 三条示例用户话。
