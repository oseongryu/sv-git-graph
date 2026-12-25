# IntelliJ 외부 도구 설정·수정·삭제

[English](intellij.md) | 한국어

IntelliJ 의 `Tools > External Tools > Git Graph` 메뉴를 등록하고, 고치고, 지우는 방법이다. 플러그인이 아니라 IntelliJ 에 원래 있는 External Tools 기능에 항목 하나를 넣은 것이다.

## 명령

모두 이 저장소 폴더에서 실행한다.

| 하려는 일 | 명령 |
| --- | --- |
| 지금 무엇이 설정되어 있는지 보기 | `npm run status` |
| 메뉴 등록, 폴더를 옮긴 뒤 경로 고치기 | `npm run install:intellij` |
| 메뉴만 빼기 | `npm run uninstall:intellij` |
| 지워질 것 미리 보기 | `npm run cleanup` |
| 메뉴·서버·저장된 설정 모두 지우기 | `npm run cleanup -- --yes` |

등록하거나 뺀 뒤에는 IntelliJ 를 다시 시작해야 메뉴에 반영된다. 설치된 JetBrains IDE 가 여럿이면 모두에 적용한다.

## 등록되는 내용

파일은 `%APPDATA%\JetBrains\<IDE 버전>\tools\External Tools.xml` 이다. 맥은 `~/Library/Application Support/JetBrains/<IDE 버전>/tools/External Tools.xml` 이다.

| 항목 | 값 |
| --- | --- |
| Name | `Git Graph` |
| Program | `<이 저장소>\bin\git-graph.cmd` (맥은 `bin/git-graph`) |
| Arguments | `"$ProjectFileDir$"` |
| Working directory | `$ProjectFileDir$` |
| Open console for tool output | 끔 |
| Synchronize files after execution | 끔 |

메뉴를 누르면 다음 순서로 열린다.

1. `bin/git-graph.cmd` (맥은 `bin/git-graph`) 가 프로젝트 폴더를 `server/cli.mjs` 에 넘긴다.
2. 서버가 꺼져 있으면 `localhost` 의 임의 포트로 띄운다.
3. Edge(없으면 Chrome)를 주소창 없는 창으로 연다. 윈도우에서는 그 프로젝트의 창이 이미 있으면 앞으로 가져온다.

## 수정

### IntelliJ 에서 직접

`Settings > Tools > External Tools` 에서 `Git Graph` 를 고른다. 이름, 인자, 메뉴에 보일 위치를 바꿀 수 있다. 새로 만들려면 `+` 를 누르고 위 표의 값을 넣는다.

이름을 바꿔도 스크립트는 실행 파일(`bin` 의 `git-graph.cmd` 나 `git-graph`)로 항목을 찾으므로 그대로 쓸 수 있다.

### 단축키

`Settings > Keymap` 에서 `Git Graph` 를 검색해 지정한다. 지정한 단축키는 `npm run status` 에 보인다.

### 이 저장소 폴더를 옮겼을 때

옮긴 폴더에서 `npm run install:intellij` 를 실행한다. 실행 파일 경로만 새 위치로 고치고, 이름처럼 IntelliJ 에서 바꾼 값은 그대로 둔다.

### IntelliJ 를 새 버전으로 올렸을 때

설정 폴더가 버전마다 따로 있다. 메뉴가 보이지 않으면 `npm run install:intellij` 를 다시 실행한다.

### 등록 기본값을 바꿀 때

`scripts/intellij.mjs` 의 `newTool` 을 고친다. 이미 등록된 항목에는 적용되지 않으므로 `npm run uninstall:intellij` 다음에 `npm run install:intellij` 를 실행한다.

## 삭제

### 메뉴만

`npm run uninstall:intellij` 를 실행한다. 다른 외부 도구는 그대로 둔다. `Settings > Tools > External Tools` 에서 `Git Graph` 를 고르고 `-` 를 눌러도 같다.

### PC 에서 모두

1. 열린 Git Graph 창을 닫는다.
2. `npm run cleanup` 으로 지워질 것을 확인한다.
3. `npm run cleanup -- --yes` 를 실행한다.
4. 더 쓰지 않으면 이 저장소 폴더를 지운다. **원격 저장소가 없으면 커밋 이력까지 사라지므로** `git remote -v` 로 먼저 확인한다.

`cleanup` 이 지우는 것은 다음과 같다. 맥에서는 `%LOCALAPPDATA%\sv-git-graph` 대신 `~/.local/state/sv-git-graph` 다.

| 대상 | 위치 |
| --- | --- |
| IntelliJ 메뉴 | `External Tools.xml` 의 이 항목 |
| 실행 중인 서버 | `server.json` 에 적힌 프로세스 |
| 직접 쓴 설정 | `%LOCALAPPDATA%\sv-git-graph\config.json` |
| 설정 화면에서 고른 값 | 같은 폴더의 `preferences.json` |
| 저장소별 열 너비 | 같은 폴더의 `repos.json` |
| 창 위치 | 같은 폴더의 `window.json` |
| 바깥 도구로 비교할 때 꺼낸 파일 | 같은 폴더의 `compare` |
| 서버 정보·기록 | 같은 폴더의 `server.json`, `server.log` |

같은 폴더라도 뷰어가 만들지 않은 파일은 남기고 이름을 알려 준다. 다음은 지우지 않는다.

- git 저장소와 커밋
- IntelliJ 단축키 지정. `Settings > Keymap` 에서 지운다.

### 스크립트를 쓸 수 없을 때

이 저장소 폴더를 먼저 지웠다면 직접 지운다.

1. IntelliJ `Settings > Tools > External Tools` 에서 `Git Graph` 를 지운다.
2. `%LOCALAPPDATA%\sv-git-graph` 폴더를 지운다.

서버와 터미널은 창이 모두 닫히고 10분이 지나면 저절로 끝난다.

## 문제가 생겼을 때

| 증상 | 확인할 것 |
| --- | --- |
| 메뉴가 없다 | `npm run status` 에 "등록 안 됨" 이면 `npm run install:intellij`. 등록되어 있으면 IntelliJ 를 다시 시작한다 |
| 눌러도 창이 안 열린다 | `npm run status` 에 "파일 없음" 이 있으면 `npm run install:intellij`. 없으면 터미널에서 `npm run open -- <프로젝트 폴더>` 로 오류를 본다 |
| 맥에서 눌러도 아무 일이 없다 | IntelliJ 는 셸 설정을 읽지 않아 nvm 으로 설치한 Node 를 찾지 못한다. `/opt/homebrew/bin` 이나 `/usr/local/bin` 에 `node` 가 있어야 한다 |
| 서버가 시작되지 않는다 | `%LOCALAPPDATA%\sv-git-graph\server.log` |
| 등록할 때 "이름 겹침" | 실행 파일이 다른 `Git Graph` 항목이 있다. IntelliJ 에서 그 항목의 이름을 바꾸거나 지우고 다시 실행한다 |
| 등록할 때 "형식 불명" | `External Tools.xml` 이 깨져 있다. 스크립트는 고치지 않으므로 파일을 직접 확인한다 |