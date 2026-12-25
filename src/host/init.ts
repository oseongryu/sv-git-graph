import type { HostInit } from "./contract";

let init: HostInit = {};

export const hostInit = () => init;

export function setHostInit(value: HostInit) {
  init = value;
}