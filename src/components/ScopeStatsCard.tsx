import { useMemo, useState } from 'react'
import { Icon } from './Icon'
import { DocSyncStatus } from './DocSyncStatus'
import type { CloudDocStatus } from '../hooks/useCloudDoc'
import { bbpsResult, clock } from '../data/scope'
import {
  STATS_PERIODS, monthCounts, percent, periodRange, statsOf, statsText,
  type Ratio, type ScopeLogEntry, type StatsPeriod,
} from '../data/scopeLog'
import { copyText } from '../utils/copyText'

/** Her colonoscopy numbers: cases, jars and the team's quality figures, per month or year */
export function ScopeStatsCard({ log, status, onDelete }: {
  log: ScopeLogEntry[]
  status: CloudDocStatus
  onDelete: (id: string) => void
}) {
  const [period, setPeriod] = useState<StatsPeriod>('month')
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  // When the page opened: good enough for "this month" (re-read on the next visit)
  const [now] = useState(() => Date.now())

  const range = periodRange(period, now)
  const entries = useMemo(() => log.filter((e) => e.at >= range.from && e.at < range.to), [log, range.from, range.to])
  const s = useMemo(() => statsOf(entries), [entries])
  const months = period === 'year' ? monthCounts(log, now) : null
  const peak = months ? Math.max(1, ...months.map((m) => m.n)) : 1
  const label = STATS_PERIODS.find((p) => p.id === period)!.label

  const copy = async () => {
    setCopied((await copyText(statsText(s, range.name))) ? 'ok' : 'fail')
    window.setTimeout(() => setCopied(null), 2200)
  }

  const rows: { label: string; r: Ratio; extra?: string }[] = [
    { label: 'ถึง cecum', r: s.cecum },
    {
      label: 'ถอนกล้อง ≥ 6 นาที',
      r: s.withdrawalGoal,
      extra: s.medianWithdrawalMs != null ? `ค่ากลาง ${clock(s.medianWithdrawalMs)} นาที` : undefined,
    },
    { label: 'Boston สะอาดพอ', r: s.bbpsAdequate },
    { label: 'เคสที่พบติ่งเนื้อ', r: s.withPolyp },
  ]

  return (
    <section className="shifts__card scope-stats" aria-labelledby="scope-stats-title">
      <div className="scope-card__head">
        <h2 id="scope-stats-title">สถิติของฉัน</h2>
        <span className="scope-pill">{s.cases} เคส</span>
      </div>

      <div className="scope-seg scope-stats__periods" role="group" aria-label="ช่วงเวลา">
        {STATS_PERIODS.map((p) => (
          <button key={p.id} type="button" className={p.id === period ? 'is-on' : ''} aria-pressed={p.id === period} onClick={() => setPeriod(p.id)}>
            {p.label}
          </button>
        ))}
      </div>

      {log.length === 0 ? (
        <p className="shifts__section-hint">
          จบแต่ละเคสแล้วกด “บันทึกลงสถิติ” ตรงสรุปเคส แล้วจำนวนเคส ขวดชิ้นเนื้อ และตัวเลขคุณภาพจะขึ้นที่นี่ ไว้ใช้ดูภาระงานหรือประกอบ CNEU
        </p>
      ) : (
        <>
          <div className="scope-stats__tiles">
            <div>
              <b>{s.cases}</b>
              <span>เคส</span>
            </div>
            <div>
              <b>{s.polypJars}</b>
              <span>ขวดติ่งเนื้อ</span>
            </div>
            <div>
              <b>{s.biopsyJars}</b>
              <span>ขวดชิ้นเนื้อ</span>
            </div>
          </div>

          {months && (
            <div className="scope-stats__months" role="img" aria-label={`จำนวนเคสแต่ละเดือนของปีนี้: ${months.map((m) => `${m.label} ${m.n}`).join(', ')}`}>
              {months.map((m) => (
                <div key={m.label} className={m.current ? 'is-current' : ''}>
                  <span className="scope-stats__month-n">{m.n || ''}</span>
                  <span className="scope-stats__month-bar" style={{ height: `${(m.n / peak) * 100}%` }} />
                  <span className="scope-stats__month-label">{m.label}</span>
                </div>
              ))}
            </div>
          )}

          {s.cases === 0 ? (
            <p className="shifts__section-hint">ยังไม่มีเคสที่บันทึกใน{label}</p>
          ) : (
            <>
              <ul className="scope-stats__rows">
                {rows.filter((row) => row.r.of > 0).map((row) => {
                  const pct = percent(row.r) ?? 0
                  return (
                    <li key={row.label}>
                      <div className="scope-stats__row-head">
                        <span>{row.label}</span>
                        <b>{pct}%</b>
                      </div>
                      <span className="scope-stats__bar" aria-hidden="true">
                        <span style={{ width: `${pct}%` }} />
                      </span>
                      <small>
                        {row.r.n} จาก {row.r.of} เคส{row.extra ? ` · ${row.extra}` : ''}
                      </small>
                    </li>
                  )
                })}
              </ul>
              {s.methods.length > 0 && (
                <p className="scope-stats__methods">
                  {s.methods.map((m) => (
                    <span key={m.method} lang="en">
                      {m.method} <b>{m.n}</b>
                    </span>
                  ))}
                </p>
              )}
              <div className="scope-summary__actions">
                <button type="button" className="shifts__action shifts__action--ghost" onClick={() => void copy()}>
                  <Icon name={copied === 'ok' ? 'check' : 'copy'} size={18} /> {copied === 'ok' ? 'คัดลอกแล้ว' : `คัดลอกสถิติ${label}`}
                </button>
              </div>
              {copied === 'fail' && <p className="scope-verdict is-bad" role="status">คัดลอกไม่ได้ในเบราว์เซอร์นี้</p>}

              <details className="scope-legend scope-stats__list">
                <summary>รายการเคส ({entries.length})</summary>
                <ul>
                  {[...entries].reverse().map((e) => {
                    const b = bbpsResult(e.bbps)
                    const bits = [
                      e.withdrawalMs != null ? `ถอน ${clock(e.withdrawalMs)}` : e.cecum ? null : 'ไม่ถึง cecum',
                      b?.done ? `Boston ${b.total}` : null,
                      e.polypJars ? `ติ่งเนื้อ ${e.polypJars}` : null,
                      e.biopsyJars ? `ชิ้นเนื้อ ${e.biopsyJars}` : null,
                    ].filter(Boolean)
                    const sure = confirmId === e.id
                    return (
                      <li key={e.id}>
                        <span className="scope-stats__when">
                          {new Date(e.at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}{' '}
                          {new Date(e.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className="scope-stats__what">{bits.join(' · ') || 'ไม่มีรายละเอียด'}</span>
                        <button
                          type="button"
                          className={`scope-link${sure ? ' is-confirm' : ''}`}
                          aria-label={sure ? 'แตะอีกครั้งเพื่อลบเคสนี้' : 'ลบเคสนี้ออกจากสถิติ'}
                          onClick={() => {
                            if (!sure) return setConfirmId(e.id)
                            onDelete(e.id)
                            setConfirmId(null)
                          }}
                          onBlur={() => setConfirmId(null)}
                        >
                          {sure ? 'ลบ' : <Icon name="x" size={16} />}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </details>
            </>
          )}
        </>
      )}
      <DocSyncStatus status={status} />
      <p className="shifts__section-hint">
        นับเฉพาะเคสที่กดบันทึก ·{' '}
        {status === 'local' ? 'เก็บในเครื่องนี้' : 'ซิงก์ในบัญชีของคุณ เห็นเฉพาะคุณ ใช้ได้ทุกเครื่องที่เข้าระบบ'} · มีแค่เวลา
        คะแนน และจำนวนขวด ไม่มีข้อมูลผู้ป่วย · ตัวเลขคุณภาพเป็นภาพรวมของทีม ไม่ใช่ตัวชี้วัดทางการ (เกณฑ์ 6
        นาทีใช้กับเคสคัดกรองที่ไม่ได้ตัดติ่งเนื้อ)
      </p>
    </section>
  )
}
