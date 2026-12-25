import "./styles.css";

import { render } from "preact";
import { useEffect } from "preact/hooks";

import { hostInit } from "@/host/local";

import { App } from "./App";
import { Button } from "./components/ui/Button";
import { selectRepo } from "./lib/actions";
import { initDispatcher } from "./lib/dispatcher";
import { loadRepoList, repoListError } from "./lib/load-repos";
import { setHostLocale } from "./lib/locale";
import { rpcClient } from "./lib/rpc/rpc-client";
import { initializeStores, selectedRepo } from "./lib/stores";
import { repoListStore } from "./lib/stores/repo-list.store";
import { initializeWebviewConfig } from "./lib/webview-config";
import { LoadingPage } from "./pages/LoadingPage";
import { NoRepoPage } from "./pages/NoRepoPage";

const root = document.getElementById("app")!;

rpcClient.init();
initDispatcher();
render(<LoadingPage />, root);

void main().catch((error: unknown) => {
  render(
    <div role="alert">
      {window.l10n.unableToStart.replace(
        "{0}",
        error instanceof Error ? error.message : String(error)
      )}
    </div>,
    root
  );
});

async function main() {
  const { config } = await rpcClient.request("webview.initialize", null);
  setHostLocale(config.locale);
  initializeWebviewConfig(config);
  initializeStores(config.initialLoadCommits);

  render(<Root />, root);
  await loadRepoList();
}

function Root() {
  const repos = repoListStore.get();
  const error = repoListError.value;

  useEffect(() => {
    if (repos === undefined) {
      return;
    }

    if (repos.length === 0) {
      selectedRepo.value = undefined;
      return;
    }

    const initialRepo = hostInit().initialRepo;
    const firstRepo = repos.find((repo) => repo.path === initialRepo) ?? repos[0];
    if (firstRepo !== undefined && !repos.some((repo) => repo.path === selectedRepo.value)) {
      selectRepo(firstRepo.path);
    }
  }, [repos]);

  if (error !== undefined) {
    return (
      <div role="alert">
        <p>{window.l10n.unableToLoadRepos.replace("{0}", error)}</p>
        <Button onClick={() => void loadRepoList()}>{window.l10n.retry}</Button>
      </div>
    );
  }

  if (repos === undefined) {
    return <LoadingPage />;
  }

  return repos.length === 0 ? <NoRepoPage /> : <App repos={repos} />;
}