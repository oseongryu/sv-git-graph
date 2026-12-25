import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/postcss";
import esbuild from "esbuild";
import postcss from "postcss";

const root = path.dirname(fileURLToPath(import.meta.url));

const tailwind = {
  name: "tailwind",
  setup(build) {
    build.onLoad({ filter: /\.css$/ }, async ({ path: from }) => {
      const result = await postcss([tailwindcss()]).process(await readFile(from, "utf8"), { from });
      return { contents: result.css, loader: "css", resolveDir: path.dirname(from) };
    });
  }
};

const common = {
  absWorkingDir: root,
  bundle: true,
  write: false,
  format: "iife",
  minify: true,
  charset: "utf8",
  target: "es2022",
  outdir: "dist",
  logLevel: "warning"
};

const digest = (text) => `sha256-${createHash("sha256").update(text).digest("base64")}`;

const license = async (name) => {
  const text = await readFile(path.join(root, `node_modules/${name}/LICENSE`), "utf8");
  return `${name}\n\n${text.trim()}`;
};

/** 터미널은 처음 열 때 따로 받는다. 쓰지 않는 호스트의 화면 크기는 그대로다. */
const terminalPackages = ["xterm", "addon-fit", "addon-unicode11", "addon-web-links"];
const terminalBuild = await esbuild.build({
  ...common,
  entryPoints: ["src/terminal/xterm.ts"],
  loader: { ".css": "text" },
  banner: {
    js: `/*!\n${(await Promise.all(terminalPackages.map((name) => license(`@xterm/${name}`)))).join("\n\n----\n\n")}\n*/`
  }
});
const terminal = terminalBuild.outputFiles[0].text;

/** 번들에 코드가 들어가는 패키지. 라이선스 고지를 함께 싣는다. */
const bundled = ["preact", "@preact/signals", "@preact/signals-core", "highlight.js", "tailwindcss"];
const licenses = [
  `sv-git-graph\n\n${(await readFile(path.join(root, "LICENSE"), "utf8")).trim()}`,
  ...(await Promise.all(bundled.map(license)))
];

/** 화면 하나를 스크립트와 스타일이 든 HTML 한 파일로 만든다 */
async function page(entry, title) {
  const { outputFiles } = await esbuild.build({
    ...common,
    entryPoints: [entry],
    jsx: "automatic",
    jsxImportSource: "preact",
    define: { TERMINAL_INTEGRITY: JSON.stringify(digest(terminal)) },
    plugins: [tailwind]
  });
  const output = (extension) => outputFiles.find((file) => file.path.endsWith(extension)).text;
  const js = output(".js").replaceAll("</script", "<\\/script");
  const css = output(".css").replaceAll("</style", "<\\/style");

  return `<!DOCTYPE html>
<!--
${licenses.join("\n\n----\n\n").replaceAll("--", "- -")}
-->
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src '${digest(js)}' '${digest(terminal)}'; img-src data:; connect-src 'self'; base-uri 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<style>${css}</style>
</head>
<body>
<div id="app"></div>
<script>${js}</script>
</body>
</html>
`;
}

const graph = await page("src/webview/main.tsx", "Git Graph");
/** 이 PC 의 Claude Code 세션을 다룬다. 로컬 창에서만 쓴다 */
const claude = await page("src/claude/main.tsx", "Claude Sessions");

await mkdir(path.join(root, "dist"), { recursive: true });
await writeFile(path.join(root, "dist/git-graph.html"), graph);
await writeFile(path.join(root, "dist/claude-sessions.html"), claude);
await writeFile(path.join(root, "dist/terminal.js"), terminal);
const size = (text) => `${Math.round(text.length / 1024)}KB`;
console.log("빌드", size(graph), "세션", size(claude), "터미널", size(terminal));