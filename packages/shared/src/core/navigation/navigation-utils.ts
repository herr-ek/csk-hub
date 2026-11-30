import { ROUTES } from "./site"

const INTERNAL_PATH_ORIGIN = "http://csk-hub.local"

export function parseSafeInternalPath(path: string | undefined): string | undefined {
  if (
    !path?.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    [...path].some((character) => {
      const code = character.charCodeAt(0)
      return code <= 0x1f || code === 0x7f
    })
  ) {
    return undefined
  }

  try {
    const url = new URL(path, INTERNAL_PATH_ORIGIN)
    if (url.origin !== INTERNAL_PATH_ORIGIN || url.pathname.startsWith("//")) return undefined
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return undefined
  }
}

export function conversationPath(conversationId: string) {
  return `${ROUTES.messages}/${encodeURIComponent(conversationId)}`
}
