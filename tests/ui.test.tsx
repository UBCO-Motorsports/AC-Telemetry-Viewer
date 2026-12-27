import { renderToStaticMarkup as render } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Button, ColourIndicator, Dropdown, IconButton, StatusMessage } from '../src/renderer/components/ui'
import { applyTheme, colours, tokens } from '../src/renderer/theme'

describe('shared Viewer controls', () => {
  it('keeps the native select labelled and exposes its selected and disabled states', () => {
    const html = render(
      <Dropdown label="View" display="Live" value="live" disabled onChange={() => {}}>
        <option value="runs">Run comparison</option>
        <option value="live">Live</option>
      </Dropdown>
    )
    expect(html).toContain('<select aria-label="View"')
    expect(html).toContain('disabled=""')
    expect(html).toContain('<option value="live" selected="">Live</option>')
  })

  it('names icon actions, hides decorative glyphs and preserves toggle state', () => {
    const icon = render(<IconButton icon="refresh" label="Refresh" />)
    expect(icon).toContain('aria-label="Refresh"')
    expect(icon).toContain('aria-hidden="true"')
    const toggle = render(<Button aria-pressed>Math</Button>)
    expect(toggle).toContain('type="button"')
    expect(toggle).toContain('aria-pressed="true"')
  })

  it('announces errors separately from routine status changes', () => {
    expect(render(<StatusMessage>Loading</StatusMessage>)).toContain('role="status"')
    expect(render(<StatusMessage error>Failed</StatusMessage>)).toContain('role="alert"')
  })

  it('uses matching run identities and units in the chart and CSS themes', () => {
    const css = new Map<string, string>()
    applyTheme({ style: { setProperty: css.set.bind(css) } } as unknown as HTMLElement)
    expect(render(<ColourIndicator />)).toContain('swatch selected')
    expect(render(<ColourIndicator reference />)).toContain('swatch reference')
    expect(css.get('--runSelected')).toBe('#FFDA22')
    expect(css.get('--runReference')).toBe('#FF2424')
    expect(css.get('--chartCursor')).toBe(colours.textPrimary)
    expect(css.get('--axisHeight')).toBe(tokens.axisHeight + 'px')
    expect(css.get('--valueWeight')).toBe(String(tokens.valueWeight))
    expect(css.get('--mapWidth')).toBe('37%')
  })
})
