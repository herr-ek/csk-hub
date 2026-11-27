// Next.js kept this work alive past the response with `after()`. The API has no replacement yet,
// so only tests that replace this module can schedule delivery.
export function after(_task: () => Promise<void>): void {
  throw new Error("No response lifetime is bound for background work.")
}
