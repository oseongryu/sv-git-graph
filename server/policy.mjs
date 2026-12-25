import { readFileSync } from "node:fs";

import { t } from "./l10n.mjs";

const policy = JSON.parse(readFileSync(new URL("../policy/git-policy.json", import.meta.url), "utf8"));

const isInsidePath = (path) =>
  path !== "" && !/^([/\\]|[A-Za-z]:)/.test(path) && !path.split(/[/\\]/).includes("..");

/** 허용되지 않는 인자면 사유, 허용이면 `null`. */
export function rejectReason(args) {
  if (!Array.isArray(args) || args.length === 0 || args.length > 64) {
    return t("badArguments");
  }
  if (args.some((arg) => typeof arg !== "string" || arg.includes("\0"))) {
    return t("badArguments");
  }

  const [command, ...rest] = args;
  if (!Object.hasOwn(policy, command)) {
    return t("commandDenied", command);
  }

  const { flags = [], values = {}, pairs = {}, args: patterns = [], more, pathsOnly } = policy[command];
  const split = rest.indexOf("--");
  const head = split === -1 ? rest : rest.slice(0, split);
  const paths = split === -1 ? [] : rest.slice(split + 1);

  let position = 0;
  for (let i = 0; i < head.length; i++) {
    const arg = head[i];
    if (Object.hasOwn(pairs, arg)) {
      const value = head[++i];
      if (value === undefined || !new RegExp(pairs[arg]).test(value)) {
        return t("valueDenied", arg);
      }
    } else if (arg.startsWith("-")) {
      const equals = arg.indexOf("=");
      const name = arg.slice(0, equals);
      const allowed =
        flags.includes(arg) ||
        (equals !== -1 &&
          Object.hasOwn(values, name) &&
          new RegExp(values[name]).test(arg.slice(equals + 1)));
      if (!allowed) {
        return t("optionDenied", arg);
      }
    } else {
      const pattern = patterns[position++] ?? more;
      if (pattern === undefined || !new RegExp(pattern).test(arg)) {
        return t("argumentDenied", arg);
      }
    }
  }

  if (pathsOnly && paths.length === 0) {
    return t("pathRequired");
  }
  return paths.every(isInsidePath) ? null : t("outsideRepo");
}