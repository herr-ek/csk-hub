import { timeZone } from "@csk-hub/shared/core/i18n/time-zone"
import { conversationPath } from "@csk-hub/shared/core/navigation/navigation-utils"
import { ROUTES } from "@csk-hub/shared/core/navigation/site"
import { useSuspenseQuery } from "@tanstack/react-query"
import { ChevronLeftIcon } from "lucide-react"
import { Fragment, useEffect, useRef } from "react"
import { useFormatter, useTranslations } from "@/core/i18n/translations"
import { memberProfilePath } from "@/core/navigation/navigation-utils"
import { Link } from "@/core/navigation/Routing"
import { Message, MessageContent, MessageGroup } from "@/shared/ui/base/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller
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
 * foot, just above the keyboard while it is open (`useVisibleViewport`). From `md` up it is the pane beside the inbox
 * (`MessagesLayout`): a title bar, the messages and the composer.
 */
const screenClass =
  "flex w-full flex-col max-md:fixed max-md:inset-x-0 max-md:top-(--viewport-top) max-md:h-(--viewport-height) max-md:[--viewport-height:100dvh] max-md:[--viewport-top:0px] md:min-h-0 md:min-w-0 md:flex-1 md:overflow-hidden md:rounded-xl md:border md:bg-card"
/** On phones the back button, the name and the group controls float in a row over the messages. */
const topBarClass =
  "max-md:absolute max-md:inset-x-0 max-md:top-0 max-md:z-10 max-md:grid max-md:grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] max-md:items-center max-md:gap-x-2 max-md:px-3 max-md:pt-[max(0.5rem,env(safe-area-inset-top))] md:flex md:flex-wrap md:items-center md:border-b md:px-4 md:py-3"
/** Glass without its top-down sheen, which looked off on these small discs. */
const floatingClass = "max-md:glass max-md:relative max-md:rounded-full max-md:bg-background/60 max-md:before:hidden"
/** On phones the whole pill, avatar and name, is the link to the member's profile. */
const titlePillClass = cn(floatingClass, "flex min-w-0 items-center gap-2 max-md:h-10 max-md:pr-3.5 max-md:pl-2")
/** Clears the floating top bar on phones. */
const contentClass = "gap-4 p-4 max-md:pt-[calc(max(0.5rem,env(safe-area-inset-top))+3.5rem)]"
/** The home indicator's room below the composer, dropped while typing: on a phone the keyboard then covers it. */
const composerClass =
  "max-md:px-3 max-md:pt-2 max-md:pb-[max(0.5rem,env(safe-area-inset-bottom))] max-md:has-[textarea:focus]:pb-2 md:px-4 md:pb-4"
const paneClass = "min-h-0 flex-1"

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
        <MemberAvatar small name={title} image={conversation.otherMemberImage} />
      ) : null}
      <span className="truncate">{title}</span>
    </>
  )
  return (
    <section ref={screen} aria-labelledby="conversation-title" className={screenClass} data-full-screen="">
      <div className={topBarClass}>
        <Link
          href={ROUTES.messages}
          aria-label={t("backToInbox")}
          title={t("backToInbox")}
          className={cn(floatingClass, "flex size-10 items-center justify-center text-muted-foreground md:hidden")}
        >
          <ChevronLeftIcon className="size-5" aria-hidden="true" />
        </Link>
        <div className="max-md:contents md:flex md:min-w-0 md:flex-1 md:items-center md:justify-between md:gap-3">
          <h2
            id="conversation-title"
            className={cn(
              "min-w-0 font-heading font-semibold md:text-lg",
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
          </h2>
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
          <p className="mt-1 text-sm text-muted-foreground md:basis-full max-md:col-span-3 max-md:justify-self-center max-md:rounded-full max-md:bg-background/80 max-md:px-3 max-md:text-xs">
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
        <FollowOwnMessage
          sequence={conversation.newestSequence}
          own={conversation.messages.at(-1)?.isOwnMessage ?? false}
        />
        <div className={composerClass}>
          <MessageComposer conversationId={conversationId} readOnly={!conversation.canSend} />
        </div>
      </MessageScrollerProvider>
    </section>
  )
}

/**
 * Scrolls to a Message the member sent once it is on the page. The send finishes before the conversation is read again,
 * and a full page drops its oldest Message as the new one arrives, so the pane keeps its height and the scroller would
 * not follow on its own.
 */
function FollowOwnMessage({ sequence, own }: { sequence: number; own: boolean }) {
  const { scrollToEnd } = useMessageScroller()
  const shown = useRef(sequence)
  useEffect(() => {
    const arrived = sequence > shown.current
    shown.current = sequence
    if (arrived && own) scrollToEnd({ behavior: "smooth" })
  }, [sequence, own, scrollToEnd])
  return null
}

export function ConversationScreenSkeleton() {
  return (
    <section className={screenClass} data-full-screen="" aria-busy="true">
      <div className={topBarClass}>
        <Skeleton className="size-10 rounded-full md:hidden" />
        <Skeleton className="h-9 w-44 max-md:justify-self-center max-md:rounded-full md:h-7" />
      </div>
      <div className={cn(paneClass, "flex flex-col justify-end", contentClass)}>
        <Skeleton className="h-16 w-3/4 self-start rounded-2xl" />
        <Skeleton className="h-12 w-2/3 self-end rounded-2xl" />
        <Skeleton className="h-16 w-4/5 self-start rounded-2xl" />
      </div>
      <div className={composerClass}>
        <Skeleton className="h-20 w-full rounded-xl max-md:h-11 max-md:rounded-full" />
      </div>
    </section>
  )
}
