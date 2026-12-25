import { Splitter } from "@/webview/components/ui/Splitter";
import { preferences, savePreferences } from "@/webview/lib/preferences";

const MIN_RATIO = 0.15;
const MAX_RATIO = 0.85;

const clamp = (ratio: number) => Math.min(Math.max(ratio, MIN_RATIO), MAX_RATIO);

const workspace = () => document.querySelector("[data-workspace]")!.getBoundingClientRect();

/** 미리보기 왼쪽 가장자리 */
export function WidthSplitter() {
  return (
    <Splitter
      axis="x"
      edge="left"
      onMove={(x) => {
        const box = workspace();
        preferences.previewWidth.value = clamp((box.right - x) / box.width);
      }}
      onEnd={() => savePreferences({ previewWidth: preferences.previewWidth.value })}
    />
  );
}

/** 아래에 붙은 패널의 위쪽 가장자리 */
export function HeightSplitter() {
  return (
    <Splitter
      axis="y"
      edge="top"
      onMove={(y) => {
        const box = workspace();
        preferences.previewHeight.value = clamp((box.bottom - y) / box.height);
      }}
      onEnd={() => savePreferences({ previewHeight: preferences.previewHeight.value })}
    />
  );
}