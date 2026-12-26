import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { once } from "node:events";
import { rmSync } from "node:fs";
import http from "node:http";
import path from "node:path";

import { WebSocketServer } from "ws";

import {
  HOST_FILE,
  HOST_PROTOCOL,
  hostVersion,
  loadPty,
  MAX_MESSAGE,
  runArgs,
  shellEnv,
  shells
} from "./pty.mjs";
import { speedUp, watchChildren } from "./speed.mjs";
import { readJson, stateDir, writeJson } from "./state.mjs";

/** 잘게 나오는 출력을 모아 보내는 시간 */
const GATHER_MS = 5;
const KEEP = 1_000_000;
/** 화면이 아직 그리지 못한 글자 수. 넘으면 셸 출력을 멈췄다가 줄어들면 잇는다. */
const PAUSE_AT = 200_000;
const RESUME_AT = 20_000;
/** 붙은 화면이 없는 셸과 셸이 없는 호스트는 이만큼 지나면 끝난다 */
const IDLE_MS = 10 * 60_000;
const CHECK_MS = 30_000;
const MAX_BODY = 1024 * 1024;

const spawn = await loadPty();
const version = hostVersion();
const token = randomBytes(32).toString("hex");

/** id → 셸 하나. 서버가 새로 떠도 남아 있다가 다시 이어진다. */
const sessions = new Map();
let emptySince = Date.now();

const send = (session, message) => session.socket?.send(JSON.stringify(message));

function keep(session, data) {
  session.output.push(data);
  session.size += data.length;
  while (session.size - session.output[0].length > KEEP) {
    const { length } = session.output.shift();
    session.size -= length;
    session.sizes.forEach((entry) => (entry.at = Math.max(entry.at - length, 0)));
  }
  while (session.sizes[1]?.at === 0) {
    session.sizes.shift();
  }
}

function flush(session) {
  clearTimeout(session.timer);
  session.timer = null;
  const data = session.pending.join("");
  session.pending = [];
  if (session.socket !== null && data !== "") {
    send(session, { type: "data", data });
    setWaiting(session, session.waiting + data.length);
  }
}

function setWaiting(session, waiting) {
  session.waiting = Math.max(waiting, 0);
  if (!session.paused && session.waiting > PAUSE_AT) {
    session.paused = true;
    session.pty.pause();
  } else if (session.paused && session.waiting < RESUME_AT) {
    session.paused = false;
    session.pty.resume();
  }
}

const size = (value, fallback) => {
  const number = Math.trunc(Number(value));
  return number >= 2 && number <= 1000 ? number : fallback;
};

function start({ root, repo, shell, cols, rows, run, label, claude, env }) {
  const chosen = shells.find((entry) => entry.id === shell) ?? shells[0];
  const { id, file, args } = chosen;
  const pty = spawn(file, run === undefined ? args : runArgs(chosen, run), {
    name: "xterm-256color",
    cols: size(cols, 80),
    rows: size(rows, 24),
    cwd: path.resolve(repo),
    env: { ...shellEnv(), ...env }
  });
  const session = {
    id: randomUUID(),
    root,
    repo,
    shell: id,
    label,
    claude,
    pty,
    output: [],
    size: 0,
    /** 남겨 둔 출력의 몇 번째 글자부터 어떤 크기로 나왔는지 */
    sizes: [{ at: 0, cols: pty.cols, rows: pty.rows }],
    waiting: 0,
    paused: false,
    pending: [],
    timer: null,
    socket: null,
    detachedAt: Date.now()
  };
  sessions.set(session.id, session);
  speedUp(pty.pid);
  watchChildren(true);

  pty.onData((data) => {
    keep(session, data);
    if (session.socket !== null) {
      session.pending.push(data);
      session.timer ??= setTimeout(flush, GATHER_MS, session);
    }
  });
  pty.onExit(({ exitCode }) => {
    sessions.delete(session.id);
    watchChildren(sessions.size > 0);
    emptySince = Date.now();
    flush(session);
    send(session, { type: "exit", code: exitCode });
    session.socket?.close();
  });
  return session;
}

/** 앞서 나온 출력을 먼저 보내고 알린다. 화면은 이 소식을 받은 뒤에 크기를 바꾼다 */
function resize(session, cols, rows) {
  const { pty, sizes } = session;
  if (cols === pty.cols && rows === pty.rows) {
    return;
  }
  flush(session);
  pty.resize(cols, rows);
  if (sizes.at(-1).at === session.size) {
    sizes.pop();
  }
  sizes.push({ at: session.size, cols, rows });
  send(session, { type: "size", cols, rows });
}

/** 멈춰 둔 셸은 끝나지 않을 수 있어 먼저 잇는다. */
function kill(session) {
  setWaiting(session, 0);
  session.pty.kill();
}

function onMessage(session, message) {
  switch (message.type) {
    case "input":
      return session.pty.write(String(message.data));
    case "resize":
      return resize(
        session,
        size(message.cols, session.pty.cols),
        size(message.rows, session.pty.rows)
      );
    case "ack":
      return setWaiting(session, session.waiting - Number(message.count));
    case "kill":
      return kill(session);
  }
}

function attach(session, socket) {
  if (session.socket !== null) {
    send(session, { type: "moved" });
    session.socket.close();
  }
  session.socket = socket;
  session.pending = [];
  setWaiting(session, 0);
  send(session, {
    type: "ready",
    id: session.id,
    replay: session.output.join(""),
    sizes: session.sizes
  });

  socket.on("message", (data) => {
    if (session.socket === socket && sessions.has(session.id)) {
      try {
        onMessage(session, JSON.parse(data.toString()));
      } catch (error) {
        console.warn("터미널 요청 실패", error.message);
      }
    }
  });
  socket.on("close", () => {
    if (session.socket === socket) {
      session.socket = null;
      session.detachedAt = Date.now();
      setWaiting(session, 0);
    }
  });
  socket.on("error", () => socket.terminate());
}

function closeAll(root) {
  const chosen = [...sessions.values()].filter((session) => root === undefined || session.root === root);
  chosen.forEach(kill);
  return chosen.length;
}

function shutdown() {
  if (readJson(HOST_FILE, null)?.pid === process.pid) {
    rmSync(path.join(stateDir, HOST_FILE), { force: true });
  }
  process.exit(0);
}

function isToken(value) {
  const given = Buffer.from(String(value ?? ""));
  const expected = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** 서버만 받는다. 브라우저가 보낸 요청에는 출처가 붙는다 */
const allowed = (request) =>
  request.headers.origin === undefined && isToken(request.headers["x-pty-token"]);

async function readBody(request) {
  const chunks = [];
  let total = 0;
  for await (const chunk of request) {
    total += chunk.length;
    if (total > MAX_BODY) {
      throw new Error("too large");
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function reply(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function handle(request, response) {
  const route = `${request.method} ${new URL(request.url, "http://127.0.0.1").pathname}`;
  if (!allowed(request)) {
    return reply(response, 403, { error: "denied" });
  }
  switch (route) {
    case "GET /ping":
      return reply(response, 200, { pid: process.pid, version, sessions: sessions.size });
    case "GET /list":
      return reply(
        response,
        200,
        [...sessions.values()].map(({ id, root, repo, shell, label, claude }) => ({
          id,
          root,
          repo,
          shell,
          label,
          claude
        }))
      );
    case "POST /start":
      return reply(response, 200, { id: start(await readBody(request)).id });
    case "POST /close":
      return reply(response, 200, { closed: closeAll((await readBody(request)).root) });
    case "POST /quit":
      if (sessions.size > 0) {
        return reply(response, 200, { quit: false });
      }
      response.on("finish", shutdown);
      return reply(response, 200, { quit: true });
    default:
      return reply(response, 404, { error: "unknown" });
  }
}

function onRequest(request, response) {
  handle(request, response).catch((error) => {
    if (!response.headersSent) {
      reply(response, 500, { error: error.message });
    }
  });
}

const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE });

function onUpgrade(request, socket, head) {
  const { pathname, searchParams } = new URL(request.url, "http://127.0.0.1");
  if (!allowed(request) || pathname !== "/attach") {
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    return;
  }
  sockets.handleUpgrade(request, socket, head, (client) => {
    const session = sessions.get(searchParams.get("id"));
    if (session === undefined || session.root !== searchParams.get("root")) {
      client.send(JSON.stringify({ type: "gone" }));
      client.close();
      return;
    }
    attach(session, client);
  });
}

async function isAlive({ port, token: theirs }) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/ping`, {
      headers: { "x-pty-token": theirs },
      signal: AbortSignal.timeout(1500)
    });
    return response.ok;
  } catch {
    return false;
  }
}

if (spawn === null) {
  console.warn("터미널 없음");
  process.exit(1);
}
const other = readJson(HOST_FILE, null);
if (other !== null && other.protocol === HOST_PROTOCOL && (await isAlive(other))) {
  process.exit(0);
}

const server = http.createServer(onRequest).on("upgrade", onUpgrade).listen(0, "127.0.0.1");
await once(server, "listening");
writeJson(HOST_FILE, {
  port: server.address().port,
  token,
  pid: process.pid,
  protocol: HOST_PROTOCOL
});
console.log("호스트", server.address().port);

setInterval(() => {
  const now = Date.now();
  for (const session of sessions.values()) {
    if (session.socket === null && now - session.detachedAt > IDLE_MS) {
      kill(session);
    }
  }
  if (sessions.size === 0 && now - emptySince > IDLE_MS) {
    shutdown();
  }
}, CHECK_MS);