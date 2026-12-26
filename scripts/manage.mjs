import { existsSync, readdirSync, rmSync, rmdirSync } from "node:fs";
import path from "node:path";

import { t } from "../server/l10n.mjs";
import { readJson, stateDir } from "../server/state.mjs";
import { installTool, toolStatus, uninstallTool } from "./intellij.mjs";

/** 뷰어가 만드는 파일. 폴더에 다른 것이 있으면 건드리지 않는다. */
const STATE_FILES = {
  compare: "fileCompare",
  "config.json": "fileConfig",
  "preferences.json": "filePreferences",
  "repos.json": "fileRepos",
  "server.json": "fileServer",
  "server.log": "fileLog",
  "pty-host.json": "fileHost",
  "pty-host.log": "fileHostLog",
  "window.json": "fileWindow",
  "claude-index.json": "fileClaudeIndex",
  "claude-sessions.json": "fileClaudeMarks",
  "claude-trash": "fileClaudeTrash"
};

const labelOf = (name) =>
  STATE_FILES[name] ?? (/^claude-theme-[a-z-]+\.json$/.test(name) ? "fileClaudeTheme" : "fileTemporary");
const isState = (name) => labelOf(name) !== "fileTemporary" || /^\w+\.json\.\d+\.tmp$/.test(name);
const stateFiles = () => (existsSync(stateDir) ? readdirSync(stateDir).filter(isState) : []);

/** `server.json` 의 토큰을 받아 주는 서버만 우리 것으로 본다. pid 는 다른 프로그램이 다시 쓸 수 있다. */
async function runningServer() {
  const { origin, token, pid } = readJson("server.json", {});
  if (!origin) {
    return null;
  }
  try {
    const response = await fetch(`${origin}/ping`, {
      headers: { "x-git-graph-token": token },
      signal: AbortSignal.timeout(3000)
    });
    return response.status === 404 ? pid : null;
  } catch {
    return null;
  }
}

/** 서버가 꺼져도 셸을 붙잡고 남는 터미널 호스트 */
async function runningHost() {
  const { port, token, pid } = readJson("pty-host.json", {});
  if (!port) {
    return null;
  }
  try {
    const response = await fetch(`http://127.0.0.1:${port}/ping`, {
      headers: { "x-pty-token": token },
      signal: AbortSignal.timeout(3000)
    });
    return response.ok ? pid : null;
  } catch {
    return null;
  }
}

function report(results) {
  if (results.length === 0) {
    console.log(t("noIde"));
  }
  for (const { ide, result, failed } of results) {
    console.log(`  ${ide}: ${t(result)}`);
    process.exitCode = failed ? 1 : process.exitCode;
  }
  if (results.some(({ result }) => !["ideKept", "none"].includes(result))) {
    console.log(t("restartIde"));
  }
}

async function status() {
  console.log(t("externalTools"));
  for (const { ide, file, tools } of toolStatus()) {
    if (tools.length === 0) {
      console.log(`  ${ide}: ${t("notRegistered")}`);
    }
    for (const { name, command, exists, shortcut } of tools) {
      console.log(`  ${ide}: "${name}" (${t("shortcut", shortcut ?? t("none"))})`);
      console.log(`    ${t("commandAt", command)}${exists ? "" : ` ${t("commandMissing")}`}`);
      console.log(`    ${t("registeredAt", file)}`);
    }
  }
  const pid = await runningServer();
  console.log(`${t("server")}\n  ${pid === null ? t("serverOff") : t("serverOn", pid)}`);
  console.log(`${t("stateFolder")}\n  ${stateDir}`);
  for (const name of stateFiles()) {
    console.log(`    ${name}  ${t(labelOf(name))}`);
  }
}

async function cleanup() {
  if (!process.argv.includes("--yes")) {
    await status();
    console.log(`\n${t("confirmCleanup")}`);
    return;
  }
  console.log(t("externalTools"));
  report(uninstallTool());

  const pid = await runningServer();
  if (pid !== null) {
    process.kill(pid);
    console.log(`${t("server")}\n  ${t("serverStopped", pid)}`);
  }
  const host = await runningHost();
  if (host !== null) {
    process.kill(host);
    console.log(`  ${t("hostStopped", host)}`);
  }

  const files = stateFiles();
  files.forEach((name) => rmSync(path.join(stateDir, name), { recursive: true }));
  console.log(`${t("stateFolder")}\n  ${t("stateDeleted", files.length)}`);
  if (existsSync(stateDir)) {
    const rest = readdirSync(stateDir);
    if (rest.length === 0) {
      rmdirSync(stateDir);
    } else {
      console.log(`  ${t("stateKept", rest.join(", "))}`);
    }
  }
}

const commands = {
  status,
  install: () => report(installTool()),
  uninstall: () => report(uninstallTool()),
  cleanup
};

const command = commands[process.argv[2]];
if (command === undefined) {
  console.error(t("manageUsage"));
  process.exit(1);
}
await command();