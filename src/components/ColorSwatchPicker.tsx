import { Icon } from './Icon'

/** Calm, distinct colors that look good as book covers and room accents (light and dark) */
const PRESET_COLORS = [
  { color: '#c2607a', label: 'ชมพูกุหลาบ' },
  { color: '#b5523b', label: 'อิฐ' },
  { color: '#d08a2e', label: 'ส้มอำพัน' },
  { color: '#2d6a4f', label: 'เขียวป่า' },
  { color: '#2f8a8a', label: 'เขียวน้ำทะเล' },
  { color: '#457b9d', label: 'ฟ้าหม่น' },
  { color: '#1d3557', label: 'กรมท่า' },
  { color: '#7a4fb0', label: 'ม่วง' },
  { color: '#4a4e69', label: 'เทาอมม่วง' },
  { color: '#8b6914', label: 'น้ำตาลทอง' },
]

interface ColorSwatchPickerProps {
  value: string
  onChange: (color: string) => void
  label: string
}

/** Preset swatches plus a "custom" swatch that opens the system color picker */
export function ColorSwatchPicker({ value, onChange, label }: ColorSwatchPickerProps) {
  const isPreset = PRESET_COLORS.some((p) => p.color.toLowerCase() === value.toLowerCase())

  return (
    <div className="swatch-picker" role="radiogroup" aria-label={label}>
      {PRESET_COLORS.map(({ color, label: name }) => {
        const selected = color.toLowerCase() === value.toLowerCase()
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={name}
            title={name}
            className={`swatch-picker__swatch${selected ? ' is-selected' : ''}`}
            style={{ '--swatch': color } as React.CSSProperties}
            onClick={() => onChange(color)}
          >
            {selected && <Icon name="check" size={16} />}
          </button>
        )
      })}
      <label
        className={`swatch-picker__swatch swatch-picker__custom${!isPreset ? ' is-selected' : ''}`}
        style={{ '--swatch': value } as React.CSSProperties}
        title="เลือกสีเอง"
      >
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label="เลือกสีเอง"
        />
        <Icon name={!isPreset ? 'check' : 'plus'} size={16} />
      </label>
    </div>
  )
}
