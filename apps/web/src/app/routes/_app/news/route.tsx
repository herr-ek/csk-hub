import { createFileRoute } from "@tanstack/react-router"

/** News: the feed, each Post and writing one. */
export const Route = createFileRoute("/_app/news")({
  staticData: { crumb: "news" }
})
