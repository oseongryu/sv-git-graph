import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export const stateDir =
  process.env.GIT_GRAPH_HOME ??
  path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), ".local/state"), "sv-git-graph");

/** 실행 중인 서버가 지금 코드로 떴는지 가리는 표식 */
export function codeVersion() {
  const times = ["./", "../policy/", "../dist/"].flatMap((folder) => {
    const directory = new URL(folder, import.meta.url);
    return readdirSync(directory).map((name) => statSync(new URL(name, directory)).mtimeMs);
  });
  return Math.max(...times);
}

export function readJson(name, fallback) {
  try {
    return JSON.parse(readFileSync(path.join(stateDir, name), "utf8"));
  } catch {
    return fallback;
  }
}

export function writeJson(name, value) {
  mkdirSync(stateDir, { recursive: true });
  const target = path.join(stateDir, name);
  const draft = `${target}.${process.pid}.tmp`;
  writeFileSync(draft, JSON.stringify(value, null, 2), { mode: 0o600 });
  renameSync(draft, target);
}