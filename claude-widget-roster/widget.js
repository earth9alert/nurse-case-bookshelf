// ตารางเวร: today's shift large with its hours; the coming days as rows (small, tall) or as tiles (wide: 2 weeks, large: up to 5).
// The person types shifts in: "19 ช 20 บด 21-23 ด 24 OFF". ช บ ด are the roster's shifts, OFF a day off, "-" clears a day.
// The roster app sends its roster through the share sheet: "ตารางเวร 18/12-31/1: 19/12 ช 20/12 บด 21/12-23 ด 24/12 OFF".
const M = Modifier, P = ColorProvider, { Normal, SemiBold, Bold } = FontWeight, middle = Alignment.CenterVertically;
const K = { ground: P("#6B2AA0", "#451B69"), ink: P("#FFFFFF", "#FFFFFF"), soft: P("#DED0EA", "#CBC0D5"), box: P("#571F84", "#331150"), accent: P("#FFC9E1", "#FFC9E1"), onAccent: P("#451B69", "#451B69"), track: P("#844EB0", "#6E4D8A") };
// The roster app's shifts and colors. Hours count from midnight of the shift's date: ดึก runs from 24.00 to 07.00 of the next day.
const SHIFTS = { ช: { letter: "ช", name: "เช้า", start: 7, end: 18, fill: "#E9A23B", ink: "#261736" }, บ: { letter: "บ", name: "บ่าย", start: 18, end: 24, fill: "#E0705A", ink: "#261736" }, ด: { letter: "ด", name: "ดึก", start: 24, end: 31, fill: "#5D6BD3", ink: "#FFFFFF" } };
const OFF = { name: "OFF", fill: "#3FA77A", ink: "#261736" };
const WD = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"], MO = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const TL = 1.45;   // a line of Thai stands taller than a Latin one

// DATES, from start.js
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
// The hour where the phone is, and how far its clock is from UTC in ms: midnight and 07.00 there, for timeline.
const clockOf = (now, zone) => { const p = {}; for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date(now))) p[type] = +value; return { hour: p.hour % 24, offset: Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) - Math.floor(now / 60000) * 60000 }; };
const keyOf = day => { const p = partsOf(day); return p.year + "-" + String(p.month).padStart(2, "0") + "-" + String(p.n).padStart(2, "0"); };
const dayOfKey = k => dayAt(+k.slice(0, 4), +k.slice(5, 7), +k.slice(8, 10));
const thaiDay = (day, long) => { const p = partsOf(day); return WD[p.weekday] + ". " + p.n + (long ? " " + MO[p.month - 1] : ""); };

// SYSTEM, from parts.js
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const widthOf = (value, s) => [...String(value)].reduce((w, c) => w + (/[a-z .,:]/.test(c) ? 0.52 : c > '\u2E7F' ? 1 : 0.6), 0) * s;
const heroSize = (value, room, most = 34) => [48, 34, 28].find(s => s <= most && widthOf(value, s) <= room * 0.92) ?? 20;
const hero = (K, value, room, m = M, most = 34) => say(value, heroSize(value, room, most), Bold, K.ink, m, { maxLines: 2 });
const pair = (K, title, meta, size = 15, m = M, lines = 1) => Column(m, { verticalArrangement: Arrangement.spacedBy(size > 13 ? 6 : 4) }, say(title, size, SemiBold, K.ink, M, { maxLines: lines }), meta ? say(meta, size, Normal, K.soft) : null);
const fits = (room, pitch, ctx) => Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2)) + (ctx.fontScale > 1 ? 0.15 : 0)));
const disc = (icon, says, onClick, fill, ink, m = M, size = 40, enabled = true) => FilledIconButton(m.size(size), { onClick, enabled, colors: IconButtonDefaults.filledIconButtonColors({ containerColor: fill, contentColor: ink }) }, Icon(icon, M.size(20), { bold: true, contentDescription: says }));
const line = (width = 2, dash, cap = StrokeCap.Round) => ({ style: Stroke({ width, cap, ...(dash ? { pathEffect: PathEffect.dashPathEffect(dash) } : {}) }) });
const GLYPHS = { leaf: "M16.6 3.4C17.2 11.4 13.6 15.6 9 15.6C6.2 15.6 4.4 13.8 4.4 11C4.4 6.4 8.6 2.8 16.6 3.4ZM3 17L11.4 8.6" };
const glyph = (name, s, color, filled = false, modifier = M) => Canvas(modifier.size(s), { viewport: [20, 20] }, d => { const path = Path(GLYPHS[name]); if (filled) d.drawPath({ path, color }); d.drawPath({ path, color, ...line(s / 13) }); });

// SHIFTS. A day holds letters in ช บ ด order, or "O" for OFF.
const codesOf = text => { const work = "ชบด".split("").filter(c => text.includes(c)).join(""); return work || (text.includes("O") ? "O" : ""); };
const partsOfCode = c => (c === "O" ? [OFF] : [...c].map(k => SHIFTS[k]));
const nameOf = c => (c === "O" ? "OFF" : !c ? "ไม่มีเวร" : c.length === 1 ? "เวร" + SHIFTS[c].name : [...c].map(k => SHIFTS[k].name).join("+"));
const hh = h => String(h > 24 ? h - 24 : h).padStart(2, "0");
// Shifts back to back are one stretch: บ + ด is 18.00–07.00
const spans = c => [...c].map(k => SHIFTS[k]).reduce((out, s) => { const last = out[out.length - 1]; if (last && last.end === s.start) last.end = s.end; else out.push({ start: s.start, end: s.end }); return out; }, []);
const hoursOf = (c, short) => (c === "O" ? "วันหยุด" : !c ? "ไม่มีเวร" : spans(c).map(r => (short ? hh(r.start) + "–" + hh(r.end) : hh(r.start) + ".00–" + hh(r.end) + ".00")).join(" · "));
const rowHours = (c, narrow) => (narrow && c && c !== "O" && spans(c).length > 1 ? spans(c).map(r => hh(r.start) + ".00").join(" · ") : hoursOf(c, true));
const dayName = (day, today, long) => (day === today ? "วันนี้" : day === today + 1 && long ? "พรุ่งนี้" : thaiDay(day, long));

// Typed text: Thai digits and words become the roster's letters. A day alone is the next one with that date (up to 10 days back),
// "19/1" names the month (the year that puts it nearest 2 months ahead), "21-23" a run of days.
const normal = text => text.replace(/[๐-๙]/g, c => String(c.charCodeAt(0) - 0x0E50)).replace(/เช้า/g, "ช").replace(/บ่าย/g, "บ").replace(/ดึก/g, "ด").replace(/off|หยุด/gi, "O").replace(/ลบ|ว่าง/g, "-");
const PAIRS = /(\d{1,2})(?:\/(\d{1,2}))?(?:\s*[-–]\s*(\d{1,2})(?:\/(\d{1,2}))?)?\s*([ชบดO](?:\s*[ชบดO])*|[-–])/g;
// The head of the roster app's text: the days it covers, all of which it sets
const RANGE = /ตารางเวร\s*(\d{1,2})\/(\d{1,2})\s*[-–]\s*(\d{1,2})\/(\d{1,2})\s*:?/;
const dateOf = (n, m, today) => {
  const t = partsOf(today), at = (y, mo) => { const d = dayAt(y, mo, n); return n > 0 && partsOf(d).n === n ? d : NaN; };
  if (m) { if (m < 1 || m > 12) return NaN; const ds = [t.year - 1, t.year, t.year + 1].map(y => at(y, m)).filter(d => !isNaN(d)); return ds.length ? ds.reduce((a, b) => (Math.abs(b - today - 60) < Math.abs(a - today - 60) ? b : a)) : NaN; }
  const d = at(t.year, t.month); return d < today - 10 ? at(t.year, t.month + 1) : d;
};
const prune = (days, today) => Object.fromEntries(Object.entries(days).filter(([k]) => dayOfKey(k) >= today - 7).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, 400));

widget = {
  initialState: { days: {} }, refreshMinutes: 720,
  // Today changes at midnight, and a night shift ends at 07.00, with no code that runs then.
  timeline(ctx) {
    const today = dayOf(ctx.now, ctx.timeZone), { offset } = clockOf(ctx.now, ctx.timeZone), out = [];
    for (let i = 0; i < 4; i++) for (const h of [0, 7]) { const at = (today + i) * DAY + h * 3600000 - offset + 1000; if (at > ctx.now) out.push({ at, state: {} }); }
    return out;
  },
  actions: {
    set(ctx, a) {
      const today = dayOf(ctx.now, ctx.timeZone), days = { ...ctx.state.days };
      let text = normal(String(a?.text ?? "")), n = 0;
      // From the roster app: every day of its range is cleared first, so a shift taken off the roster goes here too.
      const range = text.match(RANGE);
      if (range) {
        const from = dateOf(+range[1], +range[2], today), to = dateOf(+range[3], +range[4], today);
        if (isNaN(from) || isNaN(to) || to < from || to - from > 120) throw new Error("ช่วงวันที่ในข้อความไม่ถูกต้อง");
        for (let day = from; day <= to; day++) delete days[keyOf(day)];
        text = text.replace(range[0], " ");
        n++;
      }
      for (const [, d1, m1, d2, m2, code] of text.matchAll(PAIRS)) {
        const from = dateOf(+d1, +m1 || 0, today);
        if (isNaN(from)) continue;
        let to = from;
        if (d2 && m2) to = dateOf(+d2, +m2, today);
        else if (d2) while (partsOf(to).n !== +d2 && to - from < 31) to++;
        if (isNaN(to) || to < from || to - from > 31 || (d2 && partsOf(to).n !== +d2)) continue;
        const c = /[-–]/.test(code) ? "" : codesOf(code);
        for (let day = from; day <= to; day++, n++) { if (c) days[keyOf(day)] = c; else delete days[keyOf(day)]; }
      }
      if (!n) throw new Error("อ่านไม่ออก ลองพิมพ์ เช่น 19 ช");
      ctx.state.days = prune(days, today);
    },
  },
  render(ctx) {
    const s = ctx.state, W = ctx.width, H = ctx.height, f = ctx.size, E = edge(ctx), fs = ctx.fontScale, inner = W - 2 * E;
    const today = dayOf(ctx.now, ctx.timeZone), { hour } = clockOf(ctx.now, ctx.timeZone), at = day => s.days[keyOf(day)] ?? "";
    const keys = Object.keys(s.days), empty = !keys.length, night = hour < 7 && at(today - 1).includes("ด"), c = at(today), flat = H < 160;
    const headW = f === "wide" ? Math.round(inner * 0.42) : inner;
    const label = night ? "ตอนนี้" : headW >= 200 || f === "wide" && inner >= 300 ? "วันนี้ · " + thaiDay(today, true) : "วันนี้";
    const big = empty ? "ตารางว่าง" : night ? "เวรดึก" : nameOf(c);
    const meta = empty ? "" : night ? "ถึง 07.00" : c ? hoursOf(c, headW < 200) : "";
    const edit = disc("edit", "ใส่เวร", action("set"), K.accent, K.onAccent);
    const hs = heroSize(big, headW), heroH = hs * TL * (widthOf(big, hs) > headW * 0.92 ? 2 : 1) * fs;
    const topH = Math.max(40, 15 * TL * fs), headH = topH + 4 + heroH + 4 + 15 * TL * fs;

    // A day's tile: one band per shift in its color, its letter inside; OFF a leaf; no shift the track. Today has a ring.
    const tile = (c, m, ring, size, says = nameOf(c)) => {
      const body = mm => Row((says ? mm.semantics({ contentDescription: says }) : mm).clip(RoundedCornerShape(10)).background(K.track),
        partsOfCode(c).map(p => Box(M.weight(1).fillMaxHeight().background(p.fill), { contentAlignment: Alignment.Center }, p === OFF ? glyph("leaf", 16, p.ink, true) : say(p.letter, size, Bold, p.ink))));
      return ring ? Box(m.border(2, K.ink, RoundedCornerShape(13)).padding(3), body(M.fillMaxSize())) : body(m);
    };
    const root = content => Surface({ color: K.ground, contentColor: K.ink }, content);
    const top = Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(8) }, say(label, 15, Normal, K.soft, M.weight(1)), edit);
    // In wide the hero keeps to 1 line, in the largest size that fits beside the tiles.
    const todayPart = (m, one) => Column(m, { verticalArrangement: Arrangement.spacedBy(4) },
      one ? say(big, [34, 28, 20, 17, 15].find(z => widthOf(big, z) <= headW * 0.92) ?? 13, Bold, K.ink) : hero(K, big, headW), say(meta || "-", 15, Normal, K.soft, M.alpha(meta ? 1 : 0)));

    // The coming days as rows: from tomorrow (from today while last night's shift is on), at least a week, up to the last day typed in.
    const first = night ? today : today + 1, last = Math.max(first + 6, ...keys.map(dayOfKey)), list = daysFrom(first, Math.min(60, last - first + 1));
    const rows = (m, k, textW) => {
      const narrow = textW < 110, t = narrow ? 28 : 32;
      return LazyColumn(m, items(list, { key: d => d }, day => Row(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(10) },
        tile(at(day), M.size(t), false, 15), pair(K, dayName(day, today, !narrow), rowHours(at(day), narrow), 15, M.weight(1)))));
    };

    // The coming days as tiles: 7 a row under their weekdays, today ringed. Day numbers over the tiles where there is room.
    const weeksIn = (room, most, numbers) => { for (let w = most; w > 1; w--) if ((room - 13 * TL * fs - 6 - (w - 1) * 6) / w - (numbers ? 13 * TL * fs + 2 : 0) >= 26) return w; return 1; };
    const sum = (start, n) => { const cs = daysFrom(start, n).map(at); return "มีเวร " + cs.filter(x => x && x !== "O").length + " วัน OFF " + cs.filter(x => x === "O").length + " วัน จาก " + n + " วัน"; };
    const grid = (m, start, weeks, numbers, size) => Column(m, { verticalArrangement: Arrangement.spacedBy(6) },
      Row(M.fillMaxWidth().semantics({ contentDescription: sum(start, weeks * 7) }), { horizontalArrangement: Arrangement.spacedBy(4) }, daysFrom(start, 7).map(d => say(WD[partsOf(d).weekday], 13, Normal, K.soft, M.weight(1), { textAlign: TextAlign.Center }))),
      Array.from({ length: weeks }, (_, w) => Row(M.weight(1).fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(4) }, daysFrom(start + 7 * w, 7).map(day =>
        Column(M.weight(1).fillMaxHeight(), { horizontalAlignment: Alignment.CenterHorizontally, verticalArrangement: Arrangement.spacedBy(2) },
          numbers ? say(partsOf(day).n, 13, day === today ? Bold : Normal, day === today ? K.ink : K.soft, M, { fontFeatureSettings: "tnum" }) : null,
          tile(at(day), M.weight(1).fillMaxWidth(), day === today, size, (day === today ? "วันนี้ " : "") + thaiDay(day, true) + " " + nameOf(at(day))))))));

    if (f === "wide" && flat) return root(Row(M.fillMaxSize().padding({ horizontal: E, vertical: 12 }), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(12) },
      Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(2) }, say(label, 15, Normal, K.soft), hero(K, big, inner - 52, M, 28)), edit));
    if (f === "wide") {
      const room = H - 2 * E - topH - 12, gw = inner - headW - 12, tiles = (gw - 24) / 7 >= 20;
      return root(Column(M.fillMaxSize().padding(E), top, Spacer(M.height(12)),
        Row(M.weight(1).fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(12) }, todayPart(M.width(headW), true),
          tiles ? grid(M.weight(1).fillMaxHeight(), first, weeksIn(room, 2, false), false, 15) : rows(M.weight(1).fillMaxHeight(), fits(room, 62, ctx), gw - 42))));
    }
    if (f === "large") {
      const room = H - 2 * E - headH - 12;
      return root(Column(M.fillMaxSize().padding(E), top, Spacer(M.height(4)), todayPart(M.fillMaxWidth()), Spacer(M.height(12)),
        grid(M.fillMaxWidth().weight(1), weekOf(today)[0], weeksIn(room, 5, true), true, (inner - 24) / 7 >= 26 ? 15 : 13)));
    }
    const room = H - E - headH - 12 - 8, show = room >= 50 * Math.min(fs, 1.2);
    return root(Column(M.fillMaxSize().padding({ horizontal: E, top: E, bottom: 8 }), top, Spacer(M.height(4)), todayPart(M.fillMaxWidth()),
      show ? Spacer(M.height(12)) : null, show ? rows(M.weight(1).fillMaxWidth(), fits(room, 62, ctx), inner - 42) : Spacer(M.weight(1))));
  },
};
