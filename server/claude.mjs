import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, statSync, watch } from "node:fs";
import {
  appendFile,
  cp,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
  rmdir,
  stat,
  utimes,
  writeFile
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { t } from "./l10n.mjs";
import { readJson, stateDir, writeJson } from "./state.mjs";

const home = process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), ".claude");
const projectsDir = path.join(home, "projects");
const trashDir = path.join(stateDir, "claude-trash");

const INDEX = "claude-index.json";
const MARKS = "claude-sessions.json";
const INDEX_VERSION = 1;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const DAY_MS = 86_400_000;
/** Claude Code 가 `cleanupPeriodDays` 없이 쓰는 값 */
const DEFAULT_KEEP_DAYS = 30;
const MAX_KEEP_DAYS = 36_500;
/** 고정한 세션은 지워지기 이만큼 전부터 날짜를 새로 쓴다 */
const TOUCH_BEFORE_DAYS = 7;
/** 방금 쓴 세션은 실행 중으로 본다. 실행 목록에 없는 세션도 있다 */
const FRESH_MS = 60_000;
const LIVE_CHECK_MS = 3000;
const CHUNK = 4 * 1024 * 1024;
const SKIM = 512;
const NEWLINE = 10;
const MAX_PROMPT = 2000;
const MAX_ANSWER = 4000;
const MAX_PROMPTS = 400;
const MAX_CWDS = 16;
const MAX_TITLE = 200;
const MAX_NOTE = 4000;
const SAVE_DELAY_MS = 10_000;
const NOTIFY_DELAY_MS = 1500;
const NOTIFY_LIMIT_MS = 5000;
const PROGRESS_MS = 150;

const MARK_TYPES = new Set(["custom-title", "ai-title", "last-prompt", "relocated"]);
/** 사람이 아닌 것이 연 차례 */
const MACHINE_TURNS = new Set(["scheduled", "task_notification", "peer", "auto_continuation", "system"]);
const SESSION_FOLDERS = ["file-history", "session-env", "tasks"];
const PARTS = { subagents: "subagents", toolResults: "tool-results" };

const clip = (text, max) => (text.length > max ? `${text.slice(0, max)}…` : text);
const folderOf = (cwd) => cwd.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase();

function emptyState() {
  return {
    firstAt: null,
    lastAt: null,
    cwds: [],
    lastCwd: null,
    branch: null,
    model: null,
    version: null,
    title: null,
    aiTitle: null,
    lastPrompt: null,
    firstPrompt: null,
    prompts: [],
    promptCount: 0,
    compactions: 0,
    scheduled: 0,
    loop: null,
    recap: null,
    answer: null,
    last: null
  };
}

function textOf(content) {
  if (typeof content === "string") {
    return content;
  }
  if (!Array.isArray(content)) {
    return "";
  }
  return content
    .filter((block) => block?.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("\n");
}

function seeCwd(state, cwd) {
  if (typeof cwd !== "string" || cwd === "") {
    return;
  }
  state.lastCwd = cwd;
  if (!state.cwds.includes(cwd) && state.cwds.length < MAX_CWDS) {
    state.cwds.push(cwd);
  }
}

/** 인자 없이 화면만 바꾸는 명령이면 빈 문자열 */
function commandOf(text, local) {
  const name = /<command-name>([^<]*)<\/command-name>/.exec(text)?.[1]?.trim() ?? "";
  const args = /<command-args>([\s\S]*?)<\/command-args>/.exec(text)?.[1]?.trim() ?? "";
  return local || name === "" || args === "" ? "" : `${name} ${args}`;
}

function addPrompt(state, at, text) {
  const prompt = { at, text: clip(text, MAX_PROMPT) };
  state.firstPrompt ??= prompt;
  state.prompts.push(prompt);
  if (state.prompts.length > MAX_PROMPTS) {
    state.prompts.shift();
  }
  state.promptCount += 1;
  state.last = "prompt";
}

function applyUser(state, row, at) {
  const content = row.message?.content;
  if (Array.isArray(content) && content.some((block) => block?.type === "tool_result")) {
    state.last = "tool";
    return;
  }
  const text = textOf(content).trim();
  if (text === "") {
    return;
  }
  if (text.startsWith("[Request interrupted")) {
    state.last = "stopped";
    return;
  }
  if (row.isCompactSummary === true || row.isVisibleInTranscriptOnly === true) {
    return;
  }
  const origin = row.origin?.kind;
  if ((origin !== undefined && origin !== "human") || MACHINE_TURNS.has(row.turnOrigin)) {
    state.last = "prompt";
    return;
  }
  if (row.isMeta === true || /^<(local-command-|task-notification|system-reminder)/.test(text)) {
    return;
  }
  const prompt = /^<command-(name|message)>/.test(text)
    ? commandOf(text, row.rowSource === "local")
    : text;
  if (prompt !== "") {
    addPrompt(state, at, prompt);
  }
}

function applyAssistant(state, row, at) {
  const message = row.message ?? {};
  if (typeof message.model === "string" && !message.model.startsWith("<")) {
    state.model = message.model;
  }
  if (row.isApiErrorMessage === true) {
    state.last = "error";
    return;
  }
  const blocks = Array.isArray(message.content) ? message.content : [];
  const text = textOf(blocks).trim();
  if (text !== "") {
    state.answer = { at, text: clip(text, MAX_ANSWER) };
    state.last = "answer";
  }
  if (blocks.some((block) => block?.type === "tool_use")) {
    state.last = "tool";
  }
}

function applySystem(state, row, at) {
  switch (row.subtype) {
    case "away_summary":
      if (typeof row.content === "string") {
        const text = row.content.replace(/\s*\(turn off recaps in \/config\)\s*$/, "");
        state.recap = { at, text: clip(text, MAX_ANSWER) };
      }
      break;
    case "compact_boundary":
      state.compactions += 1;
      break;
    case "scheduled_task_fire":
      state.scheduled += 1;
      if (typeof row.prompt === "string") {
        state.loop = clip(row.prompt, MAX_PROMPT);
      }
      break;
  }
}

function applyRow(state, row) {
  if (row.isSidechain === true) {
    return;
  }
  const parsed = Date.parse(row.timestamp);
  const at = Number.isNaN(parsed) ? state.lastAt : parsed;
  if (at !== null) {
    state.firstAt ??= at;
    state.lastAt = Math.max(state.lastAt ?? 0, at);
  }
  seeCwd(state, row.cwd);
  if (typeof row.gitBranch === "string" && row.gitBranch !== "") {
    state.branch = row.gitBranch;
  }
  if (typeof row.version === "string") {
    state.version = row.version;
  }
  switch (row.type) {
    case "user":
      return applyUser(state, row, at);
    case "assistant":
      return applyAssistant(state, row, at);
    case "system":
      return applySystem(state, row, at);
  }
}

function applyMark(state, mark) {
  switch (mark.type) {
    case "custom-title":
      state.title = typeof mark.customTitle === "string" ? mark.customTitle : state.title;
      break;
    case "ai-title":
      state.aiTitle = typeof mark.aiTitle === "string" ? mark.aiTitle : state.aiTitle;
      break;
    case "last-prompt":
      if (typeof mark.lastPrompt === "string") {
        state.lastPrompt = clip(mark.lastPrompt, MAX_PROMPT);
      }
      break;
    case "relocated":
      seeCwd(state, mark.relocatedCwd);
      break;
  }
}

/** 큰 줄은 앞머리만 보고 거른다. 도구 결과와 요청 기록이 용량의 대부분이다 */
function digestLine(state, data, start, end) {
  const head = data.latin1Slice(start, Math.min(end, start + SKIM));
  const parse = () => JSON.parse(data.toString("utf8", start, end));
  try {
    if (head.startsWith('{"type":"')) {
      if (MARK_TYPES.has(head.slice(9, head.indexOf('"', 9)))) {
        applyMark(state, parse());
      }
    } else if (head.startsWith('{"parentUuid"') && !head.includes('"attachment":{')) {
      if (/"content":\[\{("tool_use_id"|"type":"tool_result")/.test(head)) {
        state.last = "tool";
      } else {
        applyRow(state, parse());
      }
    }
  } catch {
    // 쓰다 만 줄
  }
}

/** `offset` 부터 끝난 줄만 넘긴다. 다음에 이어 읽을 자리를 준다 */
async function readLines(file, offset, onLine) {
  const handle = await open(file, "r");
  try {
    const chunk = Buffer.allocUnsafe(CHUNK);
    let pending = [];
    let position = offset;
    let done = offset;
    for (;;) {
      const { bytesRead } = await handle.read(chunk, 0, CHUNK, position);
      if (bytesRead === 0) {
        return done;
      }
      position += bytesRead;
      const data = chunk.subarray(0, bytesRead);
      let start = 0;
      for (let end; (end = data.indexOf(NEWLINE, start)) !== -1; start = end + 1) {
        if (pending.length > 0) {
          const line = Buffer.concat([...pending, data.subarray(start, end)]);
          pending = [];
          onLine(line, 0, line.length);
        } else if (end > start) {
          onLine(data, start, end);
        }
      }
      if (start < data.length) {
        pending.push(Buffer.from(data.subarray(start)));
      }
      done = position - pending.reduce((sum, part) => sum + part.length, 0);
    }
  } finally {
    await handle.close();
  }
}

/** `<프로젝트>/<세션>` → 읽은 데까지의 요약. 대화 기록은 뒤에 붙기만 해서 이어 읽는다 */
let cache = null;
let saveTimer = null;

function loadCache() {
  if (cache === null) {
    const saved = readJson(INDEX, {});
    cache = new Map(saved.version === INDEX_VERSION ? Object.entries(saved.sessions ?? {}) : []);
  }
  return cache;
}

function saveCacheSoon() {
  saveTimer ??= setTimeout(() => {
    saveTimer = null;
    writeJson(INDEX, { version: INDEX_VERSION, sessions: Object.fromEntries(loadCache()) });
  }, SAVE_DELAY_MS).unref();
}

async function digest(project, id) {
  const file = path.join(projectsDir, project, `${id}.jsonl`);
  const key = `${project}/${id}`;
  const { size, mtimeMs } = await stat(file);
  const known = loadCache().get(key);
  if (known !== undefined && known.size === size && known.mtimeMs === mtimeMs) {
    return known;
  }
  const resumed = known !== undefined && size >= known.offset;
  const state = resumed ? structuredClone(known.state) : emptyState();
  const offset = await readLines(file, resumed ? known.offset : 0, (data, start, end) =>
    digestLine(state, data, start, end)
  );
  const entry = { size, mtimeMs, offset, state };
  cache.set(key, entry);
  saveCacheSoon();
  return entry;
}

async function measure(target) {
  const info = await stat(target).catch(() => null);
  if (info === null) {
    return { bytes: 0, files: 0 };
  }
  if (!info.isDirectory()) {
    return { bytes: info.size, files: 1 };
  }
  const entries = await readdir(target).catch(() => []);
  const inner = await Promise.all(entries.map((name) => measure(path.join(target, name))));
  return inner.reduce(
    (sum, each) => ({ bytes: sum.bytes + each.bytes, files: sum.files + each.files }),
    { bytes: 0, files: 0 }
  );
}

async function measureSession(directory) {
  const [subagents, toolResults, all, agents] = await Promise.all([
    measure(path.join(directory, PARTS.subagents)),
    measure(path.join(directory, PARTS.toolResults)),
    measure(directory),
    readdir(path.join(directory, PARTS.subagents)).catch(() => [])
  ]);
  return {
    subagents: {
      bytes: subagents.bytes,
      count: agents.filter((name) => /^agent-.*\.jsonl$/.test(name)).length
    },
    toolResults: { bytes: toolResults.bytes, count: toolResults.files },
    otherBytes: all.bytes - subagents.bytes - toolResults.bytes
  };
}

/** 이 서버가 방금 쓴 파일 → 그때의 고친 날짜. 실행 중인 세션으로 잘못 보지 않는다 */
const ours = new Map();

async function markOurs(file) {
  const info = await stat(file).catch(() => null);
  if (info !== null) {
    ours.set(file, info.mtimeMs);
  }
}

const isFresh = (file, mtimeMs) => Date.now() - mtimeMs < FRESH_MS && ours.get(file) !== mtimeMs;

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** 세션 → 지금 그 세션을 붙잡고 있는 Claude Code */
async function running() {
  const directory = path.join(home, "sessions");
  const found = new Map();
  for (const name of await readdir(directory).catch(() => [])) {
    if (!/^\d+\.json$/.test(name)) {
      continue;
    }
    try {
      const { pid, sessionId, status } = JSON.parse(await readFile(path.join(directory, name), "utf8"));
      if (typeof sessionId === "string" && Number.isInteger(pid) && isAlive(pid)) {
        found.set(sessionId, { pid, busy: status === "busy" });
      }
    } catch {
      // 쓰는 중인 파일
    }
  }
  return found;
}

async function readSettings() {
  try {
    return JSON.parse(await readFile(path.join(home, "settings.json"), "utf8"));
  } catch {
    return {};
  }
}

function keepDaysOf(settings) {
  const days = settings.cleanupPeriodDays;
  return Number.isInteger(days) && days >= 1 ? days : null;
}

async function touch(target, now) {
  const info = await stat(target).catch(() => null);
  if (info === null) {
    return;
  }
  if (info.isDirectory()) {
    const names = await readdir(target).catch(() => []);
    await Promise.all(names.map((name) => touch(path.join(target, name), now)));
  } else {
    await utimes(target, now, now).catch(() => {});
  }
}

/** Claude Code 는 고친 날짜가 오래된 세션을 지운다. 고정한 세션만 날짜를 새로 쓴다 */
async function keepPinned(project, id, mtimeMs, keepDays) {
  const left = keepDays * DAY_MS - (Date.now() - mtimeMs);
  if (left > Math.min(TOUCH_BEFORE_DAYS, keepDays / 2) * DAY_MS) {
    return false;
  }
  const now = new Date();
  const base = path.join(projectsDir, project, id);
  await Promise.all([touch(`${base}.jsonl`, now), touch(base, now)]);
  await markOurs(`${base}.jsonl`);
  return true;
}

async function listProjects() {
  const entries = await readdir(projectsDir, { withFileTypes: true }).catch(() => []);
  const projects = [];
  for (const entry of entries.filter((each) => each.isDirectory())) {
    const inside = await readdir(path.join(projectsDir, entry.name), { withFileTypes: true });
    const logs = inside
      .filter((each) => each.isFile() && each.name.endsWith(".jsonl"))
      .map((each) => each.name.slice(0, -6))
      .filter((id) => UUID.test(id));
    const folders = inside.filter((each) => each.isDirectory()).map((each) => each.name);
    projects.push({
      name: entry.name,
      logs,
      orphans: folders.filter((name) => UUID.test(name) && !logs.includes(name)),
      folders: new Set(folders)
    });
  }
  return projects;
}

async function describe(project, id, hasFolder, marks, live, keepDays) {
  const directory = path.join(projectsDir, project.name, id);
  const orphan = !project.logs.includes(id);
  const pinned = marks[id]?.pinned === true;
  let entry = orphan ? null : await digest(project.name, id);
  if (entry !== null && pinned && (await keepPinned(project.name, id, entry.mtimeMs, keepDays))) {
    entry = await digest(project.name, id);
  }
  const state = entry?.state ?? emptyState();
  const extra = hasFolder
    ? await measureSession(directory)
    : { subagents: { bytes: 0, count: 0 }, toolResults: { bytes: 0, count: 0 }, otherBytes: 0 };
  const mtime = entry?.mtimeMs ?? (await stat(directory)).mtimeMs;
  const cwd = state.cwds.find((each) => folderOf(each) === project.name.toLowerCase());
  const fresh = !orphan && isFresh(`${directory}.jsonl`, mtime);
  return {
    project: project.name,
    id,
    orphan,
    title: state.title,
    aiTitle: state.aiTitle,
    firstPrompt: state.firstPrompt,
    prompts: state.prompts,
    promptCount: state.promptCount,
    lastPrompt: state.prompts.at(-1)?.text ?? state.lastPrompt,
    startedAt: state.firstAt,
    endedAt: state.lastAt ?? mtime,
    mtime,
    cwd: cwd ?? state.cwds[0] ?? null,
    inFolder: cwd !== undefined,
    lastCwd: state.lastCwd,
    branch: state.branch,
    model: state.model,
    version: state.version,
    compactions: state.compactions,
    scheduled: state.scheduled,
    loop: state.loop,
    recap: state.recap,
    answer: state.answer,
    unfinished: ["prompt", "tool", "error"].includes(state.last),
    bytes: entry?.size ?? 0,
    ...extra,
    pinned,
    note: typeof marks[id]?.note === "string" ? marks[id].note : "",
    running: live.get(id) ?? null,
    freshUntil: fresh ? Math.ceil(mtime) + FRESH_MS : null
  };
}

async function listTrash() {
  const names = await readdir(trashDir).catch(() => []);
  const entries = [];
  for (const name of names) {
    try {
      const { items: _, ...entry } = JSON.parse(
        await readFile(path.join(trashDir, name, "manifest.json"), "utf8")
      );
      entries.push({ ...entry, id: name });
    } catch {
      // 옮기다 만 폴더
    }
  }
  return entries.sort((a, b) => b.at - a.at);
}

let building = null;

async function build(progress) {
  const [projects, live, settings] = await Promise.all([listProjects(), running(), readSettings()]);
  const marks = readJson(MARKS, {});
  const keepDays = keepDaysOf(settings) ?? DEFAULT_KEEP_DAYS;
  const total = projects.reduce((sum, each) => sum + each.logs.length + each.orphans.length, 0);
  const sessions = [];
  const seen = new Set();
  let reported = 0;
  for (const project of projects) {
    for (const id of [...project.logs, ...project.orphans]) {
      try {
        sessions.push(await describe(project, id, project.folders.has(id), marks, live, keepDays));
        seen.add(`${project.name}/${id}`);
      } catch (error) {
        if (error.code !== "ENOENT") {
          throw error;
        }
      }
      if (Date.now() - reported > PROGRESS_MS) {
        reported = Date.now();
        progress?.(sessions.length, total);
      }
    }
  }
  for (const key of [...loadCache().keys()].filter((each) => !seen.has(each))) {
    cache.delete(key);
    saveCacheSoon();
  }

  const described = [];
  for (const { name, folders } of projects) {
    const own = sessions.filter((session) => session.project === name);
    const folder = own.find((session) => session.inFolder)?.cwd ?? null;
    described.push({
      name,
      path: folder,
      exists: folder === null ? null : existsSync(folder),
      memory: folders.has("memory") ? await measure(path.join(projectsDir, name, "memory")) : null
    });
  }
  return {
    home: home.replaceAll("\\", "/"),
    userHome: os.homedir().replaceAll("\\", "/"),
    keepDays,
    keepDaysSet: keepDaysOf(settings) !== null,
    projects: described,
    sessions,
    trash: await listTrash()
  };
}

/** 한 번에 하나만 돈다. 도는 중에 온 요청은 같은 결과를 받는다 */
export function claudeIndex(progress) {
  building ??= build(progress).finally(() => {
    building = null;
  });
  return building;
}

function checkProject(project) {
  if (typeof project !== "string" || project === "" || /[/\\]|^\.+$/.test(project)) {
    throw new Error(t("claudeUnknownSession"));
  }
  return project;
}

function checkTarget({ project, id }) {
  if (typeof id !== "string" || !UUID.test(id)) {
    throw new Error(t("claudeUnknownSession"));
  }
  return { project, id, base: path.join(projectsDir, checkProject(project), id) };
}

/** 옮겨도 되는지 본다. 방금 기록된 세션은 실행 목록에 없는 곳에서 돌고 있을 수 있다 */
async function isBusy(base, id, live) {
  if (live.has(id)) {
    return true;
  }
  const info = await stat(`${base}.jsonl`).catch(() => null);
  return info !== null && isFresh(`${base}.jsonl`, info.mtimeMs);
}

function partsOf(base, id, kind) {
  if (kind !== "session") {
    return [path.join(base, PARTS[kind])];
  }
  return [
    `${base}.jsonl`,
    base,
    ...SESSION_FOLDERS.map((folder) => path.join(home, folder, id)),
    path.join(home, "debug", `${id}.txt`)
  ];
}

/** 다른 드라이브로는 이름만 바꿔서 옮길 수 없다 */
async function move(from, to) {
  try {
    await rename(from, to);
  } catch (error) {
    if (error.code !== "EXDEV") {
      throw error;
    }
    await cp(from, to, { recursive: true, preserveTimestamps: true });
    await rm(from, { recursive: true, force: true });
  }
}

function labelOf(project, id) {
  const state = loadCache().get(`${project}/${id}`)?.state;
  const first = state?.firstPrompt?.text.split("\n")[0];
  return state?.title ?? state?.aiTitle ?? (first ? clip(first, 60) : id.slice(0, 8));
}

async function trashOne({ project, id, base }, kind) {
  const found = partsOf(base, id, kind).filter((each) => existsSync(each));
  if (found.length === 0) {
    return null;
  }
  const sizes = await Promise.all(found.map(measure));
  const bytes = sizes.reduce((sum, each) => sum + each.bytes, 0);
  const name = `${Date.now().toString(36)}-${id.slice(0, 8)}-${randomBytes(3).toString("hex")}`;
  const folder = path.join(trashDir, name);
  await mkdir(path.join(folder, "files"), { recursive: true });
  const items = [];
  try {
    for (const [index, from] of found.entries()) {
      await move(from, path.join(folder, "files", String(index)));
      items.push({ from, name: String(index) });
    }
  } catch (error) {
    for (const item of items) {
      await move(path.join(folder, "files", item.name), item.from).catch(() => {});
    }
    await rm(folder, { recursive: true, force: true });
    throw error;
  }
  const manifest = { at: Date.now(), kind, project, session: id, title: labelOf(project, id), bytes, items };
  await writeFile(path.join(folder, "manifest.json"), JSON.stringify(manifest, null, 2));
  if (kind === "session") {
    loadCache().delete(`${project}/${id}`);
    saveCacheSoon();
    await rmdir(path.join(projectsDir, project)).catch(() => {});
  }
  return bytes;
}

/** `kind` 는 `session`, `subagents`, `toolResults`. 실행 중인 세션은 건너뛴다 */
export async function claudeTrash({ targets, kind }) {
  if (!Array.isArray(targets) || !(kind === "session" || Object.hasOwn(PARTS, kind))) {
    throw new Error(t("badArguments"));
  }
  const live = await running();
  const result = { moved: 0, bytes: 0, skipped: [] };
  for (const target of targets.map(checkTarget)) {
    if (await isBusy(target.base, target.id, live)) {
      result.skipped.push(target.id);
      continue;
    }
    const bytes = await trashOne(target, kind);
    result.moved += bytes === null ? 0 : 1;
    result.bytes += bytes ?? 0;
  }
  return result;
}

function trashFolder(id) {
  if (typeof id !== "string" || !/^[\w-]+$/.test(id)) {
    throw new Error(t("badArguments"));
  }
  return path.join(trashDir, id);
}

const isFolder = async (target) => (await stat(target).catch(() => null))?.isDirectory() === true;

/** 되살릴 자리를 막고 있는 것. 폴더끼리는 합치므로 그 안에서 겹치는 것만 본다 */
async function blocker(source, target) {
  if (!existsSync(target)) {
    return null;
  }
  if (!((await isFolder(source)) && (await isFolder(target)))) {
    return target;
  }
  for (const name of await readdir(source)) {
    const found = await blocker(path.join(source, name), path.join(target, name));
    if (found !== null) {
      return found;
    }
  }
  return null;
}

async function putBack(source, target) {
  if (!existsSync(target)) {
    await mkdir(path.dirname(target), { recursive: true });
    await move(source, target);
    return;
  }
  for (const name of await readdir(source)) {
    await putBack(path.join(source, name), path.join(target, name));
  }
}

async function restoreOne(id) {
  const folder = trashFolder(id);
  const manifest = await readFile(path.join(folder, "manifest.json"), "utf8").catch(() => {
    throw new Error(t("claudeTrashGone"));
  });
  const items = JSON.parse(manifest).items.map((item) => ({
    source: path.join(folder, "files", item.name),
    target: item.from
  }));
  for (const { source, target } of items) {
    const found = await blocker(source, target);
    if (found !== null) {
      throw new Error(t("claudeRestoreExists", found));
    }
  }
  for (const { source, target } of items) {
    await putBack(source, target);
  }
  await rm(folder, { recursive: true, force: true });
}

export async function claudeRestore({ ids }) {
  for (const id of ids) {
    await restoreOne(id);
  }
  return true;
}

/** `ids` 가 없으면 휴지통을 모두 비운다 */
export async function claudeErase({ ids }) {
  const entries = await listTrash();
  const chosen = ids === undefined ? entries : entries.filter((entry) => ids.includes(entry.id));
  for (const entry of chosen) {
    await rm(trashFolder(entry.id), { recursive: true, force: true });
  }
  const gone = chosen.filter((entry) => entry.kind === "session").map((entry) => entry.session);
  const marks = readJson(MARKS, {});
  if (gone.some((id) => Object.hasOwn(marks, id))) {
    writeJson(MARKS, Object.fromEntries(Object.entries(marks).filter(([id]) => !gone.includes(id))));
  }
  return true;
}

/** Claude Code 의 `/rename` 과 같은 줄을 덧붙인다. `--resume <제목>` 과 고르는 목록에 쓰인다 */
export async function claudeRename({ title, ...target }) {
  const { id, base } = checkTarget(target);
  const file = `${base}.jsonl`;
  const text = typeof title === "string" ? title.replace(/\s+/g, " ").trim() : "";
  if (text === "" || text.length > MAX_TITLE) {
    throw new Error(t("claudeBadTitle"));
  }
  if ((await running()).has(id)) {
    throw new Error(t("claudeRunning"));
  }
  const handle = await open(file, "r");
  let ended = true;
  try {
    const { size } = await handle.stat();
    const last = Buffer.alloc(1);
    ended = size === 0 || ((await handle.read(last, 0, 1, size - 1)).bytesRead === 1 && last[0] === NEWLINE);
  } finally {
    await handle.close();
  }
  const line = JSON.stringify({ type: "custom-title", customTitle: text, sessionId: id });
  await appendFile(file, `${ended ? "" : "\n"}${line}\n`);
  await markOurs(file);
  return true;
}

export function claudeMark({ id, pinned, note }) {
  if (typeof id !== "string" || !UUID.test(id)) {
    throw new Error(t("claudeUnknownSession"));
  }
  const marks = readJson(MARKS, {});
  const mark = { ...marks[id] };
  if (typeof pinned === "boolean") {
    mark.pinned = pinned;
  }
  if (typeof note === "string") {
    mark.note = note.slice(0, MAX_NOTE);
  }
  const { [id]: _, ...rest } = marks;
  const kept = mark.pinned === true || (mark.note ?? "") !== "";
  writeJson(MARKS, kept ? { ...rest, [id]: mark } : rest);
  return true;
}

/** `days` 가 `null` 이면 설정을 지워 Claude Code 의 기본값으로 돌린다 */
export async function claudeKeepDays({ days }) {
  const valid = days === null || (Number.isInteger(days) && days >= 1 && days <= MAX_KEEP_DAYS);
  if (!valid) {
    throw new Error(t("badArguments"));
  }
  const file = path.join(home, "settings.json");
  const text = await readFile(file, "utf8").catch((error) => {
    if (error.code === "ENOENT") {
      return "{}\n";
    }
    throw error;
  });
  let settings;
  try {
    settings = JSON.parse(text);
  } catch (error) {
    throw new Error(t("claudeSettingsUnreadable", error.message));
  }
  if (settings === null || typeof settings !== "object" || Array.isArray(settings)) {
    throw new Error(t("claudeSettingsUnreadable", file));
  }
  if (days === null) {
    delete settings.cleanupPeriodDays;
  } else {
    settings.cleanupPeriodDays = days;
  }
  const indent = /^([ \t]+)"/m.exec(text)?.[1] ?? "  ";
  const draft = `${file}.${process.pid}.tmp`;
  await writeFile(draft, JSON.stringify(settings, null, indent) + (text.endsWith("\n") ? "\n" : ""));
  await rename(draft, file);
  return true;
}

function nearest(directory) {
  let folder = path.resolve(directory);
  while (!existsSync(folder) && folder !== path.dirname(folder)) {
    folder = path.dirname(folder);
  }
  return existsSync(folder) ? folder : os.homedir();
}

/** 화면이 적어 보낸 경로를 폴더로 확인한다. `project` 는 Claude Code 가 그 폴더의 세션을 두는 이름이다 */
export function claudeFolder({ path: given }) {
  const typed = typeof given === "string" ? given.trim() : "";
  const full = /^~(?=$|[\\/])/.test(typed) ? path.join(os.homedir(), typed.slice(1)) : typed;
  if (!path.isAbsolute(full) || !statSync(full, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(t("claudeNoFolder", typed));
  }
  const folder = path.resolve(full);
  return {
    path: folder,
    project: folder.replace(/[^a-zA-Z0-9]/g, "-"),
    label: path.basename(folder) || folder
  };
}

/** 화면이 새 세션에 붙인 id 로 시작하는 명령 끝과 터미널에 남길 값. 이미 있는 세션의 id 는 받지 않는다 */
function asFresh(project, fresh) {
  if (fresh === undefined || fresh === "") {
    return { words: [], claude: { project } };
  }
  const { id, base } = checkTarget({ project, id: fresh });
  if (existsSync(`${base}.jsonl`)) {
    throw new Error(t("claudeUnknownSession"));
  }
  return { words: ["--session-id", id], claude: { project, session: id } };
}

const SCHEMES = ["light", "dark"];

/** 터미널의 밝기와 어긋나는 Claude 테마를 덮는 명령 끝. 어긋나지 않거나 모르는 테마면 빈 배열 */
async function asScheme(scheme) {
  const { theme: chosen = "dark" } = await readSettings();
  const [, side, kind = ""] = /^(dark|light|auto)(-[a-z]+)?$/.exec(chosen) ?? [];
  // 윈도우 콘솔은 터미널이 답한 바탕색을 넘겨 주지 않아 auto 가 어두운 쪽으로 뜬다
  const shown = side === "auto" && process.platform === "win32" ? "dark" : side;
  if (!SCHEMES.includes(scheme) || !SCHEMES.includes(shown) || shown === scheme) {
    return [];
  }
  const theme = `${scheme}${side === "auto" ? "" : kind}`;
  const file = `claude-theme-${theme}.json`;
  writeJson(file, { theme });
  return ["--settings", path.join(stateDir, file)];
}

/**
 * 세션을 다시 여는 명령과 폴더. `session` 이 없으면 그 프로젝트에서 새 세션을 연다.
 * 세션을 시작한 폴더가 없어졌으면 남아 있는 가장 가까운 윗폴더에서 연다.
 * `folder` 가 있으면 그 폴더에서 새 세션을 연다. `plain` 이면 Claude 없이 셸만 띄운다. 화면이 보낸 `run` 이 섞이지 않게 `run` 은 없어도 `undefined` 로 돌려준다.
 * `fresh` 는 새 세션이나 갈래가 쓸 id 다. 있으면 터미널이 처음부터 제 세션을 안다.
 * `scheme` 은 띄울 터미널의 밝기(`light`·`dark`)다.
 */
export async function claudeLaunch({ project, session, fork, plain, folder, fresh, scheme }) {
  if (plain === "1" || plain === true) {
    const { projects } = project ? await claudeIndex() : { projects: [] };
    const repo = nearest(projects.find((each) => each.name === project)?.path ?? os.homedir());
    return { repo, run: undefined, label: path.basename(repo), claude: { project: project ?? "", plain: true } };
  }
  if (folder !== undefined && folder !== "") {
    const found = claudeFolder({ path: folder });
    const { words, claude } = asFresh(found.project, fresh);
    const run = ["claude", ...words, ...(await asScheme(scheme))];
    return { repo: found.path, run, label: found.label, claude };
  }
  if (session === undefined || session === "") {
    const { projects } = await claudeIndex();
    const known = projects.find((each) => each.name === checkProject(project))?.path;
    if (!known) {
      throw new Error(t("claudeUnknownSession"));
    }
    const { words, claude } = asFresh(project, fresh);
    const run = ["claude", ...words, ...(await asScheme(scheme))];
    return { repo: nearest(known), run, label: path.basename(known), claude };
  }
  const { id, base } = checkTarget({ project, id: session });
  const { state } = await digest(project, id).catch(() => {
    throw new Error(t("claudeUnknownSession"));
  });
  const forked = fork === "1" || fork === true;
  if (!forked && (await running()).has(id)) {
    throw new Error(t("claudeRunning"));
  }
  const cwd = state.cwds.find((each) => folderOf(each) === project.toLowerCase()) ?? state.cwds[0];
  const copy = forked ? asFresh(project, fresh) : null;
  const branch = copy === null ? [] : ["--fork-session", ...copy.words];
  return {
    repo: nearest(cwd ?? os.homedir()),
    run: ["claude", "--resume", id, ...branch, ...(await asScheme(scheme))],
    label: labelOf(project, id),
    claude: copy === null ? { project, session: id } : copy.claude
  };
}

/** 세션 창의 터미널에 더하는 환경변수 */
export function claudeEnv() {
  return readJson("preferences.json", {}).claudeClassicScreen === false
    ? {}
    : { CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN: "1" };
}

const shellQuote = (text) => `'${text.replaceAll("'", "'\\''")}'`;

/** 이 창이 닫혀도 남는 바깥 터미널에서 연다 */
export async function claudeExternal(params) {
  const { repo, run } = await claudeLaunch(params);
  const options = { detached: true, stdio: "ignore" };
  if (process.platform === "win32") {
    spawn("cmd.exe", ["/c", "start", "", "/D", repo, "cmd.exe", "/K", ...run], options).unref();
  } else if (process.platform === "darwin") {
    const line = `cd ${shellQuote(repo)} && ${run.join(" ")}`;
    const script = `tell application "Terminal" to do script "${line.replace(/[\\"]/g, "\\$&")}"`;
    spawn("osascript", ["-e", script, "-e", 'tell application "Terminal" to activate'], options).unref();
  } else {
    const child = spawn(
      "x-terminal-emulator",
      ["-e", "sh", "-c", `cd ${shellQuote(repo)} && ${run.join(" ")}; exec "$SHELL"`],
      options
    );
    await new Promise((resolve, reject) => {
      child.on("error", () => reject(new Error(t("claudeNoTerminal"))));
      child.on("spawn", resolve);
    });
    child.unref();
  }
  return true;
}

/** 세션 파일이나 실행 목록이 바뀌면 조금 모았다가 알린다. 돌려준 것마다 `close()` 로 멈춘다 */
export function watchClaude(notify) {
  let timer = null;
  let since = 0;
  const fire = () => {
    timer = null;
    since = 0;
    notify();
  };
  const changed = () => {
    since ||= Date.now();
    clearTimeout(timer);
    timer = setTimeout(fire, Math.max(0, Math.min(NOTIFY_DELAY_MS, since + NOTIFY_LIMIT_MS - Date.now())));
  };
  // 강제로 끝난 Claude Code 는 실행 목록에 파일이 남아 파일 감시로는 알 수 없다
  let seen = null;
  const check = async () => {
    const live = await running();
    const now = [...live].map(([id, { pid, busy }]) => `${id} ${pid} ${busy}`).sort().join("\n");
    if (seen !== null && seen !== now) {
      changed();
    }
    seen = now;
  };
  const poll = setInterval(() => void check().catch(() => {}), LIVE_CHECK_MS);
  const stop = () => {
    clearTimeout(timer);
    clearInterval(poll);
  };
  const watchers = [{ close: stop }];
  for (const [directory, recursive] of [[projectsDir, true], [path.join(home, "sessions"), false]]) {
    try {
      const watcher = watch(directory, { recursive }, changed);
      watcher.on("error", () => watcher.close());
      watchers.push(watcher);
    } catch {
      console.warn("감시 실패");
    }
  }
  return watchers;
}

/** 화면을 열지 않아도 고정한 세션이 지워지지 않게 서버가 뜰 때와 하루에 한 번 본다 */
export async function keepPinnedSessions() {
  const marks = readJson(MARKS, {});
  const pinned = new Set(Object.keys(marks).filter((id) => marks[id]?.pinned === true));
  if (pinned.size === 0) {
    return;
  }
  const keepDays = keepDaysOf(await readSettings()) ?? DEFAULT_KEEP_DAYS;
  for (const project of await listProjects().catch(() => [])) {
    for (const id of project.logs.filter((each) => pinned.has(each))) {
      const info = await stat(path.join(projectsDir, project.name, `${id}.jsonl`)).catch(() => null);
      if (info !== null) {
        await keepPinned(project.name, id, info.mtimeMs, keepDays);
      }
    }
  }
}