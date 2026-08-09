# BGM Studio — AI 提示後端代理(安全版)

把「文字描述 → 音樂設定」的 AI 判斷放到**伺服器**做。API 金鑰只存在伺服器環境變數,**永遠不進瀏覽器**。前端只把一句描述送出去,拿回一包設定 JSON。

## 為什麼要代理(而不是在瀏覽器填金鑰)
- 瀏覽器端直接呼叫 Anthropic/OpenAI,金鑰會出現在前端程式碼與網路請求裡,任何人都能抓走盜用。
- 代理把金鑰鎖在伺服器;外洩的只有端點 URL,而這個端點**只做一件事**(音樂描述→設定),不是通用 LLM 通道,被人撿到也無法拿去跑任意對話。

## 運作流程
```
瀏覽器  ──{ text, lang }──▶  你的代理(持金鑰)──▶  Anthropic/OpenAI
瀏覽器  ◀──{ settings:{…} }──  你的代理  ◀── 模型 JSON
        前端再做一次驗證/夾值才套用(縱深防禦)
```

## 請求/回應合約
- **Request**：`POST <endpoint>`，body `{"text": "下雨咖啡廳的 lofi", "lang": "zh"}`
- **Response**：`{"settings": { "style":"lofi", "bpm":72, "moodSeeds":["dreamy"], ... }}`
- 允許的欄位:`style, bpm, density, reverb, drums, keyIndex, mode, moodSeeds, reason`(前端會把不合法或超範圍的值丟棄/夾住)。

## 三種部署選擇(擇一)

### A. Cloudflare Workers(最簡單、免費額度夠用)
檔案:`cloudflare-worker.js`
```bash
npm i -g wrangler && wrangler login
wrangler secret put ANTHROPIC_API_KEY        # 貼上金鑰
# 建一個 wrangler.toml,[vars] 內可選填 ALLOWED_ORIGIN = "https://你的網域"
wrangler deploy
```
端點 = `https://<worker 名>.workers.dev`

### B. Vercel / Netlify(serverless function)
檔案:`vercel-netlify.js`
- Vercel:放到專案 `api/prompt.js`,在環境變數設 `ANTHROPIC_API_KEY`(與選填 `ALLOWED_ORIGIN`),部署後端點 = `https://你的網域/api/prompt`。
- Netlify:放到 `netlify/functions/prompt.js`,解除檔案底部 Netlify adapter 註解。

### C. 自架 Node(任何 VM/容器)
檔案:`node-server.js`(零相依,Node 18+)
```bash
ANTHROPIC_API_KEY=sk-ant-... ALLOWED_ORIGIN=https://你的網域 PORT=8787 \
  node server/node-server.js
```
建議用 nginx/Caddy 反向代理一個 HTTPS 路徑(如 `/api/prompt`)到它。

## 環境變數
| 變數 | 必填 | 說明 |
|---|---|---|
| `ANTHROPIC_API_KEY` | ✅ | Anthropic 金鑰(`sk-ant-…`) |
| `ALLOWED_ORIGIN` | 建議 | CORS 白名單,逗號分隔;`*` = 任意(正式環境請填你的網域) |
| `MODEL` | 選填 | 預設 `claude-3-5-haiku-latest` |

> 想改用 OpenAI:把 `fetch` 目標換成 `https://api.openai.com/v1/chat/completions`、標頭改 `Authorization: Bearer`、body 改成 `chat/completions` 格式即可(三個檔案同樣位置)。

## 接到前端
部署好後,在 BGM Studio:**AI 智慧 → 來源切到「🔒 後端代理」→ 貼上你的端點 URL**。之後文字提示就會走你的伺服器,金鑰不外露。

## 安全強化(正式環境建議)
- `ALLOWED_ORIGIN` 設成你的實際網域,別留 `*`。
- 加上速率限制(Node 版已內建簡易 per-IP;Workers 可用 Durable Objects 或 Cloudflare Rate Limiting;Vercel 可接 Upstash)。
- 視需要在代理前加上你自家的登入/Token 驗證(只服務已登入使用者)。
- `MAX_INPUT`(預設 600 字)限制輸入長度,避免被灌爆 token。
