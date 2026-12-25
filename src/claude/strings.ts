import { computed } from "@preact/signals";

import { locale } from "@/webview/lib/locale";

import { en } from "./strings.en";
import { ko } from "./strings.ko";

export type Strings = Record<keyof typeof en, string>;

const strings = computed<Strings>(() => (locale.value.toLowerCase().startsWith("ko") ? ko : en));

/** 이 화면의 문구. 언어를 바꾸면 따라 바뀌므로 그릴 때 읽는다 */
export const text = () => strings.value;