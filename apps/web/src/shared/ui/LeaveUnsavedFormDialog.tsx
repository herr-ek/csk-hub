import type { useUnsavedForm } from "@/shared/hooks/use-unsaved-form"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/shared/ui/base/alert-dialog"
import { useUiLabels } from "@/shared/ui/UiLabelsProvider"

type Leaving = ReturnType<typeof useUnsavedForm>["leaving"]

/** Asks whether to leave a form with unsaved changes, while `useUnsavedForm` holds the navigation. */
export function LeaveUnsavedFormDialog({ leaving }: { leaving: Leaving }) {
  const labels = useUiLabels()
  return (
    <AlertDialog
      open={leaving.status === "blocked"}
      onOpenChange={(open) => {
        if (!open) leaving.reset?.()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{labels.leaveUnsavedTitle}</AlertDialogTitle>
          <AlertDialogDescription>{labels.leaveUnsavedDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{labels.stay}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => leaving.proceed?.()}>
            {labels.leave}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
