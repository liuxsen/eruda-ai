# Console 标记（印尼 H5 / App WebView）

eruda-ai 上报的 console 事件结构：`{ type: "console", level, args: [...], ts }`。`args` 为序列化后的参数。

## Legacy `app-h5`（axios `request.js`）

| 顺序 | 日志前缀 / 形态 | 含义 |
| --- | --- | --- |
| 请求 | 字符串 `request config:` 后一参为对象 | `url`、`method`、`data`（**加密前明文**，含 device base） |
| 响应壳 | `origin data:` | 外层 `{ code, msg, data, btfResponseID }` |
| 响应明文 | `decrypted data:` | 解密后的完整 `result`，`result.data` 为业务体 |
| 失败 | `url:` + `request failed with status` | HTTP 非 200 |

配对规则：同一 `ts` 邻近或同一 `url` 的 `request config` 与 `decrypted data` 为一组；只有 `origin data` 无 decrypt 时可能在 `encryptWhiteList` 或 code≠0 提前 return。

## Nuxt `indonesia-ssr`（`useNativeHttp`）

| 形态 | 含义 |
| --- | --- |
| `console.groupCollapsed` 首参含 `[Native-HTTP]` | 下一行样式日志里的 path 即 API path |
| `%cinput%c` 后对象为 `{ params, body, wire }` | **params**=页面传入；**body**=合并 base 后；**wire**=上线路径密文 |
| `%coutput%c` 后对象 | 成功为解密后 envelope；失败含 statusCode / message |

`args` 里可能是带 `%c` 的 format 串 + 多个对象，parser 应扫描对象字段而不只认纯字符串。

## 其它常见

- `getBaseParams` / `getBaseParams called`：设备与 session 注入时机
- `submit loan result:`、`Repay order info:` 等业务 log：按路径单独摘，不进标准 API 表除非用户关心

## 输出字段建议

每条 API 记录：

- `ts`（可读时间）
- `path` 或 `url`
- `requestPlain`：`config.data` 或 `input.params` + `input.body`
- `responsePlain`：`decrypted data` 或 `output`
- `businessCode`：`code` 字段
- `httpStatus`：若仅从 network 补全则标注来源
