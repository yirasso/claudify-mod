/**
 * The session's project: when the graphify graph was built (graph.json's date, or null without it), whether commits or
 * docs left out since make it out of date, and whether the project's CLAUDE.md has graphify's rule telling Claude to
 * read it; the GitHub repository of the `origin` remote (`owner/repo`, or null), with the files to
 * commit, the commits to push and the commits to pull (as of the last fetch); the enabled Ponytail plugin's id, or
 * null; and whether the folder is a git repository.
 */
export type ProjectChecks = { graphify: number | null; graphStale: boolean; graphRule: boolean; github: string | null; changed: number; ahead: number; behind: number; ponytail: string | null; git: boolean }

/** A rate-limit window: `five_hour` or `seven_day`, how much of it is used (0 to 100) and when it resets. */
export type UsageLimit = { kind: string; percentUsed: number; resetsAt?: string }

declare module 'claude-code' {
  interface PluginState {
    'claudify': {
      /** The project's checks: GitHub, graphify and Ponytail. */
      project: ProjectChecks
      /** The account's rate-limit windows, as the last response reported them. */
      limits: UsageLimit[]
      /** The weekly window as this session (or the week, if it reset since) first read it; null until then. */
      weekStart: UsageLimit | null
      /** Whether a long turn's end plays the done sound (mirrored in the plugin's store, across sessions). */
      notify: boolean
      /** The game's best score (mirrored in the plugin's store, across sessions). */
      best: number
      /** Whether the game plays no sound (mirrored in the plugin's store, across sessions). */
      muted: boolean
      /** How late this person's clicks in the game come, in ms, as it learned (mirrored in the plugin's store, across sessions). */
      late: number
      /** When the game's song last began, by the clock. */
      songAt: number
      /** Whether Claudify is off for this project (/claudify off; /claudify turns it on). */
      off: boolean
    }
  }
}
