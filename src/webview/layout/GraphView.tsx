import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

import { CommitTable } from "@/webview/components/commit/CommitTable";
import { FindWidget } from "@/webview/components/find/FindWidget";
import { Button } from "@/webview/components/ui/Button";
import { Loading } from "@/webview/components/ui/Loading";
import { loadMoreCommits } from "@/webview/lib/actions";
import { measureRoom } from "@/webview/lib/columns";
import {
  commitHead,
  commitList,
  headBranch,
  loadedCommits,
  maxCommits,
  moreCommitsAvailable
} from "@/webview/lib/stores";
import { NoCommitsPage } from "@/webview/pages/NoCommitsPage";

/** 화면 아래로 이만큼 남았을 때 미리 불러온다. */
const PRELOAD_MARGIN = "600px";

function LoadMore() {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMoreCommits();
        }
      },
      { root: box.current!.closest("[data-scroller]"), rootMargin: PRELOAD_MARGIN }
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} class="flex justify-center py-4">
      <Button onClick={loadMoreCommits}>{window.l10n.loadMore}</Button>
    </div>
  );
}

function Commits() {
  const commits = commitList.value;

  if (commits === undefined) {
    return (
      <main class="grid h-full place-items-center">
        <Loading />
      </main>
    );
  }

  if (commits.length === 0 && commitHead.value === null) {
    return <NoCommitsPage />;
  }

  return (
    <main class="relative">
      <CommitTable commits={commits} head={commitHead.value} headBranch={headBranch.value} />
      {moreCommitsAvailable.value &&
        (loadedCommits.value < maxCommits.value ? <Loading /> : <LoadMore />)}
    </main>
  );
}

export function GraphView() {
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = scroller.current!;
    const measure = () => measureRoom(box.clientWidth);
    measure();
    if (window.parent === window) {
      box.focus({ preventScroll: true });
    }
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <div class="relative min-h-0 min-w-0 [grid-area:graph]">
      <FindWidget />
      <div
        ref={scroller}
        data-scroller
        tabIndex={-1}
        class="h-full overflow-x-hidden overflow-y-auto outline-none"
      >
        <Commits />
      </div>
    </div>
  );
}