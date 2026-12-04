export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false }

/** Runs a server action from the client; a lost connection becomes a failed result. */
export async function attempt<T>(
  action: () => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  try {
    return await action()
  } catch (error) {
    console.error(error)
    return { ok: false }
  }
}
