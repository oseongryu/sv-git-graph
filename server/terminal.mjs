import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

import { speedUp, watchChildren } from "./speed.mjs";
import { readJson } from "./state.mjs";

/** 잘게 나오는 출력을 모아 보내는 시간 */
const GATHER_MS = 5;
const KEEP = 1_000_000;
/** 화면이 아직 그리지 못한 글자 수. 넘으면 셸 출력을 멈췄다가 줄어들면 잇는다. */
const PAUSE_AT = 200_000;
const RESUME_AT = 20_000;
const MAX_MESSAGE = 16 * 1024 * 1024;

const WINDOWS = process.platform === "win32";
/** 서버가 저만 쓰려고 바꾸기 전의 값 */
const inherited = { ...process.env };

/** node-pty 1.1.0 은 맥용 `spawn-helper` 를 실행 권한 없이 배포한다. */
async function allowHelper() {
  if (process.platform === "darwin") {
    const folder = path.dirname(createRequire(import.meta.url).resolve("node-pty/package.json"));
    const helper = path.join(folder, `prebuilds/darwin-${process.arch}/spawn-helper`);
    await chmod(helper, 0o755).catch(() => {});
  }
}

async function load() {
  try {
    await allowHelper();
    const [pty, ws] = await Promise.all([import("node-pty"), import("ws")]);
    return {
      spawn: pty.default.spawn,
      sockets: new ws.WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE })
    };
  } catch {
    console.warn("터미널 없음");
    return null;
  }
}

const parts = await load();
const folders = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
const onPath = (name) => folders.map((folder) => path.join(folder, name)).find(existsSync);

function gitBash() {
  let folder = path.dirname(onPath("git.exe") ?? "C:/Program Files/Git/cmd/git.exe");
  while (folder !== path.dirname(folder)) {
    const file = path.join(folder, "bin/bash.exe");
    if (existsSync(file) && existsSync(path.join(folder, "git-bash.exe"))) {
      return file;
    }
    folder = path.dirname(folder);
  }
  return undefined;
}

function findShells() {
  if (!WINDOWS) {
    const file = process.env.SHELL ?? "/bin/bash";
    return [{ id: path.basename(file), name: path.basename(file), file, args: ["-l"] }];
  }
  const system = path.join(process.env.SystemRoot ?? "C:/Windows", "System32");
  return [
    { id: "bash", name: "Git Bash", file: gitBash(), args: ["--login", "-i"] },
    { id: "pwsh", name: "PowerShell 7", file: onPath("pwsh.exe"), args: ["-NoLogo"] },
    {
      id: "powershell",
      name: "PowerShell",
      file: path.join(system, "WindowsPowerShell/v1.0/powershell.exe"),
      args: ["-NoLogo"]
    },
    { id: "cmd", name: "cmd", file: path.join(system, "cmd.exe"), args: [] }
  ].filter(({ file }) => file !== undefined && existsSync(file));
}

const shells = parts === null ? [] : findShells();

/** 서버를 띄운 곳의 것이라 셸에 넘기지 않는다. 뒤쪽은 Claude Code 가 제 자식에게 주는 표식이다 */
const INHERITED_ONLY =
  /^(path|npm_.*|init_cwd|git_graph_target|claudecode|claude_pid|claude_effort|claude_code_(child|session|messaging|starter)_.*|claude_code_(entrypoint|execpath))$/i;

/** nvm 은 서버를 띄울 때 고른 Node 를 PATH 맨 앞에 넣는다. 남기면 폴더별 버전 전환이 안 된다. */
function shellPath() {
  const [first, ...rest] = folders;
  const node = WINDOWS ? "node.exe" : "node";
  const added =
    first !== undefined &&
    path.resolve(first) === path.dirname(process.execPath) &&
    rest.some((folder) => existsSync(path.join(folder, node)));
  return (added ? rest : folders).join(path.delimiter);
}

function shellEnv() {
  const env = Object.fromEntries(
    Object.entries(inherited).filter(
      ([name]) => !INHERITED_ONLY.test(name)
    )
  );
  return {
    ...(process.platform === "darwin" && { LANG: "en_US.UTF-8" }),
    ...env,
    PATH: shellPath(),
    TERM: "xterm-256color",
    COLORTERM: "truecolor",
    TERM_PROGRAM: "sv-git-graph"
  };
}

/** 창에서 터미널을 쓸 수 없으면 `undefined` */
export function terminalInfo() {
  if (shells.length === 0 || readJson("config.json", {}).terminal === false) {
    return undefined;
  }
  return {
    shells: shells.map(({ id, name }) => ({ id, name })),
    ...(WINDOWS && { windowsBuild: Number(os.release().split(".")[2]) })
  };
}

/** id → 셸 하나. 창이 닫혀도 남아 있다가 다시 열면 이어진다. */
const sessions = new Map();

const send = (session, message) => session.socket?.send(JSON.stringify(message));

function keep(session, data) {
  session.output.push(data);
  session.size += data.length;
  while (session.size - session.output[0].length > KEEP) {
    session.size -= session.output.shift().length;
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

/** 셸을 띄우며 명령 하나를 돌리고, 명령이 끝나면 셸이 남는다. `words` 는 따옴표가 필요 없는 낱말만 온다 */
function runArgs({ id, file, args }, words) {
  const line = words.join(" ");
  switch (id) {
    case "bash":
      return ["--login", "-i", "-c", `${line}; exec bash -i`];
    case "pwsh":
    case "powershell":
      return [...args, "-NoExit", "-Command", line];
    case "cmd":
      return ["/K", ...words];
    default:
      return ["-l", "-i", "-c", `${line}; exec "${file}" -l`];
  }
}

function start(root, { repo, shell, cols, rows, run, label, claude }, env) {
  const chosen = shells.find((entry) => entry.id === shell) ?? shells[0];
  const { id, file, args } = chosen;
  const pty = parts.spawn(file, run === undefined ? args : runArgs(chosen, run), {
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
    waiting: 0,
    paused: false,
    pending: [],
    timer: null,
    socket: null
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
    flush(session);
    send(session, { type: "exit", code: exitCode });
    session.socket?.close();
  });
  return session;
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
      return session.pty.resize(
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
  send(session, { type: "ready", id: session.id, replay: session.output.join("") });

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
      setWaiting(session, 0);
    }
  });
  socket.on("error", () => socket.terminate());
}

/** `id` 가 있으면 떠 있는 셸에 잇고, 없으면 새로 띄운다. `env` 는 새로 띄우는 셸에 더할 환경변수다. */
export function acceptTerminal(root, options, request, socket, head, env) {
  parts.sockets.handleUpgrade(request, socket, head, (client) => {
    try {
      const session = options.id ? sessions.get(options.id) : start(root, options, env);
      if (session === undefined || session.root !== root) {
        client.send(JSON.stringify({ type: "gone" }));
        client.close();
        return;
      }
      attach(session, client);
    } catch (error) {
      client.send(JSON.stringify({ type: "failed", error: error.message }));
      client.close();
    }
  });
}

/** 셸을 띄울 수 없는 까닭을 화면에 보이고 닫는다 */
export function refuseTerminal(request, socket, head, error) {
  parts.sockets.handleUpgrade(request, socket, head, (client) => {
    client.send(JSON.stringify({ type: "failed", error }));
    client.close();
  });
}

export const listTerminals = (root) =>
  [...sessions.values()]
    .filter((session) => session.root === root)
    .map(({ id, repo, shell, label, claude }) => ({ id, repo, shell, label, claude }));

export function closeTerminals(root) {
  for (const session of sessions.values()) {
    if (root === undefined || session.root === root) {
      kill(session);
    }
  }
}