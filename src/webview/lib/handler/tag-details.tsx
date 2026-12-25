import type { ResponseMessage } from "@/types";
import { openErrorDialog, openInfoDialog } from "@/webview/lib/actions";
import { getFullDate } from "@/webview/utils/date";
import { format } from "@/webview/utils/format";

type TagDetailsMessage = Extract<ResponseMessage, { command: "tagDetails" }>;

export function handleTagDetails({ tagName, tag }: TagDetailsMessage) {
  if (tag === null) {
    openErrorDialog(window.l10n.unableToLoadTag);
    return;
  }
  openInfoDialog(
    format(window.l10n.tagTitle, <b>{tagName}</b>),
    <div class="text-left select-text">
      {tag.annotated ? (
        <>
          <p>{window.l10n.tagTagger.replace("{0}", `${tag.tagger} <${tag.email}>`)}</p>
          <p>{window.l10n.detailDate.replace("{0}", getFullDate(tag.date))}</p>
          <p class="mt-2.5 whitespace-pre-wrap wrap-anywhere">{tag.message}</p>
        </>
      ) : (
        <p>{window.l10n.tagLightweight}</p>
      )}
    </div>
  );
}