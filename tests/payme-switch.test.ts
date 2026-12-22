import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createSwitch } from "../deploy/payme-switch/switch.mjs";
import { paymeCheckoutUrl } from "../src/lib/wallet-payme";

type Rpc = { method: string; params: Record<string, unknown>; id?: number };
type Answer = { result?: { from?: string; transactions?: { id: string }[] }; error?: { code: number } };

const listen = (server: http.Server) =>
  new Promise<string>((resolve) => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)));

/** A stand-in project that records what it received. */
async function project(answer: (rpc: Rpc) => unknown) {
  const seen: { body: string; auth?: string }[] = [];
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    seen.push({ body, auth: req.headers.authorization });
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(answer(JSON.parse(body))));
  });
  return { url: await listen(server), seen, close: () => server.close() };
}

async function setup(uzaro: (rpc: Rpc) => unknown, imego: (rpc: Rpc) => unknown) {
  const [u, i] = [await project(uzaro), await project(imego)];
  const front = createSwitch({ uzaro: u.url, imego: i.url });
  const url = await listen(front);
  const call = async (rpc: Rpc): Promise<Answer> => {
    const res = await fetch(url, { method: "POST", headers: { authorization: "Basic abc" }, body: JSON.stringify(rpc) });
    assert.equal(res.status, 200);
    return (await res.json()) as Answer;
  };
  return { u, i, call, close: () => [u, i, front].forEach((s) => s.close()) };
}

test("UZARO sees the public host name, which it checks; IMEGO sees its own", async (t) => {
  const hosts: Record<string, string | undefined> = {};
  const echo = (name: string) =>
    http.createServer((req, res) => {
      hosts[name] = req.headers.host;
      req.resume().on("end", () => res.end('{"result":{}}'));
    });
  const servers = [echo("uzaro"), echo("imego")];
  const [uzaro, imego] = await Promise.all(servers.map(listen));
  const front = createSwitch({ uzaro, imego });
  t.after(() => [...servers, front].forEach((s) => (s.close(), s.closeAllConnections())));
  const { port } = new URL(await listen(front));
  for (const order_id of ["x", "imego-u1"]) {
    await new Promise((resolve, reject) => {
      const req = http.request({ port, host: "127.0.0.1", method: "POST", headers: { host: "uzaromessenger.uz" } }, (res) => res.resume().on("end", resolve));
      req.on("error", reject).end(JSON.stringify({ method: "CheckPerformTransaction", params: { account: { order_id } } }));
    });
  }
  assert.equal(hosts.uzaro, "uzaromessenger.uz");
  assert.equal(hosts.imego, new URL(imego).host);
});

const from = (name: string) => () => ({ result: { from: name } });
const notFound = () => ({ error: { code: -31003 } });

test("UZARO orders reach only UZARO, unchanged; imego- accounts reach only IMEGO", async () => {
  const s = await setup(from("uzaro"), from("imego"));
  const rpc = { method: "CreateTransaction", params: { id: "a", account: { order_id: "0f8fad5b-d9cb-469f-a165-70867728950e" } } };
  assert.equal((await s.call(rpc)).result?.from, "uzaro");
  assert.deepEqual(s.u.seen, [{ body: JSON.stringify(rpc), auth: "Basic abc" }]);
  assert.equal(s.i.seen.length, 0);

  assert.equal((await s.call({ method: "CreateTransaction", params: { id: "b", account: { order_id: "imego-u1" } } })).result?.from, "imego");
  assert.equal(s.u.seen.length, 1);
  s.close();
});

test("a transaction UZARO does not know is looked up in IMEGO; a refused key is not", async () => {
  const s = await setup((rpc) => (rpc.params.id === "mine" ? { result: { from: "uzaro" } } : rpc.params.id === "bad" ? { error: { code: -32504 } } : notFound()), from("imego"));
  assert.equal((await s.call({ method: "PerformTransaction", params: { id: "mine" } })).result?.from, "uzaro");
  assert.equal((await s.call({ method: "PerformTransaction", params: { id: "bad" } })).error?.code, -32504);
  assert.equal(s.i.seen.length, 0);
  assert.equal((await s.call({ method: "PerformTransaction", params: { id: "other" } })).result?.from, "imego");
  s.close();
});

test("the statement joins both projects in time order", async () => {
  const s = await setup(
    () => ({ result: { transactions: [{ id: "u1", time: 1 }, { id: "u3", time: 3 }] } }),
    () => ({ result: { transactions: [{ id: "i2", time: 2 }] } }),
  );
  const { result } = await s.call({ method: "GetStatement", params: { from: 0, to: 9 } });
  assert.deepEqual(result?.transactions?.map((t) => t.id), ["u1", "i2", "u3"]);
  s.close();
});

test("with IMEGO down UZARO still works and an IMEGO payment is retried, not lost", async () => {
  const s = await setup((rpc) => (rpc.params.id === "mine" ? { result: { from: "uzaro" } } : notFound()), from("imego"));
  s.i.close();
  assert.equal((await s.call({ method: "PerformTransaction", params: { id: "mine" } })).result?.from, "uzaro");
  assert.equal((await s.call({ method: "PerformTransaction", params: { id: "other" } })).error?.code, -32400);
  s.close();
});

test("the checkout link carries the account the switch routes to IMEGO", () => {
  const link = paymeCheckoutUrl("u1", 5_000, "https://x/wallet");
  assert.match(Buffer.from(link.split("/").pop()!, "base64").toString(), /;ac\.order_id=imego-u1;a=500000;/);
});
