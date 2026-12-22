/**
 * One Payme cashbox (TGROUP), two projects. Payme allows a single endpoint per cashbox and it already belongs to
 * UZARO, so this small server stands in front of UZARO's handler on UZARO's own machine:
 *   - account.order_id "imego-..." goes to IMEGO;
 *   - everything else goes to UZARO first, byte for byte, and its answer is returned untouched;
 *   - a transaction UZARO does not know (-31003) is looked up in IMEGO;
 *   - GetStatement joins both lists.
 * It holds no keys: each project checks Payme's Authorization header itself. IMEGO being down never affects a UZARO payment.
 */
import http from "node:http";
import https from "node:https";
import { pathToFileURL } from "node:url";

const IMEGO_PREFIX = "imego-";
const TX_NOT_FOUND = -31003;
const SYSTEM_ERROR = -32400;
const MAX_BODY = 256 * 1024;
const TIMEOUT_MS = 10_000;
const FORWARDED = ["authorization", "content-type", "user-agent", "x-forwarded-for", "x-forwarded-proto", "x-forwarded-host"];

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** An answer that makes Payme retry later instead of treating the payment as unknown. */
const systemError = (id) => ({
  status: 200,
  type: "application/json",
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: id ?? null,
    error: { code: SYSTEM_ERROR, message: { ru: "Системная ошибка", uz: "Tizim xatosi", en: "System error" }, data: null },
  }),
});

/** Plain http(s) and not fetch: fetch cannot set Host, and UZARO refuses any Host but its public name. */
function send(url, body, headers) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https:") ? https : http;
    const options = { method: "POST", headers: { ...headers, "content-length": Buffer.byteLength(body) }, signal: AbortSignal.timeout(TIMEOUT_MS) };
    const req = client.request(url, options, async (res) => {
      try {
        const chunks = [];
        for await (const chunk of res) chunks.push(chunk);
        const text = Buffer.concat(chunks).toString("utf8");
        resolve({ status: res.statusCode, type: res.headers["content-type"] ?? "application/json", body: text, json: parse(text) });
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
    req.end(body);
  });
}

const isRpc = (answer) => answer.status === 200 && Boolean(answer.json) && ("result" in answer.json || "error" in answer.json);

/** Answers one Payme call. `urls` = { uzaro, imego }; `host` is the public name the call came to. */
export async function route(raw, headers, urls, host) {
  const rpc = parse(raw);
  const id = rpc?.id;
  const askImego = async () => {
    try {
      const answer = await send(urls.imego, raw, headers);
      return isRpc(answer) ? answer : systemError(id);
    } catch (err) {
      console.error("[payme-switch] IMEGO unreachable:", err?.message);
      return systemError(id);
    }
  };

  const order = rpc?.params?.account?.order_id;
  if (typeof order === "string" && order.startsWith(IMEGO_PREFIX)) return askImego();

  let uzaro;
  try {
    uzaro = await send(urls.uzaro, raw, host ? { ...headers, host } : headers);
  } catch (err) {
    console.error("[payme-switch] UZARO unreachable:", err?.message);
    return systemError(id);
  }

  if (uzaro.json?.error?.code === TX_NOT_FOUND) return askImego();

  const uzaroList = uzaro.json?.result?.transactions;
  if (rpc?.method === "GetStatement" && Array.isArray(uzaroList)) {
    const imego = await askImego();
    const imegoList = imego.json?.result?.transactions;
    // A list with IMEGO's payments missing would read as "never happened", so Payme is asked to retry instead.
    if (!Array.isArray(imegoList)) return systemError(id);
    const transactions = [...uzaroList, ...imegoList].sort((a, b) => a.time - b.time);
    return { ...uzaro, body: JSON.stringify({ ...uzaro.json, result: { ...uzaro.json.result, transactions } }) };
  }
  return uzaro;
}

export function createSwitch(urls) {
  return http.createServer(async (req, res) => {
    const reply = ({ status, type, body }) => {
      res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
      res.end(body);
    };
    if (req.method !== "POST") return reply({ status: 405, type: "text/plain", body: "POST only" });
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY) return reply({ status: 413, type: "text/plain", body: "Too large" });
        chunks.push(chunk);
      }
      const headers = Object.fromEntries(FORWARDED.filter((h) => req.headers[h]).map((h) => [h, req.headers[h]]));
      reply(await route(Buffer.concat(chunks).toString("utf8"), headers, urls, req.headers.host));
    } catch (err) {
      console.error("[payme-switch]", err);
      if (!res.headersSent) reply(systemError(null));
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { UZARO_URL, IMEGO_URL, PORT = "8090" } = process.env;
  if (!UZARO_URL || !IMEGO_URL) {
    console.error("UZARO_URL and IMEGO_URL are required");
    process.exit(1);
  }
  createSwitch({ uzaro: UZARO_URL, imego: IMEGO_URL }).listen(Number(PORT), () => console.info(`payme-switch on :${PORT}`));
}
