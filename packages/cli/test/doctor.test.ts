import { describe, expect, it } from "vitest";
import { cleanVersionLine, diagnose, isCi, report, rerunCommand, type Probe, type VersionRun } from "../src/doctor.js";

// A fake probe: `executables` are the paths that stat as executable files,
// `version` is what running any of them returns. Every call is recorded.
function fakeProbe(executables: string[], version: VersionRun = { ok: true, stdout: "2.1.211 (Claude Code)\n" }, platform = "linux") {
  const statted: string[] = [];
  const ran: string[] = [];
  const probe: Probe = {
    platform,
    async statExecutable(path) {
      statted.push(path);
      return executables.includes(path);
    },
    async runVersion(path) {
      ran.push(path);
      return version;
    },
  };
  return { probe, statted, ran };
}

describe("diagnose", () => {
  it("reports the CLI as available with its version and path", async () => {
    const { probe, ran } = fakeProbe(["/usr/local/bin/claude"]);
    const result = await diagnose({ PATH: "/usr/bin:/usr/local/bin" }, probe);
    expect(result).toEqual({ status: "available", path: "/usr/local/bin/claude", version: "2.1.211 (Claude Code)" });
    expect(ran).toEqual(["/usr/local/bin/claude"]);
  });

  it("takes the first executable PATH entry", async () => {
    const { probe } = fakeProbe(["/a/claude", "/b/claude"]);
    expect((await diagnose({ PATH: "/b:/a" }, probe)).path).toBe("/b/claude");
  });

  it("reports missing and starts nothing when no entry holds claude", async () => {
    const { probe, ran } = fakeProbe([]);
    expect(await diagnose({ PATH: "/usr/bin:/bin" }, probe)).toEqual({ status: "missing" });
    expect(ran).toEqual([]);
  });

  it("reports missing when PATH is unset or empty", async () => {
    expect((await diagnose({}, fakeProbe([]).probe)).status).toBe("missing");
    expect((await diagnose({ PATH: "" }, fakeProbe([]).probe)).status).toBe("missing");
  });

  it("skips empty and relative PATH entries without looking at them", async () => {
    const { probe, statted } = fakeProbe(["claude", "node_modules/.bin/claude", "./claude"]);
    const result = await diagnose({ PATH: "::.:node_modules/.bin:./" }, probe);
    expect(result.status).toBe("missing");
    expect(statted).toEqual([]);
  });

  it("skips a non-executable or non-file candidate and keeps searching", async () => {
    const { probe, statted } = fakeProbe(["/later/claude"]);
    expect((await diagnose({ PATH: "/first:/later" }, probe)).path).toBe("/later/claude");
    expect(statted).toEqual(["/first/claude", "/later/claude"]);
  });

  it("reports unusable with the probe's reason when --version fails", async () => {
    const { probe } = fakeProbe(["/bin/claude"], { ok: false, reason: "`--version` exited with code 1" });
    expect(await diagnose({ PATH: "/bin" }, probe)).toEqual({ status: "unusable", path: "/bin/claude", reason: "`--version` exited with code 1" });
  });

  it("reports unusable on a timeout", async () => {
    const { probe } = fakeProbe(["/bin/claude"], { ok: false, reason: "`--version` did not finish within 10 s" });
    const result = await diagnose({ PATH: "/bin" }, probe);
    expect(result.status).toBe("unusable");
    expect(result.reason).toContain("10 s");
  });

  it("reports unusable when --version prints nothing or only control characters", async () => {
    for (const stdout of ["", "\n2.1.211", "\x1b[0m\x07  \n"]) {
      const result = await diagnose({ PATH: "/bin" }, fakeProbe(["/bin/claude"], { ok: true, stdout }).probe);
      expect(result).toEqual({ status: "unusable", path: "/bin/claude", reason: "`--version` printed no version line" });
    }
  });

  it.each(["true", "1", "TRUE", "yes", "github"])("stops with CI=%s before looking claude up", async (ci) => {
    const { probe, statted, ran } = fakeProbe(["/bin/claude"]);
    expect(await diagnose({ CI: ci, PATH: "/bin" }, probe)).toEqual({ status: "ci", ci });
    expect(statted).toEqual([]);
    expect(ran).toEqual([]);
  });

  it.each([undefined, "", "false", "FALSE", "False", "0"])("treats CI=%s as not CI", async (ci) => {
    const { probe } = fakeProbe(["/bin/claude"]);
    expect((await diagnose({ CI: ci, PATH: "/bin" }, probe)).status).toBe("available");
  });

  it("stops on win32 before the CI check and the lookup", async () => {
    const { probe, statted, ran } = fakeProbe(["/bin/claude"], undefined, "win32");
    expect(await diagnose({ CI: "true", PATH: "/bin" }, probe)).toEqual({ status: "unsupported-platform" });
    expect(statted).toEqual([]);
    expect(ran).toEqual([]);
  });
});

describe("cleanVersionLine", () => {
  it("keeps only the first line, trimmed", () => {
    expect(cleanVersionLine("  2.1.211 (Claude Code)  \r\nsecond line\n")).toBe("2.1.211 (Claude Code)");
  });

  it("removes terminal escape sequences and control characters", () => {
    expect(cleanVersionLine("\x1b[31m2.1.211\x1b[0m\x07 \x1b]0;title\x07(Claude\x00 Code)")).toBe("2.1.211 (Claude Code)");
  });

  it("cuts the line to 100 characters", () => {
    expect(cleanVersionLine("x".repeat(250))).toBe("x".repeat(100));
  });
});

describe("isCi", () => {
  it("is false only for unset, empty, false and 0", () => {
    expect([undefined, "", "false", "FaLsE", "0"].map(isCi)).toEqual([false, false, false, false, false]);
    expect(["true", "1", "yes", "anything"].map(isCi)).toEqual([true, true, true, true]);
  });
});

describe("rerunCommand", () => {
  it("leaves a plain path as is and shell-quotes anything else", () => {
    expect(rerunCommand("/usr/local/bin/claude")).toBe("/usr/local/bin/claude --version");
    expect(rerunCommand("/opt/my tools/claude")).toBe("'/opt/my tools/claude' --version");
    expect(rerunCommand("/opt/it's/claude")).toBe(`'/opt/it'\\''s/claude' --version`);
    expect(rerunCommand("/x/$(rm -rf ~)/claude")).toBe("'/x/$(rm -rf ~)/claude' --version");
  });
});

describe("report", () => {
  it("exits 0 only when the CLI starts, printing to stdout", () => {
    const ok = report({ status: "available", path: "/bin/claude", version: "2.1.211 (Claude Code)" });
    expect(ok.exitCode).toBe(0);
    expect(ok.stderr).toEqual([]);
    expect(ok.stdout[0]).toBe("✔ Claude CLI starts — 2.1.211 (Claude Code) at /bin/claude");
    expect(ok.stdout[1]).toContain("sign-in: not checked");
  });

  it("exits 2 for every other status, printing to stderr", () => {
    for (const result of [
      { status: "missing" as const },
      { status: "unusable" as const, path: "/opt/my tools/claude", reason: "`--version` exited with code 1" },
      { status: "ci" as const, ci: "true" },
      { status: "unsupported-platform" as const },
    ]) {
      const out = report(result);
      expect(out.exitCode, result.status).toBe(2);
      expect(out.stdout, result.status).toEqual([]);
      expect(out.stderr[0], result.status).toMatch(/^✖ claude runner: /);
    }
    expect(report({ status: "unusable", path: "/opt/my tools/claude", reason: "x" }).stderr[2]).toContain("'/opt/my tools/claude' --version");
  });

  it("strips control characters from the CI value it echoes", () => {
    expect(report({ status: "ci", ci: "tr\x1b]0;x\x07ue" }).stderr[0]).toBe("✖ claude runner: not available in CI (CI=tr]0;xue)");
  });
});
