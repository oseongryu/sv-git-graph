import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import css from "highlight.js/lib/languages/css";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import dos from "highlight.js/lib/languages/dos";
import go from "highlight.js/lib/languages/go";
import groovy from "highlight.js/lib/languages/groovy";
import ini from "highlight.js/lib/languages/ini";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import kotlin from "highlight.js/lib/languages/kotlin";
import less from "highlight.js/lib/languages/less";
import makefile from "highlight.js/lib/languages/makefile";
import markdown from "highlight.js/lib/languages/markdown";
import nginx from "highlight.js/lib/languages/nginx";
import php from "highlight.js/lib/languages/php";
import powershell from "highlight.js/lib/languages/powershell";
import properties from "highlight.js/lib/languages/properties";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import rust from "highlight.js/lib/languages/rust";
import scss from "highlight.js/lib/languages/scss";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";

import type { DiffLine, DiffRow } from "@/webview/utils/diff";

const LANGUAGES = {
  bash,
  c,
  cpp,
  csharp,
  css,
  dockerfile,
  dos,
  go,
  groovy,
  ini,
  java,
  javascript,
  json,
  kotlin,
  less,
  makefile,
  markdown,
  nginx,
  php,
  powershell,
  properties,
  python,
  ruby,
  rust,
  scss,
  sql,
  typescript,
  xml,
  yaml
};

for (const [name, language] of Object.entries(LANGUAGES)) {
  hljs.registerLanguage(name, language);
}

/** 확장자나 파일 이름 → 언어 */
const FILES: Record<string, string> = Object.fromEntries(
  Object.entries({
    bash: "sh bash zsh gradlew mvnw",
    c: "c h",
    cpp: "cpp cc cxx hpp hh",
    csharp: "cs",
    css: "css",
    dockerfile: "dockerfile",
    dos: "bat cmd",
    go: "go",
    groovy: "groovy gradle jenkinsfile",
    ini: "ini toml cfg editorconfig gitconfig",
    java: "java",
    javascript: "js jsx mjs cjs",
    json: "json jsonc json5",
    kotlin: "kt kts",
    less: "less",
    makefile: "makefile mk",
    markdown: "md mdx",
    nginx: "conf",
    php: "php",
    powershell: "ps1 psm1",
    properties: "properties env",
    python: "py pyi",
    ruby: "rb",
    rust: "rs",
    scss: "scss",
    sql: "sql ddl dml",
    typescript: "ts tsx mts cts",
    xml: "xml html htm xhtml vue jsp jspf svg xsd xsl wsdl",
    yaml: "yml yaml"
  }).flatMap(([language, names]) => names.split(" ").map((name) => [name, language]))
);

/** 표에 없는 종류는 바깥 구간의 색을 잇고, 빈 문자열은 기본 글자색으로 되돌린다. */
const COLOURS: Record<string, string> = {
  "hljs-addition": "text-code-string",
  "hljs-attr": "text-code-variable",
  "hljs-attribute": "text-code-variable",
  "hljs-built_in": "text-code-type",
  "hljs-bullet": "text-code-keyword",
  "hljs-code": "text-code-string",
  "hljs-comment": "text-code-comment",
  "hljs-doctag": "text-code-keyword",
  "hljs-keyword": "text-code-keyword",
  "hljs-link": "text-code-string",
  "hljs-literal": "text-code-keyword",
  "hljs-meta": "text-code-type",
  "hljs-name": "text-code-tag",
  "hljs-number": "text-code-number",
  "hljs-property": "text-code-variable",
  "hljs-quote": "text-code-comment",
  "hljs-regexp": "text-code-regexp",
  "hljs-section": "text-code-keyword",
  "hljs-selector-attr": "text-code-tag",
  "hljs-selector-class": "text-code-tag",
  "hljs-selector-id": "text-code-tag",
  "hljs-selector-pseudo": "text-code-tag",
  "hljs-selector-tag": "text-code-tag",
  "hljs-string": "text-code-string",
  "hljs-subst": "",
  "hljs-symbol": "text-code-type",
  "hljs-template-variable": "text-code-variable",
  "hljs-title": "text-code-function",
  "hljs-title class_": "text-code-type",
  "hljs-title class_ inherited__": "text-code-type",
  "hljs-type": "text-code-type",
  "hljs-variable": "text-code-variable",
  "hljs-variable language_": "text-code-keyword"
};

export type Token = { text: string; colour: string };

/** 이보다 긴 쪽은 색을 입히지 않는다. */
const MAX_LENGTH = 400_000;

function languageOf(path: string) {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  return FILES[name.slice(name.lastIndexOf(".") + 1)] ?? FILES[name.split(".")[0]!];
}

/** 줄마다 색이 같은 조각으로 나눈다. */
function tokenize(code: string, language: string): Array<Array<Token>> {
  const template = document.createElement("template");
  template.innerHTML = hljs.highlight(code, { language, ignoreIllegals: true }).value;
  const lines: Array<Array<Token>> = [[]];

  const walk = (parent: Node, colour: string) => {
    for (const child of parent.childNodes) {
      if (child instanceof Element) {
        walk(child, COLOURS[child.className] ?? COLOURS[child.classList[0] ?? ""] ?? colour);
        continue;
      }
      for (const [index, text] of (child.textContent ?? "").split("\n").entries()) {
        if (index > 0) {
          lines.push([]);
        }
        if (text !== "") {
          lines.at(-1)!.push({ text, colour });
        }
      }
    }
  };
  walk(template.content, "");
  return lines;
}

/** 양쪽 내용을 각각 통째로 읽어 줄별 색을 정한다. 모르는 언어면 비어 있다. */
export function highlightRows(path: string, rows: Array<DiffRow>) {
  const colours = new Map<DiffLine, Array<Token>>();
  const language = languageOf(path);
  if (language === undefined) {
    return colours;
  }

  for (const side of ["left", "right"] as const) {
    const lines = rows.flatMap((row) => ("left" in row ? (row[side] ?? []) : []));
    const code = lines.map((line) => line.text).join("\n");
    if (code.length > MAX_LENGTH) {
      continue;
    }
    for (const [index, tokens] of tokenize(code, language).entries()) {
      const line = lines[index];
      if (line !== undefined) {
        colours.set(line, tokens);
      }
    }
  }
  return colours;
}