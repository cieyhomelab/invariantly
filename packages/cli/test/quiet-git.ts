// Shared test setup: keep git from changing a fixture repository in the background.
//
// Newer git starts auto-maintenance (and may auto-gc) after `git commit`, detached from the
// command that started it. It creates and deletes .git/objects/maintenance.lock and may repack
// while a test hashes the repository, so a before/after comparison could see a change that
// invariantly did not make (CI: "garbage: removed .git/objects/maintenance.lock"). These settings
// turn it off, and keep any gc that still runs in the foreground, so .git changes only when a
// test runs git itself. The hash assertions stay unchanged and still cover .git.

/** git configuration that turns off background maintenance and auto-gc. */
export const QUIET_GIT_CONFIG: readonly (readonly [key: string, value: string])[] = [
  ["gc.auto", "0"],
  ["gc.autoDetach", "false"],
  ["maintenance.auto", "false"],
  ["maintenance.autoDetach", "false"],
];

/** The same settings as `GIT_CONFIG_COUNT` / `GIT_CONFIG_KEY_n` / `GIT_CONFIG_VALUE_n`, for every git call that gets this environment. */
export const QUIET_GIT_ENV: Readonly<Record<string, string>> = Object.fromEntries([
  ["GIT_CONFIG_COUNT", String(QUIET_GIT_CONFIG.length)],
  ...QUIET_GIT_CONFIG.flatMap(([key, value], i) => [
    [`GIT_CONFIG_KEY_${i}`, key],
    [`GIT_CONFIG_VALUE_${i}`, value],
  ]),
]);

/**
 * Writes the settings into a repository's own `.git/config`, so every git process in it uses them,
 * whatever its arguments or environment. Call it right after `git init`, before the first commit.
 */
export function quietRepo(git: (...args: string[]) => unknown): void {
  for (const [key, value] of QUIET_GIT_CONFIG) git("config", key, value);
}
