import { useState } from 'react'

export function PasswordInput({ value, onChange, label, autoComplete, autoFocus }: {
  value: string
  onChange: (v: string) => void
  label: string
  autoComplete: string
  autoFocus?: boolean
}) {
  const [show, setShow] = useState(false)
  return (
    <label className="auth__field">
      <span>{label}</span>
      <span className="auth__pw">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          required
          maxLength={72}
        />
        <button type="button" className="auth__eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'} aria-pressed={show}>
          {show ? 'ซ่อน' : 'แสดง'}
        </button>
      </span>
    </label>
  )
}
