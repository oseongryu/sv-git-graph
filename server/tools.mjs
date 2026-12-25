import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { chmod, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import { APPLICATIONS } from "./browser.mjs";
import { filePath, readBlob } from "./git.mjs";
import { t } from "./l10n.mjs";
import { readJson, stateDir } from "./state.mjs";

const CODE_LIKE = [
  ["vscode", "VS Code", "Code.exe", "Microsoft VS Code"],
  ["cursor", "Cursor", "Cursor.exe", "cursor"]
];
const MAC_CODE_LIKE = [
  ["vscode", "VS Code", "Visual Studio Code.app/Contents/Resources/app/bin/code"],
  ["cursor", "Cursor", "Cursor.app/Contents/Resources/app/bin/cursor"]
];
/** 맥에서는 `64` 를 뺀 이름이다 */
const JETBRAINS = {
  idea64: "IntelliJ IDEA",
  pycharm64: "PyCharm",
  webstorm64: "WebStorm",
  datagrip64: "DataGrip",
  goland64: "GoLand",
  phpstorm64: "PhpStorm",
  clion64: "CLion",
  rider64: "Rider",
  studio64: "Android Studio"
};
const CODE_NAME = /^(code|code - insiders|cursor|vscodium|windsurf)$/i;
const RUNNING_IDE = `Get-Process ${Object.keys(JETBRAINS)} -ErrorAction SilentlyContinue | Where-Object Path | Select-Object -First 1 -ExpandProperty Path; exit 0`;

const REVISION = /^(?:[0-9a-f]{4,64}|HEAD|INDEX)$/;
const compareDir = path.join(stateDir, "compare");
const KEEP_MS = 24 * 60 * 60 * 1000;

const { LOCALAPPDATA = "", ProgramFiles = "", PATH = "" } = process.env;

function codeLike() {
  const onPath = PATH.split(path.delimiter).filter(Boolean);
  return CODE_LIKE.flatMap(([id, name, exe, folder]) => {
    const file = [
      ...onPath.flatMap((each) => [path.join(each, exe), path.join(each, "..", exe)]),
      path.join(LOCALAPPDATA, "Programs", folder, exe),
      path.join(ProgramFiles, folder, exe)
    ].find((each) => existsSync(each));
    return file === undefined ? [] : [{ id, name, file }];
  });
}

/** IDE 는 한 번이라도 켜면 설치 폴더를 `.home` 에 적어 둔다. */
function jetbrains() {
  const homes = ["JetBrains", "Google"]
    .flatMap((vendor) => {
      const root = path.join(LOCALAPPDATA, vendor);
      return existsSync(root) ? readdirSync(root).map((name) => path.join(root, name, ".home")) : [];
    })
    .filter((file) => existsSync(file))
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
    .map((file) => readFileSync(file, "utf8").trim());
  return Object.entries(JETBRAINS).flatMap(([id, name]) => {
    const file = homes.map((home) => path.join(home, "bin", `${id}.exe`)).find(existsSync);
    return file === undefined ? [] : [{ id, name, file }];
  });
}

function macTools() {
  const apps = APPLICATIONS.flatMap((folder) =>
    existsSync(folder) ? readdirSync(folder).map((name) => path.join(folder, name)) : []
  ).sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  const code = MAC_CODE_LIKE.map(([id, name, file]) => [
    id,
    name,
    APPLICATIONS.map((folder) => path.join(folder, file)).find(existsSync)
  ]);
  const ides = Object.entries(JETBRAINS).map(([id, name]) => [
    id,
    name,
    apps
      .filter((app) => path.basename(app).startsWith(name))
      .map((app) => path.join(app, "Contents/MacOS", id.replace("64", "")))
      .find(existsSync)
  ]);
  return [...code, ...ides].flatMap(([id, name, file]) => (file ? [{ id, name, file }] : []));
}

/** 이 PC 에서 비교와 소스를 열 수 있는 프로그램 */
export function tools() {
  switch (process.platform) {
    case "win32":
      return [...codeLike(), ...jetbrains()];
    case "darwin":
      return macTools();
    default:
      return [];
  }
}

async function runningIde() {
  if (process.platform === "darwin") {
    const { stdout } = await promisify(execFile)("ps", ["-axww", "-o", "comm="]).catch(() => ({ stdout: "" }));
    const running = new Set(stdout.split("\n").map((line) => line.trim()));
    return tools().find(({ file }) => running.has(file))?.file;
  }
  if (process.platform !== "win32") {
    return undefined;
  }
  const { stdout } = await promisify(execFile)(
    "powershell.exe",
    ["-NoProfile", "-Command", RUNNING_IDE],
    { windowsHide: true, encoding: "utf8" }
  ).catch(() => ({ stdout: "" }));
  return stdout.trim() || undefined;
}

/** 직접 지정한 프로그램의 경로. 따옴표로 감싸 붙여 넣은 것도 받는다. */
function customPath(key) {
  const file = String(readJson("preferences.json", {})[key] ?? "").trim().replace(/^"(.*)"$/, "$1");
  if (file === "") {
    throw new Error(t("toolPathMissing"));
  }
  if (!path.isAbsolute(file) || !existsSync(file)) {
    throw new Error(t("toolNotFound", file));
  }
  if (statSync(file).isDirectory()) {
    throw new Error(t("toolIsFolder", file));
  }
  if (process.platform === "win32" && !/\.exe$/i.test(file)) {
    throw new Error(t("toolNotExe", file));
  }
  return file;
}

function programOf(id, key) {
  if (id === "custom") {
    return customPath(key);
  }
  const tool = tools().find((each) => each.id === id);
  if (tool === undefined) {
    throw new Error(t("toolGone"));
  }
  return tool.file;
}

/** `config.json` 의 `editor`, 떠 있는 IDE, 설치된 프로그램 순 */
async function automatic() {
  const file = readJson("config.json", {}).editor || (await runningIde()) || tools()[0]?.file;
  if (!file) {
    throw new Error(t("noEditor"));
  }
  return file;
}

/** VS Code 터미널에서 띄운 서버가 물려받은 값이 남아 있으면 창 대신 명령줄로 돈다. */
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^(ELECTRON|VSCODE)_/.test(key))
);

function launch(file, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { detached: true, stdio: "ignore", env });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve(true);
    });
  });
}

export async function openSource(repo, file, tool) {
  const target = await filePath(repo, file);
  return launch(tool ? programOf(tool, "sourceToolPath") : await automatic(), [target]);
}

function compareArgs(program, left, right) {
  const name = path.parse(program).name.toLowerCase();
  if (CODE_NAME.test(name)) {
    return ["--diff", left, right];
  }
  const isJetbrains = [name, `${name}64`].some((each) => Object.hasOwn(JETBRAINS, each));
  return isJetbrains ? ["diff", left, right] : [left, right];
}

function labelOf(revision) {
  if (revision === "INDEX") {
    return "Index";
  }
  return revision.slice(0, 8);
}

/** 옛 내용을 임시 파일로 꺼낸다. 고쳐도 저장소에 반영되지 않아서 읽기 전용으로 둔다. */
async function extract(repo, file, revision) {
  const label = revision === null ? "empty" : labelOf(revision);
  const spec = revision === null ? "" : `${revision === "INDEX" ? "" : revision}:${file}`;
  const content = revision === null ? "" : await readBlob(repo, spec);
  const { name, ext } = path.parse(file);
  const key = createHash("sha1").update(`${repo}\n${spec || file}`).digest("hex").slice(0, 12);
  const target = path.join(compareDir, key, `${name} (${label})${ext}`);
  await mkdir(path.dirname(target), { recursive: true });
  await rm(target, { force: true });
  await writeFile(target, content);
  await chmod(target, 0o444);
  return target;
}

export async function openCompare(repo, change, tool) {
  const { oldFilePath, newFilePath, type, from, to, untracked } = change;
  if (!REVISION.test(from) || (to !== null && !REVISION.test(to))) {
    throw new Error(t("cannotCompare"));
  }
  const program = programOf(tool, "diffToolPath");
  const [left, right] = await Promise.all([
    extract(repo, oldFilePath, type === "A" || untracked ? null : from),
    to === null && type !== "D"
      ? filePath(repo, newFilePath)
      : extract(repo, newFilePath, type === "D" ? null : to)
  ]);
  return launch(program, compareArgs(program, left, right));
}

/** 하루 지난 임시 파일을 지운다. */
export async function sweepCompare() {
  const names = await readdir(compareDir).catch(() => []);
  for (const name of names) {
    const folder = path.join(compareDir, name);
    const { mtimeMs } = await stat(folder).catch(() => ({ mtimeMs: Date.now() }));
    if (Date.now() - mtimeMs > KEEP_MS) {
      await rm(folder, { recursive: true, force: true }).catch(() => {});
    }
  }
}