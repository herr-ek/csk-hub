import { listMembers } from "@csk-hub/api-client"
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer"
import { useInfiniteQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft, ChevronRight, Grid2X2, LayoutGrid } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { read } from "@/core/api-client/result"
import { useTranslations } from "@/core/i18n/translations"
import { buttonVariants } from "@/shared/ui/base/button"
import { Card, CardContent } from "@/shared/ui/base/card"
import { Input } from "@/shared/ui/base/input"
import { Skeleton } from "@/shared/ui/base/skeleton"
import { MemberAvatar } from "@/shared/ui/member-avatar"
import { type DirectorySearch, membersQueryKey } from "./queries"

function PrototypeAvatar({
  name,
  image,
  choirs,
  large
}: {
  name: string
  image: string | null
  choirs: string[]
  large: boolean
}) {
  const colors: Record<string, string> = { KK: "#2563eb", DK: "#eab308", MK: "#16a34a" }
  const choirColors = [...new Set(choirs)].map((choir) => colors[choir]).filter(Boolean)
  const gradient = choirColors.length
    ? `conic-gradient(${choirColors.map((color, index) => `${color} ${(index * 100) / choirColors.length}% ${((index + 1) * 100) / choirColors.length}%`).join(", ")})`
    : undefined
  return (
    <div className={large ? "self-center" : undefined}>
      <div className="rounded-full p-[3px]" style={{ background: gradient }}>
        <div
          className={
            large ? "rounded-full bg-background p-1 [&_[data-slot=avatar]]:size-32" : "rounded-full bg-background p-0.5"
          }
        >
          <MemberAvatar name={name} image={image} large={large} />
        </div>
      </div>
    </div>
  )
}

// Three directory layouts, switchable with ?variant= while exploring the design.
export function PrototypeDirectoryScreen({ search }: { search: DirectorySearch }) {
  const [searchInput, setSearchInput] = useState(search.query)
  const [searchQuery] = useDebouncedValue(searchInput.trim(), { wait: 250 })
  const { data, fetchNextPage, hasNextPage, isFetching, isFetchNextPageError, isPending, isError, refetch } =
    useInfiniteQuery({
      queryKey: [...membersQueryKey, "prototype-directory", searchQuery],
      initialPageParam: 1,
      queryFn: ({ pageParam }) => read(listMembers({ query: { query: searchQuery, page: pageParam } })),
      getNextPageParam: (lastPage) => (lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined)
    })
  const members = data?.pages.flatMap((page) => page.items) ?? []
  const total = data?.pages[0]?.total ?? 0
  const loadMoreRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = loadMoreRef.current
    if (!element || !hasNextPage || isFetching || isFetchNextPageError) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void fetchNextPage()
      },
      { rootMargin: "300px" }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [fetchNextPage, hasNextPage, isFetching, isFetchNextPageError])
  const t = useTranslations("MemberProfiles")
  const [variant, setVariant] = useState<"A" | "B" | "C">(() => {
    const value = new URLSearchParams(window.location.search).get("variant")
    return value === "B" || value === "C" ? value : "A"
  })
  const selectVariant = (next: "A" | "B" | "C") => {
    setVariant(next)
    const url = new URL(window.location.href)
    url.searchParams.set("variant", next)
    window.history.replaceState(window.history.state, "", url)
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLElement &&
        (event.target.matches("input, textarea, select") || event.target.isContentEditable)
      )
        return
      const variants = ["A", "B", "C"] as const
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const next = variants[(variants.indexOf(variant) + (event.key === "ArrowRight" ? 1 : 2)) % 3]
        setVariant(next)
        const url = new URL(window.location.href)
        url.searchParams.set("variant", next)
        window.history.replaceState(window.history.state, "", url)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [variant])
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">{t("association")}</p>
        <h1 className="font-heading text-3xl font-semibold">{t("directoryTitle")}</h1>
        <p className="mt-2 text-muted-foreground">{t("directoryDescription")}</p>
      </div>
      <div>
        <label htmlFor="member-search" className="mb-2 block text-sm font-medium">
          {t("searchLabel")}
        </label>
        <Input
          id="member-search"
          name="query"
          type="search"
          maxLength={200}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder={t("searchPlaceholder")}
        />
      </div>
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground" role="status">
          {t("memberCount", { count: total })}
        </p>
        <div className="flex rounded-lg border border-border p-1" role="group" aria-label={t("viewMode")}>
          <button
            type="button"
            aria-label={t("rosterView")}
            title={t("rosterView")}
            aria-pressed={variant === "A"}
            onClick={() => selectVariant("A")}
            className={
              variant === "A"
                ? "rounded-md bg-primary p-2 text-primary-foreground"
                : "rounded-md p-2 text-muted-foreground hover:bg-muted"
            }
          >
            <Grid2X2 className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t("tileView")}
            title={t("tileView")}
            aria-pressed={variant === "B"}
            onClick={() => selectVariant("B")}
            className={
              variant === "B"
                ? "rounded-md bg-primary p-2 text-primary-foreground"
                : "rounded-md p-2 text-muted-foreground hover:bg-muted"
            }
          >
            <LayoutGrid className="size-4" />
          </button>
        </div>
      </div>
      {isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("loadingMoreMembers")}
        </p>
      ) : isError && !data ? (
        <button type="button" className={buttonVariants({ variant: "outline" })} onClick={() => void refetch()}>
          {t("retryLoadingMembers")}
        </button>
      ) : members.length ? (
        <ul
          className={
            variant === "A"
              ? "divide-y divide-border border-y border-border"
              : variant === "B"
                ? "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
                : "grid gap-3 sm:grid-cols-2"
          }
        >
          {members.map((member) => (
            <li key={member.id}>
              <Link
                to="/members/$memberId"
                params={{ memberId: member.id }}
                className={
                  variant === "A"
                    ? "group flex items-center gap-4 py-2 outline-offset-4 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
                    : variant === "B"
                      ? "group flex min-h-full flex-col items-start gap-3 rounded-xl border border-border p-4 outline-offset-4 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring sm:aspect-square"
                      : "group flex items-center gap-4 rounded-2xl bg-muted/50 p-5 outline-offset-4 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                }
              >
                <PrototypeAvatar
                  name={member.name}
                  image={member.image}
                  choirs={member.choirs.map((choir) => choir.name)}
                  large={variant === "B"}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="font-heading text-lg font-semibold wrap-break-word">{member.name}</h2>
                    <ul
                      className={
                        variant === "C"
                          ? "flex flex-wrap gap-1.5"
                          : "flex flex-wrap gap-x-2 text-sm text-muted-foreground"
                      }
                    >
                      {member.choirs.map((choir) => (
                        <li
                          key={choir.id}
                          className={variant === "C" ? "rounded-full bg-background px-3 py-1 text-xs" : undefined}
                        >
                          {choir.section || choir.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {member.username ? (
                    <p className="text-sm text-muted-foreground">{t("username", { username: member.username })}</p>
                  ) : null}
                </div>
                {variant !== "B" ? (
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <CardContent className="py-6 text-center text-muted-foreground">
            {t(searchQuery ? "noResults" : "emptyDirectory")}
          </CardContent>
        </Card>
      )}
      {hasNextPage ? (
        <div ref={loadMoreRef} className="flex justify-center py-4" role="status">
          {isFetchNextPageError ? (
            <button
              type="button"
              className={buttonVariants({ variant: "outline" })}
              onClick={() => void fetchNextPage()}
            >
              {t("retryLoadingMembers")}
            </button>
          ) : isFetching ? (
            t("loadingMoreMembers")
          ) : null}
        </div>
      ) : null}
      {import.meta.env.DEV ? (
        <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg">
          <button
            type="button"
            aria-label="Previous prototype"
            onClick={() => selectVariant(variant === "A" ? "C" : variant === "B" ? "A" : "B")}
          >
            <ChevronLeft />
          </button>
          <span>{variant === "A" ? "A · Roster" : variant === "B" ? "B · Portrait tiles" : "C · Choir tags"}</span>
          <button
            type="button"
            aria-label="Next prototype"
            onClick={() => selectVariant(variant === "A" ? "B" : variant === "B" ? "C" : "A")}
          >
            <ChevronRight />
          </button>
        </div>
      ) : null}
    </main>
  )
}

export function MemberDirectorySkeleton() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6" aria-busy="true">
      <Skeleton className="h-9 w-44" />
      <Skeleton className="h-4 w-72 max-w-full" />
      <Skeleton className="h-10 w-full" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-40 rounded-4xl" />
        ))}
      </div>
    </main>
  )
}
