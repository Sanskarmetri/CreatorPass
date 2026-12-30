export const COLOR_TOKENS = {
  canvas: '#FFFFFF',
  surface: '#F9F9F9',
  card: '#FFFFFF',
  line: '#E5E5E5',
  lineStrong: '#C4C4C4',
  control: '#909090',
  ink: '#0F0F0F',
  inkMuted: '#606060',
  brand: '#CC0000',
  brandHover: '#A80000',
  accent: '#FF0000',
  brandTint: '#FDECEC',
  brandBorder: '#F3B0B0',
  onBrand: '#FFFFFF',
  success: '#166534',
  successTint: '#F0FDF4',
  successBorder: '#86EFAC',
  warning: '#92400E',
  warningTint: '#FFFBEB',
  warningBorder: '#F59E0B',
  danger: '#991B1B',
  dangerTint: '#FEF2F2',
  dangerBorder: '#FCA5A5',
  chart1: '#FF0000',
  chart2: '#0F0F0F',
  chart3: '#606060',
  chart4: '#909090',
  chart5: '#C4C4C4',
  chartGrid: '#E5E5E5',
  chartAxis: '#606060',
  focus: '#CC0000',
} as const;

export const CHART_COLORS = {
  primary: COLOR_TOKENS.chart1,
  series: [
    COLOR_TOKENS.chart1,
    COLOR_TOKENS.chart2,
    COLOR_TOKENS.chart3,
    COLOR_TOKENS.chart4,
    COLOR_TOKENS.chart5,
  ],
  grid: COLOR_TOKENS.chartGrid,
  axis: COLOR_TOKENS.chartAxis,
  label: COLOR_TOKENS.ink,
} as const;

export const CHART_TOOLTIP_STYLE = {
  backgroundColor: COLOR_TOKENS.card,
  borderColor: COLOR_TOKENS.line,
  borderRadius: '0.75rem',
  fontSize: '12px',
  color: COLOR_TOKENS.ink,
} as const;

export const CHART_TOOLTIP_LABEL_STYLE = {
  color: COLOR_TOKENS.inkMuted,
} as const;

export const CHART_TOOLTIP_ITEM_STYLE = {
  color: COLOR_TOKENS.ink,
} as const;

type TextPair = {
  name: string;
  foreground: keyof typeof COLOR_TOKENS;
  background: keyof typeof COLOR_TOKENS;
};

export const TEXT_BACKGROUND_PAIRS: TextPair[] = [
  { name: 'Primary text on page', foreground: 'ink', background: 'canvas' },
  { name: 'Secondary text on page', foreground: 'inkMuted', background: 'canvas' },
  { name: 'Primary text on sidebar', foreground: 'ink', background: 'surface' },
  { name: 'Secondary text on sidebar', foreground: 'inkMuted', background: 'surface' },
  { name: 'Primary text on card', foreground: 'ink', background: 'card' },
  { name: 'Secondary text on card', foreground: 'inkMuted', background: 'card' },
  { name: 'Primary link on page', foreground: 'brand', background: 'canvas' },
  { name: 'Primary link on sidebar', foreground: 'brand', background: 'surface' },
  { name: 'Primary link on card', foreground: 'brand', background: 'card' },
  { name: 'Link hover on page', foreground: 'brandHover', background: 'canvas' },
  { name: 'Link hover on sidebar', foreground: 'brandHover', background: 'surface' },
  { name: 'Link hover on card', foreground: 'brandHover', background: 'card' },
  { name: 'White button label on primary red', foreground: 'onBrand', background: 'brand' },
  { name: 'White button label on hover red', foreground: 'onBrand', background: 'brandHover' },
  { name: 'Active navigation on red tint', foreground: 'brand', background: 'brandTint' },
  { name: 'Body text on red tint', foreground: 'ink', background: 'brandTint' },
  { name: 'Secondary text on red tint', foreground: 'inkMuted', background: 'brandTint' },
  { name: 'Success text on page', foreground: 'success', background: 'canvas' },
  { name: 'Success text on card', foreground: 'success', background: 'card' },
  { name: 'Success text on success tint', foreground: 'success', background: 'successTint' },
  { name: 'Warning text on page', foreground: 'warning', background: 'canvas' },
  { name: 'Warning text on card', foreground: 'warning', background: 'card' },
  { name: 'Warning text on warning tint', foreground: 'warning', background: 'warningTint' },
  { name: 'Danger text on page', foreground: 'danger', background: 'canvas' },
  { name: 'Danger text on card', foreground: 'danger', background: 'card' },
  { name: 'Danger text on danger tint', foreground: 'danger', background: 'dangerTint' },
  { name: 'White button label on danger hover', foreground: 'onBrand', background: 'danger' },
];

function channelToLinear(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.03928
    ? normalized / 12.92
    : ((normalized + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return (
    0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b)
  );
}

export function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const foreground = relativeLuminance(foregroundHex);
  const background = relativeLuminance(backgroundHex);
  const lighter = Math.max(foreground, background);
  const darker = Math.min(foreground, background);
  return (lighter + 0.05) / (darker + 0.05);
}
