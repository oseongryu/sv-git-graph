import type { HostEvent, HostMethod, HostMethods } from "./contract";

type Call = <M extends HostMethod>(
  method: M,
  params: HostMethods[M]["params"]
) => Promise<HostMethods[M]["result"]>;

type Transport = { call: Call; listen: (handler: (event: HostEvent) => void) => void };

const CHANNEL = "git-graph";

const pageParams = new URLSearchParams(location.hash.slice(1));

function httpTransport(): Transport {
  const token = pageParams.get("token") ?? "";
  const root = pageParams.get("root") ?? "";

  return {
    async call(method, params) {
      const response = await fetch("/rpc", {
        method: "POST",
        headers: { "content-type": "application/json", "x-git-graph-token": token },
        body: JSON.stringify({ root, method, params })
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error ?? response.statusText);
      }
      return body.result;
    },
    listen(handler) {
      const source = new EventSource(`/events?${new URLSearchParams({ token, root })}`);
      source.onmessage = (event) => handler(JSON.parse(event.data));
    }
  };
}

function frameTransport(): Transport {
  const pending = new Map<number, { resolve: (value: never) => void; reject: (e: Error) => void }>();
  let handler: ((event: HostEvent) => void) | undefined;
  let nextId = 1;

  window.addEventListener("message", ({ source, data }) => {
    if (source !== window.parent || data?.channel !== CHANNEL) {
      return;
    }
    if (typeof data.event === "string") {
      handler?.(data);
      return;
    }
    const request = pending.get(data.id);
    pending.delete(data.id);
    if (data.ok) {
      request?.resolve(data.result as never);
    } else {
      request?.reject(new Error(String(data.error)));
    }
  });

  return {
    call: (method, params) =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        window.parent.postMessage({ channel: CHANNEL, id, method, params }, "*");
      }),
    listen(next) {
      handler = next;
    }
  };
}

/** `terminal` 을 준 호스트의 셸에 잇는다. 주고받는 형식은 `TerminalMessage` 와 `TerminalRequest` 다. */
export function openTerminalSocket(options: Record<string, string>) {
  const token = pageParams.get("token") ?? "";
  const root = pageParams.get("root") ?? "";
  return new WebSocket(
    `ws://${location.host}/terminal?${new URLSearchParams({ ...options, token, root })}`
  );
}

export const host: Transport = window.parent === window ? httpTransport() : frameTransport();