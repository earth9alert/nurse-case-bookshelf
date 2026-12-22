import { Icon, type IconName } from './Icon'

export type NavTab = 'home' | 'shifts' | 'prep' | 'search' | 'tools'

const TABS: { id: NavTab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'หน้าหลัก', icon: 'home' },
  { id: 'shifts', label: 'เวร', icon: 'calendar' },
  { id: 'prep', label: 'เตรียมเคส', icon: 'listCheck' },
  { id: 'search', label: 'ค้นหา', icon: 'search' },
  { id: 'tools', label: 'เครื่องมือ', icon: 'grid' },
]

/** The phone's tab bar: the places used every day, within reach of the thumb (styles/nav.css) */
export function BottomNav({ current, onSelect }: { current: NavTab; onSelect: (tab: NavTab) => void }) {
  return (
    <nav className="bottom-nav" aria-label="เมนูหลัก">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          className={t.id === current ? 'is-active' : undefined}
          aria-current={t.id === current ? 'page' : undefined}
          onClick={() => onSelect(t.id)}
        >
          <Icon name={t.icon} size={23} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  )
}
