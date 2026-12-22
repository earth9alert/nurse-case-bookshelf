# ปรับแอปให้ใช้ทุกวันได้ดีขึ้น — design

Approved in chat on 2026-12-22 ("ทำทั้ง 5 ส่วนเลย").

## Why

The app looks finished; what hurts is losing work, hunting for things, and flashcards that forget.
Measured on the running app at 390 px and read from the code:

| Found | Evidence |
|---|---|
| Typing in the case editor is lost on Back | typed a title, went back: no warning, no draft, not saved |
| Rooms exist on one device, and signing out deletes them | `useCategories` is localStorage only; `signOutAndClear` removes every `nurse-*` key |
| The full backup misses rooms, experience, handover, money, scope log, anatomy notes | `ScheduleBackup` |
| Search covers cases only, and only as one phrase | "Maryland", a surgeon's name, "ตารางเวร", "knee total": nothing found |
| Tools start 1,245 px down on a day with a shift | measured on an 844 px screen |
| Flashcards are drawn at random every time | `buildDeck` shuffles, nothing is remembered |

## Goals

1. **Drafts.** The case editor keeps what is typed. Reopening the same case (or a new one) asks
   "เขียนต่อ" or "ทิ้งร่าง". The home screen shows a draft left behind.
2. **Rooms and backup.** Rooms sync with the account, rooms from every device are combined, and the
   full backup holds every document that was missing.
3. **Search everything.** Same box: tools, rooms, cases, surgeons, instrument sets, sutures, anatomy,
   handover, experience. Words in any order. A case opens at the part that matched.
4. **Bottom bar on phones.** หน้าหลัก · เวร · เตรียมเคส · ค้นหา · เครื่องมือ. Hidden while reading,
   editing or printing.
5. **Flashcards that remember.** Missed cards come back soon, known ones after longer gaps. The home
   screen says how many are due today.

Plus unit tests for the data logic (there were none).

## Non-goals

- No redesign, no database change, no push or deploy without being asked.
- Rooms shared between different accounts (needs a policy change in Supabase).
- Typo-tolerant search.

## Approaches

- **Losing typing on Back:** (a) block Back with a warning, (b) save a draft. Chose b: a warning does
  not help when the phone closes the app, and iPhone swipe-back cannot be blocked.
- **Rooms:** (a) a shared row for all members, (b) a personal document per account. Chose b: it works
  with today's database policies.
- **Tools too far down:** (a) reorder the home screen, (b) a bottom bar. Chose b: it is one tap from
  every page, and the home screen stays as she knows it.
- **Remembering cards:** (a) SM-2 with per-card ease, (b) fixed steps (Leitner). Chose b: two buttons
  already exist, and the gap can be explained in one line.

## Rules the builder must keep

- A draft never overwrites notes or highlights made elsewhere: only the fields the editor edits are
  taken from it, and it says so when the case changed after the draft was written.
- Merging rooms: the newest edit of a room wins; a deleted room stays deleted unless edited or
  imported later; "ไม่ระบุหมวด" always exists.
- Importing "ผสม" keeps her own money settings; "แทนที่" uses the file's. A document missing from the
  file never wipes the one in the app.
- The backup now holds pay figures: the menu says not to pass the file on.
- Card gaps after a correct answer: 2, 5, 12, 30, 75 days. After a miss: tomorrow. A correct answer
  before the card is due does not lengthen the gap.
- Personal documents of one account never reach another (`PERSONAL_KEYS` in `utils/account.ts`).
- Nothing about patients is stored, as before.
