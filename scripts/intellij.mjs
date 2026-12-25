import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { t } from "../server/l10n.mjs";

const TOOL_NAME = "Git Graph";
const EMPTY = '<toolSet name="External Tools">\n</toolSet>\n';
const TOOL = /[ \t]*<tool\b[\s\S]*?<\/tool>[ \t]*(?:\r?\n)?/g;
const COMMAND = /(<option name="COMMAND" value=")([^"]*)(")/;

const MAC = process.platform === "darwin";
const command = fileURLToPath(new URL(MAC ? "../bin/git-graph" : "../bin/git-graph.cmd", import.meta.url));

const escape = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const unescape = (text) =>
  text.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

const newTool = `  <tool name="${TOOL_NAME}" description="${escape(t("toolDescription"))}" showInMainMenu="true" showInEditor="true" showInProject="true" showInSearchPopup="true" disabled="false" useConsole="false" showConsoleOnStdOut="false" showConsoleOnStdErr="false" synchronizeAfterRun="false">
    <exec>
      <option name="COMMAND" value="${escape(command)}" />
      <option name="PARAMETERS" value="&quot;$ProjectFileDir$&quot;" />
      <option name="WORKING_DIRECTORY" value="$ProjectFileDir$" />
    </exec>
  </tool>
`;

const nameOf = (tool) => unescape(/\bname="([^"]*)"/.exec(tool)?.[1] ?? "");

/** IntelliJ 는 저장할 때 홈 폴더를 `$USER_HOME$` 로 바꿔 쓴다. */
const commandOf = (tool) =>
  path.normalize(unescape(COMMAND.exec(tool)?.[2] ?? "").replace("$USER_HOME$", () => os.homedir()));

/** 이름은 IDE 에서 바꿀 수 있어서 실행 파일로 우리 항목을 가린다. */
const isOurs = (tool) => /[\\/]bin[\\/]git-graph(\.cmd)?$/i.test(commandOf(tool));

const samePath = (a, b) => a.toLowerCase() === b.toLowerCase();

function save(file, text) {
  mkdirSync(path.dirname(file), { recursive: true });
  const draft = `${file}.${process.pid}.tmp`;
  writeFileSync(draft, text);
  renameSync(draft, file);
}

function shortcutOf(directory, name) {
  const keymaps = path.join(directory, "keymaps");
  for (const file of existsSync(keymaps) ? readdirSync(keymaps) : []) {
    const text = readFileSync(path.join(keymaps, file), "utf8");
    const at = text.indexOf(`id="Tool_External Tools_${escape(name)}"`);
    const key = at === -1 ? null : /first-keystroke="([^"]+)"/.exec(text.slice(at).split("</action>")[0]);
    if (key) {
      return key[1];
    }
  }
  return null;
}

/** 설치된 JetBrains IDE 마다 외부 도구 파일과 그 안의 우리 항목. */
function ides() {
  const settings = MAC ? path.join(os.homedir(), "Library/Application Support") : process.env.APPDATA;
  const base = path.join(settings ?? "", "JetBrains");
  if (!settings || !existsSync(base)) {
    return [];
  }
  return readdirSync(base)
    .filter((name) => existsSync(path.join(base, name, "options")))
    .map((name) => {
      const directory = path.join(base, name);
      const file = path.join(directory, "tools", "External Tools.xml");
      const text = existsSync(file) ? readFileSync(file, "utf8") : EMPTY;
      const tools = text.match(TOOL) ?? [];
      return { name, directory, file, text, tools, ours: tools.filter(isOurs) };
    });
}

export function toolStatus() {
  return ides().map(({ name, directory, file, ours }) => ({
    ide: name,
    file,
    tools: ours.map((tool) => ({
      name: nameOf(tool),
      command: commandOf(tool),
      exists: existsSync(commandOf(tool)),
      shortcut: shortcutOf(directory, nameOf(tool))
    }))
  }));
}

/** 없으면 등록하고, 있으면 실행 파일 경로만 지금 폴더로 맞춘다. IDE 에서 고친 나머지 값은 둔다. */
export function installTool() {
  return ides().map(({ name, file, text, tools, ours }) => {
    if (ours.length > 0) {
      const stale = ours.filter((tool) => !samePath(commandOf(tool), command));
      if (stale.length === 0) {
        return { ide: name, result: "ideKept" };
      }
      const fixed = stale.reduce(
        (all, tool) =>
          all.replace(tool, () =>
            tool.replace(COMMAND, (_, before, __, after) => before + escape(command) + after)
          ),
        text
      );
      save(file, fixed);
      return { ide: name, result: "ideUpdated" };
    }
    if (tools.some((tool) => nameOf(tool) === TOOL_NAME)) {
      return { ide: name, result: "ideConflict", failed: true };
    }
    if (!text.includes("</toolSet>")) {
      return { ide: name, result: "ideUnreadable", failed: true };
    }
    save(file, text.replace("</toolSet>", () => `${newTool}</toolSet>`));
    return { ide: name, result: "ideAdded" };
  });
}

/** 우리 항목만 뺀다. 다른 외부 도구가 남지 않으면 파일도 지운다. */
export function uninstallTool() {
  return ides().map(({ name, file, text, tools, ours }) => {
    if (ours.length === 0) {
      return { ide: name, result: "none" };
    }
    if (ours.length === tools.length) {
      rmSync(file);
    } else {
      save(file, ours.reduce((all, tool) => all.replace(tool, ""), text));
    }
    return { ide: name, result: "ideRemoved" };
  });
}