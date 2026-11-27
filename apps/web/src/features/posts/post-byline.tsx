import type { GroupLabel } from "@/core/api-client/generated"
import { useTranslations } from "@/core/i18n/translations"
import { useGroupLabel } from "@/features/org-structure/group-label"
import { PostTime } from "./PostTime"

export function PostByline({
  authorName,
  showAuthor,
  publisher,
  lastEditorName,
  lastEditorRecorded,
  publishedAt,
  editedAt
}: {
  authorName: string | null
  showAuthor: boolean
  publisher: GroupLabel | null
  lastEditorName: string | null
  lastEditorRecorded: boolean
  publishedAt: Date
  editedAt: Date | null
}) {
  const t = useTranslations("Posts")
  const groupLabel = useGroupLabel()
  const author = authorName ?? t("formerMember")
  return (
    <>
      {publisher ? (
        <>
          {groupLabel(publisher)}
          {showAuthor ? (
            <>
              {" "}
              {t("bylineSeparator")} {t("postedBy", { name: author })}
            </>
          ) : null}
        </>
      ) : (
        author
      )}{" "}
      {t("bylineSeparator")} <PostTime date={publishedAt} />
      {editedAt ? (
        <>
          {" "}
          {t("bylineSeparator")}{" "}
          {lastEditorRecorded ? t("lastEditedBy", { name: lastEditorName ?? t("formerMember") }) : t("edited")}{" "}
          <PostTime date={editedAt} withTime />
        </>
      ) : null}
    </>
  )
}
