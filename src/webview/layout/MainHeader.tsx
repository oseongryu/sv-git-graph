import type { GitRepo } from "@/types";
import { Checkbox } from "@/webview/components/ui/Checkbox";
import { Dropdown } from "@/webview/components/ui/Dropdown";
import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { hostInit } from "@/host/init";
import { host } from "@/host/transport";
import { TOOLBAR_HEIGHT } from "@/webview/constants";
import {
  openContextMenu,
  refresh,
  selectBranches,
  selectRepo,
  setShowRemoteBranch
} from "@/webview/lib/actions";
import { copyToClipboard } from "@/webview/lib/actions/clipboard";
import { closeFind, findOpen, openFind } from "@/webview/lib/find";
import { fetchAll, fetchMenu, openPullDialog, openPushDialog } from "@/webview/lib/menus";
import { canUseScm, scmShown, toggleScm } from "@/webview/lib/scm-panel";
import { goToHead } from "@/webview/lib/shortcuts";
import {
  branchList,
  commitHead,
  commitList,
  headBranch,
  hostError,
  remoteList,
  selectedBranches,
  selectedRepo,
  showRemoteBranch,
  tracking
} from "@/webview/lib/stores";
import { openSettings } from "@/webview/lib/tabs";
import {
  canOpenTerminal,
  hideTerminal,
  showTerminal,
  terminalShown
} from "@/webview/lib/terminals";
import { keyLabel } from "@/webview/utils/keys";

function repoOption(repo: GitRepo) {
  return { label: repo.name, value: repo.path };
}

function branchOption(value: string) {
  return { label: value.startsWith("remotes/") ? value.slice(8) : value, value };
}

const count = (value: number | undefined) => (value ? <span>{value}</span> : null);

function openClaude() {
  host.call("openClaude", null).catch((error: unknown) => {
    hostError.value = error instanceof Error ? error.message : String(error);
  });
}

function RemoteButtons() {
  const branch = headBranch.value;
  const upstream = tracking.value?.upstream;

  return (
    <>
      <IconButton
        title={window.l10n.fetchTooltip}
        onClick={fetchAll}
        onContextMenu={(event) => openContextMenu(event, "fetch", fetchMenu())}
      >
        <LineIcon name="fetch" />
      </IconButton>
      {branch !== null && (
        <>
          <IconButton
            title={
              upstream === undefined
                ? window.l10n.noUpstream
                : window.l10n.pullTooltip.replace("{0}", upstream)
            }
            disabled={upstream === undefined}
            onClick={() => openPullDialog(upstream ?? "")}
          >
            <LineIcon name="pull" />
            {count(tracking.value?.behind)}
          </IconButton>
          <IconButton
            title={window.l10n.pushTooltip.replace("{0}", branch)}
            onClick={() => openPushDialog(branch)}
          >
            <LineIcon name="push" />
            {count(tracking.value?.ahead)}
          </IconButton>
        </>
      )}
      <span class="mx-1 h-4 border-l border-line" />
    </>
  );
}

export function MainHeader({ repos }: { repos: Array<GitRepo> }) {
  const repoPath = selectedRepo.value;
  const noCommits = commitList.value?.length === 0 && commitHead.value === null;

  return (
    <header
      class="@container/header relative z-10 shrink-0 border-b border-line bg-editor text-ui"
      style={`height: ${TOOLBAR_HEIGHT}px`}
    >
      <div class="flex h-full items-center gap-4 px-3">
        {canUseScm() && (
          <span class="-mx-2">
            <IconButton
              title={keyLabel(`${window.l10n.scm} (Ctrl+B)`)}
              pressed={scmShown()}
              onClick={toggleScm}
            >
              <LineIcon name="sidebar" />
            </IconButton>
          </span>
        )}
        {repos.length > 1 ? (
          <Dropdown
            label={window.l10n.repo}
            class="max-w-56"
            options={repos.map(repoOption)}
            values={repoPath === undefined ? [] : [repoPath]}
            onChange={([path]) => path !== undefined && selectRepo(path)}
          />
        ) : (
          repoPath !== undefined && (
            <button
              type="button"
              class="min-w-0 cursor-pointer truncate rounded-sm px-1 font-semibold hover:bg-btn-hover"
              title={`${window.l10n.copyRepoPath}\n${repoPath}`}
              onClick={() => copyToClipboard(window.l10n.typeRepoPath, repoPath)}
            >
              {repos.find((repo) => repo.path === repoPath)?.name ?? repoPath}
            </button>
          )
        )}
        {!noCommits && (
          <>
            <Dropdown
              label={window.l10n.branch}
              class="max-w-72"
              allLabel={window.l10n.showAll}
              options={(branchList.value ?? []).map(branchOption)}
              values={selectedBranches.value ?? []}
              onChange={selectBranches}
              disabled={branchList.value === undefined}
            />
            <Checkbox
              label={window.l10n.showRemoteBranches}
              title={window.l10n.showRemoteBranches}
              checked={showRemoteBranch.value}
              onInput={(e) => setShowRemoteBranch(e.currentTarget.checked)}
            />
          </>
        )}
        <div class="ml-auto flex shrink-0 items-center gap-0.5">
          {remoteList.value.length > 0 && <RemoteButtons />}
          <IconButton title={window.l10n.goToHead} onClick={goToHead}>
            <LineIcon name="head" />
          </IconButton>
          <IconButton
            title={keyLabel(`${window.l10n.find} (Ctrl+F)`)}
            pressed={findOpen.value}
            onClick={() => (findOpen.value ? closeFind() : openFind())}
          >
            <LineIcon name="find" />
          </IconButton>
          <IconButton title={keyLabel(`${window.l10n.refresh} (Ctrl+R)`)} onClick={refresh}>
            <LineIcon name="refresh" />
          </IconButton>
          {canOpenTerminal() && (
            <IconButton
              title={keyLabel(`${window.l10n.terminalToggle} (Ctrl+\`)`)}
              pressed={terminalShown.value}
              onClick={() => (terminalShown.value ? hideTerminal() : showTerminal())}
            >
              <LineIcon name="terminal" />
            </IconButton>
          )}
          {hostInit().claude === true && (
            <IconButton title={window.l10n.claudeSessions} onClick={openClaude}>
              <LineIcon name="chat" />
            </IconButton>
          )}
          <IconButton title={keyLabel(`${window.l10n.settings} (Ctrl+,)`)} onClick={() => openSettings()}>
            <LineIcon name="settings" />
          </IconButton>
        </div>
      </div>
    </header>
  );
}