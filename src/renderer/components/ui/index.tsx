import type { ButtonHTMLAttributes, PropsWithChildren, ReactNode } from 'react'
import icons from '../../assets/icons.json'
import './ui.css'

type SymbolName = keyof typeof icons
export function Icon({ name }: { name: SymbolName }) {
  // The eye glyph is centred at y = -500, 20 units above the standard symbol centre.
  return (
    <svg className="icon" aria-hidden="true" viewBox={name === 'visibility' ? '0 -980 960 960' : '0 -960 960 960'} fill="currentColor">
      <path d={icons[name]} />
    </svg>
  )
}

export function Button({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={'button ' + className} {...props} />
}

export function Tooltip({ text, children }: PropsWithChildren<{ text: string }>) {
  return (
    <span className="tooltip" title={text}>
      {children}
    </span>
  )
}

export function IconButton({
  icon,
  label,
  ...props
}: {
  icon: SymbolName
  label: string
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <Tooltip text={label}>
      <Button aria-label={label} {...props}>
        <Icon name={icon} />
      </Button>
    </Tooltip>
  )
}

export function Dropdown({
  label,
  display,
  value,
  disabled,
  children,
  onChange
}: PropsWithChildren<{
  label: string
  display: ReactNode
  value: string
  disabled?: boolean
  onChange: (value: string) => void
}>) {
  return (
    <label className="dropdown" title={typeof display === 'string' ? label + ' · ' + display : label}>
      <span aria-hidden="true">{typeof display === 'string' ? <span className="caption">{display}</span> : display}</span>
      <Icon name="expand_more" />
      <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  )
}

export function ColourIndicator({ reference = false }) {
  return <i aria-hidden="true" className={'swatch ' + (reference ? 'reference' : 'selected')} />
}

export function Divider() {
  return <span className="divider" aria-hidden="true" />
}

export function Panel({ children, className, label }: PropsWithChildren<{ className: string; label: string }>) {
  return (
    <section className={'panel ' + className} aria-label={label}>
      {children}
    </section>
  )
}

export function PanelHeader({ children, title }: PropsWithChildren<{ title: string }>) {
  return (
    <div className="panelHeader">
      <h2>{title}</h2>
      {children}
    </div>
  )
}

export function StatusMessage({ children, error = false }: PropsWithChildren<{ error?: boolean }>) {
  return (
    <div role={error ? 'alert' : 'status'} className="status">
      <Icon name={error ? 'warning' : 'info'} />
      <span>{children}</span>
    </div>
  )
}

export function EmptyState({ children }: PropsWithChildren) {
  return <div className="empty">{children}</div>
}
