import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { readJson } from "./state.mjs";

/** 맥에서 앱을 설치하는 폴더 */
export const APPLICATIONS = ["/Applications", path.join(os.homedir(), "Applications")];

const INSTALLED = [
  ["edge", "Edge", "Microsoft/Edge/Application/msedge.exe"],
  ["chrome", "Chrome", "Google/Chrome/Application/chrome.exe"]
];
const MAC = [
  ["edge", "Edge", "Microsoft Edge.app/Contents/MacOS/Microsoft Edge"],
  ["chrome", "Chrome", "Google Chrome.app/Contents/MacOS/Google Chrome"]
];
const OTHERS = [
  ["chrome", "Chrome", "/usr/bin/google-chrome"],
  ["chromium", "Chromium", "/usr/bin/chromium"]
];

/** 이 PC 에서 창을 띄울 수 있는 브라우저. 첫 번째가 기본이다 */
export function browsers() {
  const { browser } = readJson("config.json", {});
  const roots = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA];
  const found = new Map();
  for (const [id, name, file] of [
    ["custom", path.parse(browser ?? "").name, browser],
    ...INSTALLED.flatMap(([id, name, file]) =>
      roots.filter(Boolean).map((root) => [id, name, path.join(root, file)])
    ),
    ...MAC.flatMap(([id, name, file]) =>
      APPLICATIONS.map((folder) => [id, name, path.join(folder, file)])
    ),
    ...OTHERS
  ]) {
    if (file && !found.has(id) && existsSync(file)) {
      found.set(id, { id, name, file });
    }
  }
  return [...found.values()];
}

export function chosenBrowser() {
  const { windowBrowser } = readJson("preferences.json", {});
  const all = browsers();
  return all.find(({ id }) => id === windowBrowser) ?? all[0];
}