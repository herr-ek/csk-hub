import type { MutationStatus } from "@tanstack/react-query"

export type CommandState<Error extends string> =
  | { status: "idle" }
  // `completedAt` makes two successive successes distinct, so the form reacts to each one.
  | { status: "success"; completedAt: number }
  | { status: "error"; error: Error }

export const IDLE = { status: "idle" } as const satisfies CommandState<never>

/** A write the API refused or that never arrived, named by the kind its form translates. */
export class CommandError<Kind extends string = string> extends Error {
  constructor(readonly kind: Kind) {
    super(`Command failed: ${kind}.`)
    this.name = "CommandError"
  }
}

/**
 * A command mutation as the forms show it. A mutation that is running again reads as idle, so a
 * new attempt clears the last one's failure.
 */
export function commandState<Error extends string>(mutation: {
  status: MutationStatus
  error: CommandError<Error> | null
  submittedAt: number
}): CommandState<Error> {
  if (mutation.status === "success") return { status: "success", completedAt: mutation.submittedAt }
  if (mutation.status === "error" && mutation.error) return { status: "error", error: mutation.error.kind }
  return IDLE
}
