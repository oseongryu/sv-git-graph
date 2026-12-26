import { Dropdown } from "@/webview/components/ui/Dropdown";

import { canResume, resume, titleOf } from "../actions";
import {
  activeProjects,
  openHere,
  projectLabel,
  projectView,
  rows,
  selectView,
  view
} from "../store";
import { text } from "../strings";
import { activeTab } from "../terminals";
import { viewGroups } from "../views";

/** 왼쪽 목록을 숨겼을 때 도구 막대에서 그 자리를 맡는다 */
export function ViewPicker() {
  return (
    <Dropdown
      label={text().viewLabel}
      options={viewGroups().flatMap(({ views }) =>
        views === null
          ? activeProjects.value.map((project) => ({
              value: projectView(project.name),
              label: projectLabel(project)
            }))
          : views.map(({ name, label }) => ({ value: name, label }))
      )}
      values={[view.value]}
      onChange={([name]) => {
        if (name !== undefined) {
          selectView(name);
        }
      }}
    />
  );
}

/** 터미널이 목록을 가리고 있어도 세션을 골라 이어간다. 이 창에 열려 있으면 그 탭으로 간다 */
export function SessionPicker() {
  const t = text();
  const open = openHere.value;
  const list = rows.value
    .filter((row) => open.has(row.id) || canResume(row))
    .sort((a, b) => b.endedAt - a.endedAt);
  const current = activeTab.value?.session ?? null;

  return (
    <Dropdown
      label={t.session}
      placeholder={t.sessionPick}
      class="max-w-56"
      options={list.map((row) => ({
        value: row.id,
        label: `${titleOf(row)} · ${row.folder === undefined ? row.project : projectLabel(row.folder)}`
      }))}
      values={current === null ? [] : [current]}
      onChange={([id]) => {
        const row = list.find((each) => each.id === id);
        if (row !== undefined) {
          resume(row);
        }
      }}
    />
  );
}