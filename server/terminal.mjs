import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  HOST_FILE,
  HOST_PROTOCOL,
  hostVersion,
  inherited,
  loadPty,
  MAX_MESSAGE,
  shells as found
} from "./pty.mjs";
import { readJson, stateDir } from "./state.mjs";

const START_TIMEOUT_MS = 8000;
const STOP_TIMEOUT_MS = 3000;
const PING_TIMEOUT_MS = 2000;

/** 셸은 터미널 호스트(`pty-host.mjs`)가 붙잡는다. 서버는 화면과 호스트 사이를 잇기만 해서 새로 떠도 셸이 남는다 */
async function load() {
  if ((await loadPty()) === null) {
    console.warn("터미널 없음");
    return null;
  }
  const { WebSocket, WebSocketServer } = await import("ws");
  return { WebSocket, sockets: new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE }) };
}

const parts = await load();
const shells = parts === null ? [] : found;

/** 창에서 터미널을 쓸 수 없으면 `undefined` */
export function terminalInfo() {
  if (shells.length === 0 || readJson("config.json", {}).terminal === false) {
    return undefined;
  }
  return {
    shells: shells.map(({ id, name }) => ({ id, name })),
    ...(process.platform === "win32" && { windowsBuild: Number(os.release().split(".")[2]) })
  };
}

async function call(host, method, route, body) {
  const response = await fetch(`http://127.0.0.1:${host.port}${route}`, {
    method,
    headers: { "x-pty-token": host.token, "content-type": "application/json" },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(START_TIMEOUT_MS)
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error);
  }
  return result;
}

/** 떠 있는 호스트의 주소와 상태. 없으면 `null` */
async function findHost() {
  const host = readJson(HOST_FILE, null);
  if (host === null || host.protocol !== HOST_PROTOCOL) {
    return null;
  }
  try {
    const response = await fetch(`http://127.0.0.1:${host.port}/ping`, {
      headers: { "x-pty-token": host.token },
      signal: AbortSignal.timeout(PING_TIMEOUT_MS)
    });
    return response.ok ? { ...host, ...(await response.json()) } : null;
  } catch {
    return null;
  }
}

async function until(check, limit) {
  const deadline = Date.now() + limit;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) {
      return result;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
}

async function startHost() {
  mkdirSync(stateDir, { recursive: true });
  const log = openSync(path.join(stateDir, "pty-host.log"), "w");
  spawn(process.execPath, [fileURLToPath(new URL("./pty-host.mjs", import.meta.url))], {
    detached: true,
    stdio: ["ignore", log, log],
    windowsHide: true,
    env: inherited
  }).unref();
  closeSync(log);
  const host = await until(findHost, START_TIMEOUT_MS);
  if (host === null) {
    throw new Error(`pty-host: ${path.join(stateDir, "pty-host.log")}`);
  }
  return host;
}

let starting = null;

/** 옛 코드로 뜬 호스트는 붙잡은 셸이 없을 때만 새로 띄운다 */
function ensureHost() {
  starting ??= (async () => {
    const host = await findHost();
    if (host !== null && (host.version === hostVersion() || host.sessions > 0)) {
      return host;
    }
    if (host !== null) {
      const { quit } = await call(host, "POST", "/quit");
      if (!quit) {
        return host;
      }
      await until(async () => (await findHost()) === null, STOP_TIMEOUT_MS);
    }
    return startHost();
  })().finally(() => {
    starting = null;
  });
  return starting;
}

const pick = ({ repo, shell, cols, rows, run, label, claude }) => ({
  repo,
  shell,
  cols,
  rows,
  run,
  label,
  claude
});

/** 화면의 소켓과 호스트의 소켓을 그대로 잇는다. 한쪽이 닫히면 다른 쪽도 닫는다 */
function pipe(client, upstream) {
  const early = [];
  client.on("message", (data, binary) => {
    if (upstream.readyState === parts.WebSocket.OPEN) {
      upstream.send(data, { binary });
    } else {
      early.push([data, binary]);
    }
  });
  upstream.on("open", () => early.splice(0).forEach(([data, binary]) => upstream.send(data, { binary })));
  upstream.on("message", (data, binary) => {
    if (client.readyState === parts.WebSocket.OPEN) {
      client.send(data, { binary });
    }
  });
  upstream.on("close", () => client.close());
  upstream.on("error", () => client.close());
  client.on("close", () => upstream.close());
  client.on("error", () => client.terminate());
}

async function connect(root, options, client, env) {
  const host = options.id ? await findHost() : await ensureHost();
  if (host === null) {
    client.send(JSON.stringify({ type: "gone" }));
    client.close();
    return;
  }
  const id = options.id ?? (await call(host, "POST", "/start", { root, ...pick(options), env })).id;
  const address = `ws://127.0.0.1:${host.port}/attach?${new URLSearchParams({ id, root })}`;
  pipe(
    client,
    new parts.WebSocket(address, { headers: { "x-pty-token": host.token }, maxPayload: MAX_MESSAGE })
  );
}

/** `id` 가 있으면 떠 있는 셸에 잇고, 없으면 새로 띄운다. `env` 는 새로 띄우는 셸에 더할 환경변수다. */
export function acceptTerminal(root, options, request, socket, head, env) {
  parts.sockets.handleUpgrade(request, socket, head, (client) => {
    connect(root, options, client, env).catch((error) => {
      client.send(JSON.stringify({ type: "failed", error: error.message }));
      client.close();
    });
  });
}

/** 셸을 띄울 수 없는 까닭을 화면에 보이고 닫는다 */
export function refuseTerminal(request, socket, head, error) {
  parts.sockets.handleUpgrade(request, socket, head, (client) => {
    client.send(JSON.stringify({ type: "failed", error }));
    client.close();
  });
}

export async function listTerminals(root) {
  const host = await findHost();
  const all = host === null ? [] : await call(host, "GET", "/list").catch(() => []);
  return all
    .filter((session) => session.root === root)
    .map(({ id, repo, shell, label, claude }) => ({ id, repo, shell, label, claude }));
}