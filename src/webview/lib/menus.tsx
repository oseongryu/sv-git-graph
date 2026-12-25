import type {
  GitCommitNode,
  GitFileChange,
  GitRef,
  GitResetMode,
  MergeMode,
  PullMode,
  PushMode
} from "@/backend/types";
import { abbrevCommit } from "@/backend/utils/string";
import { UNCOMMITTED_CHANGES } from "@/webview/constants";
import {
  openDetails,
  openFormDialog,
  openRunningDialog,
  requestTagDetails,
  runAction,
  selectBranches
} from "@/webview/lib/actions";
import { copyToClipboard } from "@/webview/lib/actions/clipboard";
import { preferences } from "@/webview/lib/preferences";
import { splitRemote } from "@/webview/lib/remotes";
import {
  branchList,
  commitHead,
  commitList,
  headBranch,
  remoteList,
  selectedBranches,
  selectedRepo,
  tracking
} from "@/webview/lib/stores";
import { openEntries, viewDiff } from "@/webview/lib/tools";
import type { ActionCommand, ContextMenuEntry, DialogInput } from "@/webview/types";
import { format } from "@/webview/utils/format";

/** Commit message of every loaded commit, by hash. It labels the parents of a merge. */
export type CommitMessages = ReadonlyMap<string, string>;

/**
 * Keys that tell a commit row or a ref label that its own menu is open.
 * A ref name is unique per type, so the pair identifies one label.
 */
export function commitMenuSource(hash: string) {
  return `commit:${hash}`;
}

export function refMenuSource(gitRef: GitRef) {
  return `ref:${gitRef.type}:${gitRef.name}`;
}

/** A hash or a ref name, as the dialogs show it. */
function Name({ children }: { children: string }) {
  return (
    <b>
      <i>{children}</i>
    </b>
  );
}

function CurrentBranch() {
  return <b>{headBranch.value ?? window.l10n.labelCurrentBranch}</b>;
}

/** 원격과 통신하거나 오래 걸리는 작업 — 끝날 때까지 진행 창을 띄운다. */
function runLong(message: string, command: ActionCommand) {
  openRunningDialog(message);
  runAction(command);
}

type SelectInput = Extract<DialogInput, { kind: "select" }>;

function remoteSelect(value: string | undefined = remoteList.value[0]): SelectInput {
  return {
    kind: "select",
    label: window.l10n.labelRemote,
    value: value ?? "",
    options: remoteList.value.map((remote) => ({ label: remote, value: remote }))
  };
}

/** 비워 두면 원격을 건드리지 않는 선택 칸. */
function optionalRemoteSelect(label: string): SelectInput {
  return {
    kind: "select",
    label,
    value: "",
    options: [
      { label: window.l10n.remoteNone, value: "" },
      ...remoteList.value.map((remote) => ({ label: remote, value: remote }))
    ]
  };
}

function copyEntry(title: string, type: string, text: string): ContextMenuEntry {
  return { title, onClick: () => copyToClipboard(type, text) };
}

/** One line per parent, so the user can tell which side of a merge to take. */
function parentSelect(commit: GitCommitNode, messages: CommitMessages): Array<DialogInput> {
  if (commit.parentHashes.length < 2) {
    return [];
  }
  return [
    {
      kind: "select",
      label: window.l10n.dialogParent,
      value: "1",
      options: commit.parentHashes.map((hash, index) => {
        const message = messages.get(hash);
        return {
          label: message === undefined ? abbrevCommit(hash) : `${abbrevCommit(hash)}: ${message}`,
          value: String(index + 1)
        };
      })
    }
  ];
}

function mergeEntry(target: string, label: string, source: string): ContextMenuEntry {
  return {
    title: `${window.l10n.merge}…`,
    onClick: () =>
      openFormDialog({
        message: format(window.l10n.dialogMergeConfirm, <Name>{label}</Name>, <CurrentBranch />),
        inputs: [
          {
            kind: "select",
            value: "no-ff",
            options: [
              { label: window.l10n.mergeNoFf, value: "no-ff" },
              { label: window.l10n.mergeFf, value: "ff" },
              { label: window.l10n.mergeSquash, value: "squash" },
              { label: window.l10n.mergeNoCommit, value: "no-commit" }
            ]
          }
        ],
        action: window.l10n.dialogYesMerge,
        source,
        onSubmit: ([mode]) => runAction({ command: "merge", target, mode: mode as MergeMode })
      })
  };
}

function rebaseEntry(target: string, label: string, source: string): ContextMenuEntry {
  return {
    title: `${window.l10n.rebase}…`,
    onClick: () =>
      openFormDialog({
        message: format(window.l10n.dialogRebaseConfirm, <CurrentBranch />, <Name>{label}</Name>),
        inputs: [{ kind: "checkbox", label: window.l10n.rebaseIgnoreDate, value: false }],
        action: window.l10n.dialogYesRebase,
        source,
        onSubmit: ([ignoreDate]) =>
          runLong(window.l10n.rebasing, { command: "rebase", target, ignoreDate })
      })
  };
}

function createBranchEntry(commitHash: string, source: string): ContextMenuEntry {
  return {
    title: `${window.l10n.createBranch}…`,
    onClick: () =>
      openFormDialog({
        message: format(
          window.l10n.dialogCreateBranchTitle,
          <Name>{abbrevCommit(commitHash)}</Name>
        ),
        inputs: [
          { kind: "ref", value: "" },
          { kind: "checkbox", label: window.l10n.dialogCreateBranchCheckout, value: false }
        ],
        action: window.l10n.dialogCreateBranchSubmit,
        source,
        onSubmit: ([branchName, checkout]) =>
          runAction({ command: "createBranch", branchName, commitHash, checkout })
      })
  };
}

/**
 * HEAD 에서 병합 없이 이어지는 커밋만 뺄 수 있다. 다른 가지의 커밋에 실행하면
 * 현재 브랜치가 엉뚱한 자리로 옮겨 간다.
 */
function canDrop(commit: GitCommitNode): boolean {
  const byHash = new Map(commitList.value?.map((node) => [node.hash, node]));
  let node = commitHead.value === null ? undefined : byHash.get(commitHead.value);
  while (node?.parentHashes.length === 1) {
    if (node.hash === commit.hash) {
      return true;
    }
    node = byHash.get(node.parentHashes[0]!);
  }
  return false;
}

export function commitMenu(
  commit: GitCommitNode,
  messages: CommitMessages
): Array<ContextMenuEntry> {
  const hash = commit.hash;
  const source = commitMenuSource(hash);
  if (hash === UNCOMMITTED_CHANGES) {
    return uncommittedMenu(source);
  }
  if (commit.stash !== undefined) {
    return stashMenu(hash, commit.stash.selector, source);
  }

  const shortHash = abbrevCommit(hash);
  const confirm = (template: string, action: string, onSubmit: () => void) =>
    openFormDialog({
      message: format(template, <Name>{shortHash}</Name>),
      inputs: [],
      action,
      source,
      onSubmit
    });
  const drop: ContextMenuEntry = {
    title: `${window.l10n.drop}…`,
    onClick: () =>
      confirm(window.l10n.dialogDropConfirm, window.l10n.dialogYesDrop, () =>
        runLong(window.l10n.rebasing, { command: "dropCommit", commitHash: hash })
      )
  };

  const compare: ContextMenuEntry = {
    title: window.l10n.compareWithWorkingTree,
    onClick: () => openDetails(hash, UNCOMMITTED_CHANGES)
  };

  return [
    {
      title: `${window.l10n.addTag}…`,
      onClick: () =>
        openFormDialog({
          message: format(window.l10n.dialogAddTagTitle, <Name>{shortHash}</Name>),
          inputs: [
            { kind: "ref", label: window.l10n.dialogAddTagName, value: "" },
            {
              kind: "select",
              label: window.l10n.dialogAddTagType,
              value: "annotated",
              options: [
                { label: window.l10n.dialogAddTagTypeAnnotated, value: "annotated" },
                { label: window.l10n.dialogAddTagTypeLightweight, value: "lightweight" }
              ]
            },
            {
              kind: "text",
              label: window.l10n.dialogAddTagMessage,
              value: "",
              placeholder: window.l10n.dialogAddTagOptional
            },
            optionalRemoteSelect(window.l10n.push)
          ],
          action: window.l10n.dialogAddTagSubmit,
          source,
          onSubmit: ([tagName, type, message, pushTo]) => {
            const command: ActionCommand = {
              command: "addTag",
              tagName,
              commitHash: hash,
              lightweight: type === "lightweight",
              message,
              pushTo: pushTo || null
            };
            if (pushTo === "") {
              runAction(command);
            } else {
              runLong(window.l10n.pushing, command);
            }
          }
        })
    },
    createBranchEntry(hash, source),
    null,
    {
      title: `${window.l10n.checkout}…`,
      onClick: () =>
        confirm(window.l10n.dialogCheckoutConfirm, window.l10n.checkout, () =>
          runAction({ command: "checkoutCommit", commitHash: hash })
        )
    },
    {
      title: `${window.l10n.cherryPick}…`,
      onClick: () =>
        openFormDialog({
          message: format(window.l10n.dialogCherryPickConfirm, <Name>{shortHash}</Name>),
          inputs: [
            { kind: "checkbox", label: window.l10n.cherryPickRecordOrigin, value: false },
            { kind: "checkbox", label: window.l10n.cherryPickNoCommit, value: false },
            ...parentSelect(commit, messages)
          ],
          action: window.l10n.dialogYesCherryPick,
          source,
          onSubmit: ([recordOrigin, noCommit, parentIndex]) =>
            runAction({
              command: "cherrypickCommit",
              commitHash: hash,
              parentIndex: Number(parentIndex ?? 0),
              recordOrigin: recordOrigin === true,
              noCommit: noCommit === true
            })
        })
    },
    {
      title: `${window.l10n.revert}…`,
      onClick: () =>
        openFormDialog({
          message: format(window.l10n.dialogRevertConfirm, <Name>{shortHash}</Name>),
          inputs: parentSelect(commit, messages),
          action: window.l10n.dialogYesRevert,
          source,
          onSubmit: ([parentIndex]) =>
            runAction({
              command: "revertCommit",
              commitHash: hash,
              parentIndex: Number(parentIndex ?? 0)
            })
        })
    },
    ...(canDrop(commit) ? [drop] : []),
    null,
    mergeEntry(hash, shortHash, source),
    rebaseEntry(hash, shortHash, source),
    {
      title: `${window.l10n.reset}…`,
      onClick: () =>
        openFormDialog({
          message: format(
            window.l10n.dialogResetConfirm,
            <CurrentBranch />,
            <Name>{shortHash}</Name>
          ),
          inputs: [
            {
              kind: "select",
              value: "mixed",
              options: [
                { label: window.l10n.dialogResetSoft, value: "soft" },
                { label: window.l10n.dialogResetMixed, value: "mixed" },
                { label: window.l10n.dialogResetHard, value: "hard" }
              ]
            }
          ],
          action: window.l10n.dialogYesReset,
          source,
          onSubmit: ([resetMode]) =>
            runAction({
              command: "resetToCommit",
              commitHash: hash,
              resetMode: resetMode as GitResetMode
            })
        })
    },
    null,
    ...(commitList.value?.[0]?.hash === UNCOMMITTED_CHANGES ? [compare] : []),
    copyEntry(window.l10n.copyCommitHash, window.l10n.typeCommitHash, hash),
    copyEntry(window.l10n.copyCommitSubject, window.l10n.typeCommitSubject, commit.message)
  ];
}

export function uncommittedMenu(source: string): Array<ContextMenuEntry> {
  return [
    {
      title: `${window.l10n.stash}…`,
      onClick: () =>
        openFormDialog({
          message: window.l10n.dialogStashTitle,
          inputs: [
            {
              kind: "text",
              label: window.l10n.dialogAddTagMessage,
              value: "",
              placeholder: window.l10n.dialogAddTagOptional
            },
            { kind: "checkbox", label: window.l10n.stashUntracked, value: true }
          ],
          action: window.l10n.dialogYesStash,
          source,
          onSubmit: ([message, includeUntracked]) =>
            runAction({ command: "stashPush", message, includeUntracked })
        })
    },
    null,
    {
      title: `${window.l10n.resetUncommitted}…`,
      onClick: () =>
        openFormDialog({
          message: window.l10n.dialogResetUncommitted,
          inputs: [
            {
              kind: "select",
              value: "mixed",
              options: [
                { label: window.l10n.resetUncommittedMixed, value: "mixed" },
                { label: window.l10n.resetUncommittedHard, value: "hard" }
              ]
            }
          ],
          action: window.l10n.dialogYesReset,
          source,
          onSubmit: ([resetMode]) =>
            runAction({ command: "resetUncommitted", resetMode: resetMode as GitResetMode })
        })
    },
    {
      title: `${window.l10n.clean}…`,
      onClick: () =>
        openFormDialog({
          message: window.l10n.dialogCleanConfirm,
          inputs: [{ kind: "checkbox", label: window.l10n.cleanDirectories, value: true }],
          action: window.l10n.dialogYesDelete,
          source,
          onSubmit: ([directories]) => runAction({ command: "cleanUntracked", directories })
        })
    }
  ];
}

function stashMenu(hash: string, selector: string, source: string): Array<ContextMenuEntry> {
  const restore = (pop: boolean): ContextMenuEntry => ({
    title: `${pop ? window.l10n.stashPop : window.l10n.stashApply}…`,
    onClick: () =>
      openFormDialog({
        message: format(
          pop ? window.l10n.dialogStashPop : window.l10n.dialogStashApply,
          <Name>{selector}</Name>
        ),
        inputs: [{ kind: "checkbox", label: window.l10n.stashReinstateIndex, value: false }],
        action: pop ? window.l10n.stashPop : window.l10n.stashApply,
        source,
        onSubmit: ([reinstateIndex]) =>
          runAction({ command: "stashApply", hash, pop, reinstateIndex })
      })
  });

  return [
    restore(false),
    restore(true),
    {
      title: `${window.l10n.stashDrop}…`,
      onClick: () =>
        openFormDialog({
          message: format(window.l10n.dialogStashDrop, <Name>{selector}</Name>),
          inputs: [],
          action: window.l10n.dialogYesDelete,
          source,
          onSubmit: () => runAction({ command: "stashDrop", hash })
        })
    },
    {
      title: `${window.l10n.stashBranch}…`,
      onClick: () =>
        openFormDialog({
          message: format(window.l10n.dialogCreateBranchTitle, <Name>{selector}</Name>),
          inputs: [{ kind: "ref", value: "" }],
          action: window.l10n.dialogCreateBranchSubmit,
          source,
          onSubmit: ([branchName]) => runAction({ command: "stashBranch", hash, branchName })
        })
    },
    null,
    copyEntry(window.l10n.copyStashName, window.l10n.typeStashName, selector),
    copyEntry(window.l10n.copyCommitHash, window.l10n.typeCommitHash, hash)
  ];
}

/**
 * Check out a branch. A local branch is checked out as it is. A remote branch
 * needs a name for the local branch that tracks it.
 */
export function checkoutBranchAction(gitRef: GitRef) {
  if (gitRef.type === "head") {
    runAction({ command: "checkoutBranch", branchName: gitRef.name, remoteBranch: null });
    return;
  }

  if (gitRef.type !== "remote") {
    return;
  }

  const localName = splitRemote(gitRef.name)?.branchName ?? gitRef.name;
  if (branchList.value?.includes(localName)) {
    openFormDialog({
      message: format(window.l10n.dialogCheckoutExisting, <Name>{localName}</Name>),
      inputs: [],
      action: window.l10n.checkout,
      source: refMenuSource(gitRef),
      onSubmit: () =>
        runAction({ command: "checkoutBranch", branchName: localName, remoteBranch: null })
    });
    return;
  }

  openFormDialog({
    message: format(window.l10n.dialogCreateBranchTitle, <Name>{gitRef.name}</Name>),
    inputs: [{ kind: "ref", value: localName }],
    action: window.l10n.checkoutBranch,
    source: refMenuSource(gitRef),
    onSubmit: ([branchName]) =>
      runAction({ command: "checkoutBranch", branchName, remoteBranch: gitRef.name })
  });
}

function tagMenu(gitRef: GitRef): Array<ContextMenuEntry> {
  const source = refMenuSource(gitRef);
  const push: ContextMenuEntry = {
    title: `${window.l10n.pushTag}…`,
    onClick: () =>
      openFormDialog({
        message: format(window.l10n.dialogPushTagConfirm, <Name>{gitRef.name}</Name>),
        inputs: [remoteSelect()],
        action: window.l10n.push,
        source,
        onSubmit: ([remote]) =>
          runLong(window.l10n.pushing, { command: "pushTag", tagName: gitRef.name, remote })
      })
  };

  return [
    { title: window.l10n.tagDetails, onClick: () => requestTagDetails(gitRef.name) },
    {
      title: `${window.l10n.deleteTag}…`,
      onClick: () =>
        openFormDialog({
          message: format(
            window.l10n.dialogDeleteConfirm,
            window.l10n.labelTag,
            <Name>{gitRef.name}</Name>
          ),
          inputs:
            remoteList.value.length > 0 ? [optionalRemoteSelect(window.l10n.deleteOnRemote)] : [],
          action: window.l10n.dialogYesDelete,
          source,
          onSubmit: ([remote]) => {
            const command = { command: "deleteTag", tagName: gitRef.name } as const;
            if (typeof remote === "string" && remote !== "") {
              runLong(window.l10n.deletingRemote, { ...command, remote });
            } else {
              runAction({ ...command, remote: null });
            }
          }
        })
    },
    ...(remoteList.value.length > 0 ? [push] : []),
    null,
    copyEntry(window.l10n.copyTagName, window.l10n.typeTagName, gitRef.name)
  ];
}

/** 그래프에 보일 브랜치를 이 브랜치로 좁히거나 더하고 뺀다. `name` 은 `branchList` 의 이름. */
function filterEntries(name: string): Array<ContextMenuEntry> {
  const selected = selectedBranches.value ?? [];
  const included = selected.includes(name);
  const only = selected.length === 1 && included;
  return [
    ...(only
      ? []
      : [{ title: window.l10n.filterOnly, onClick: () => selectBranches([name]) }]),
    ...(selected.length === 0
      ? []
      : [
          {
            title: included ? window.l10n.filterRemove : window.l10n.filterAdd,
            onClick: () =>
              selectBranches(
                included ? selected.filter((other) => other !== name) : [...selected, name]
              )
          }
        ])
  ];
}

export function openPushDialog(branchName: string, source: string | null = null) {
  const upstream =
    branchName === headBranch.value && tracking.value !== null
      ? splitRemote(tracking.value.upstream)
      : null;
  openFormDialog({
    message: format(window.l10n.dialogPushBranch, <Name>{branchName}</Name>),
    inputs: [
      remoteSelect(upstream?.remote),
      {
        kind: "select",
        label: window.l10n.labelMode,
        value: "normal",
        options: [
          { label: window.l10n.pushNormal, value: "normal" },
          { label: window.l10n.pushLease, value: "force-with-lease" },
          { label: window.l10n.pushForce, value: "force" }
        ]
      },
      { kind: "checkbox", label: window.l10n.pushSetUpstream, value: upstream === null }
    ],
    action: window.l10n.push,
    source,
    onSubmit: ([remote, mode, setUpstream]) =>
      runLong(window.l10n.pushing, {
        command: "pushBranch",
        remote,
        branchName,
        setUpstream,
        mode: mode as PushMode
      })
  });
}

/** 같은 이름의 업스트림이 있으면 바로, 없으면 물어보고 푸시한다. */
export function pushCurrentBranch() {
  const branchName = headBranch.value;
  if (branchName === null) {
    return;
  }
  const upstream = tracking.value === null ? null : splitRemote(tracking.value.upstream);
  if (upstream?.branchName !== branchName) {
    openPushDialog(branchName);
    return;
  }
  runLong(window.l10n.pushing, {
    command: "pushBranch",
    remote: upstream.remote,
    branchName,
    setUpstream: false,
    mode: "normal"
  });
}

export function openPullDialog(remoteBranch: string, source: string | null = null) {
  const target = splitRemote(remoteBranch);
  if (target === null) {
    return;
  }
  openFormDialog({
    message: format(window.l10n.dialogPull, <Name>{remoteBranch}</Name>, <CurrentBranch />),
    inputs: [
      {
        kind: "select",
        value: "merge",
        options: [
          { label: window.l10n.pullMerge, value: "merge" },
          { label: window.l10n.pullRebase, value: "rebase" },
          { label: window.l10n.pullFfOnly, value: "ff-only" },
          { label: window.l10n.pullNoFf, value: "no-ff" },
          { label: window.l10n.pullSquash, value: "squash" }
        ]
      }
    ],
    action: window.l10n.pull,
    source,
    onSubmit: ([mode]) =>
      runLong(window.l10n.pulling, { command: "pullBranch", ...target, mode: mode as PullMode })
  });
}

export function fetchAll() {
  const prune = preferences.fetchAndPrune.value;
  runLong(window.l10n.fetching, { command: "fetch", remote: null, prune, pruneTags: false });
}

export function fetchMenu(): Array<ContextMenuEntry> {
  return [
    { title: window.l10n.fetchAll, onClick: fetchAll },
    {
      title: `${window.l10n.fetchOptions}…`,
      onClick: () =>
        openFormDialog({
          message: window.l10n.fetchOptions,
          inputs: [
            {
              kind: "select",
              label: window.l10n.labelRemote,
              value: "",
              options: [
                { label: window.l10n.remoteAll, value: "" },
                ...remoteList.value.map((remote) => ({ label: remote, value: remote }))
              ]
            },
            { kind: "checkbox", label: window.l10n.fetchPrune, value: true },
            { kind: "checkbox", label: window.l10n.fetchPruneTags, value: false }
          ],
          action: window.l10n.fetch,
          source: null,
          onSubmit: ([remote, prune, pruneTags]) =>
            runLong(window.l10n.fetching, {
              command: "fetch",
              remote: remote || null,
              prune,
              pruneTags
            })
        })
    }
  ];
}

function localBranchMenu(gitRef: GitRef, isHeadBranch: boolean): Array<ContextMenuEntry> {
  const source = refMenuSource(gitRef);
  const { name } = gitRef;
  const published = remoteList.value.filter((remote) =>
    branchList.value?.includes(`remotes/${remote}/${name}`)
  );
  const upstream = tracking.value?.upstream;

  const checkout: ContextMenuEntry = {
    title: window.l10n.checkoutBranch,
    onClick: () => checkoutBranchAction(gitRef)
  };
  const rename: ContextMenuEntry = {
    title: `${window.l10n.renameBranch}…`,
    onClick: () =>
      openFormDialog({
        message: format(window.l10n.dialogRenameBranchTitle, <Name>{name}</Name>),
        inputs: [{ kind: "ref", value: name }],
        action: window.l10n.dialogRenameBranchSubmit,
        source,
        onSubmit: ([newName]) => runAction({ command: "renameBranch", oldName: name, newName })
      })
  };
  const remove: ContextMenuEntry = {
    title: `${window.l10n.deleteBranch}…`,
    onClick: () =>
      openFormDialog({
        message: format(
          window.l10n.dialogDeleteConfirm,
          window.l10n.labelBranch,
          <Name>{name}</Name>
        ),
        inputs: [
          { kind: "checkbox", label: window.l10n.dialogDeleteForceDelete, value: false },
          ...published.map(
            (remote): DialogInput => ({
              kind: "checkbox",
              label: window.l10n.deleteRemoteToo.replace("{0}", `${remote}/${name}`),
              value: false
            })
          )
        ],
        action: window.l10n.deleteBranch,
        source,
        onSubmit: ([forceDelete, ...onRemote]) => {
          const remotes = published.filter((_, index) => onRemote[index] === true);
          const command: ActionCommand = {
            command: "deleteBranch",
            branchName: name,
            forceDelete: forceDelete === true,
            remotes
          };
          if (remotes.length > 0) {
            runLong(window.l10n.deletingRemote, command);
          } else {
            runAction(command);
          }
        }
      })
  };
  const pull: ContextMenuEntry = {
    title: `${window.l10n.pull}…`,
    onClick: () => openPullDialog(upstream ?? "", source)
  };
  const push: ContextMenuEntry = {
    title: `${window.l10n.push}…`,
    onClick: () => openPushDialog(name, source)
  };

  return [
    ...(isHeadBranch ? [rename] : [checkout, rename, remove]),
    null,
    ...(isHeadBranch ? [] : [mergeEntry(name, name, source), rebaseEntry(name, name, source)]),
    ...(isHeadBranch && upstream !== undefined ? [pull] : []),
    ...(remoteList.value.length > 0 ? [push] : []),
    null,
    ...filterEntries(name),
    copyEntry(window.l10n.copyBranchName, window.l10n.typeBranchName, name)
  ].filter((entry, index, all) => entry !== null || all[index - 1] !== null);
}

function remoteBranchMenu(gitRef: GitRef): Array<ContextMenuEntry> {
  const source = refMenuSource(gitRef);
  const { name } = gitRef;
  const target = splitRemote(name);
  const remoteEntries: Array<ContextMenuEntry> = [];

  if (target !== null) {
    remoteEntries.push({
      title: `${window.l10n.deleteRemoteBranch}…`,
      onClick: () =>
        openFormDialog({
          message: format(window.l10n.dialogDeleteRemote, <Name>{name}</Name>),
          inputs: [],
          action: window.l10n.dialogYesDelete,
          source,
          onSubmit: () =>
            runLong(window.l10n.deletingRemote, { command: "deleteRemoteBranch", ...target })
        })
    });
    if (branchList.value?.includes(target.branchName) && target.branchName !== headBranch.value) {
      remoteEntries.push({
        title: `${window.l10n.fetchInto}…`,
        onClick: () =>
          openFormDialog({
            message: format(
              window.l10n.dialogFetchInto,
              <Name>{name}</Name>,
              <Name>{target.branchName}</Name>
            ),
            inputs: [{ kind: "checkbox", label: window.l10n.fetchIntoForce, value: false }],
            action: window.l10n.fetch,
            source,
            onSubmit: ([force]) =>
              runLong(window.l10n.fetching, { command: "fetchIntoBranch", ...target, force })
          })
      });
    }
    remoteEntries.push({
      title: `${window.l10n.pullInto}…`,
      onClick: () => openPullDialog(name, source)
    });
  }

  return [
    {
      title: `${window.l10n.checkoutBranch}…`,
      onClick: () => checkoutBranchAction(gitRef)
    },
    ...remoteEntries,
    null,
    mergeEntry(name, name, source),
    rebaseEntry(name, name, source),
    null,
    ...filterEntries(`remotes/${name}`),
    copyEntry(window.l10n.copyBranchName, window.l10n.typeBranchName, name)
  ];
}

/** `isHeadBranch` tells that this ref is the branch that is checked out. */
export function refMenu(gitRef: GitRef, isHeadBranch: boolean): Array<ContextMenuEntry> {
  switch (gitRef.type) {
    case "tag":
      return tagMenu(gitRef);
    case "head":
      return localBranchMenu(gitRef, isHeadBranch);
    case "stash":
      return stashMenu(gitRef.hash, gitRef.name, refMenuSource(gitRef));
    case "remote":
      return remoteBranchMenu(gitRef);
  }
}

export const isBinary = (file: GitFileChange) => file.additions === null && !file.untracked;

function absolutePath(path: string) {
  const full = `${selectedRepo.value}/${path}`;
  return /^[A-Za-z]:/.test(full) ? full.replaceAll("/", "\\") : full;
}

export function fileMenuSource(file: GitFileChange) {
  return `file:${file.newFilePath}`;
}

export const copyPathEntries = (path: string): Array<ContextMenuEntry> => [
  copyEntry(window.l10n.copyRelativePath, window.l10n.typeFilePath, path),
  copyEntry(window.l10n.copyFilePath, window.l10n.typeFilePath, absolutePath(path))
];

export function fileMenu(file: GitFileChange): Array<ContextMenuEntry> {
  const path = file.newFilePath;
  const comparable = !isBinary(file);
  const entries = openEntries(file, comparable);
  if (comparable && file.to !== null && file.type !== "D") {
    entries.splice(2, 0, {
      title: window.l10n.viewDiffWorkingTree,
      onClick: () => viewDiff({ ...file, oldFilePath: path, type: "M", from: file.to!, to: null })
    });
  }
  return [...entries, ...(entries.length > 0 ? [null] : []), ...copyPathEntries(path)];
}