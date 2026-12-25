#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chosenBrowser } from "./browser.mjs";
import { t } from "./l10n.mjs";
import { codeVersion, readJson, stateDir } from "./state.mjs";

const START_TIMEOUT_MS = 8000;

async function post(route, body) {
  const { origin, token, version } = readJson("server.json", {});
  if (!origin || version !== codeVersion()) {
    return null;
  }
  try {
    const response = await fetch(origin + route, {
      method: "POST",
      headers: { "content-type": "application/json", "x-git-graph-token": token },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000)
    });
    return response.ok ? { ...(await response.json()), origin, token } : null;
  } catch {
    return null;
  }
}

/** `target` 은 `{ directory }` 이거나 Claude 세션 화면을 뜻하는 `{ claude: true }` */
async function connect(target) {
  const running = await post("/open", target);
  if (running) {
    return running;
  }
  const entry = fileURLToPath(new URL("./server.mjs", import.meta.url));
  mkdirSync(stateDir, { recursive: true });
  const log = openSync(path.join(stateDir, "server.log"), "w");
  spawn(process.execPath, [entry], {
    detached: true,
    stdio: ["ignore", log, log],
    windowsHide: true
  }).unref();

  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const started = await post("/open", target);
    if (started) {
      return started;
    }
  }
  throw new Error(t("startFailed", path.join(stateDir, "server.log")));
}

function focusWindow(title) {
  if (process.platform !== "win32") {
    return false;
  }
  const script = "exit [int](-not (New-Object -ComObject WScript.Shell).AppActivate($env:GIT_GRAPH_TITLE))";
  const { status } = spawnSync("powershell.exe", ["-NoProfile", "-Command", script], {
    env: { ...process.env, GIT_GRAPH_TITLE: title },
    windowsHide: true
  });
  return status === 0;
}

const [first, second] = process.argv.slice(2);
const named = ["open", "url", "claude"].includes(first);
const claude = first === "claude";
const command = claude ? (second === "url" ? "url" : "open") : named ? first : "open";
const directory = path.resolve((named ? second : first) ?? ".");

if (!claude && (!existsSync(directory) || !statSync(directory).isDirectory())) {
  console.error(t("usage"));
  process.exit(1);
}

// `git graph` 로 부르면 git 이 넘긴 값이, 폴더를 옮기지 않으면 부른 폴더가 서버에 붙잡힌다.
for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_EXEC_PATH"]) {
  delete process.env[name];
}
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

const { origin, token, root, connected } = await connect(claude ? { claude: true } : { directory });
const urlAt = (page) => `${origin}${page}#${new URLSearchParams({ token, root })}`;
const browser = chosenBrowser();
const home = claude ? "/claude" : "/";
const title = claude ? "Claude Sessions" : `Git Graph - ${path.basename(root)}`;

if (command === "url" || browser === undefined) {
  if (command === "open") {
    console.error(t("noBrowser"));
  }
  console.log(urlAt(home));
} else if (!connected || !focusWindow(title)) {
  const placed = await post("/window", { root, browser: browser.id });
  spawn(browser.file, [`--app=${urlAt(placed?.path ?? home)}`], { detached: true, stdio: "ignore" }).unref();
}