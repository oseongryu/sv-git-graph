import { remoteList } from "@/webview/lib/stores";

type RemoteBranch = { remote: string; branchName: string };

/** `origin/feature/a` 를 나눈다. 원격 이름에도 `/` 가 들어갈 수 있어 등록된 이름과 맞춰 본다. */
export function splitRemote(name: string): RemoteBranch | null {
  const remote = remoteList.value
    .filter((candidate) => name.startsWith(`${candidate}/`))
    .toSorted((a, b) => b.length - a.length)[0];
  return remote === undefined ? null : { remote, branchName: name.slice(remote.length + 1) };
}