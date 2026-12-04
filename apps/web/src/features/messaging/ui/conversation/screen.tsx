import { timeZone } from "@csk-hub/shared/core/i18n/time-zone"
import { conversationPath } from "@csk-hub/shared/core/navigation/navigation-utils"
import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { useSuspenseQuery } from "@tanstack/react-query"
import { ChevronLeftIcon } from "lucide-react"
import { Fragment, useRef } from "react"
import { useFormatter, useTranslations } from "@/core/i18n/translations"
import { memberProfilePath } from "@/core/navigation/navigation-utils"
import { PageBreadcrumb } from "@/core/navigation/PageBreadcrumb"
import { Link } from "@/core/navigation/Routing"
import { Message, MessageContent, MessageGroup } from "@/shared/ui/base/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport
} from "@/shared/ui/base/message-scroller"
import { Skeleton } from "@/shared/ui/base/skeleton"
import { MemberAvatar } from "@/shared/ui/member-avatar"
import { cn } from "@/shared/utils"
import { conversationQuery } from "../../queries"
import { formatMessageSentAt } from "../message-timestamp"
import { GroupControls } from "./group-controls"
import { MessageComposer } from "./message-composer"
import { ReadMarker } from "./ReadMarker"
import { getMessageLayout } from "./timeline-layout"
import { createMessageCalendarDayKey, formatMessageDay, formatMessageTime } from "./timestamp"
import { useVisibleViewport } from "./use-visible-viewport"

/**
 * Below `md` the conversation takes the whole visible screen, as a chat app does: `data-full-screen` hides the app's
 * header and quick-access bar, the messages scroll under a floating back button and name, and the composer sits at the
 * foot, just above the keyboard while it is open (`useVisibleViewport`). From `md` up it is an ordinary page with a
 * fixed-height pane.
 */
const screenClass =
  "mx-auto flex w-full max-w-3xl flex-col max-md:fixed max-md:inset-x-0 max-md:top-(--viewport-top) max-md:h-(--viewport-height) max-md:[--viewport-height:100dvh] max-md:[--viewport-top:0px] md:gap-6 md:px-6 md:py-8"
/** On phones the back button, the name and the group controls float in a row over the messages. */
const topBarClass =
  "max-md:absolute max-md:inset-x-0 max-md:top-0 max-md:z-10 max-md:grid max-md:grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] max-md:items-center max-md:gap-x-2 max-md:px-3 max-md:pt-[max(0.5rem,env(safe-area-inset-top))]"
/** Glass without its top-down sheen, which looked off on these small discs. */
const floatingClass = "max-md:glass max-md:relative max-md:rounded-full max-md:bg-background/60 max-md:before:hidden"
/** On phones the whole pill, avatar and name, is the link to the member's profile. */
const titlePillClass = cn(
  floatingClass,
  "max-md:flex max-md:h-10 max-md:min-w-0 max-md:items-center max-md:gap-2 max-md:pr-3.5 max-md:pl-2"
)
/** Clears the floating top bar on phones. */
const contentClass = "gap-4 p-4 max-md:pt-[calc(max(0.5rem,env(safe-area-inset-top))+3.5rem)]"
/** The home indicator's room below the composer, dropped while typing: on a phone the keyboard then covers it. */
const composerClass =
  "max-md:px-3 max-md:pt-2 max-md:pb-[max(0.5rem,env(safe-area-inset-bottom))] max-md:has-[textarea:focus]:pb-2"
const paneClass = "min-h-0 flex-1 md:h-[min(60vh,40rem)] md:flex-none md:rounded-xl md:border md:bg-card"

export function ConversationScreen({
  conversationId,
  beforeSequence
}: {
  conversationId: string
  beforeSequence?: number
}) {
  const { data: conversation } = useSuspenseQuery(conversationQuery(conversationId, beforeSequence))
  const t = useTranslations("Messages")
  const format = useFormatter()
  const layout = getMessageLayout(conversation.messages, createMessageCalendarDayKey(timeZone))
  const screen = useRef<HTMLElement>(null)
  useVisibleViewport(screen)
  const title = conversation.otherMemberName ?? t("formerMember")
  const titleContent = (
    <>
      {conversation.kind === "direct" ? (
        <span className="md:hidden">
          <MemberAvatar small name={title} image={conversation.otherMemberImage} />
        </span>
      ) : null}
      <span className="max-md:truncate">{title}</span>
    </>
  )
  return (
    <main ref={screen} className={screenClass} data-full-screen="">
      <div className={topBarClass}>
        <div className="max-md:hidden">
          <PageBreadcrumb route="messages" current={conversation.otherMemberName ?? t("formerMember")} />
        </div>
        <Link
          href={ROUTES.messages}
          aria-label={t("backToInbox")}
          title={t("backToInbox")}
          className={cn(floatingClass, "flex size-10 items-center justify-center text-muted-foreground md:hidden")}
        >
          <ChevronLeftIcon className="size-5" aria-hidden="true" />
        </Link>
        <div className="max-md:contents md:mt-2 md:flex md:items-start md:justify-between md:gap-3">
          <h1
            className={cn(
              "min-w-0 wrap-break-word font-heading font-semibold md:text-2xl",
              "max-md:col-start-2 max-md:max-w-full max-md:justify-self-center max-md:text-xs"
            )}
          >
            {conversation.kind === "direct" && conversation.otherMemberProfileId ? (
              <Link
                href={memberProfilePath(conversation.otherMemberProfileId)}
                className={cn(titlePillClass, "md:hover:underline")}
              >
                {titleContent}
              </Link>
            ) : (
              <span className={titlePillClass}>{titleContent}</span>
            )}
          </h1>
          {conversation.kind === "group" && conversation.canSend ? (
            <div className={cn(floatingClass, "max-md:flex max-md:size-10 max-md:items-center max-md:justify-center")}>
              <GroupControls
                conversationId={conversationId}
                name={conversation.otherMemberName ?? ""}
                members={conversation.members}
              />
            </div>
          ) : null}
        </div>
        {!conversation.canSend ? (
          <p className="mt-1 text-sm text-muted-foreground max-md:col-span-3 max-md:justify-self-center max-md:rounded-full max-md:bg-background/80 max-md:px-3 max-md:text-xs">
            {t(conversation.kind === "group" ? "leftGroup" : "otherMemberInactive")}
          </p>
        ) : null}
      </div>
      <MessageScrollerProvider autoScroll defaultScrollPosition="end">
        <MessageScroller className={paneClass}>
          {/* No fade mask on phones: a mask on a scrolling pane makes iOS repaint the whole pane every frame. */}
          <MessageScrollerViewport aria-label={t("title")} className="max-md:mask-none">
            <MessageScrollerContent className={contentClass}>
              {conversation.nextBeforeSequence ? (
                <Link
                  className="self-center text-sm underline"
                  href={`${conversationPath(conversationId)}?before=${conversation.nextBeforeSequence}`}
                >
                  {t("loadOlder")}
                </Link>
              ) : null}
              {!conversation.messages.length ? (
                <p className="text-sm text-muted-foreground">{t("noMessages")}</p>
              ) : null}
              <MessageGroup className="gap-0">
                {conversation.messages.map((item, index) => {
                  const itemLayout = layout[index]
                  return (
                    <Fragment key={item.id}>
                      {itemLayout.showsDayDivider ? (
                        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                          <div className="h-px flex-1 bg-border" />
                          <time dateTime={item.sentAt.toISOString()}>{formatMessageDay(format, item.sentAt)}</time>
                          <div className="h-px flex-1 bg-border" />
                        </div>
                      ) : null}
                      {itemLayout.showsTimeSeparator ? (
                        <time
                          className="mb-3 mt-6 self-center text-xs text-muted-foreground"
                          dateTime={item.sentAt.toISOString()}
                          title={formatMessageSentAt(format, item.sentAt)}
                        >
                          {formatMessageTime(format, item.sentAt)}
                        </time>
                      ) : null}
                      <MessageScrollerItem
                        messageId={item.id}
                        scrollAnchor={item.sequence === conversation.newestSequence}
                        className={itemLayout.startsNewGroup && !itemLayout.showsTimeSeparator ? "pt-3" : "pt-1"}
                      >
                        <Message align={item.isOwnMessage ? "end" : "start"}>
                          <MessageContent className="w-fit! max-w-[85%]">
                            {conversation.kind === "group" && itemLayout.startsNewGroup && !item.isOwnMessage ? (
                              <p className="text-xs text-muted-foreground">{item.authorName ?? t("formerMember")}</p>
                            ) : null}
                            <div
                              className="w-fit max-w-full self-start rounded-2xl border bg-muted px-3.5 py-2.5 group-data-[align=end]/message:self-end group-data-[align=end]/message:bg-primary group-data-[align=end]/message:text-primary-foreground"
                              title={formatMessageSentAt(format, item.sentAt)}
                            >
                              <p className="whitespace-pre-wrap wrap-break-word">{item.text}</p>
                            </div>
                            <time className="sr-only" dateTime={item.sentAt.toISOString()}>
                              {t("sentAt", { date: formatMessageSentAt(format, item.sentAt) })}
                            </time>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    </Fragment>
                  )
                })}
              </MessageGroup>
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
        <ReadMarker
          conversationId={conversationId}
          sequence={conversation.newestSequence}
          token={conversation.readToken}
        />
        <div className={composerClass}>
          <MessageComposer conversationId={conversationId} readOnly={!conversation.canSend} />
        </div>
      </MessageScrollerProvider>
    </main>
  )
}

export function ConversationScreenSkeleton() {
  return (
    <main className={screenClass} data-full-screen="" aria-busy="true">
      <div className={topBarClass}>
        <div className="max-md:hidden">
          <PageBreadcrumb route="messages" current={<Skeleton className="h-4 w-24" />} />
        </div>
        <Skeleton className="size-10 rounded-full md:hidden" />
        <Skeleton className="h-9 w-44 max-md:justify-self-center max-md:rounded-full md:mt-3 md:h-8" />
      </div>
      <div className={cn(paneClass, "flex flex-col justify-end", contentClass)}>
        <Skeleton className="h-16 w-3/4 self-start rounded-2xl" />
        <Skeleton className="h-12 w-2/3 self-end rounded-2xl" />
        <Skeleton className="h-16 w-4/5 self-start rounded-2xl" />
      </div>
      <div className={composerClass}>
        <Skeleton className="h-20 w-full rounded-xl max-md:h-11 max-md:rounded-full" />
      </div>
    </main>
  )
}
