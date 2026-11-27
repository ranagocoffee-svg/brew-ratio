// Project YI MVP viewer — 정적 JSON(data/sample/nanjung)을 읽어 그린다. 빌드 단계 없음.
const BASE = "/data/sample/nanjung/";
const FILES = ["sources", "editions", "readings", "events", "claims", "diary_entries", "coverage", "reading_issues", "records", "sites"];
const LAYER = { contemporary: "당대 기록", compiled_later: "후대 편찬", modern_reception: "근대 수용", contemporary_scholarship: "현대 연구", popular: "대중 서사", reference_secondary: "2차 참고", unclassified: "층위 미분류" };
const ORIGIN = { kr: "조선", jp: "일본", cn: "명", west: "서구", intl: "기타" };
const CERT = { verified: "확인됨", unverified: "미검증", disputed: "이의 있음" };
const KIND = { autograph: "친필 초고", copy: "필사본", printed: "간행본", transcription: "탈초본", critical_edition: "교감본" };
const STATUS = { placeholder: "본문 미입력", transcribed: "입력됨", reviewed: "검수됨" };
const COVER = { extant: "현존", missing_in_edition: "판본에서 결락", not_written_or_unknown: "기록 안 됨/불명", to_verify: "확인 필요" };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const chip = (kind, text) => `<span class="chip ${kind}">${esc(text)}</span>`;
const certChip = (c) => chip(c, CERT[c] ?? c);

const D = {};
const YEARS = [1592, 1593, 1594, 1595, 1596, 1597, 1598];
const DEFAULT_EVENT = { 1592: "ev-1592-hansando", 1593: null, 1594: null, 1595: null, 1596: null, 1597: "ev-1597-myeongnyang", 1598: "ev-1598-joint-assault" };
const DEFAULT_MONTH = { 1592: 5, 1593: 5, 1594: 5, 1595: 1, 1596: 9, 1597: 9, 1598: 9 }; // 일기가 있는 달로 시작
const state = { tab: "timeline", year: 1597, eventId: DEFAULT_EVENT[1597], month: 9, region: "all", siteType: "all", siteRegion: "all", siteEra: "all", siteId: null };
const REGION = { war: "임진왜란 전반", east_asia: "동아시아", europe: "유럽", global: "세계 교역·달력" };
const regionChip = (r) => (r ? `<span class="chip r-${r}">${REGION[r]}</span>` : "");
const calLabel = (c) => ({ lunisolar: "음력", julian: "율리우스력", gregorian: "서력(그레고리력)" }[c] ?? c);
const evYear = (e) => (e.date.precision === "range" ? e.date.original.year : Number((e.date.gregorian ?? String(e.date.original.year)).slice(0, 4)));
const sortKey = (e) => e.date.gregorian ?? String(e.date.original.year);
const inRegion = (e) => e.track !== "world" || state.region === "all" || e.region === state.region;
const regionFilterHtml = () => `<div class="years" role="group" aria-label="세계 트랙 지역 필터"><span class="sub" style="align-self:center;margin-right:4px">세계 트랙:</span>${[["all", "전체"], ...Object.entries(REGION)].map(([k, v]) => `<button data-region="${k}" aria-pressed="${state.region === k}">${v}</button>`).join("")}</div>`;
function relatedHtml(e) {
  const ids = e.relates_to ?? [];
  if (!ids.length) return "";
  return `<dt>관련 항목</dt><dd>${ids.map((id) => {
    const x = D.byId[id];
    if (!x) return esc(id);
    if (x.track) return `<a href="#" data-ev="${esc(id)}">${esc(x.title_ko)}</a> <span class="sub">${esc(x.date.gregorian ?? "")}</span>`;
    if (x.statements) return `📜 ${esc(x.volume_title)} ${x.date.original.month}/${x.date.original.day} <span class="sub">(${esc(x.day_ganji)} · 양력 ${esc(x.date.gregorian)})</span>`;
    const o = x.date.original;
    return `📖 일기 ${esc(x.volume ?? "")} ${o.year}-${o.leap_month ? "윤" : ""}${o.month}/${o.day} <span class="sub">(양력 ${esc(x.date.gregorian)} · ${esc(x.day_ganji ?? "간지 없음")})</span>`;
  }).join("<br>")}</dd>`;
}

async function load() {
  await Promise.all(FILES.map(async (f) => { D[f] = await (await fetch(`${BASE}${f}.json`, { cache: "no-store" })).json(); }));
  D.byId = Object.fromEntries(Object.values(D).flat().filter((x) => x && x.id).map((x) => [x.id, x]));
  // 해안선은 지도 배경일 뿐이라 없어도 나머지 화면은 동작한다.
  D.coast = await fetch("/data/geo/korea-coastline.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
}

const lunarText = (o) => (o.month == null ? `${o.year}년` : `${o.year}년 ${o.leap_month ? "윤" : ""}${o.month}월${o.day != null ? ` ${o.day}일` : ""}`);
const dayOfYear = (iso) => (Date.UTC(...iso.split("-").map((n, i) => (i === 1 ? n - 1 : +n))) - Date.UTC(state.year, 0, 1)) / 86400000;
const pct = (iso) => (dayOfYear(iso) / 365) * 100;
const placed = (ev) => ev.date.gregorian?.length === 10 && ev.date.gregorian.startsWith(String(state.year));
/** 사건이 보고 있는 연도에 속하는가. 범위 사건(예: 1594~1598)은 범위 안의 모든 해에 속한다. */
const inYear = (ev, y) => (ev.date.precision === "range" ? ev.date.original.year <= y && y <= ev.date.end_year : Number((ev.date.gregorian ?? String(ev.date.original.year)).slice(0, 4)) === y);
const yearTabs = () => `<div class="years">${YEARS.map((y) => `<button data-year="${y}" aria-pressed="${y === state.year}">${y}년</button>`).join("")}</div>`;

function banner() {
  const all = [...D.events, ...D.diary_entries];
  const n = (c) => all.filter((x) => x.date.certainty === c).length;
  const entries = D.diary_entries.filter((e) => e.text_status !== "placeholder").length;
  document.getElementById("banner").innerHTML =
    `⚠ 이 화면의 연표는 <b>교차검증 문서에서 옮긴 값으로 원문 대조 전</b>입니다. 날짜 상태: 확인됨 ${n("verified")} · 미검증 ${n("unverified")} · 이의 있음 ${n("disputed")} · 일기 본문 입력 ${entries}일`;
}

/* ---------- 연표 ---------- */
function timeline() {
  const Y = state.year;
  const months = Array.from({ length: 12 }, (_, i) => `<span style="left:${(Date.UTC(Y, i, 1) - Date.UTC(Y, 0, 1)) / 86400000 / 365 * 100}%">${i + 1}월</span>`).join("");
  const grid = Array.from({ length: 12 }, (_, i) => `<i class="grid" style="left:${(Date.UTC(Y, i, 1) - Date.UTC(Y, 0, 1)) / 86400000 / 365 * 100}%"></i>`).join("");
  const lane = (track, label) => {
    const evs = D.events.filter((e) => e.track === track && placed(e) && inRegion(e)).sort((a, b) => pct(a.date.gregorian) - pct(b.date.gregorian));
    // 라벨이 겹치면 단(row)을 쌓고, 오른쪽 끝에서는 오른쪽 정렬해 잘리지 않게 한다. 폭은 글자 수로 어림한 값(%).
    const ends = [];
    const items = evs.map((e) => {
      const p = pct(e.date.gregorian), w = Math.min(40, 4 + e.title_ko.length * 1.9);
      const right = p + w / 2 > 99;
      const left = !right && p - w / 2 < 1; // 왼쪽 끝: 레인 이름(라벨)을 가리지 않도록 왼쪽 정렬
      const [s, t] = right ? [p - w, p] : left ? [p, p + w] : [p - w / 2, p + w / 2];
      let row = 0;
      while (ends[row] !== undefined && s < ends[row] + 0.5) row++;
      ends[row] = t;
      return { e, p, row, right, left };
    });
    const rows = Math.max(1, ends.length);
    return `<div class="lane" style="height:${14 + rows * 32}px"><label>${label}</label>${grid}${items.map(({ e, p, row, right, left }) => `<button class="ev ${track} ${track === "world" ? `r-${e.region}` : ""} ${e.date.certainty === "disputed" ? "disputed" : ""}" style="left:${p}%;top:${8 + row * 32}px;${right ? "transform:translateX(-100%)" : left ? "transform:none" : ""}" data-ev="${e.id}" aria-pressed="${e.id === state.eventId}" title="${esc(e.title_ko)}">${esc(e.title_ko)}</button>`).join("")}</div>`;
  };
  const unplaced = D.events.filter((e) => inYear(e, Y) && !placed(e) && inRegion(e));
  const unplacedHtml = unplaced.length
    ? `<h3>양력 날짜 미확정 (월·연 단위)</h3>` + unplaced.map((e) => `<div class="lane" style="margin-left:0;height:44px"><div class="bar"><button data-ev="${e.id}">${esc(e.title_ko)}</button><span>${e.track === "world" ? "세계" : "이순신"} · ${e.date.precision === "range" ? `${e.date.original.year}~${e.date.end_year}` : lunarText(e.date.original)} ${certChip(e.date.certainty)}</span></div></div>`).join("")
    : "";

  const m = state.month;
  const inMonth = D.events.filter((e) => e.date.original.calendar === "lunisolar" && e.date.original.year === Y && e.date.original.month === m);
  const entries = D.diary_entries.filter((e) => e.date.original.year === Y && e.date.original.month === m);
  const monthHtml = `
    <h2>Cross-Time Slider · ${Y}년 음력 ${m}월</h2>
    <div class="slider"><span class="sub">1월</span><input id="month" type="range" min="1" max="12" value="${m}" aria-label="음력 월"><span class="sub">12월</span></div>
    <table><tr><th style="width:90px">구분</th><th>내용</th></tr>
      <tr><td>사건</td><td>${inMonth.length ? inMonth.map((e) => `<a href="#" data-ev="${e.id}">${esc(e.title_ko)}</a> ${certChip(e.date.certainty)}`).join("<br>") : '<span class="empty">이 달에 날짜가 확정된 사건 없음 (≠ 사건이 없었다는 뜻)</span>'}</td></tr>
      <tr><td>난중일기</td><td>${diaryMonthCell(entries)}</td></tr>
      <tr><td>결측</td><td>${D.coverage.filter((c) => c.period.startsWith(String(Y))).map((c) => `${esc(c.period)} · ${esc(D.byId[c.edition_id]?.title)} ${chip("", COVER[c.status])}`).join("<br>") || '<span class="empty">이 해의 결측 기록 없음</span>'}</td></tr>
    </table>`;

  return `<section class="card">${yearTabs()}<h2>${Y}년 연표 (양력)</h2>${regionFilterHtml()}
    <div class="axis">${months}</div>${lane("yi", "이순신")}${lane("world", "세계")}${unplacedHtml}
    <p class="note">붉은 테두리 = 날짜 이의 있음. 클릭하면 아래에 상세가 열립니다.</p></section>
    <section class="card">${monthHtml}</section>
    <section class="card" id="detail">${detail()}</section>`;
}

const written = (es) => es.filter((e) => e.text_status !== "placeholder");
const checkChip = (e) => {
  const g = e.date.ganji_check;
  return g ? chip("disputed", `간지 불일치 ${g.written}≠${g.expected}`) : e.day_ganji ? chip("verified", `간지 ${e.day_ganji}`) : "";
};

const issuesOf = (entryId) => (D.reading_issues ?? []).filter((ri) => ri.occurrences.some((o) => o.entry_id === entryId));
const issueChip = (e) => (issuesOf(e.id).length ? ` <a href="#" data-tab="issues" class="chip disputed" title="판독 쟁점 카드 열기">판독 쟁점</a>` : "");
const byVolume = (es) => { const m = new Map(); for (const e of es) { const k = e.volume ?? "(책 구분 없음)"; if (!m.has(k)) m.set(k, []); m.get(k).push(e); } return m; };

function diaryMonthCell(entries) {
  const w = written(entries);
  if (!w.length) return '<span class="empty">입력된 일기 없음 (≠ 일기가 없다는 뜻, "입력되지 않음")</span>';
  return [...byVolume(w)].map(([vol, es]) => {
    const bad = es.filter((e) => e.date.ganji_check).length;
    const noGj = es.filter((e) => !e.day_ganji).length;
    const gjChip = bad ? chip("disputed", `일간지 불일치 ${bad}일`) : noGj === es.length ? chip("unverified", "일간지 없음 · 변환기 기준(미검증)") : noGj ? chip("unverified", `일간지 없는 날 ${noGj}일`) : chip("verified", "일간지 전부 일치");
    const rows = es.map((e) => { const o = e.date.original; return `<tr><td style="width:56px">${o.leap_month ? "윤" : ""}${o.month}/${o.day}</td><td style="width:150px">${e.date.gregorian ?? "—"} ${checkChip(e)}${issueChip(e)}</td><td class="note">${esc(e.text_han.slice(0, 46))}…</td></tr>`; }).join("");
    return `<div style="margin-bottom:8px"><b>${esc(vol)} · ${es.length}일 입력</b> ${gjChip}
      <details style="margin-top:4px"><summary>일기 목록 열기</summary><table>${rows}</table></details></div>`;
  }).join("");
}

/** 사건 날짜를 확정한 외부 기록(실록) 근거: 헤더·일간지·짧은 인용·원문 링크. 국역은 싣지 않는다. */
function recordsHtml(e) {
  const brs = e.date.basis_records ?? [];
  if (!brs.length) return "";
  return `<h3>한국 사료(실록) 근거 — 일간지로 날짜 확정</h3>` + brs.map((br) => {
    const rc = D.byId[br.record_id], st = rc.statements[br.statement], ro = rc.date.original;
    const bridge = br.bridge_entry_id ? D.byId[br.bridge_entry_id] : null;
    return `<div style="border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:8px">
      <div><b>${esc(rc.volume_title)}</b> · 음력 ${ro.year}년 ${ro.leap_month ? "윤" : ""}${ro.month}월 ${ro.day}일 <b>${esc(rc.day_ganji)}</b> ${chip("verified", `일간지로 확정 → 양력 ${rc.date.gregorian}`)}
        <a href="${esc(rc.url)}" target="_blank" rel="noopener noreferrer" class="note">실록 원문 보기 ↗</a></div>
      ${rc.title_ko ? `<div class="note">표제: ${esc(rc.title_ko)}</div>` : ""}
      ${st.text_han ? `<p style="font-family:'Noto Serif KR','Batang',serif;line-height:1.9;margin:6px 0">${esc(st.text_han)}</p>` : ""}
      <div>${esc(st.gloss_ko ?? "")} <span class="note">(${esc(st.part)} · 인용된 날짜 음력 ${st.stated_lunar.month}/${st.stated_lunar.day})</span></div>
      <div class="note">${bridge ? `기록은 ${ro.month}월, 인용 날짜는 ${st.stated_lunar.month}월이라 일기 ${esc(bridge.volume ?? "")} ${bridge.date.original.month}/${bridge.date.original.day}(${esc(bridge.day_ganji)}, 양력 ${esc(bridge.date.gregorian)})로 이었습니다.` : `같은 달이라 기록 날짜에서 ${Math.abs(st.stated_lunar.day - ro.day)}일 ${st.stated_lunar.day < ro.day ? "앞으로" : "뒤로"} 계산했습니다.`}</div>
      ${rc.note ? `<div class="note">※ ${esc(rc.note)}</div>` : ""}</div>`;
  }).join("");
}

/** 사건의 음력 날짜에 해당하는 일기를 책별로 나란히 보여준다(5책 vs 6책 대조). */
function diaryFor(ev) {
  const o = ev.date.original;
  if (o.calendar !== "lunisolar" || o.day == null) return "";
  const es = written(D.diary_entries).filter((x) => x.date.original.year === o.year && x.date.original.month === o.month && x.date.original.day === o.day);
  if (!es.length) return "";
  const card = (e) => {
    const g = e.date.ganji_check;
    return `<div style="flex:1 1 320px;min-width:0;border:1px solid var(--line);border-radius:10px;padding:10px 12px">
      <div><b>${esc(e.volume ?? "")}</b> <span class="sub">${esc(e.source_ref)}</span></div>
      <p style="font-family:'Noto Serif KR','Batang',serif;line-height:1.9;margin:6px 0">${esc(e.text_han.slice(0, 170))}…</p>
      <div class="note">${e.text_han.length}자 · 일간지 ${esc(e.day_ganji)} ${g ? chip("disputed", `실제 ${g.expected}와 지지 ${g.branch_shift > 0 ? "+" : ""}${g.branch_shift}`) : chip("verified", "달력과 일치")} · 양력 ${esc(e.date.gregorian)} <span class="sub">(변환기 ${esc(e.date.computed_gregorian ?? "—")})</span></div></div>`;
  };
  return `<h3>일기 본문 발췌 — 책별 대조 <span class="sub">(포털 판독문, 미검수)</span></h3>
    <div style="display:flex;gap:10px;flex-wrap:wrap">${es.map(card).join("")}</div>
    ${es.length > 1 ? `<p class="note">같은 날짜인데 본문이 다릅니다. 6책 속정유일기는 5책의 사본이 아니라 별도로 쓴 기록으로 보이며, 수치 서술이 갈립니다(위 병기 수치 참조).</p>` : ""}`;
}

function detail() {
  const e = D.byId[state.eventId];
  if (!e) return state.eventId ? '<p class="empty">사건을 선택하세요.</p>' : '<p class="empty">이 해에는 아직 정리된 사건이 없습니다. 일기는 위의 음력 월 슬라이더와 「판본 · 일기」 탭에서 볼 수 있습니다.</p>';
  const d = e.date, o = d.original;
  const claims = D.claims.filter((c) => c.event_id === e.id);
  const fields = [...new Set(claims.map((c) => c.field))];
  const FIELD = { japanese_ships: "일본 함선 수", joseon_ships: "조선 함선 수", japanese_ships_destroyed: "격파된 일본 함선 수" };
  const volOf = (c) => (/^([56]책)/.exec(c.note ?? "") ?? [])[1];
  const label = (c) => c.source_ids.map((s) => D.byId[s]?.title.split(":")[0].split("(")[0].trim()).join(", ") + (volOf(c) ? ` · ${volOf(c)}` : "");
  const claimHtml = claims.length
    ? `<h3>출처별로 갈리는 수치 (하나로 합치지 않음)</h3><div class="claims">${fields.map((f) => {
        const rows = claims.filter((c) => c.field === f);
        const max = Math.max(...rows.map((c) => c.value), 1); // 항목별로 막대 길이를 따로 계산
        return `<div class="sub" style="margin-top:6px">${FIELD[f] ?? esc(f)}</div>` + rows.map((c) => `<div class="claimrow"><span>${esc(label(c))}</span><div class="claimbar ${c.status === "disputed" ? "disputed" : ""}" style="width:${Math.max(3, (c.value / max) * 100)}%" title="${esc(c.note)}"></div><span><b>${esc(c.value)}</b></span></div>`).join("");
      }).join("")}</div>`
    : "";
  const srcHtml = e.source_ids.map((s) => { const x = D.byId[s]; return x ? `<tr><td>${esc(x.title)}</td><td>${chip("", LAYER[x.layer])}</td><td>${esc(ORIGIN[x.origin])}</td><td>${chip("", x.reliability === "unrated" ? "신뢰도 미평가" : `등급 ${x.reliability}`)} ${x.status === "candidate_unverified" ? chip("unverified", "서지 미확인") : ""}</td></tr>` : ""; }).join("");
  return `<h2>${esc(e.title_ko)} <span class="sub">${esc(e.title_en ?? "")}</span></h2>
    <dl>
      <dt>트랙</dt><dd>${e.track === "yi" ? "이순신·조선" : `동시대 세계 ${regionChip(e.region)}`}</dd>
      <dt>원본 날짜</dt><dd>${esc(calLabel(o.calendar))} ${esc(lunarText(o))}${d.precision === "range" ? ` ~ ${d.end_year}` : ""}</dd>
      <dt>양력(사용값)</dt><dd>${esc(d.gregorian ?? "미확정")} ${d.julian ? `<span class="sub">· 율리우스력 ${esc(d.julian)}</span>` : ""}</dd>
      ${d.computed_gregorian ? `<dt>변환기 계산</dt><dd>${esc(d.computed_gregorian)} <span class="sub">${esc(d.converter)}</span></dd>` : ""}
      <dt>날짜 확실도</dt><dd>${certChip(d.certainty)} ${e.verified ? chip("verified", "사건 검증됨") : chip("unverified", "사건 미검증")}</dd>
      <dt>날짜 메모</dt><dd class="note">${esc(d.note ?? "—")}</dd>
      ${e.note ? `<dt>메모</dt><dd class="note">${esc(e.note)}</dd>` : ""}
      ${e.connection ? `<dt>연결 (맥락)</dt><dd>${esc(e.connection)}<div class="note">비교·맥락 설명이며 인과 주장이 아닙니다.</div></dd>` : ""}
      ${relatedHtml(e)}
    </dl>
    ${claimHtml}
    ${recordsHtml(e)}
    ${diaryFor(e)}
    <h3>출처</h3><table><tr><th>출처</th><th>층위</th><th>국가</th><th>상태</th></tr>${srcHtml}</table>
    ${d.certainty === "disputed" ? `<p class="note">📎 조사: docs/investigations/myeongnyang-date.md — 일기 9/16 일간지 甲辰=10/26, 癸卯=10/25 로 확정할 수 있습니다.</p>` : ""}`;
}

/* ---------- 사후 기록·배경 (연도 탭 밖의 이순신 트랙 사건) ---------- */
const outsideYears = (e) => e.track === "yi" && !YEARS.includes(evYear(e));
const ERAS = [
  ["배경 (1592년 이전)", (y) => y < 1592],
  ["전쟁 직후와 선조 후반 (1599~1608)", (y) => y >= 1599 && y <= 1608],
  ["광해군·인조 (1609~1649)", (y) => y >= 1609 && y <= 1649],
  ["효종·현종 (1650~1674)", (y) => y >= 1650 && y <= 1674],
  ["숙종 이후 (1675~)", (y) => y >= 1675],
];
function afterlife() {
  const all = D.events.filter(outsideYears).sort((a, b) => (sortKey(a) > sortKey(b) ? 1 : sortKey(a) < sortKey(b) ? -1 : 0));
  const row = (e) => `<tr><td style="width:120px;white-space:nowrap">${esc(e.date.gregorian ?? "")}<div class="note">음력 ${esc(lunarText(e.date.original))}</div></td>
    <td><button data-ev="${e.id}" aria-pressed="${e.id === state.eventId}" style="text-align:left">${esc(e.title_ko)}</button></td>
    <td style="width:96px">${certChip(e.date.certainty)}</td></tr>`;
  const sections = ERAS.map(([label, test]) => {
    const es = all.filter((e) => test(evYear(e)));
    return es.length ? `<h3>${label} · ${es.length}건</h3><table><tr><th>양력</th><th>사건</th><th>날짜 상태</th></tr>${es.map(row).join("")}</table>` : "";
  }).join("");
  return `<section class="card"><h2>사후 기록·배경 — 연도 탭(1592~1598) 밖의 이순신 트랙</h2>
    <p class="note">전쟁이 끝난 뒤의 기록(공신 책정·사당·묘비·시호·증직)과 1592년 이전 배경을 모았습니다. 날짜는 대부분 <b>실록에 오른 기록일</b>이며 사건이 일어난 날이 아닙니다. 1700-03-01 이후는 율리우스력 환산을 지원하지 않아 비어 있습니다. 음력 1598년 12월 일부 기록은 양력으로 1599년 1월이라 여기에 있습니다.</p>
    <p class="note">${all.length}건 · 확인됨 ${all.filter((e) => e.date.certainty === "verified").length} · 미검증 ${all.filter((e) => e.date.certainty === "unverified").length}</p>${sections}</section>
    <section class="card" id="detail">${outsideYears(D.byId[state.eventId] ?? {}) ? detail() : '<p class="empty">위 목록에서 사건을 선택하세요.</p>'}</section>`;
}

/* ---------- 유적지 지도 ---------- */
// 외부 지도 타일 없이 좌표를 직접 그린다. 외부 지도는 사용자가 링크를 누를 때만 열린다.
const SITE_TYPE = { life: "생애", battle: "해전·전적", base: "수군 기지·관아", shrine: "사당", grave: "묘", monument: "비·기념" };
const SITE_ERA = { life: "임진왜란 전", war: "전쟁기 (1592~1598)", after: "사후" };
const siteMatches = (s) => (state.siteType === "all" || s.type === state.siteType) && (state.siteRegion === "all" || s.region_ko === state.siteRegion) && (state.siteEra === "all" || s.eras.includes(state.siteEra));
const filterRow = (label, attr, current, entries) => `<div class="years" role="group" aria-label="${label} 필터" style="flex-wrap:wrap"><span class="sub" style="align-self:center;min-width:34px">${label}</span>${[["all", "전체"], ...entries].map(([k, v]) => `<button data-${attr}="${esc(k)}" aria-pressed="${current === k}">${esc(v)}</button>`).join("")}</div>`;

let MAP_W = 600, MAP_H = 520; // 좁은 화면에서는 줄여 표지와 글자가 작아지지 않게 한다
const PAD = 36;
/** 보이는 유적에 맞춰 확대하는 등장방형 투영(경도는 중위도 cos 로 보정). */
function projector(points) {
  const lats = points.map((s) => s.lat), lons = points.map((s) => s.lon);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2, midLon = (Math.min(...lons) + Math.max(...lons)) / 2;
  const k = Math.cos((midLat * Math.PI) / 180);
  const spanY = Math.max(Math.max(...lats) - Math.min(...lats), 0.06), spanX = Math.max((Math.max(...lons) - Math.min(...lons)) * k, 0.07);
  const scale = Math.min((MAP_W - 2 * PAD) / spanX, (MAP_H - 2 * PAD) / spanY);
  return {
    x: (lon) => MAP_W / 2 + (lon - midLon) * k * scale,
    y: (lat) => MAP_H / 2 - (lat - midLat) * scale,
    lonAt: (x) => midLon + (x - MAP_W / 2) / (k * scale),
    latAt: (y) => midLat - (y - MAP_H / 2) / scale,
    kmPx: scale / 111.2,
  };
}

/** 보이는 범위에 걸치는 해안선만 SVG 경로로 만든다. */
function coastPath(p) {
  if (!D.coast) return "";
  const w = p.lonAt(0), e = p.lonAt(MAP_W), s = p.latAt(MAP_H), n = p.latAt(0);
  const visible = D.coast.lines.filter((l) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of l) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 >= w && x0 <= e && y1 >= s && y0 <= n;
  });
  return visible.map((l) => `M${l.map(([x, y]) => `${p.x(x).toFixed(1)},${p.y(y).toFixed(1)}`).join("L")}`).join("");
}

function siteMap(list) {
  const pts = list.filter((s) => s.lat !== null);
  if (!pts.length) return '<p class="empty">지도에 표시할 좌표가 없습니다.</p>';
  MAP_W = Math.max(300, Math.min(600, window.innerWidth - 66));
  MAP_H = Math.round(MAP_W * (MAP_W < 500 ? 1.15 : 0.87));
  const p = projector(pts);
  const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2].find((s) => (p.latAt(0) - p.latAt(MAP_H)) / s <= 6) ?? 2;
  const lines = (a, b) => { const out = []; for (let v = Math.ceil(a / step) * step; v <= b; v += step) out.push(Number(v.toFixed(2))); return out; };
  const grid = lines(p.lonAt(0), p.lonAt(MAP_W)).map((v) => `<line x1="${p.x(v)}" x2="${p.x(v)}" y1="0" y2="${MAP_H}"/><text x="${p.x(v) + 3}" y="${MAP_H - 5}">${v}°E</text>`).join("")
    + lines(p.latAt(MAP_H), p.latAt(0)).map((v) => `<line y1="${p.y(v)}" y2="${p.y(v)}" x1="0" x2="${MAP_W}"/><text x="4" y="${p.y(v) - 3}">${v}°N</text>`).join("");
  // 겹치는 표지는 묶는다(번호는 목록과 같다).
  const groups = [];
  for (const s of pts) {
    const x = p.x(s.lon), y = p.y(s.lat);
    const g = groups.find((g) => Math.hypot(g.x - x, g.y - y) < 24);
    if (g) g.items.push(s); else groups.push({ x, y, items: [s] });
  }
  const marks = groups.map((g) => {
    const sel = g.items.find((s) => s.id === state.siteId);
    const i = sel ? g.items.indexOf(sel) : -1;
    const next = g.items[(i + 1) % g.items.length]; // 묶음은 누를 때마다 다음 유적
    const label = g.items.length > 1 ? `${list.indexOf(sel ?? g.items[0]) + 1}+` : String(list.indexOf(g.items[0]) + 1);
    const title = g.items.map((s) => `${list.indexOf(s) + 1}. ${s.name_ko}`).join("\n");
    return `<g class="pin t-${(sel ?? g.items[0]).type}${sel ? " sel" : ""}" data-site="${next.id}" tabindex="0" role="button" aria-label="${esc(title)}" transform="translate(${g.x},${g.y})"><title>${esc(title)}</title><circle r="${sel ? 15 : 12}"/><text dy="4">${label}</text></g>`;
  }).join("");
  const km = [0.5, 1, 2, 5, 10, 20, 50, 100].filter((d) => d * p.kmPx <= 140).pop() ?? 0.5;
  const bar = `<g class="scalebar" transform="translate(${MAP_W - 20 - km * p.kmPx},20)"><line x1="0" x2="${km * p.kmPx}" y1="0" y2="0"/><text x="0" y="14">${km} km</text></g>`;
  return `<svg class="sitemap" viewBox="0 0 ${MAP_W} ${MAP_H}" aria-label="유적지 위치 지도"><clipPath id="mapclip"><rect width="${MAP_W}" height="${MAP_H}"/></clipPath><g class="graticule">${grid}</g><path class="coast" clip-path="url(#mapclip)" d="${coastPath(p)}"/>${bar}<text class="north" x="${MAP_W - 34}" y="56">▲N</text>${marks}</svg>`;
}

function mapLinks(s) {
  const q = encodeURIComponent(s.name_ko), ext = (href, text) => `<a class="chip" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${text} ↗</a>`;
  const kakao = s.lat !== null
    ? [ext(`https://map.kakao.com/link/map/${q},${s.lat},${s.lon}`, "카카오맵에서 보기"), ext(`https://map.kakao.com/link/to/${q},${s.lat},${s.lon}`, "카카오맵 길찾기")]
    : [ext(`https://map.kakao.com/link/search/${encodeURIComponent(s.address)}`, "카카오맵 주소 검색")];
  return [...kakao, ext(`https://map.naver.com/p/search/${encodeURIComponent(s.address)}`, "네이버지도 주소 검색")].join(" ");
}

function siteDetail(s) {
  if (!s) return '<p class="empty">지도의 번호나 목록의 이름을 누르면 상세가 열립니다.</p>';
  return `<h2>${esc(s.name_ko)} ${chip("", SITE_TYPE[s.type])} ${certChip(s.certainty)}</h2>
    <p>${esc(s.summary_ko)}</p>
    <dl><dt>주소</dt><dd>${esc(s.address)}</dd>
      <dt>좌표</dt><dd>${s.lat !== null ? `${s.lat.toFixed(5)}, ${s.lon.toFixed(5)} <span class="sub">(지정 항목의 대표 지점)</span>` : '<span class="empty">출처에 좌표 없음</span>'}</dd>
      <dt>지정</dt><dd>${esc(s.heritage?.category ?? "—")}</dd>
      <dt>시기</dt><dd>${s.eras.map((e) => esc(SITE_ERA[e])).join(", ")}</dd>
      ${s.note ? `<dt>주의</dt><dd class="note">${esc(s.note)}</dd>` : ""}
      ${relatedHtml(s)}
      <dt>지도</dt><dd>${mapLinks(s)}<div class="note">누를 때만 외부 지도 서비스가 새 창에서 열립니다.</div></dd>
      <dt>출처</dt><dd class="note">${srcLinks(s.source_ids)}<br><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">이 유적의 원자료(XML) ↗</a> · 확인 ${esc(s.checked)}</dd></dl>`;
}

function sitesTab() {
  const list = D.sites.filter(siteMatches).sort((a, b) => (b.lat ?? 0) - (a.lat ?? 0)); // 북쪽부터
  const sel = list.find((s) => s.id === state.siteId);
  const regions = [...new Set(D.sites.map((s) => s.region_ko))].map((r) => [r, r]);
  const rows = list.map((s, i) => `<tr class="${s.id === state.siteId ? "sel" : ""}"><td style="width:34px">${i + 1}</td><td><a href="#" data-site="${s.id}"><b>${esc(s.name_ko)}</b></a><div class="note">${esc(s.address)}</div></td><td style="width:110px">${chip("", SITE_TYPE[s.type])}${s.lat === null ? ` ${chip("unverified", "좌표 없음")}` : ""}</td></tr>`).join("");
  return `<section class="card"><h2>유적지 지도 · ${list.length} / ${D.sites.length}곳</h2>
    <p class="note">국가유산청 지정 항목 중 이순신과 연결되는 곳입니다. <b>전부 미검증</b>(설명문의 역사 서술을 사료와 대조하지 않음)이며, 지정되지 않은 장소는 빠져 있습니다. 지도는 약도입니다. 해안선은 ${D.coast ? "Natural Earth 1:10m(퍼블릭 도메인)의 <b>현대</b> 해안선이라 작은 섬과 좁은 수로는 빠지거나 거칠고, 도로는 없습니다" : "불러오지 못해 좌표만 표시합니다"}.</p>
    ${filterRow("유형", "stype", state.siteType, Object.entries(SITE_TYPE))}
    ${filterRow("지역", "sregion", state.siteRegion, regions)}
    ${filterRow("시기", "sera", state.siteEra, Object.entries(SITE_ERA))}
    ${siteMap(list)}
    <p class="note">번호 뒤의 +는 가까운 곳을 묶은 표지로, 누를 때마다 다음 유적이 선택됩니다. 지역을 고르면 그 범위로 확대됩니다.</p></section>
    <section class="card" id="detail">${siteDetail(sel)}</section>
    <section class="card"><h2>목록 (북쪽부터)</h2>${rows ? `<table>${rows}</table>` : '<p class="empty">조건에 맞는 유적지가 없습니다.</p>'}</section>`;
}

/* ---------- 세계 연표 ---------- */
function worldTab() {
  const all = D.events.filter((e) => e.track === "world").sort((a, b) => (sortKey(a) > sortKey(b) ? 1 : sortKey(a) < sortKey(b) ? -1 : 0));
  const list = all.filter(inRegion);
  const cnt = (r) => all.filter((e) => e.region === r).length;
  const linksYi = (e) => (e.relates_to ?? []).some((id) => id.startsWith("de-") || D.byId[id]?.track === "yi");
  const rows = list.map((e) => {
    const d = e.date, o = d.original;
    const dateTxt = d.precision === "range" ? `${o.year}~${d.end_year}` : d.gregorian;
    const orig = o.calendar === "julian" ? `<div class="note">원본 율리우스력 ${esc(d.julian)}</div>` : o.calendar === "lunisolar" ? `<div class="note">원본 음력 ${esc(lunarText(o))}</div>` : d.julian ? `<div class="note">율리우스력 ${esc(d.julian)}</div>` : "";
    return `<tr><td style="white-space:nowrap">${esc(dateTxt)}${orig}</td><td>${regionChip(e.region)}</td>
      <td><a href="#" data-ev="${e.id}"><b>${esc(e.title_ko)}</b></a>${(e.date.basis_records ?? []).length ? `<div>${chip("verified", "실록으로 확정")}</div>` : ""}${linksYi(e) ? `<div>${chip("verified", "이순신·일기와 연결")}</div>` : ""}</td>
      <td class="note" style="min-width:280px">${esc(e.connection ?? "—")}</td><td>${certChip(d.certainty)}</td><td class="note" style="min-width:150px">${srcLinks(e.source_ids)}</td></tr>`;
  }).join("");
  return `<section class="card"><h2>세계 연표 (1545~1598)</h2>
    <p class="note">이순신의 삶(1545~1598) 동안의 세계 사건 ${all.length}건: 임진왜란 전반 ${cnt("war")} · 동아시아 ${cnt("east_asia")} · 유럽 ${cnt("europe")} · 세계 교역·달력 ${cnt("global")}. 「연결」은 비교·맥락 설명이며 <b>인과 주장이 아닙니다</b>.</p>
    <p class="note">⚠ 전부 미검증(2차 출처 중심)입니다. 달력에 주의하세요: 1582년 이전 서유럽 사건은 율리우스력 원본으로 적고 +10일을 그레고리력으로 환산했으며(달력 미명시 출처는 관례를 따른 참고값), 영국·러시아 사건은 율리우스력을 썼습니다. 조선·명·일본은 음력이라 변환기 환산을 참고로 병기했습니다.</p>
    ${regionFilterHtml()}
    <div style="overflow-x:auto"><table style="min-width:900px"><tr><th>양력</th><th>지역</th><th style="min-width:160px">사건</th><th>이순신·전쟁과의 연결 (맥락)</th><th>확실도</th><th>출처</th></tr>${rows}</table></div></section>
    <section class="card" id="detail">${detail()}</section>`;
}

/* ---------- 사료 ---------- */
function sources() {
  const order = Object.keys(LAYER);
  return `<section class="card"><h2>사료를 층위별로 분리</h2>
    <p class="note">당대 기록·후대 편찬·근대 수용·현대 연구·대중 서사를 섞지 않고 신뢰도와 서지 확인 상태를 함께 표시합니다.</p>
    ${order.map((l) => { const rows = D.sources.filter((s) => s.layer === l); return rows.length ? `<h3>${LAYER[l]} (${rows.length})</h3><table><tr><th>제목</th><th>국가</th><th>신뢰도</th><th>상태</th></tr>${rows.map((s) => `<tr><td>${esc(s.title)}${s.note ? `<div class="note">${esc(s.note)}</div>` : ""}</td><td>${esc(ORIGIN[s.origin])}</td><td>${s.reliability === "unrated" ? "미평가" : esc(s.reliability)}</td><td>${s.status === "confirmed" ? chip("verified", "서지 확인") : chip("unverified", "서지 미확인")}</td></tr>`).join("")}</table>` : ""; }).join("")}</section>`;
}

/* ---------- 판본 · 일기 ---------- */
function editions() {
  const li = (ed) => `<li><b>${esc(ed.title)}</b> ${chip("", KIND[ed.kind])} ${ed.is_base ? chip("verified", "기준 판본") : ""}
      <div class="note">${esc(ed.note ?? "")}</div>
      ${ed.derived_from.length ? `<div class="note">← ${ed.derived_from.map((p) => esc(D.byId[p]?.title.split("(")[0].trim())).join(", ")}</div>` : ""}
      ${D.readings.filter((r) => r.edition_id === ed.id).map((r) => `<div class="note">판독: ${esc(r.reader)}${r.year ? ` (${r.year})` : ""}${r.note ? ` — ${esc(r.note)}` : ""}</div>`).join("")}</li>`;
  return `<section class="card"><h2>난중일기 판본 계보</h2>
    <p class="note">친필 초고 → 필사·간행·탈초 → 교감본. 번역은 표시용이며 분석은 한문 판독본에서 합니다.</p>
    <ul class="tree">${D.editions.map(li).join("")}</ul></section>
    <section class="card"><h2>1592~1598년 일기 입력 현황</h2>
    ${monthSummary()}
    <p class="note">초고본 1책~7책 본문은 국가유산포털 원문텍스트(판독 주체·이용 조건 미확인, 미검수). 기준 판본(교감본) 본문은 아직 비어 있습니다(placeholder). 가져오기: <code>tools/research/fetch_heritage_text.mjs</code> → <code>build_diary_tsv.mjs</code> → <code>import_diary.mjs</code></p>
    <h3>결측 기록</h3><table><tr><th>기간</th><th>판본</th><th>상태</th><th>메모</th></tr>${D.coverage.map((c) => `<tr><td>${esc(c.period)}</td><td>${esc(D.byId[c.edition_id]?.title)}</td><td>${chip("", COVER[c.status])}</td><td class="note">${esc(c.note)}</td></tr>`).join("")}</table></section>`;
}

const NOTE = {
  "1책 임진일기": "1592년 19일(5/1~5/4, 5/29, 6/1~6/9, 8/24~8/28)은 날짜 머리에 일간지가 없어 변환기 기준(미검증). 1593년 49일(2/1~3/20)은 일간지가 전부 일치. 판독문의 월 표기 '二月'(실제 3월 1일)은 일간지와 맞지 않아 3월로 배정.",
  "2책 계사일기": "5/1~9/14 127일, 일간지 전부 일치. 빠진 날 5/3·5/7·5/25·5/26·7/21. 날짜 머리 8곳의 일간지에 괄호 글자(삭제·정정 표기일 가능성)가 있고 괄호를 뺀 글자가 달력과 맞음.",
  "3책 갑오일기": "1/1~11/28 315일. 314일이 일치하고 5/8 하나만 己酉(달력상 乙酉). 포털 해제문 목록은 7/28까지라 적었으나 판독문은 11/28까지(목록 오기 추정). 빠진 날 2/23~2/27, 7/20, 7/23.",
  "4책 병신일기": "1/1~10/11 305일(윤8월 포함) 일간지가 전부 달력·변환기와 일치. 일기가 없는 날은 6/24, 윤8/24뿐. 9/12·9/14·9/15의 '女眞' 표기는 판독 쟁점 후보(결측 기록 참조).",
  "5책 정유일기": "4~6월은 전부 일치. 7/4~10/3은 천간은 맞고 지지가 일관되게 +2(일기 자체의 간지 오기 가능성, 가설).",
  "6책 속정유일기": "일간지가 처음부터 끝까지 달력과 일치. 1597 9월 29일은 변환기보다 +1일(변환기 표 오류), 8/30은 변환기에 없는 날(변환기는 8월을 29일로 봄). 1598 정월 1~4일은 변환기와 일치.",
  "7책 무술일기": "9/15~10/7 23일, 일간지가 연속·일치하고 변환기와도 일치. 책 앞부분의 명 장수 선물 목록과 10/7 항목 끝의 명 보고문·선박 수 목록은 일기 본문이 아님(결측 기록 참조).",
};

function monthSummary() {
  const w = written(D.diary_entries);
  return [...byVolume(w)].map(([vol, all]) => {
    const ym = (e) => e.date.original.year * 10000 + e.date.original.month * 100 + (e.date.original.leap_month ? 50 : 0);
    const months = [...new Set(all.map(ym))].sort((a, b) => a - b);
    const rows = months.map((key) => {
      const yr = Math.floor(key / 10000), m = Math.floor((key % 10000) / 100), lp = key % 100 === 50;
      const es = all.filter((e) => ym(e) === key);
      const bad = es.filter((e) => e.date.ganji_check);
      const ok = es.filter((e) => e.day_ganji && !e.date.ganji_check).length; // 일간지가 있고 달력과 일치
      const noGj = es.filter((e) => !e.day_ganji).length;
      const shifts = [...new Set(bad.map((e) => e.date.ganji_check.branch_shift))].map((s) => (s > 0 ? "+" : "") + s).join(", ");
      const adj = es.filter((e) => e.date.computed_gregorian && e.date.gregorian !== e.date.computed_gregorian).length;
      const noConv = es.filter((e) => !e.date.computed_gregorian).length;
      return `<tr><td>${yr}년 음력 ${lp ? "윤" : ""}${m}월</td><td>${es.length}일</td><td>${ok}${noGj ? ` ${chip("unverified", `간지 없음 ${noGj}`)}` : ""}</td><td>${bad.length ? `${chip("disputed", `${bad.length}일`)} 지지 ${shifts}, 천간 불일치 ${bad.filter((e) => !e.date.ganji_check.stem_match).length}` : "—"}</td><td>${adj ? `${chip("disputed", `${adj}일`)} 변환기보다 +1일` : "—"}${noConv ? ` ${chip("unverified", `${noConv}일 변환기에 없음`)}` : ""}</td></tr>`;
    }).join("");
    return `<h3>${esc(vol)} · ${all.length}일</h3><table><tr><th>월</th><th>입력</th><th>간지 일치</th><th>간지 불일치</th><th>양력 조정(변환기 대비)</th></tr>${rows}</table>
      <p class="note">${esc(NOTE[vol] ?? "")}</p>`;
  }).join("");
}

/* ---------- 판독 쟁점 ---------- */
const PROV = { observed: "관찰", claim: "주장", reception: "수용사", unchecked: "미확인" };
const shortTitle = (s) => (s.title.length > 46 ? `${s.title.slice(0, 46)}…` : s.title);
const srcLinks = (ids) => (ids ?? []).map((id) => { const s = D.byId[id]; if (!s) return esc(id); const t = esc(shortTitle(s)); return s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t; }).join("<br>") || '<span class="empty">—</span>';
const hl = (ctx, tok) => esc(ctx).replace(esc(tok), `<mark>${esc(tok)}</mark>`);
const entryDay = (id) => { const e = D.byId[id]; const o = e.date.original; return `${o.leap_month ? "윤" : ""}${o.month}/${o.day}`; };

function issueCard(ri) {
  const occ = ri.occurrences;
  const occRows = occ.map((o) => { const e = D.byId[o.entry_id]; const od = e.date.original; return `<tr><td>${od.year}년 ${entryDay(o.entry_id)}<div class="note">양력 ${esc(e.date.gregorian)} · ${esc(e.day_ganji ?? "간지 없음")} ${certChip(e.date.certainty)}</div></td><td style="font-size:18px;font-family:'Noto Serif KR','Batang',serif">${esc(o.portal_reading)}</td><td>${hl(o.context, o.portal_reading)}<div class="note">${esc(o.position ?? "")}</div></td></tr>`; }).join("");
  const readingRows = ri.readings.map((r) => `<tr>
      <td style="min-width:150px"><b>${esc(r.label)}</b><div class="note">${esc(r.proponent)}</div></td>
      ${occ.map((o) => { const v = r.per_entry?.[o.entry_id]; return `<td style="font-size:16px;font-family:'Noto Serif KR','Batang',serif;white-space:nowrap">${v ? esc(v) : '<span class="empty" style="font-size:12px">언급 없음</span>'}</td>`; }).join("")}
      <td>${esc(r.claim ?? "—")}${r.basis ? `<div class="note">근거: ${esc(r.basis)}</div>` : ""}${r.note ? `<div class="note">${esc(r.note)}</div>` : ""}</td>
      <td>${chip(r.status === "observed" ? "verified" : "unverified", PROV[r.status])}</td>
      <td>${srcLinks(r.source_ids)}</td></tr>`).join("");
  const interp = (ri.interpretations ?? []).map((it) => `<li><b>${esc(it.label)}</b> ${chip(it.status === "claim" ? "unverified" : "", PROV[it.status])}<div>${esc(it.claim)}</div><div class="note">${esc(it.proponent)}${it.note ? ` — ${esc(it.note)}` : ""}</div><div class="note">출처: ${srcLinks(it.source_ids)}</div></li>`).join("");
  const hist = (ri.history ?? []).map((h) => `<li><b>${h.year}</b> ${chip(h.status === "claim" ? "unverified" : "", PROV[h.status])} ${esc(h.event)} <span class="note">(${srcLinks(h.source_ids).replace(/<br>/g, ", ")})</span></li>`).join("");
  const obs = (ri.observations ?? []).map((o) => `<li>${chip(o.kind === "data" ? "verified" : "", o.kind === "data" ? "데이터" : "점검")} ${esc(o.text)}</li>`).join("");
  const todo = (ri.to_resolve ?? []).map((t) => `<li>${esc(t)}</li>`).join("");
  return `<section class="card">
    <h2>${esc(ri.title_ko)} ${chip(ri.status === "unresolved" ? "disputed" : "verified", ri.status === "unresolved" ? "미해결" : "해결")}</h2>
    <p>${esc(ri.summary)}</p>
    ${ri.caution ? `<div class="banner">⚠ ${esc(ri.caution)}</div>` : ""}
    <h3>어디에 나오는가 (일기 항목)</h3>
    <table><tr><th>날짜</th><th>포털 판독문</th><th>문맥</th></tr>${occRows}</table>
    <h3>글자를 어떻게 읽는가 (판독 비교)</h3>
    <div style="overflow-x:auto"><table><tr><th>읽기 · 주장자</th>${occ.map((o) => `<th>${entryDay(o.entry_id)}</th>`).join("")}<th>내용 · 근거</th><th>성격</th><th>출처</th></tr>${readingRows}</table></div>
    ${interp ? `<h3>무슨 뜻으로 보는가 (해석)</h3><ul class="tree">${interp}</ul>` : ""}
    ${hist ? `<h3>다뤄 온 과정 (수용사)</h3><ul class="tree">${hist}</ul>` : ""}
    ${obs ? `<h3>우리 데이터에서 확인한 사실</h3><ul class="tree">${obs}</ul>` : ""}
    ${todo ? `<h3>확정하려면</h3><ol class="tree">${todo}</ol>` : ""}
  </section>`;
}

function issues() {
  const list = D.reading_issues ?? [];
  return `<section class="card"><h2>판독 쟁점 카드</h2>
    <p class="note">같은 글자를 두고 판독·해석이 갈리는 대목을 모았습니다. 모든 읽기와 해석은 <b>주장자와 출처를 붙인 주장</b>으로만 기록하고, 이 프로젝트가 판정하지 않습니다. 「관찰」은 이 프로젝트의 판독문에서 직접 확인한 것, 「주장」은 특정인의 설명입니다.</p>
    <p class="note">카드 ${list.length}장 · ${list.filter((r) => r.status === "unresolved").length}장 미해결 · 출처는 언론 보도 위주라 원문 재확인이 필요합니다.</p></section>${list.map(issueCard).join("")}`;
}

function render() {
  document.querySelectorAll("nav button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === state.tab)));
  document.getElementById("app").innerHTML = { timeline, afterlife, sites: sitesTab, world: worldTab, sources, editions, issues }[state.tab]();
}

document.addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-tab],[data-ev],[data-year],[data-region],[data-site],[data-stype],[data-sregion],[data-sera]");
  if (!t) return;
  ev.preventDefault();
  if (t.dataset.year) { state.year = Number(t.dataset.year); state.eventId = DEFAULT_EVENT[state.year]; state.month = DEFAULT_MONTH[state.year] ?? 9; state.tab = "timeline"; }
  if (t.dataset.tab) state.tab = t.dataset.tab;
  if (t.dataset.region) state.region = t.dataset.region;
  if (t.dataset.site) state.siteId = t.dataset.site;
  if (t.dataset.stype) state.siteType = t.dataset.stype;
  if (t.dataset.sregion) state.siteRegion = t.dataset.sregion;
  if (t.dataset.sera) state.siteEra = t.dataset.sera;
  if (t.dataset.ev) {
    state.eventId = t.dataset.ev; state.tab = "timeline";
    const target = D.byId[t.dataset.ev];
    if (target?.date && YEARS.includes(evYear(target))) state.year = evYear(target); // 해당 해로 이동(1592 이전 세계 배경 사건은 현재 해 유지)
    else if (target && outsideYears(target)) state.tab = "afterlife"; // 연도 탭 밖의 이순신 트랙 사건은 사후 기록 탭에서 연다
  }
  render();
  if (t.dataset.ev || t.dataset.site) document.getElementById("detail")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
});
// 지도 표지는 키보드(Enter/Space)로도 선택한다.
document.addEventListener("keydown", (ev) => {
  const pin = ev.target.closest?.("g.pin");
  if (!pin || (ev.key !== "Enter" && ev.key !== " ")) return;
  ev.preventDefault();
  state.siteId = pin.dataset.site;
  render();
  document.querySelector("g.pin.sel")?.focus();
});
document.addEventListener("input", (ev) => {
  if (ev.target.id === "month") { state.month = Number(ev.target.value); render(); document.getElementById("month")?.focus(); }
});

load().then(() => { banner(); render(); }).catch((e) => { document.getElementById("app").innerHTML = `<p class="empty">데이터 로드 실패: ${esc(e.message)}. 서버로 열어야 합니다: node tools/serve.mjs</p>`; });
