export const colours = {
  backgroundPrimary: '#031122',
  backgroundPanel: '#06172B',
  backgroundHeader: '#0A1C32',
  backgroundToolbar: '#0044A5',
  textPrimary: '#F2F6FF',
  textSecondary: '#ADBFDA',
  borderDefault: '#718CB1',
  chartGrid: '#2B4465',
  chartCursor: '#FFFFFF',
  runSelected: '#FFDA00',
  runReference: '#91B9FF',
  timeGained: '#83E58C',
  timeLost: '#FF8475',
  ribbon: '#263956',
  hover: '#1A538F',
  pressed: '#102F54'
}

export const tokens = {
  titleHeight: 44,
  axisWidth: 64,
  axisHeight: 40,
  plotRight: 26,
  lineWidth: 2.4,
  underlayWidth: 3.35,
  axisFontSize: 13,
  icon: 22,
  border: 1,
  radius: 4,
  space: 6,
  controlHeight: 32,
  labelWeight: 650,
  valueWeight: 700,
  font: 'Inter, sans-serif',
  mono: '"Roboto Mono", monospace',
  body: 'clamp(13px, 1.1vw, 20px)',
  value: 'clamp(18px, 1.6vw, 31px)',
  mapWidth: '45.5%',
  overviewHeight: '15.5%'
}

export function applyTheme(root: HTMLElement) {
  for (const [name, value] of Object.entries({ ...colours, ...tokens })) {
    const unit = typeof value === 'number' && !name.endsWith('Weight') ? 'px' : ''
    root.style.setProperty('--' + name, value + unit)
  }
}
