// ตารางเวร for iPhone: today's shift large, and day tiles in the roster app's shift colors.
// A tap on a day turns its shift: none → เช้า → บ่าย → ดึก → บ่าย+ดึก → OFF → none.
// small: today as 1 big tile. medium: today and the next 7 days. large: a month, with ‹ ›. extraLarge: + the month's counts and the next shifts.

// from parts.js and start.js, as they are
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o, hidden: undefined })),
    quiet: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o, hidden: undefined })),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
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
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);

const P = (light, dark) => ({ light, dark }), LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const { t, second, round, box, well, ink, muted, root: base } = system({ ground: P("#FFFFFF", "#1C1C1E"), well: P("#EEEEF2", "#2C2C2E"), ink: P("#1C1C1E", "#F2F2F7"), gray: P("#1C1C1EB3", "#F2F2F7B3"), muted: P("#1C1C1E9E", "#F2F2F78C"), accent: P("#6B2AA0", "#C9A2EA") });
// The roster app's shifts and colors. ดึก dated D runs from the midnight at the end of D to 07.00.
const SHIFTS = {
  "ช": { name: "เช้า", hours: "07.00–18.00", fill: "#E9A23B", ink: "#2A1A00" },
  "บ": { name: "บ่าย", hours: "18.00–24.00", fill: "#E0705A", ink: "#2A0E06" },
  "ด": { name: "ดึก", hours: "24.00–07.00", fill: "#4D5BC6", ink: "#FFFFFF" },
  "บด": { name: "บ่าย+ดึก", hours: "18.00–07.00", fill: "#7445B8", ink: "#FFFFFF" },
  "OFF": { name: "หยุด", hours: "วันหยุด", fill: "#3FA77A", ink: "#062A18" },
};
const CYCLE = ["", "ช", "บ", "ด", "บด", "OFF"];
const WD = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const MON = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

const codeOf = (s, day) => (s.roster && SHIFTS[s.roster[day]] ? s.roster[day] : "");
const title = c => (c === "OFF" ? "วันหยุด" : c ? "เวร" + SHIFTS[c].name : "ยังไม่มีเวร");
const sayDay = day => { const p = partsOf(day); return WD[p.weekday] + " " + p.n + " " + MON[p.month - 1]; };
// The next day after today that has a shift to work
const nextShift = (s, today) => { for (let d = today + 1; d <= today + 45; d++) { const c = codeOf(s, d); if (c && c !== "OFF") return { day: d, c }; } return null; };
const nextLine = (s, today) => { const n = nextShift(s, today); return n ? (n.day === today + 1 ? "พรุ่งนี้ " : sayDay(n.day) + " ") + SHIFTS[n.c].name : "ยังไม่มีเวรถัดไป"; };

// A day tile: its date and the shift's letter on the shift's color. A tap turns the shift.
const cell = (s, day, today, w, h, o = {}) => {
  const c = codeOf(s, day), sh = SHIFTS[c], p = partsOf(day), past = day < today, fg = sh ? sh.ink : past ? muted : ink;
  return Button({ action: "turn", args: { day } },
    ZStack({ width: w, height: h, label: sayDay(day) + ", " + title(c) + (day === today ? ", วันนี้" : "") },
      RoundedRectangle({ radius: 10, fill: sh ? sh.fill : well }),
      VStack({ spacing: 0 }, t(p.n, 13, "semibold", { color: fg, monospacedDigit: true }), c ? t(c, 13, "bold", { color: fg }) : null),
      day === today ? RoundedRectangle({ radius: 10, stroke: ink, lineWidth: 2.5 }) : null, o.extra ?? null));
};
const blank = (w, h) => Rectangle({ fill: "clear", width: w, height: h });
const badge = (c, d) => { const sh = SHIFTS[c]; return ZStack({ width: d, height: d }, RoundedRectangle({ radius: 10, fill: sh ? sh.fill : well }), t(c || "–", c.length > 1 ? 13 : 17, "bold", { color: sh ? sh.ink : muted, minScale: 0.8 })); };
const heroLine = (s, today, d = 36) => { const c = codeOf(s, today); return HStack({ spacing: 10, height: d }, badge(c, d),
  t(c ? (c === "OFF" ? "วันนี้หยุด" : "วันนี้" + title(c)) : "วันนี้ยังไม่มีเวร", 20, "bold", { accentable: true, fixedSize: true }),
  second(c && c !== "OFF" ? SHIFTS[c].hours : "", 20, { ...LEFT, minScale: 0.7 })); };
const heroOf = (s, today, font) => { const c = codeOf(s, today); return VStack({ align: "leading", spacing: 2, ...LEFT }, second(c && c !== "OFF" ? "วันนี้ · " + SHIFTS[c].hours : "วันนี้", 15), t(title(c), font, "bold", { accentable: true, contentTransition: "interpolate", minScale: 0.7 })); };

// 4 weeks of tiles from this week (‹ › move 4 weeks), with their dates and the weekdays over them
const WEEKS = 4;
const firstOf = (ctx, today) => weekOf(today)[0] + 28 * ((ctx.state.weeks ?? {})[ctx.family] ?? 0);
const span = first => { const a = partsOf(first), b = partsOf(first + WEEKS * 7 - 1); return a.n + " " + MON[a.month - 1] + " – " + b.n + " " + MON[b.month - 1] + " " + (b.year + 543); };
const grid = (ctx, today, w, h) => {
  const s = ctx.state, off = (s.weeks ?? {})[ctx.family] ?? 0, first = firstOf(ctx, today);
  const tw = Math.floor((w - 6 * 4) / 7), th = Math.min(56, Math.floor((h - 32 - 4 - 19 - 8 - (WEEKS - 1) * 8) / WEEKS));
  return VStack({ spacing: 0, width: w, height: h, frameAlign: "top" },
    HStack({ spacing: 0, height: 32 }, t(span(first), 15, "semibold", { ...LEFT, minScale: 0.8 }),
      round("caret-left", "ก่อนหน้า", "weeks", { by: -1 }, { hidden: off <= -1 }), round("caret-right", "ถัดไป", "weeks", { by: 1 }, { hidden: off >= 12 })),
    HStack({ spacing: 4, padding: { top: 4, bottom: 8 } }, WD.map(d => second(d, 13, { width: tw, textAlign: "center" }))),
    VStack({ spacing: 8 }, Array.from({ length: WEEKS }, (_, i) => HStack({ spacing: 4 }, daysFrom(first + i * 7, 7).map(d => cell(s, d, today, tw, th))))));
};

// The shifts of the shown month, counted, and the next 3 shifts as rows
const counts = (ctx, today, w) => {
  const s = ctx.state, first = firstOf(ctx, today), n = {};
  for (let d = first; d < first + WEEKS * 7; d++) { const c = codeOf(s, d); if (c) n[c] = (n[c] ?? 0) + 1; }
  const chip = c => HStack({ spacing: 6, width: (w - 24 - 16) / 3, frameAlign: "leading" }, Circle({ fill: SHIFTS[c].fill, width: 12, height: 12 }), t(SHIFTS[c].name + " " + (n[c] ?? 0), 15, "semibold", { minScale: 0.8 }));
  return box({ spacing: 8, width: w, height: 96, cornerRadius: "concentric" }, second("ใน 4 สัปดาห์นี้", 13),
    HStack({ spacing: 8 }, ["ช", "บ", "ด"].map(chip)), HStack({ spacing: 8 }, ["บด", "OFF"].map(chip)));
};
const upcoming = (s, today, n, rh) => {
  const rows = [];
  for (let d = today + 1; d <= today + 60 && rows.length < n; d++) { const c = codeOf(s, d); if (c && c !== "OFF") rows.push({ d, c }); }
  if (!rows.length) return VStack({ spacing: 6, ...LEFT }, t("เวรถัดไป", 15, "semibold"), second("ยังไม่ได้ใส่เวรวันถัดไป", 15));
  return VStack({ spacing: 0, ...LEFT }, t("เวรถัดไป", 15, "semibold", { height: 24, ...LEFT }), rows.map(({ d, c }) => HStack({ spacing: 10, height: rh },
    Circle({ fill: SHIFTS[c].fill, width: 12, height: 12 }), t(sayDay(d), 15, "semibold", { width: 110, frameAlign: "leading" }), t(SHIFTS[c].name, 15, "regular", LEFT), second(SHIFTS[c].hours, 15, { fixedSize: true }))));
};

widget = {
  layout: 2,
  initialState: { roster: {}, weeks: {} },
  leftOut: { small: ["weeks"], medium: ["weeks"] },
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    turn(ctx, args) {
      const s = ctx.state, day = Math.round(+args.day), today = dayOf(ctx.now, ctx.timeZone);
      if (!Number.isFinite(day)) return;
      s.roster = s.roster ?? {};
      const next = CYCLE[(CYCLE.indexOf(codeOf(s, day)) + 1) % CYCLE.length];
      if (next) s.roster[day] = next; else delete s.roster[day];
      for (const k of Object.keys(s.roster)) if (+k < today - 62) delete s.roster[k];   // keep 2 months back
    },
    weeks(ctx, args) {
      const s = ctx.state; s.weeks = s.weeks ?? {};
      s.weeks[ctx.family] = Math.max(-1, Math.min(12, (s.weeks[ctx.family] ?? 0) + (args.by > 0 ? 1 : -1)));
    },
  },
  render(ctx) {
    const s = ctx.state, f = ctx.family, W = ctx.width, H = ctx.height, today = dayOf(ctx.now, ctx.timeZone), root = { ...base, spacing: 0, align: "leading" };
    if (f === "small") {
      const c = codeOf(s, today), sh = SHIFTS[c], fg = sh ? sh.ink : ink;
      return VStack({ ...root, spacing: 8 }, second("เวรวันนี้", 13),
        Button({ action: "turn", args: { day: today } }, ZStack({ maxWidth: "infinity", height: H - 40 - 19 - 19 - 16, margin: { horizontal: -4 }, label: "วันนี้, " + title(c) },
          RoundedRectangle({ radius: 16, fill: sh ? sh.fill : well }),
          VStack({ align: "leading", spacing: 2, padding: { horizontal: 12 }, ...LEFT }, t(sh ? sh.name : "ไม่มีเวร", sh ? 28 : 20, "bold", { color: fg, accentable: true, minScale: 0.7 }), t(sh ? sh.hours : "ว่าง", 13, "semibold", { color: fg })))),
        second(nextLine(s, today), 13, { minScale: 0.8 }));
    }
    if (f === "medium") {
      const tw = Math.floor((W - 40 - 6 * 6) / 7), days = daysFrom(today, 7);
      return VStack(root, heroLine(s, today, 44),
        Spacer({ minLength: 4 }),
        HStack({ spacing: 6 }, days.map(d => second(d === today ? "วันนี้" : WD[partsOf(d).weekday], 13, { width: tw, textAlign: "center" }))),
        HStack({ spacing: 6, padding: { top: 8 } }, days.map(d => cell(s, d, today, tw, 44))));
    }
    if (f === "large" || f === "extraLarge") {
      const w = W - 40, xl = f === "extraLarge", extra = xl ? 96 + 16 : 0;
      return VStack(root, heroLine(s, today), Spacer({ minLength: 8 }),
        grid(ctx, today, w, H - 40 - 36 - 8 - extra),
        xl ? VStack({ padding: { top: 16 } }, counts(ctx, today, w)) : null);
    }
    // extraWide (iPad): the hero, the counts and the next shifts at the left, the month at the right
    const col = (W - 40 - 32) / 2;
    return HStack({ ...root, spacing: 32, align: "top" },
      VStack({ spacing: 16, width: col, height: H - 40, frameAlign: "top", padding: { top: 4 } }, heroOf(s, today, 28), counts(ctx, today, col), upcoming(s, today, 3, 36)),
      grid(ctx, today, col, H - 40));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const c = codeOf(ctx.state, dayOf(ctx.now, ctx.timeZone)); return VStack({ spacing: 0 }, Text("วันนี้", { font: 11, color: "secondary", lineLimit: 1 }), Text(c ? SHIFTS[c].name : "–", { font: 17, weight: "bold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const s = ctx.state, today = dayOf(ctx.now, ctx.timeZone), c = codeOf(s, today);  return VStack({ align: "leading", spacing: 4, maxWidth: "infinity", frameAlign: "leading" },
      Text("วันนี้ " + (c ? SHIFTS[c].name + (c !== "OFF" ? " " + SHIFTS[c].hours : "") : "ยังไม่มีเวร"), { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 }), Text(nextLine(s, today), { font: 15, color: "secondary", lineLimit: 1, minScale: 0.6 })); },
    inline: ctx => { const c = codeOf(ctx.state, dayOf(ctx.now, ctx.timeZone)); return Text(c ? "วันนี้" + title(c) + (c !== "OFF" ? " " + SHIFTS[c].hours.slice(0, 5) : "") : "วันนี้ยังไม่มีเวร", { lineLimit: 1 }); },
  },
};
