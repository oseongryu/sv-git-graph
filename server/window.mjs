import { readJson, writeJson } from "./state.mjs";

const WINDOW_CLASS = "Chrome_WidgetWin_1";
/** 앞의 것은 화면을 읽기 전의 제목이다 */
const TITLE = /^(localhost_\/|Git Graph( - |$)|Claude Sessions$)/;
/** 브라우저는 창의 자리를 주소 경로마다 따로 기억한다 */
const PATHS = Array.from({ length: 8 }, (_, index) => `/${index || ""}`);
const FIND_MS = 10;
const FIND_LIMIT_MS = 15_000;
const SETTLE_MS = 25;
const SETTLE_TRIES = 80;
const TRACK_MS = 500;
const NEAREST = 2;
const FRAME_BOUNDS = 9;
/** 순서와 초점은 그대로 두고 기다리지 않는다 */
const MOVE_FLAGS = 0x4214;
const SHOW_MAXIMIZED = 3;
const SHOW_RESTORED = 4;
const RESTORED_RATIO = 0.8;

async function load() {
  if (process.platform !== "win32") {
    return null;
  }
  try {
    const { default: koffi } = await import("koffi");
    const user = koffi.load("user32.dll");
    const dwm = koffi.load("dwmapi.dll");
    koffi.struct("RECT", { left: "int", top: "int", right: "int", bottom: "int" });
    koffi.struct("MONITORINFOEXW", {
      cbSize: "uint32",
      rcMonitor: "RECT",
      rcWork: "RECT",
      dwFlags: "uint32",
      szDevice: koffi.array("char16", 32)
    });
    koffi.proto("bool MonitorProc(intptr, intptr, void*, intptr)");
    user.func("intptr SetThreadDpiAwarenessContext(intptr)")(-4);
    return {
      next: user.func("intptr FindWindowExW(intptr, intptr, str16, str16)"),
      title: user.func("int GetWindowTextW(intptr, _Out_ uint16*, int)"),
      exists: user.func("bool IsWindow(intptr)"),
      visible: user.func("bool IsWindowVisible(intptr)"),
      minimized: user.func("bool IsIconic(intptr)"),
      maximized: user.func("bool IsZoomed(intptr)"),
      rect: user.func("bool GetWindowRect(intptr, _Out_ RECT*)"),
      frame: dwm.func("int DwmGetWindowAttribute(intptr, uint32, _Out_ RECT*, uint32)"),
      move: user.func("bool SetWindowPos(intptr, intptr, int, int, int, int, uint32)"),
      show: user.func("bool ShowWindowAsync(intptr, int)"),
      active: user.func("intptr GetForegroundWindow()"),
      monitorOf: user.func("intptr MonitorFromWindow(intptr, uint32)"),
      monitorAt: user.func("intptr MonitorFromRect(RECT*, uint32)"),
      monitorInfo: user.func("bool GetMonitorInfoW(intptr, _Inout_ MONITORINFOEXW*)"),
      monitors: user.func("bool EnumDisplayMonitors(intptr, void*, MonitorProc*, intptr)")
    };
  } catch {
    return null;
  }
}

const api = await load();

const widthOf = ({ left, right }) => right - left;
const heightOf = ({ top, bottom }) => bottom - top;

function titleOf(window) {
  const text = new Uint16Array(256);
  return String.fromCharCode(...text.subarray(0, api.title(window, text, text.length)));
}

function windows() {
  const found = [];
  for (let window = 0; (window = api.next(0, window, WINDOW_CLASS, null)) !== 0; ) {
    found.push(window);
  }
  return found;
}

function monitor(handle) {
  const info = { cbSize: 104, rcMonitor: {}, rcWork: {}, dwFlags: 0, szDevice: "" };
  api.monitorInfo(handle, info);
  return {
    handle,
    id: info.szDevice.replace(/^\\\\\.\\/, ""),
    primary: (info.dwFlags & 1) === 1,
    area: info.rcMonitor,
    work: info.rcWork
  };
}

function monitors() {
  const handles = [];
  api.monitors(0, null, (handle) => handles.push(handle) > 0, 0);
  return handles.map(monitor).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
}

/** 화면에 보이는 테두리. 윈도우가 주는 창 크기에는 보이지 않는 테두리가 붙어 있다 */
function frameOf(window) {
  const outer = {};
  const frame = {};
  api.rect(window, outer);
  return { outer, frame: api.frame(window, FRAME_BOUNDS, frame, 16) === 0 ? frame : outer };
}

function capture(window) {
  if (!api.visible(window) || api.minimized(window)) {
    return null;
  }
  return { rect: frameOf(window).frame, maximized: api.maximized(window) };
}

function centered(work, ratio) {
  const width = Math.round(widthOf(work) * ratio);
  const height = Math.round(heightOf(work) * ratio);
  const left = work.left + Math.round((widthOf(work) - width) / 2);
  const top = work.top + Math.round((heightOf(work) - height) / 2);
  return { left, top, right: left + width, bottom: top + height };
}

/** 모니터를 뺐거나 해상도가 바뀌었어도 보이는 곳에 둔다 */
function fit(rect) {
  const { work } = monitor(api.monitorAt(rect, NEAREST));
  const width = Math.min(widthOf(rect), widthOf(work));
  const height = Math.min(heightOf(rect), heightOf(work));
  const left = Math.max(work.left, Math.min(rect.left, work.right - width));
  const top = Math.max(work.top, Math.min(rect.top, work.bottom - height));
  return { left, top, right: left + width, bottom: top + height };
}

function targetOf({ windowPlace = "last", windowMonitor, windowSize }, near) {
  if (windowPlace === "last" || windowPlace === "fixed") {
    const saved = readJson("window.json", {})[windowPlace];
    if (!saved) {
      return null;
    }
    const { work } = monitor(api.monitorAt(saved.rect, NEAREST));
    return saved.maximized
      ? { rect: centered(work, RESTORED_RATIO), maximized: true }
      : { rect: fit(saved.rect), maximized: false };
  }
  const { work } = monitors().find(({ id }) => id === windowMonitor) ?? monitor(near);
  const middle = work.left + Math.round(widthOf(work) / 2);
  switch (windowPlace) {
    case "center":
      return { rect: centered(work, Number(windowSize) / 100 || RESTORED_RATIO), maximized: false };
    case "left":
      return { rect: { ...work, right: middle }, maximized: false };
    case "right":
      return { rect: { ...work, left: middle }, maximized: false };
    case "max":
      return { rect: centered(work, RESTORED_RATIO), maximized: true };
    default:
      return null;
  }
}

function isSame(a, b) {
  if (a.maximized !== b.maximized) {
    return false;
  }
  return a.maximized
    ? api.monitorAt(a.rect, NEAREST) === api.monitorAt(b.rect, NEAREST)
    : Object.keys(a.rect).every((side) => Math.abs(a.rect[side] - b.rect[side]) <= 1);
}

const isAt = (window, target) =>
  isSame({ rect: frameOf(window).frame, maximized: api.maximized(window) }, target);

function move(window, { rect, maximized }) {
  const near = api.monitorOf(window, NEAREST) === api.monitorAt(rect, NEAREST);
  if (api.maximized(window)) {
    if (!maximized || !near) {
      api.show(window, SHOW_RESTORED);
    }
    return;
  }
  if (maximized && near && api.visible(window)) {
    api.show(window, SHOW_MAXIMIZED);
    return;
  }
  const { outer, frame } = frameOf(window);
  const left = rect.left + outer.left - frame.left;
  const top = rect.top + outer.top - frame.top;
  const width = widthOf(rect) + widthOf(outer) - widthOf(frame);
  const height = heightOf(rect) + heightOf(outer) - heightOf(frame);
  api.move(window, 0, left, top, width, height, MOVE_FLAGS);
}

/** 창이 뜨는 중이면 보일 때까지 맞춘다 */
function settle(window, target, done, tries = SETTLE_TRIES) {
  if (!api.exists(window)) {
    return;
  }
  const arrived = isAt(window, target);
  if ((arrived && api.visible(window)) || tries === 0) {
    done();
    return;
  }
  if (!arrived) {
    move(window, target);
  }
  setTimeout(settle, SETTLE_MS, window, target, done, tries - 1);
}

const save = (values) => writeJson("window.json", { ...readJson("window.json", {}), ...values });

/** 자리 이름 → 그 경로로 열면 브라우저가 띄울 자리. 오래된 것이 앞에 온다 */
function remember(seat, place) {
  const { [seat]: _, ...seats } = readJson("window.json", {}).seats ?? {};
  save({ last: place, seats: { ...seats, [seat]: place } });
}

/** 창 → 자리 이름과 마지막으로 본 자리 */
const tracked = new Map();
let timer = null;

function track() {
  for (const [window, { seat, place }] of tracked) {
    if (!api.exists(window)) {
      tracked.delete(window);
      claimed.delete(window);
      if (place !== null) {
        remember(seat, place);
      }
      continue;
    }
    const now = capture(window);
    if (now !== null && JSON.stringify(now) !== JSON.stringify(place)) {
      tracked.set(window, { seat, place: now });
      remember(seat, now);
    }
  }
  if (tracked.size === 0) {
    clearInterval(timer);
    timer = null;
  }
}

function startTrack(window, seat) {
  tracked.set(window, { seat, place: null });
  timer ??= setInterval(track, TRACK_MS);
}

/** 브라우저가 `target` 에 띄울 경로. 없으면 새 경로나 가장 오래된 경로 */
function pathFor(browser, target, paths) {
  const { seats = {} } = readJson("window.json", {});
  const used = [...tracked.values()].map(({ seat }) => seat);
  const matched =
    target && paths.find((each) => seats[browser + each] && isSame(seats[browser + each], target));
  const free = paths.filter((each) => !used.includes(browser + each));
  const oldest = Object.keys(seats).find((seat) => free.some((each) => browser + each === seat));
  return (
    matched ?? free.find((each) => !seats[browser + each]) ?? oldest?.slice(browser.length) ?? paths[0]
  );
}

/** 창을 옮길 수 없는 PC 에서는 `undefined` */
export function windowInfo() {
  if (api === null) {
    return undefined;
  }
  return {
    monitors: monitors().map(({ id, primary, area }) => ({
      id,
      primary,
      width: widthOf(area),
      height: heightOf(area)
    }))
  };
}

/** 찾아서 넘긴 창. 두 폴더를 잇달아 열어도 같은 창을 두 번 잡지 않는다 */
const claimed = new Set();

/**
 * 창을 띄울 경로를 주고, 이제 뜰 창이 설정한 자리에 있는지 본다. 창을 띄우기 직전에 부른다.
 * `paths` 는 그 화면을 주는 경로들이다.
 */
export function placeNext(preferences, browser, found, paths = PATHS) {
  if (api === null) {
    return paths[0];
  }
  const target = targetOf(preferences, api.monitorOf(api.active(), NEAREST));
  const chosen = pathFor(browser, target, paths);
  const before = new Set(windows());
  const deadline = Date.now() + FIND_LIMIT_MS;

  function find() {
    const window = windows().find(
      (each) => !before.has(each) && !claimed.has(each) && TITLE.test(titleOf(each))
    );
    if (window === undefined) {
      if (Date.now() < deadline) {
        setTimeout(find, FIND_MS);
      }
      return;
    }
    claimed.add(window);
    found(window);
    if (target === null) {
      startTrack(window, browser + chosen);
    } else {
      settle(window, target, () => startTrack(window, browser + chosen));
    }
  }
  find();
  return chosen;
}

/** 열려 있는 창을 바꾼 설정대로 옮긴다. `fixed` 는 지금 자리를 기억한다. */
export function placeNow(window, preferences) {
  if (api === null || window === undefined || !api.exists(window)) {
    return;
  }
  if (preferences.windowPlace === "fixed") {
    const now = capture(window);
    if (now !== null) {
      save({ fixed: now });
    }
    return;
  }
  const target = preferences.windowPlace === "last" ? null : targetOf(preferences, api.monitorOf(window, NEAREST));
  if (target !== null) {
    settle(window, target, () => {});
  }
}