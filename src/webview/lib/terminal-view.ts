import { signal } from "@preact/signals";

import type { TerminalMessage, TerminalRequest } from "@/host/contract";
import { hostInit } from "@/host/init";
import { host, openTerminalSocket } from "@/host/transport";
import { preferences } from "@/webview/lib/preferences";
import { createResizer } from "@/webview/lib/terminal-resize";
import { MAC } from "@/webview/utils/keys";

const RETRY_MS = 1000;
const RETRIES = 5;
/** 이보다 빨리 실패한 셸은 까닭을 볼 수 있게 남긴다. */
const EARLY_MS = 3000;
/** 끌어서 크기를 바꾸는 동안에는 이만큼 멈췄을 때 한 번만 맞춘다. */
const FIT_DELAY_MS = 100;

/** xterm 이 형에 내놓지 않는 스크롤 막대 설정 값. 스크롤할 것이 있으면 늘 보인다 */
const SCROLLBAR_SHOWN = 3;

type WithScrollbar = {
  _core?: { _viewport?: { _scrollableElement?: { updateOptions(options: { vertical: number }): void } } };
};

const DARK = {
  background: "#181818",
  foreground: "#cccccc",
  cursor: "#cccccc",
  selectionBackground: "#264f78",
  scrollbarSliderBackground: "rgba(121, 121, 121, 0.4)",
  scrollbarSliderHoverBackground: "rgba(100, 100, 100, 0.7)",
  scrollbarSliderActiveBackground: "rgba(191, 191, 191, 0.4)",
  black: "#000000",
  red: "#cd3131",
  green: "#0dbc79",
  yellow: "#e5e510",
  blue: "#2472c8",
  magenta: "#bc3fbc",
  cyan: "#11a8cd",
  white: "#e5e5e5",
  brightBlack: "#666666",
  brightRed: "#f14c4c",
  brightGreen: "#23d18b",
  brightYellow: "#f5f543",
  brightBlue: "#3b8eea",
  brightMagenta: "#d670d6",
  brightCyan: "#29b8db",
  brightWhite: "#e5e5e5"
};

const LIGHT = {
  background: "#f8f8f8",
  foreground: "#3b3b3b",
  cursor: "#3b3b3b",
  selectionBackground: "#add6ff",
  scrollbarSliderBackground: "rgba(100, 100, 100, 0.4)",
  scrollbarSliderHoverBackground: "rgba(100, 100, 100, 0.7)",
  scrollbarSliderActiveBackground: "rgba(0, 0, 0, 0.6)",
  black: "#000000",
  red: "#cd3131",
  green: "#107c10",
  yellow: "#949800",
  blue: "#0451a5",
  magenta: "#bc05bc",
  cyan: "#0598bc",
  white: "#555555",
  brightBlack: "#666666",
  brightRed: "#cd3131",
  brightGreen: "#14ce14",
  brightYellow: "#b5ba00",
  brightBlue: "#0451a5",
  brightMagenta: "#bc05bc",
  brightCyan: "#0598bc",
  brightWhite: "#a5a5a5"
};

const rootStyle = () => getComputedStyle(document.documentElement);
const light = () => rootStyle().colorScheme === "light";
const theme = () => (light() ? LIGHT : DARK);
const fontSize = () => Number(preferences.terminalFontSize.value);

export const shells = () => hostInit().terminal?.shells ?? [];
export const canOpenTerminal = () => shells().length > 0;

export function defaultShell() {
  const chosen = preferences.terminalShell.value;
  return (shells().find(({ id }) => id === chosen) ?? shells()[0])!.id;
}

/** 떠 있는 화면마다 색과 글씨 크기를 다시 맞추는 함수 */
const restylers = new Set<() => void>();
const restyle = () => restylers.forEach((apply) => apply());

matchMedia("(prefers-color-scheme: light)").addEventListener("change", restyle);
new MutationObserver(restyle).observe(document.documentElement, { attributeFilter: ["data-theme"] });
preferences.terminalFontSize.subscribe(restyle);

let loading: Promise<void> | undefined;

async function loadXterm() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/terminal.js";
    script.integrity = TERMINAL_INTEGRITY;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(window.l10n.terminalLost));
    document.head.append(script);
  });
  await loading;
  return window.xterm!;
}

type ViewOptions = {
  /** 이미 떠 있는 셸이면 그 id */
  id?: string;
  repo: string;
  shell: string;
  /** 셸에 잇는 주소에 함께 싣는 값. 호스트가 띄울 것을 고르는 데 쓴다 */
  launch?: Record<string, string>;
  /** 크기가 바뀌면 화면을 통째로 다시 그리는 프로그램으로 띄운다 */
  repaints?: boolean;
  onEnd: () => void;
};

export type TerminalView = Awaited<ReturnType<typeof createTerminalView>>;

let nextKey = 1;

/** 셸 하나와 이어진 xterm 화면 */
export async function createTerminalView({
  id,
  repo,
  shell,
  launch,
  repaints = false,
  onEnd
}: ViewOptions) {
  const { Terminal, FitAddon, Unicode11Addon, WebLinksAddon } = await loadXterm();
  const { windowsBuild } = hostInit().terminal ?? {};
  const title = signal("");
  const element = document.createElement("div");
  element.className = "h-full";

  const term = new Terminal({
    allowProposedApi: true,
    cursorBlink: true,
    fontFamily: rootStyle().getPropertyValue("--vscode-editor-font-family"),
    fontSize: fontSize(),
    scrollback: 10_000,
    minimumContrastRatio: 4.5,
    theme: theme(),
    ...(windowsBuild !== undefined && {
      windowsPty: { backend: "conpty", buildNumber: windowsBuild }
    })
  });
  const fitAddon = new FitAddon();
  term.loadAddon(fitAddon);
  term.loadAddon(new Unicode11Addon());
  term.loadAddon(
    new WebLinksAddon((event, address) => {
      if (event.ctrlKey || event.metaKey) {
        window.open(address, "_blank", "noopener");
      }
    })
  );
  term.unicode.activeVersion = "11";

  const resize = createResizer(term, repaints);
  /** 셸에 마지막으로 바란 크기. 셸이 바뀐 크기를 알려 주는 호스트에서만 둔다 */
  let asked: { cols: number; rows: number } | undefined;
  let fitTimer: ReturnType<typeof setTimeout> | undefined;
  /** 지난 출력을 다시 그리는 동안에는 그 안의 물음에 답하지 않고 크기도 맞추지 않는다. */
  let replaying = false;

  /**
   * 숨어 있을 때는 크기를 바꾸지 않는다. 셸보다 화면이 먼저 바뀌면 옛 크기로 그린 출력이 밀려 겹치므로
   * 바라는 크기만 보내고 화면은 `size` 를 받아 바꾼다.
   */
  function fit() {
    clearTimeout(fitTimer);
    if (replaying) {
      return;
    }
    const size = element.clientWidth > 0 && element.clientHeight > 0 && fitAddon.proposeDimensions();
    if (!size || Number.isNaN(size.cols) || Number.isNaN(size.rows)) {
      return;
    }
    const { cols, rows } = size;
    if (asked === undefined) {
      resize(cols, rows);
    } else if (cols !== asked.cols || rows !== asked.rows) {
      asked = { cols, rows };
      send({ type: "resize", cols, rows });
    }
  }

  function fitSoon() {
    clearTimeout(fitTimer);
    fitTimer = setTimeout(fit, FIT_DELAY_MS);
  }

  function restyleView() {
    term.options.theme = theme();
    term.options.fontSize = fontSize();
    fit();
  }
  restylers.add(restyleView);

  let socket: WebSocket | undefined;
  let startedAt = 0;
  let retries = 0;
  let disposed = false;

  function send(request: TerminalRequest) {
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(request));
    }
  }

  const sendSize = () => send({ type: "resize", cols: term.cols, rows: term.rows });
  const notice = (text: string) => term.write(`\r\n\x1b[33m${text}\x1b[0m\r\n`);

  function replay(output: string, sizes: Array<{ at: number; cols: number; rows: number }>) {
    sizes.forEach(({ at, cols, rows }, i) => {
      term.write("", () => resize(cols, rows));
      term.write(output.slice(at, sizes[i + 1]?.at));
    });
    term.write("", () => {
      replaying = false;
      asked = sizes.at(-1);
      fit();
    });
  }

  /** 연결이 끝나는 소식이면 `true` */
  function receive(message: TerminalMessage) {
    switch (message.type) {
      case "ready":
        id = message.id;
        startedAt ||= Date.now();
        retries = 0;
        term.reset();
        replaying = true;
        asked = undefined;
        if (message.sizes === undefined) {
          term.write(message.replay, () => {
            replaying = false;
            fit();
          });
          sendSize();
        } else {
          replay(message.replay, message.sizes);
        }
        return false;
      case "size":
        term.write("", () => resize(message.cols, message.rows));
        return false;
      case "data":
        term.write(message.data, () => send({ type: "ack", count: message.data.length }));
        return false;
      case "exit":
        if (message.code !== 0 && Date.now() - startedAt < EARLY_MS) {
          notice(window.l10n.terminalExited.replace("{0}", String(message.code)));
        } else {
          onEnd();
        }
        return true;
      case "gone":
        onEnd();
        return true;
      case "moved":
        notice(window.l10n.terminalMoved);
        return true;
      case "failed":
        notice(window.l10n.terminalFailed.replace("{0}", message.error));
        return true;
    }
  }

  function connect() {
    const size = { cols: String(term.cols), rows: String(term.rows) };
    const current = openTerminalSocket(
      id === undefined
        ? { repo, shell, ...launch, ...size, scheme: light() ? "light" : "dark" }
        : { id }
    );
    let ended = false;
    socket = current;
    current.onmessage = ({ data }) => {
      if (!disposed) {
        ended = receive(JSON.parse(data)) || ended;
      }
    };
    current.onclose = () => {
      if (ended || disposed) {
        return;
      }
      if (retries++ < RETRIES) {
        setTimeout(() => !disposed && connect(), RETRY_MS);
      } else {
        notice(window.l10n.terminalLost);
      }
    };
  }

  async function copySelection() {
    const text = term.getSelection();
    if (text !== "") {
      await navigator.clipboard.writeText(text).catch(() => host.call("copy", text));
    }
  }

  term.onData((data) => {
    if (!replaying) {
      send({ type: "input", data });
    }
  });
  term.onResize(() => asked === undefined && !replaying && sendSize());
  term.onTitleChange((next) => (title.value = next));

  /** `false` 면 셸에 보내지 않고 브라우저와 창의 단축키에 맡긴다. */
  term.attachCustomKeyEventHandler((event) => {
    if (!event.ctrlKey || event.altKey || event.metaKey) {
      return true;
    }
    if (event.code === "Backquote" || event.key === "Tab") {
      return false;
    }
    if (MAC) {
      return true;
    }
    if (event.code === "KeyC" && (event.shiftKey || term.hasSelection())) {
      if (event.type === "keydown") {
        event.preventDefault();
        void copySelection();
        term.clearSelection();
      }
      return false;
    }
    return event.code !== "KeyV";
  });

  element.addEventListener("mousedown", ({ button }) => {
    if (button === 0 && preferences.terminalCopyOnSelect.value) {
      document.addEventListener("mouseup", () => setTimeout(copySelection), { once: true });
    }
  });

  element.addEventListener("contextmenu", async (event) => {
    event.preventDefault();
    if (term.hasSelection()) {
      await copySelection();
      term.clearSelection();
    } else {
      term.paste(await host.call("paste", null));
    }
  });

  return {
    key: nextKey++,
    name: shells().find((entry) => entry.id === shell)?.name ?? shell,
    repo,
    title,
    mount(box: HTMLElement) {
      box.append(element);
      term.open(element);
      (term as WithScrollbar)._core?._viewport?._scrollableElement?.updateOptions({
        vertical: SCROLLBAR_SHOWN
      });
      fit();
      connect();
    },
    fit: fitSoon,
    focus: () => term.focus(),
    dispose() {
      disposed = true;
      clearTimeout(fitTimer);
      restylers.delete(restyleView);
      send({ type: "kill" });
      term.dispose();
      element.remove();
    }
  };
}