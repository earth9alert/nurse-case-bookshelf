import { useId } from 'react'
import { MAX_NOTE } from '../utils/anatomyNotes'
import { Icon } from './Icon'

/** "My note" under something she is reading about: kept in her own synced document */
export function MyNote({ value, onChange, placeholder }: { value: string; onChange: (text: string) => void; placeholder: string }) {
  const id = useId()
  return (
    <div className="anat-mynote">
      <label htmlFor={id}>
        <Icon name="pencil" size={15} /> โน้ตของฉัน
      </label>
      <textarea
        id={id}
        value={value}
        maxLength={MAX_NOTE}
        rows={value ? 3 : 2}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
