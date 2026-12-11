// Shared INV-11 assertion: the fake `claude` saw exactly the environment invariantly was started with.
import { expect } from "vitest";

/**
 * Keys the operating system adds while the fake `claude` wrapper (`#!/bin/sh` + `exec node`) starts,
 * not invariantly: macOS and its /bin/sh set `SHLVL` and `__CF_USER_TEXT_ENCODING`. None on Linux.
 */
export const OS_ADDED_KEYS: readonly string[] = process.platform === "darwin" ? ["SHLVL", "__CF_USER_TEXT_ENCODING"] : [];

/**
 * Every key of `given` (the environment invariantly was started with) is in `child` with the identical
 * value: nothing removed, nothing changed. `child` has no other key, except the ones in `OS_ADDED_KEYS`.
 */
export function expectEnvPassedUnchanged(child: Record<string, string>, given: Record<string, string>): void {
  const passed = Object.fromEntries(Object.keys(given).map((key) => [key, child[key]]));
  expect(passed, "every key invariantly was started with reaches the child unchanged").toStrictEqual({ ...given });
  const extra = Object.keys(child).filter((key) => !Object.hasOwn(given, key)).sort();
  expect(extra.filter((key) => !OS_ADDED_KEYS.includes(key)), "keys the child has that invariantly was not started with").toEqual([]);
}
