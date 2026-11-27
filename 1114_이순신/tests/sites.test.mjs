// 유적지 데이터와 검증기 규칙.
import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateDir } from "../tools/validate.mjs";

const DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..", "data", "sample", "nanjung");
const sites = JSON.parse(readFileSync(join(DIR, "sites.json"), "utf-8"));

function mutated(fn) {
  const tmp = mkdtempSync(join(tmpdir(), "yi-"));
  try {
    cpSync(DIR, tmp, { recursive: true });
    const p = join(tmp, "sites.json");
    const data = JSON.parse(readFileSync(p, "utf-8"));
    fn(data);
    writeFileSync(p, JSON.stringify(data), "utf-8");
    return validateDir(tmp);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

test("유적지: 27곳, 좌표 없는 곳은 오충사 하나, 전부 미검증", () => {
  assert.equal(sites.length, 27);
  assert.deepEqual(sites.filter((s) => s.lat === null).map((s) => s.id), ["site-yeosu-ochungsa"]);
  assert.ok(sites.every((s) => s.certainty === "unverified" && s.source_ids.includes("src-khs-openapi")));
});

test("유적지: 대표 좌표가 지역과 맞는다", () => {
  const at = (id) => sites.find((s) => s.id === id);
  assert.ok(Math.abs(at("site-asan-hyeonchungsa").lat - 36.808) < 0.01);
  assert.ok(Math.abs(at("site-tongyeong-hansando").lon - 128.472) < 0.01);
});

test("해안선: 출처·라이선스가 있고, 유적은 자른 범위 안에 있고 바닷가 유적은 해안선 10km 안에 있다", () => {
  const coast = JSON.parse(readFileSync(resolve(DIR, "..", "..", "geo", "korea-coastline.json"), "utf-8"));
  assert.equal(coast.license, "public domain");
  assert.match(coast.source, /Natural Earth/);
  const { west, south, east, north } = coast.bbox;
  assert.ok(sites.filter((s) => s.lat !== null).every((s) => s.lon > west && s.lon < east && s.lat > south && s.lat < north));
  const km = (s) => Math.min(...coast.lines.flat().map(([x, y]) => Math.hypot((x - s.lon) * 91, (y - s.lat) * 111)));
  // 바닷가 유적은 해안선 가까이에 있어야 한다(좌표계·순서 오류 방지).
  for (const id of ["site-tongyeong-hansando", "site-haenam-usuyeong", "site-namhae-gwaneumpo", "site-yeosu-jinnamgwan"]) assert.ok(km(sites.find((s) => s.id === id)) < 10, id);
});

test("규칙: 없는 사건 참조·범위 밖 좌표·한쪽만 있는 좌표·출처 없음은 거부", () => {
  assert.ok(mutated((d) => { d[0].relates_to = ["ev-none"]; }).some((e) => e.includes("ev-none")));
  assert.ok(mutated((d) => { d[0].lat = 51.5; }).some((e) => e.includes("범위 밖")));
  assert.ok(mutated((d) => { d[0].lon = null; }).some((e) => e.includes("함께")));
  assert.ok(mutated((d) => { d[0].source_ids = []; }).some((e) => e.includes("source_ids")));
});
