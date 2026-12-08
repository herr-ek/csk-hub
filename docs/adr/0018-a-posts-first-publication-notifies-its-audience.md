---
status: proposed
---

# A Post's first publication notifies its audience

Publishing a Post was silent: readers saw it only when they next opened the News feed. A Post is
now announced to its audience when it is first published, with the same live delivery as a
Message: an in-app toast, then a Web Push to Users who have not seen it within the grace period.
The audience is every active User for a Post to all of CSK, and otherwise the Users its targets
match, worked out as for reading it; the publisher is not notified. Other readers, such as Admins
and those who manage the publishing Group, get only the usual refresh. Republishing a recalled
Post and editing a published one stay silent, so a correction or a recall-and-fix cycle never
announces the same Post twice.

The notification names only the Post's title, under a translated "New Post" heading, never its
author or publisher: Group Posts hide who wrote them from ordinary readers, and Group labels such
as the Board's are translated in the browser, while a push body is fixed on the server. Like
Messages, delivery needs the real-time outbox (Redis); without it a Post is still published
silently. This ADR is proposed for team discussion and is not an accepted decision until agreed.
