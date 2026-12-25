import { locale } from "@/webview/lib/locale";

const UNITS = ["B", "KB", "MB", "GB", "TB"];

export function formatBytes(value: number) {
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < UNITS.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(unit === 0 || size >= 100 ? 0 : 1)} ${UNITS[unit]}`;
}

function memoize<T>(build: (locale: string) => T) {
  const made = new Map<string, T>();
  return () => {
    const key = locale.value;
    const found = made.get(key) ?? build(key);
    made.set(key, found);
    return found;
  };
}

const relative = memoize((key) => new Intl.RelativeTimeFormat(key, { numeric: "auto" }));
const moment = memoize(
  (key) =>
    new Intl.DateTimeFormat(key, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    })
);
const fullMoment = memoize((key) => new Intl.DateTimeFormat(key, { dateStyle: "full", timeStyle: "short" }));

const STEPS: Array<[limit: number, unit: Intl.RelativeTimeFormatUnit, seconds: number]> = [
  [60, "second", 60],
  [3600, "minute", 60],
  [86_400, "hour", 3600],
  [604_800, "day", 86_400],
  [2_629_800, "week", 604_800],
  [31_557_600, "month", 2_629_800],
  [Infinity, "year", 31_557_600]
];

/** "3시간 전" 같은 글 */
export function formatAgo(at: number, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  const [, unit, size] = STEPS.find(([limit]) => seconds < limit)!;
  return relative().format(unit === "second" ? 0 : -Math.round(seconds / size), unit);
}

export const formatMoment = (at: number) => moment().format(new Date(at));
export const formatFullMoment = (at: number) => fullMoment().format(new Date(at));

const slashes = (path: string) => path.replaceAll("\\", "/");

/** 홈 폴더를 `~` 로 줄인다 */
export function tilde(path: string, home: string) {
  const plain = slashes(path);
  const base = slashes(home);
  return plain.toLowerCase().startsWith(base.toLowerCase()) && base !== ""
    ? `~${plain.slice(base.length)}`
    : plain;
}

export function splitPath(path: string) {
  const plain = slashes(path);
  const at = plain.lastIndexOf("/");
  return at <= 0 ? { name: plain, parent: "" } : { name: plain.slice(at + 1), parent: plain.slice(0, at) };
}

/** `{0}` 자리에 값을 넣는다 */
export const fill = (template: string, ...values: Array<string | number>) =>
  template.replace(/\{(\d)\}/g, (_, at: string) => String(values[Number(at)]));