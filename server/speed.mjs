/** 윈도우는 창 없는 서버가 실행한 프로그램을 느린 코어(E코어)로 몬다. 자식마다 고성능(HighQoS)을 지정한다. */
const SCAN_MS = 200;
const CONSOLE_TRIES = 5;
const PROCESS_LIST = 252;
const CONSOLE_HOST = 49;
const POWER_THROTTLING = 4;
const ACCESS = 0x1200;

const HIGH_QOS = Buffer.alloc(12);
HIGH_QOS.writeUInt32LE(1, 0);
HIGH_QOS.writeUInt32LE(1, 4);

async function load() {
  if (process.platform !== "win32") {
    return null;
  }
  try {
    const { default: koffi } = await import("koffi");
    const kernel = koffi.load("kernel32.dll");
    const nt = koffi.load("ntdll.dll");
    return {
      open: kernel.func("void* OpenProcess(uint32, bool, uint32)"),
      close: kernel.func("bool CloseHandle(void*)"),
      set: kernel.func("bool SetProcessInformation(void*, int, void*, uint32)"),
      list: nt.func("uint32 NtQuerySystemInformation(int, void*, uint32, void*)"),
      query: nt.func("uint32 NtQueryInformationProcess(void*, int, void*, uint32, void*)")
    };
  } catch {
    return null;
  }
}

const api = await load();

function withProcess(pid, action) {
  const handle = api.open(ACCESS, false, pid);
  if (handle === null) {
    return null;
  }
  try {
    return action(handle);
  } finally {
    api.close(handle);
  }
}

export function speedUp(pid) {
  if (api !== null && pid !== undefined) {
    withProcess(pid, (handle) => api.set(handle, POWER_THROTTLING, HIGH_QOS, HIGH_QOS.length));
  }
}

/** 붙어 있는 콘솔의 conhost. 콘솔이 없으면 0 */
function consoleHost(pid) {
  const value = Buffer.alloc(8);
  const failed = withProcess(pid, (handle) => api.query(handle, CONSOLE_HOST, value, 8, null));
  return failed === 0 ? value.readUInt32LE(0) & ~3 : null;
}

let buffer = Buffer.alloc(1 << 17);

/** pid → 부모와 만들어진 순번. 윈도우 11 24H2 부터 되고, 안 되면 `null` */
function processes() {
  let code;
  while ((code = api.list(PROCESS_LIST, buffer, buffer.length, null)) === 0xc0000004) {
    buffer = Buffer.alloc(buffer.length * 2);
  }
  if (code !== 0) {
    return null;
  }
  const found = new Map();
  for (let at = 0, step = -1; step !== 0; at += step) {
    step = buffer.readUInt32LE(at);
    found.set(buffer.readUInt32LE(at + 8), {
      parent: buffer.readUInt32LE(at + 16),
      order: buffer.readBigUInt64LE(at + 24)
    });
  }
  return found;
}

/** 지난번에 본 프로세스와 그것이 우리 하위인지 */
let known = new Map();
let timer = null;

function scan() {
  const list = processes();
  if (list === null) {
    watchChildren(false);
    return;
  }
  const next = new Map();

  function isOurs(pid) {
    const seen = next.get(pid);
    if (seen !== undefined) {
      return seen.ours;
    }
    const { parent, order } = list.get(pid);
    const before = known.get(pid);
    const same = before?.order === order;
    if (same && before.tries === 0) {
      next.set(pid, before);
      return before.ours;
    }
    const entry = { order, ours: pid === process.pid, tries: 0 };
    next.set(pid, entry);
    if (!entry.ours) {
      const above = list.get(parent);
      if (above !== undefined && above.order < order) {
        entry.ours = isOurs(parent);
      } else if (above === undefined && known.get(parent)?.ours) {
        entry.ours = true;
      } else {
        const host = consoleHost(pid);
        entry.ours = host !== null && host !== 0 && list.has(host) && isOurs(host);
        entry.tries = host === 0 ? ((same ? before.tries : CONSOLE_TRIES) || 1) - 1 : 0;
      }
    }
    if (entry.ours) {
      speedUp(pid);
    }
    return entry.ours;
  }

  for (const pid of list.keys()) {
    isOurs(pid);
  }
  known = next;
}

/** 터미널이 떠 있는 동안 새로 생기는 하위 프로세스를 찾아 지정한다. */
export function watchChildren(on) {
  clearInterval(timer);
  timer = on && api !== null ? setInterval(scan, SCAN_MS) : null;
  if (timer === null) {
    known = new Map();
  }
}

speedUp(process.pid);