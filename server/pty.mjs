import { existsSync, statSync } from "node:fs";
import { chmod } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

/** 터미널 호스트가 제 주소를 적어 두는 파일 */
export const HOST_FILE = "pty-host.json";
/** 서버와 터미널 호스트가 주고받는 형식. 다르면 서로 붙지 않는다 */
export const HOST_PROTOCOL = 1;
export const MAX_MESSAGE = 16 * 1024 * 1024;

/** 떠 있는 터미널 호스트가 지금 코드로 떴는지 가리는 표식 */
export function hostVersion() {
  const files = ["pty-host.mjs", "pty.mjs", "speed.mjs", "state.mjs"];
  return Math.max(...files.map((name) => statSync(new URL(name, import.meta.url)).mtimeMs));
}

const WINDOWS = process.platform === "win32";
/** 서버가 저만 쓰려고 바꾸기 전의 값 */
export const inherited = { ...process.env };

/** node-pty 1.1.0 은 맥용 `spawn-helper` 를 실행 권한 없이 배포한다. */
async function allowHelper() {
  if (process.platform === "darwin") {
    const folder = path.dirname(createRequire(import.meta.url).resolve("node-pty/package.json"));
    const helper = path.join(folder, `prebuilds/darwin-${process.arch}/spawn-helper`);
    await chmod(helper, 0o755).catch(() => {});
  }
}

/** 셸을 띄우는 함수. 이 PC 에서 터미널을 쓸 수 없으면 `null` */
export async function loadPty() {
  try {
    await allowHelper();
    const [pty] = await Promise.all([import("node-pty"), import("ws")]);
    return pty.default.spawn;
  } catch {
    return null;
  }
}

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

export const shells = findShells();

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

export function shellEnv() {
  const env = Object.fromEntries(
    Object.entries(inherited).filter(([name]) => !INHERITED_ONLY.test(name))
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

/** 셸을 띄우며 명령 하나를 돌리고, 명령이 끝나면 셸이 남는다. `words` 는 따옴표가 필요 없는 낱말만 온다 */
const quoted = (words, escaped) =>
  words.map((word) => (/^[\w+=:./-]+$/.test(word) ? word : `'${word.replaceAll("'", escaped)}'`)).join(" ");

export function runArgs({ id, file, args }, words) {
  const line = quoted(words, "'\\''");
  switch (id) {
    case "bash":
      return ["--login", "-i", "-c", `${line}; exec bash -i`];
    case "pwsh":
    case "powershell":
      return [...args, "-NoExit", "-Command", quoted(words, "''")];
    case "cmd":
      return ["/K", ...words];
    default:
      return ["-l", "-i", "-c", `${line}; exec "${file}" -l`];
  }
}