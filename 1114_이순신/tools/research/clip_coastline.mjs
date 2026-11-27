// Natural Earth 10m 해안선(GeoJSON)에서 한반도 남·중부 범위만 잘라 지도용 작은 파일을 만든다.
// 사용법: node tools/research/clip_coastline.mjs <ne_10m_coastline.geojson> [출력 경로]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname } from "node:path";

const [input, output = "data/geo/korea-coastline.json"] = process.argv.slice(2);
if (!input) { console.error("입력 GeoJSON 경로가 필요합니다."); process.exit(1); }
export const BBOX = { west: 123.5, south: 32.5, east: 131.5, north: 39.5 };
const inside = ([x, y]) => x >= BBOX.west && x <= BBOX.east && y >= BBOX.south && y <= BBOX.north;

const raw = readFileSync(input);
const lines = [];
for (const f of JSON.parse(raw.toString("utf-8")).features) {
  const g = f.geometry;
  for (const line of g.type === "LineString" ? [g.coordinates] : g.coordinates) {
    // 범위 안의 점과, 선이 가장자리까지 이어지도록 바로 이웃한 점 하나씩을 남긴다.
    let part = [];
    line.forEach((pt, i) => {
      if (inside(pt) || (i > 0 && inside(line[i - 1])) || (i + 1 < line.length && inside(line[i + 1]))) part.push(pt.map((v) => Math.round(v * 1e4) / 1e4));
      else { if (part.length > 1) lines.push(part); part = []; }
    });
    if (part.length > 1) lines.push(part);
  }
}
const doc = {
  source: "Natural Earth 1:10m coastline (github.com/nvkelso/natural-earth-vector, geojson/ne_10m_coastline.geojson)",
  license: "public domain",
  source_sha256: createHash("sha256").update(raw).digest("hex"),
  bbox: BBOX,
  note: "경위도 소수 4자리로 반올림. 1:10m 축척이라 작은 섬과 좁은 수로는 빠지거나 거칠다. 현대 해안선이며 16세기 해안선이 아니다.",
  lines,
};
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(doc) + "\n");
console.log(`${lines.length}개 선, ${lines.reduce((n, l) => n + l.length, 0)}점 → ${output}`);
