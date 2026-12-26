import { randomBytes, timingSafeEqual } from "node:crypto";
import { once } from "node:events";
import { watch } from "node:fs";
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import { browsers } from "./browser.mjs";
import {
  claudeErase,
  claudeExternal,
  claudeFolder,
  claudeIndex,
  claudeKeepDays,
  claudeEnv,
  claudeLaunch,
  claudeMark,
  claudeRename,
  claudeRestore,
  claudeTrash,
  keepPinnedSessions,
  watchClaude
} from "./claude.mjs";
import { findRepos, readConflict, readUntracked, runGit, writeConflict } from "./git.mjs";
import { t } from "./l10n.mjs";
import { codeVersion, readJson, writeJson } from "./state.mjs";
import {
  acceptTerminal,
  closeTerminals,
  listTerminals,
  refuseTerminal,
  terminalInfo
} from "./terminal.mjs";
import { openCompare, openSource, sweepCompare, tools } from "./tools.mjs";
import { placeNext, placeNow, windowInfo } from "./window.mjs";

const IDLE_EXIT_MS = 10 * 60_000;
const REFRESH_DELAY_MS = 300;
const MAX_BODY = 32 * 1024 * 1024;
const WINDOW_KEYS = ["windowPlace", "windowMonitor", "windowSize"];
const GIT_DATA = /^(HEAD|config|index|packed-refs|[A-Z_]+_HEAD|refs(\/.*)?)$/;
/** Claude 세션 화면의 자리. 폴더 경로와 겹치지 않는 이름이다 */
const CLAUDE = "~claude";
const CLAUDE_PATHS = ["/claude"];
const KEEP_CHECK_MS = 24 * 60 * 60_000;

/** 윈도우가 저장소 안의 `git.exe` 를 먼저 실행하지 않게 한다. 자식의 `env` 에 넣으면 듣지 않는다. */
process.env.NoDefaultCurrentDirectoryInExePath = "1";

const version = codeVersion();
const token = randomBytes(32).toString("hex");
const page = new URL("../dist/git-graph.html", import.meta.url);
const claudePage = new URL("../dist/claude-sessions.html", import.meta.url);
const terminalScript = new URL("../dist/terminal.js", import.meta.url);

/** 열어 둔 폴더 → 그 폴더에서 찾은 저장소와 접속한 화면 */
const roots = new Map();
let origin = "";
const startedAt = Date.now();

const normalize = (directory) => path.resolve(directory).replaceAll("\\", "/");

async function openRoot(directory) {
  const key = normalize(directory);
  const root = roots.get(key) ?? {
    path: key,
    repos: [],
    clients: new Set(),
    watchers: [],
    idleSince: 0
  };
  root.idleSince = Date.now();
  roots.set(key, root);
  await scan(root);
  return root;
}

function openClaudeRoot() {
  const root = roots.get(CLAUDE) ?? {
    path: CLAUDE,
    claude: true,
    repos: [],
    clients: new Set(),
    watchers: [],
    idleSince: 0
  };
  root.idleSince = Date.now();
  roots.set(CLAUDE, root);
  return root;
}

async function scan(root) {
  const depth = readJson("config.json", {}).maxDepthOfRepoSearch ?? 2;
  root.repos = await findRepos(root.path, depth);
  if (root.clients.size > 0) {
    startWatch(root);
  }
}

function send(root, event) {
  for (const client of root.clients) {
    client.write(`data: ${JSON.stringify(event)}\n\n`);
  }
}

function stopWatch(root) {
  root.watchers.forEach((watcher) => watcher.close());
  root.watchers = [];
}

function startWatch(root) {
  stopWatch(root);
  if (root.claude) {
    root.watchers = watchClaude(() => send(root, { event: "claude.updated" }));
    return;
  }
  for (const repo of root.repos) {
    let timer;
    const notify = (_, file) => {
      const name = String(file ?? "").replaceAll("\\", "/");
      if (name === ".git" || (name.startsWith(".git/") && !GIT_DATA.test(name.slice(5)))) {
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(() => send(root, { event: "repo.updated", path: repo }), REFRESH_DELAY_MS);
    };
    try {
      const watcher = watch(repo, { recursive: true }, notify);
      watcher.on("error", () => watcher.close());
      root.watchers.push(watcher);
    } catch {
      console.warn("감시 실패");
    }
  }
}

/** 앱에서 띄우면 언어 설정이 없어 맥의 pbcopy 가 한글을 깨뜨린다. */
const clipboardEnv = { ...process.env, ...(process.platform === "darwin" && { LC_ALL: "en_US.UTF-8" }) };

function pasteText() {
  const [command, args] =
    process.platform === "win32"
      ? ["powershell.exe", ["-NoProfile", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8; [Console]::Out.Write((Get-Clipboard -Raw))"]]
      : process.platform === "darwin"
        ? ["pbpaste", []]
        : ["xclip", ["-selection", "clipboard", "-o"]];
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      windowsHide: true,
      env: clipboardEnv,
      stdio: ["ignore", "pipe", "ignore"]
    });
    const chunks = [];
    child.stdout.on("data", (chunk) => chunks.push(chunk));
    child.on("error", () => resolve(""));
    child.on("close", () => resolve(Buffer.concat(chunks).toString("utf8").replace(/^\uFEFF/, "")));
  });
}

function copyText(text) {
  const [command, args] =
    process.platform === "win32"
      ? ["powershell.exe", ["-NoProfile", "-Command", "[Console]::InputEncoding=[Text.Encoding]::UTF8; Set-Clipboard ([Console]::In.ReadToEnd())"]]
      : process.platform === "darwin"
        ? ["pbcopy", []]
        : ["xclip", ["-selection", "clipboard"]];
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      windowsHide: true,
      env: clipboardEnv,
      stdio: ["pipe", "ignore", "ignore"]
    });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
    child.stdin.end(text);
  });
}

function repoOf(root, repo) {
  if (!root.repos.includes(repo)) {
    throw new Error(t("unknownRepo"));
  }
  return repo;
}

/** 이미 떠 있는 이 서버에 붙어 창을 연다 */
function openClaudeWindow() {
  const entry = fileURLToPath(new URL("./cli.mjs", import.meta.url));
  spawn(process.execPath, [entry, "claude"], {
    detached: true,
    stdio: "ignore",
    windowsHide: true
  }).unref();
  return true;
}

const methods = {
  init(root) {
    const { theme, browser: _b, editor: _e, maxDepthOfRepoSearch: _d, ...config } = readJson("config.json", {});
    return {
      config,
      theme: theme ?? "auto",
      repoStates: readJson("repos.json", {}),
      preferences: readJson("preferences.json", {}),
      initTarget: root.path,
      canOpenFile: true,
      claude: true,
      scm: true,
      appearance: true,
      tools: tools().map(({ id, name }) => ({ id, name })),
      terminal: terminalInfo(),
      window: windowInfo(),
      browsers: browsers().map(({ id, name }) => ({ id, name }))
    };
  },
  async repos(root) {
    await scan(root);
    return root.repos.map((repo) => ({ name: path.basename(repo), path: repo }));
  },
  git(root, { repo, args }) {
    const initializing = args?.length === 1 && args[0] === "init" && repo === root.path;
    return runGit(initializing ? repo : repoOf(root, repo), args);
  },
  readConflict: (root, params) => readConflict(repoOf(root, params.repo), params.path),
  writeConflict: (root, params) =>
    writeConflict(repoOf(root, params.repo), params.path, params.content),
  readUntracked: (root, params) => readUntracked(repoOf(root, params.repo), params.path),
  openFile: (root, { repo, path: file, tool }) => openSource(repoOf(root, repo), file, tool),
  openDiff: (root, { repo, file, tool }) => openCompare(repoOf(root, repo), file, tool),
  copy: (_, text) => copyText(String(text)),
  paste: () => pasteText(),
  terminals: (root) => listTerminals(root.path),
  openClaude: () => openClaudeWindow(),
  saveState(root, { repo, state }) {
    writeJson("repos.json", { ...readJson("repos.json", {}), [repoOf(root, repo)]: state });
    return true;
  },
  savePreferences(root, values) {
    const saved = { ...readJson("preferences.json", {}), ...values };
    writeJson("preferences.json", saved);
    if (WINDOW_KEYS.some((key) => Object.hasOwn(values, key))) {
      placeNow(root.window, saved);
    }
    for (const open of roots.values()) {
      send(open, { event: "preferences", values });
    }
    return true;
  }
};

const claudeMethods = {
  init: methods.init,
  copy: methods.copy,
  paste: methods.paste,
  terminals: methods.terminals,
  savePreferences: methods.savePreferences,
  index: (root) =>
    claudeIndex((done, total) => send(root, { event: "claude.progress", done, total })),
  trash: (_, params) => claudeTrash(params),
  restore: (_, params) => claudeRestore(params),
  erase: (_, params) => claudeErase(params),
  rename: (_, params) => claudeRename(params),
  mark: (_, params) => claudeMark(params),
  keepDays: (_, params) => claudeKeepDays(params),
  external: (_, params) => claudeExternal(params),
  folder: (_, params) => claudeFolder(params)
};

function isToken(value) {
  const given = Buffer.from(String(value ?? ""));
  const expected = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) {
      throw new Error(t("requestTooLarge"));
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function reply(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function subscribe(request, response, root) {
  response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
  response.write(": ok\n\n");
  root.clients.add(response);
  startWatch(root);
  request.on("close", () => {
    root.clients.delete(response);
    if (root.clients.size === 0) {
      stopWatch(root);
      root.idleSince = Date.now();
    }
  });
}

async function handle(request, response) {
  const url = new URL(request.url, origin);
  const sameOrigin = !request.headers.origin || request.headers.origin === origin;
  if (`http://${request.headers.host}` !== origin || !sameOrigin) {
    return reply(response, 403, { error: t("originDenied") });
  }

  if (request.method === "GET" && /^\/\d?$/.test(url.pathname)) {
    response.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer"
    });
    return response.end(await readFile(page));
  }
  if (request.method === "GET" && CLAUDE_PATHS.includes(url.pathname)) {
    response.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer"
    });
    return response.end(await readFile(claudePage));
  }
  if (request.method === "GET" && url.pathname === "/terminal.js") {
    response.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" });
    return response.end(await readFile(terminalScript));
  }

  if (!isToken(request.headers["x-git-graph-token"] ?? url.searchParams.get("token"))) {
    return reply(response, 401, { error: t("expired") });
  }

  if (request.method === "GET" && url.pathname === "/events") {
    const root = roots.get(url.searchParams.get("root"));
    return root ? subscribe(request, response, root) : reply(response, 404, { error: t("unknownFolder") });
  }
  if (request.method === "POST" && url.pathname === "/open") {
    const { directory, claude } = await readBody(request);
    const root = claude === true ? openClaudeRoot() : await openRoot(directory);
    return reply(response, 200, { root: root.path, connected: root.clients.size > 0 });
  }
  if (request.method === "POST" && url.pathname === "/window") {
    const { root: key, browser } = await readBody(request);
    const root = roots.get(key);
    if (!root) {
      return reply(response, 404, { error: t("unknownFolder") });
    }
    const found = (window) => {
      root.window = window;
    };
    const paths = root.claude ? CLAUDE_PATHS : undefined;
    const chosen = placeNext(readJson("preferences.json", {}), browser, found, paths);
    return reply(response, 200, { path: chosen });
  }
  if (request.method === "POST" && url.pathname === "/rpc") {
    const { root: key, method, params } = await readBody(request);
    const root = roots.get(key);
    const known = root?.claude ? claudeMethods : methods;
    if (!root || !Object.hasOwn(known, method)) {
      return reply(response, 404, { error: t("unknownRequest") });
    }
    return reply(response, 200, { result: await known[method](root, params) });
  }
  return reply(response, 404, { error: t("unknownRequest") });
}

function onRequest(request, response) {
  handle(request, response).catch((error) => {
    if (!response.headersSent) {
      reply(response, 500, { error: error.message });
    }
  });
}

/** 셸을 여는 길이라 출처와 토큰이 모두 맞아야 한다. */
function onUpgrade(request, socket, head) {
  const { pathname, searchParams } = new URL(URL.canParse(request.url, origin) ? request.url : "/", origin);
  const { token: given, root: key, ...options } = Object.fromEntries(searchParams);
  const root = roots.get(key);
  const allowed =
    `http://${request.headers.host}` === origin &&
    request.headers.origin === origin &&
    pathname === "/terminal" &&
    isToken(given) &&
    root !== undefined &&
    (options.id !== undefined || root.claude === true || root.repos.includes(options.repo)) &&
    terminalInfo() !== undefined;
  if (!allowed) {
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
  } else if (options.id === undefined && root.claude) {
    // 화면이 고르는 것은 세션과 새 세션의 폴더뿐이다. 명령은 여기서 정한다
    claudeLaunch(options).then(
      (launch) => acceptTerminal(root.path, { ...options, ...launch }, request, socket, head, claudeEnv()),
      (error) => refuseTerminal(request, socket, head, error.message)
    );
  } else {
    acceptTerminal(root.path, options, request, socket, head);
  }
}

async function listenAt(port, address) {
  const server = http.createServer(onRequest).on("upgrade", onUpgrade).listen(port, address);
  await once(server, "listening");
  return server;
}

/** `localhost` 는 두 주소 어느 쪽으로도 올 수 있어 같은 포트를 모두 잡는다. IPv6 를 끈 PC 는 하나만 쓴다. */
async function listen() {
  const server = await listenAt(0, "127.0.0.1");
  const { port } = server.address();
  try {
    await listenAt(port, "::1");
  } catch (error) {
    if (["EADDRINUSE", "EACCES"].includes(error.code)) {
      server.close();
      return listen();
    }
  }
  return port;
}

const port = await listen();
void sweepCompare();
const keepPinned = () => void keepPinnedSessions().catch(() => console.warn("보관 실패"));
keepPinned();
setInterval(keepPinned, KEEP_CHECK_MS).unref();
/** 브라우저는 주소에 점이 있으면 창의 자리를 기억하지 못한다 */
origin = `http://localhost:${port}`;
writeJson("server.json", { origin, token, pid: process.pid, version });
console.log("시작", port);

setInterval(() => {
  const isIdle = (since) => Date.now() - since > IDLE_EXIT_MS;
  const all = [...roots.values()];
  const idle = all.filter((root) => root.clients.size === 0 && isIdle(root.idleSince));
  idle.forEach((root) => closeTerminals(root.path));
  if (idle.length === all.length && isIdle(startedAt)) {
    setTimeout(() => process.exit(0), 1000);
  }
}, 30_000);