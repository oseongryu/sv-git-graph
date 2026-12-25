import { FitAddon } from "@xterm/addon-fit";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal } from "@xterm/xterm";
import css from "@xterm/xterm/css/xterm.css";

export const xterm = { Terminal, FitAddon, Unicode11Addon, WebLinksAddon };

const style = document.createElement("style");
style.textContent = css;
document.head.append(style);
window.xterm = xterm;