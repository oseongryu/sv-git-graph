import { spawn } from "node:child_process";
import { lstat, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import path from "node:path";

import { t } from "./l10n.mjs";
import { rejectReason } from "./policy.mjs";
import { speedUp } from "./speed.mjs";

const TIMEOUT_MS = 120_000;
const SLOW_TIMEOUT_MS = 600_000;
/** 원격을 오가거나 커밋 훅이 도는 명령 */
const SLOW = new Set(["fetch", "pull", "push", "commit"]);
const MAX_OUTPUT = 64 * 1024 * 1024;
const MAX_TEXT = 5 * 1024 * 1024;

const env = {
  ...process.env,
  GIT_EDITOR: "true",
  GIT_TERMINAL_PROMPT: "0",
  GIT_OPTIONAL_LOCKS: "0",
  LC_ALL: "C.UTF-8"
};

/** 경로를 글자 그대로 본다. 아니면 `[id].tsx` 가 `i.tsx` 까지 가리킨다. */
const literal = { ...env, GIT_LITERAL_PATHSPECS: "1" };

function spawnGit(repo, args, binary = false) {
  return new Promise((resolve) => {
    const child = spawn("git", ["-c", "core.quotepath=false", ...args], {
      cwd: repo,
      env: args.includes("--") && args.at(-1) !== "--" ? literal : env,
      windowsHide: true,
      timeout: SLOW.has(args[0]) ? SLOW_TIMEOUT_MS : TIMEOUT_MS,
      stdio: ["ignore", "pipe", "pipe"]
    });
    speedUp(child.pid);
    const chunks = { stdout: [], stderr: [] };
    let size = 0;
    let overflow = false;
    for (const name of ["stdout", "stderr"]) {
      child[name].on("data", (chunk) => {
        size += chunk.length;
        if (size > MAX_OUTPUT) {
          overflow = true;
          child.kill();
          return;
        }
        chunks[name].push(chunk);
      });
    }
    const text = (name) => Buffer.concat(chunks[name]).toString("utf8");
    const output = () => (binary ? Buffer.concat(chunks.stdout) : text("stdout"));
    child.on("error", (error) => resolve({ code: -1, stdout: "", stderr: error.message }));
    child.on("close", (code) =>
      resolve({
        code: overflow ? -1 : (code ?? -1),
        stdout: overflow ? "" : output(),
        stderr: overflow ? t("outputTooLarge") : text("stderr")
      })
    );
  });
}

export async function runGit(repo, args) {
  const reason = rejectReason(args);
  return reason === null ? spawnGit(repo, args) : { code: -1, stdout: "", stderr: reason };
}

async function topLevel(directory) {
  const { code, stdout } = await spawnGit(directory, ["rev-parse", "--show-toplevel"]);
  return code === 0 ? stdout.trim() : null;
}

export async function findRepos(root, depth) {
  const own = await topLevel(root);
  if (own !== null) {
    return [own];
  }
  const found = [];
  let level = [root];
  for (let i = 0; i < depth && level.length > 0; i++) {
    const next = [];
    for (const directory of level) {
      const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name === "node_modules" || entry.name.startsWith(".")) {
          continue;
        }
        const child = path.join(directory, entry.name);
        const isRepo = await lstat(path.join(child, ".git")).then(() => true, () => false);
        (isRepo ? found : next).push(child.replaceAll("\\", "/"));
      }
    }
    level = next;
  }
  return found.sort((a, b) => a.localeCompare(b));
}

/** `<커밋>:<경로>` 의 내용. 작업 트리에 꺼낼 때처럼 줄바꿈을 맞춘다. */
export async function readBlob(repo, spec) {
  const { code, stdout, stderr } = await spawnGit(repo, ["cat-file", "--filters", spec], true);
  if (code !== 0) {
    throw new Error(stderr.trim());
  }
  return stdout;
}

const conflicted = async (repo) =>
  (await spawnGit(repo, ["ls-files", "-u", "-z"])).stdout
    .split("\0")
    .map((entry) => entry.split("\t")[1]);

const untracked = async (repo) =>
  (await spawnGit(repo, ["ls-files", "--others", "--exclude-standard", "-z"])).stdout.split("\0");

async function listedPath(repo, file, listed) {
  if (typeof file !== "string" || file === "" || !listed.includes(file)) {
    throw new Error(t("notTarget"));
  }
  const target = path.join(repo, file);
  if (!(await lstat(target)).isFile()) {
    throw new Error(t("notRegularFile"));
  }
  return target;
}

async function readText(target) {
  const bytes = await readFile(target);
  if (bytes.includes(0)) {
    return null;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

export async function readConflict(repo, file) {
  return readText(await listedPath(repo, file, await conflicted(repo)));
}

export async function readUntracked(repo, file) {
  const listed = await untracked(repo);
  if (listed.includes(`${file}/`)) {
    return null;
  }
  const target = await listedPath(repo, file, listed);
  return (await lstat(target)).size > MAX_TEXT ? null : readText(target);
}

/** 저장소 안의 일반 파일만 — 링크를 타고 밖으로 나가면 거절한다. */
export async function filePath(repo, file) {
  const root = await realpath(repo);
  const target = await realpath(path.join(root, String(file)));
  const inside = path.relative(root, target);
  if (inside.startsWith("..") || path.isAbsolute(inside) || !(await lstat(target)).isFile()) {
    throw new Error(t("cannotOpen"));
  }
  return target;
}

export async function writeConflict(repo, file, content) {
  if (typeof content !== "string") {
    throw new Error(t("badContent"));
  }
  await writeFile(await listedPath(repo, file, await conflicted(repo)), content, "utf8");
  return true;
}