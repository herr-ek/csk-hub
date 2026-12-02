import { useUnsavedForm } from "@/shared/hooks/use-unsaved-form"
import { useSession } from "./session"

export function useUserUnsavedForm<T>(options: Parameters<typeof useUnsavedForm<T>>[0]) {
  const session = useSession()
  if (!session) throw new Error("Draft recovery requires a signed-in User.")

  return useUnsavedForm({
    ...options,
    storageKey: `user.${encodeURIComponent(session.user.id)}:${options.storageKey}`
  })
}
