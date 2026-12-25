import {
  checkoutBranch,
  createBranch,
  deleteBranch,
  deleteRemoteBranch,
  rebase,
  renameBranch
} from "@/backend/actions/branch";
import {
  checkoutCommit,
  cherrypickCommit,
  dropCommit,
  resetToCommit,
  revertCommit
} from "@/backend/actions/commit";
import { merge } from "@/backend/actions/merge";
import { fetch, fetchIntoBranch, pullBranch, pushBranch } from "@/backend/actions/remote";
import {
  cleanUntracked,
  resetUncommitted,
  stashApply,
  stashBranch,
  stashDrop,
  stashPush
} from "@/backend/actions/stash";
import { addTag, deleteTag, pushTag } from "@/backend/actions/tag";
import { Git } from "@/backend/git";
import { loadBranches } from "@/backend/queries/loadBranches";
import { loadChanges } from "@/backend/queries/loadChanges";
import { loadCommits } from "@/backend/queries/loadCommits";
import { loadFileDiff } from "@/backend/queries/loadFileDiff";
import { tagDetails } from "@/backend/queries/tagDetails";
import type { ActionPayload, ActionRequest } from "@/backend/types";
import type { RequestMessage, ResponseMessage, RpcMethodMap, RpcRequest } from "@/types";
import { initPreferences, receivePreferences } from "@/webview/lib/preferences";
import { hostError, repoStates } from "@/webview/lib/stores";

import { hostInit, setHostInit } from "./init";
import { DEFAULT_CONFIG, settings } from "./settings";
import { applyTheme, watchAppearance } from "./theme";
import { host } from "./transport";

type Actions = {
  [K in ActionRequest["command"]]: (git: Git, input: ActionPayload<K>) => Promise<void>;
};

const actions: Actions = {
  addTag,
  checkoutBranch,
  checkoutCommit,
  cherrypickCommit,
  cleanUntracked,
  createBranch,
  deleteBranch,
  deleteRemoteBranch,
  deleteTag,
  dropCommit,
  fetch,
  fetchIntoBranch,
  merge,
  pullBranch,
  pushBranch,
  pushTag,
  rebase,
  renameBranch,
  resetToCommit,
  resetUncommitted,
  revertCommit,
  stashApply,
  stashBranch,
  stashDrop,
  stashPush
};

export { hostInit };

function emit(data: unknown) {
  window.dispatchEvent(new MessageEvent("message", { data }));
}

const rpc: { [M in keyof RpcMethodMap]: (params: never) => Promise<RpcMethodMap[M]["result"]> } = {
  "clipboard.copy": (text: string) => host.call("copy", text),
  "webview.initialize": async () => {
    const init = await host.call("init", null);
    setHostInit(init);
    repoStates.value = init.repoStates ?? {};
    const config = { ...DEFAULT_CONFIG, locale: navigator.language, ...init.config };
    Object.assign(settings, init.config);
    const saved = { ...init.preferences };
    if (init.appearance !== true) {
      delete saved.theme;
      delete saved.locale;
    }
    initPreferences(saved, {
      centerDetails: config.autoCenterCommitDetailsView,
      dateFormat: config.dateFormat,
      fetchAndPrune: config.fetchAndPrune,
      theme: init.theme ?? "auto"
    });
    watchAppearance();
    host.listen((event) => {
      if (event.event === "theme") {
        applyTheme(event.theme);
        return;
      }
      if (event.event === "preferences") {
        receivePreferences(event.values);
        return;
      }
      const body =
        event.event === "repo.updated"
          ? { name: "repo.updated", message: { path: event.path } }
          : { name: "repo.rescan", message: null };
      emit({ kind: "rpc.notify", id: "host", ...body });
    });
    return { config };
  },
  "git.init": async () => {
    const { initTarget } = hostInit();
    if (initTarget === undefined) {
      return false;
    }
    await new Git(initTarget).raw(["init"]);
    emit({ kind: "rpc.notify", id: "host", name: "repo.rescan", message: null });
    return true;
  },
  "repo.scan": async () => ({ repos: await host.call("repos", null) })
};

async function answerRpc({ id, method, params }: RpcRequest) {
  try {
    const result = await rpc[method](params as never);
    emit({ kind: "rpc.response", id, success: true, result });
  } catch (error) {
    emit({ kind: "rpc.response", id, success: false, error: messageOf(error) });
  }
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function answer(msg: RequestMessage): Promise<ResponseMessage | undefined> {
  const git = new Git(msg.repo);

  switch (msg.command) {
    case "loadBranches":
      return { command: msg.command, ...(await loadBranches(git, msg)) };
    case "loadCommits":
      return {
        command: msg.command,
        repo: msg.repo,
        branches: msg.branches,
        maxCommits: msg.maxCommits,
        ...(await loadCommits(git, { ...msg, ...settings }))
      };
    case "loadChanges":
      return {
        command: msg.command,
        ...(await loadChanges(git, { ...msg, ...settings }).catch(() => ({
          key: msg.key,
          details: null,
          files: null
        })))
      };
    case "tagDetails":
      return { command: msg.command, ...(await tagDetails(git, msg.tagName)) };
    case "viewDiff":
      return {
        ...msg,
        diff: await loadFileDiff(git, msg.file, msg.ignoreSpace).catch(() => null)
      };
    case "saveRepoState":
      await host.call("saveState", { repo: msg.repo, state: msg.state });
      return undefined;
    default: {
      const run = actions[msg.command] as (git: Git, input: typeof msg) => Promise<void>;
      const status = await run(git, msg).then(() => null, messageOf);
      return { command: msg.command, status };
    }
  }
}

async function deliver(message: RequestMessage) {
  try {
    const response = await answer(message);
    hostError.value = null;
    if (response !== undefined) {
      emit(response);
    }
  } catch (error) {
    hostError.value = messageOf(error);
  }
}

const loading = new Map<string, { again: boolean }>();

/** 같은 조회가 도는 중이면 끝난 뒤 한 번만 더 돈다. */
async function load(message: RequestMessage) {
  const key = JSON.stringify(message);
  const running = loading.get(key);
  if (running !== undefined) {
    running.again = true;
    return;
  }
  const state = { again: true };
  loading.set(key, state);
  while (state.again) {
    state.again = false;
    await deliver(message);
  }
  loading.delete(key);
}

export const vscode = {
  postMessage(message: RequestMessage | RpcRequest) {
    if ("kind" in message) {
      void answerRpc(message);
    } else if (message.command === "loadBranches" || message.command === "loadCommits") {
      void load(message);
    } else {
      void deliver(message);
    }
  }
};