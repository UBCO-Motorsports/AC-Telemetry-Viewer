/** Shared by the Electron frame, CSS, SVG and uPlot. Keep imports DOM-free. */
export const colours = {
  backgroundPrimary: '#090F1D',
  backgroundPanel: '#0D1930',
  backgroundHeader: '#21366F',
  backgroundToolbar: '#283E80',
  control: '#142443',
  controlBorder: '#92A8CD',
  textPrimary: '#FFFFFF',
  textSecondary: '#C0CEE5',
  borderDefault: '#687DA1',
  chartGrid: '#334363',
  chartCursor: '#FFFFFF',
  mapDot: '#384760',
  runSelected: '#FFDA22',
  runReference: '#FF2424',
  timeGained: '#83E5AC',
  timeLost: '#FFA39B',
  ribbon: '#293954',
  hover: '#304F91',
  pressed: '#1C305D',
  activeControl: '#365DA7',
  disabled: '#192742',
  rangeFill: '#547BE035'
}

export const tokens = {
  titleHeight: 44,
  axisWidth: 58,
  axisHeight: 42,
  plotRight: 26,
  plotTop: 12,
  lineWidth: 2.3,
  underlayWidth: 3.15,
  mapLine: 3,
  mapUnderlay: 5,
  axisFontSize: 13,
  icon: 'clamp(18px, 1.55vw, 28px)',
  border: 1,
  radius: 4,
  space: 'clamp(6px, .55vw, 11px)',
  controlHeight: 'clamp(32px, 4vh, 46px)',
  headerHeight: 'clamp(34px, 4.3vh, 50px)',
  toolbarHeight: 'clamp(42px, 5.6vh, 66px)',
  labelWeight: 650,
  valueWeight: 740,
  font: '"Noto Sans", sans-serif',
  body: 'clamp(13px, 1.14vw, 21px)',
  small: 'clamp(12px, .98vw, 18px)',
  value: 'clamp(18px, min(1.85vw, 3.25vh), 36px)',
  mapWidth: '37%',
  overviewHeight: 'clamp(96px, 17vh, 260px)',
  chartLabel: 'max(184px, 12.5em, 21.5%)',
  overviewLabel: 'max(150px, 12%)',
  transition: '90ms'
}

export function applyTheme(root: HTMLElement) {
  for (const [name, value] of Object.entries({ ...colours, ...tokens })) {
    const unit = typeof value === 'number' && !name.endsWith('Weight') ? 'px' : ''
    root.style.setProperty('--' + name, value + unit)
  }
}
