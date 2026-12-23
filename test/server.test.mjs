// Runs the built server over stdio against a local HTTP server standing in for the Prowl API.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const seen = [];
let reply;
let api;
let client;

before(async () => {
  api = createServer((req, res) => {
    seen.push(req.url);
    reply(res);
  });
  await new Promise((done) => api.listen(0, "127.0.0.1", done));
  client = new Client({ name: "test", version: "0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../dist/index.js", import.meta.url))],
      env: { PATH: process.env.PATH, PROWL_BASE_URL: `http://127.0.0.1:${api.address().port}/base/` },
    }),
  );
});

after(async () => {
  await client.close();
  api.closeAllConnections();
  api.close();
});

const search = () => client.callTool({ name: "prowl_discover", arguments: { q: "mail" } });
const guide = () => client.readResource({ uri: "prowl://llms.txt" });

test("reports the package version", () => {
  assert.equal(client.getServerVersion().version, pkg.version);
});

test("keeps the path prefix of PROWL_BASE_URL", async () => {
  reply = (res) => res.end("{}");
  seen.length = 0;
  await search();
  await guide();
  assert.equal(seen.length, 2);
  assert.match(seen[0], /^\/base\/v1\/discover\?/);
  assert.equal(seen[1], "/base/llms.txt");
});

test("an HTTP error is an error, not content", async () => {
  reply = (res) => {
    res.statusCode = 503;
    res.end("down for maintenance");
  };
  await assert.rejects(guide(), /Prowl API 503/);
  const result = await search();
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /Prowl API 503/);
});

test("gives up on an API that never finishes answering", { timeout: 25_000 }, async () => {
  reply = (res) => res.write("{"); // headers and one byte, then silence
  const [tool] = await Promise.all([search(), assert.rejects(guide(), /did not answer within 15s/)]);
  assert.equal(tool.isError, true);
  assert.match(tool.content[0].text, /did not answer within 15s/);
});
