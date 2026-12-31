import { mkdtempSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "..");
const script = join(root, "scripts/check-earlier-run.sh");

/** یک gh قلابی می‌سازد که argc را ثبت می‌کند و مقدار دلخواه برمی‌گرداند */
function makeStub() {
  const dir = mkdtempSync(join(tmpdir(), "gh-stub-"));
  const log = join(dir, "args.log");
  const stub = join(dir, "gh");
  writeFileSync(
    stub,
    `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "${log}"
if [[ "$*" == *"--jq .id"* ]]; then echo "\${STUB_WF_ID:-123}"; exit 0; fi
if [[ "$*" == *"/runs"* ]]; then
  if [ "\${STUB_FAIL_RUNS:-0}" = "1" ]; then echo "HTTP 404: Not Found" >&2; exit 1; fi
  echo "\${STUB_COUNT:-0}"; exit 0
fi
exit 1
`,
  );
  chmodSync(stub, 0o755);
  return { dir, log };
}

function runScript(stubDir: string, env: Record<string, string>) {
  const out = join(mkdtempSync(join(tmpdir(), "gh-out-")), "output");
  writeFileSync(out, "");
  const res = spawnSync("bash", [script, "daily-weather-card.yml"], {
    env: {
      ...process.env,
      PATH: `${stubDir}:${process.env.PATH}`,
      GITHUB_OUTPUT: out,
      GITHUB_REPOSITORY: "mrjeddi75/Havache",
      GITHUB_RUN_ID: "999",
      ...env,
    },
    encoding: "utf8",
  });
  return { status: res.status, stdout: res.stdout, stderr: res.stderr, output: readFileSync(out, "utf8") };
}

describe("workflow dedup (M1)", () => {
  for (const name of ["daily-weather-card.yml", "noon-forecast.yml"]) {
    it(`${name} از اسکریپت مشترک dedup و concurrency استفاده می‌کند`, () => {
      const yml = readFileSync(join(root, ".github/workflows", name), "utf8");
      expect(yml).toContain(`bash scripts/check-earlier-run.sh ${name}`);
      expect(yml).toMatch(/^concurrency:/m);
      // دیگر نباید gh api با -f به‌صورت مستقیم در ورک‌فلو باشد
      expect(yml).not.toContain("-f event=schedule");
    });
  }

  it("اسکریپت dedup فهرست اجراها را با متد GET می‌گیرد", () => {
    const src = readFileSync(script, "utf8");
    expect(src).toContain("--method GET");
    expect(src).not.toMatch(/gh api [^\n]*-f event=schedule/);
  });

  it("اجرای قبلی وجود دارد → earlier=true", () => {
    const { dir, log } = makeStub();
    const r = runScript(dir, { STUB_COUNT: "2" });
    expect(r.status).toBe(0);
    expect(r.output).toContain("earlier=true");
    expect(readFileSync(log, "utf8")).toContain("--method GET");
    expect(readFileSync(log, "utf8")).toContain("event=schedule");
  });

  it("اجرای قبلی نیست → earlier=false", () => {
    const { dir } = makeStub();
    const r = runScript(dir, { STUB_COUNT: "0" });
    expect(r.status).toBe(0);
    expect(r.output).toContain("earlier=false");
  });

  it("خطای گرفتن فهرست اجراها بی‌صدا رد نمی‌شود", () => {
    const { dir } = makeStub();
    const r = runScript(dir, { STUB_FAIL_RUNS: "1" });
    expect(r.status).not.toBe(0);
    expect(r.stdout).toContain("::error::");
    expect(r.output).not.toContain("earlier=false");
  });

  it("شناسهٔ نامعتبر ورک‌فلو خطا می‌دهد", () => {
    const { dir } = makeStub();
    const r = runScript(dir, { STUB_WF_ID: "oops" });
    expect(r.status).not.toBe(0);
    expect(r.output).not.toContain("earlier=");
  });
});
