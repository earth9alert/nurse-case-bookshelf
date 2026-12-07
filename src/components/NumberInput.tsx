import { useState } from 'react'

/** A number field that keeps what is typed (even empty) while editing; only valid numbers are saved */
export function NumberInput({ value, onChange, max, step = 'any', ariaLabel }: {
  value: number
  onChange: (v: number) => void
  max?: number
  step?: string
  ariaLabel?: string
}) {
  const [text, setText] = useState(String(value))
  const [last, setLast] = useState(value)
  if (value !== last) {
    setLast(value)
    setText(String(value))
  }
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      max={max}
      step={step}
      aria-label={ariaLabel}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value.trim() !== '' && Number.isFinite(n) && n >= 0 && (max === undefined || n <= max)) {
          setLast(n)
          onChange(n)
        }
      }}
      onBlur={() => setText(String(last))}
    />
  )
}
