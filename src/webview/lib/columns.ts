import { computed, signal } from "@preact/signals";

import { preferences } from "@/webview/lib/preferences";

/** 그래프 영역이 이보다 좁으면 커밋·작성자·날짜 순으로 열을 감춘다. */
const ROOM = [440, 560, 700];

const room = signal(ROOM.length);

export function measureRoom(width: number) {
  room.value = ROOM.filter((needed) => width >= needed).length;
}

/** 보이는 열의 번호. 그래프(0)와 설명(1)은 늘 보인다. */
export const visibleColumns = computed(() => {
  const optional = [preferences.showDate, preferences.showAuthor, preferences.showCommit];
  return [
    0,
    1,
    ...optional.flatMap((shown, index) =>
      shown.value && index < room.value ? [index + 2] : []
    )
  ];
});