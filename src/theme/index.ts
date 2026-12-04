export const colors = {
  light: {
    background: '#F3F6F4',
    surface: '#FFFFFF',
    surfaceMuted: '#EAF1ED',
    text: '#10281F',
    textMuted: '#5C7268',
    border: '#DCE6E0',
    primary: '#187A5B',
    primaryDark: '#0F5B43',
    onPrimary: '#FFFFFF',
    danger: '#C03A36',
    warning: '#A86200',
    success: '#187A5B',
  },
  dark: {
    background: '#08120F',
    surface: '#111F1A',
    surfaceMuted: '#1A2D26',
    text: '#EEF6F2',
    textMuted: '#9DB6AC',
    border: '#263C34',
    primary: '#57C39B',
    primaryDark: '#8BDDBD',
    onPrimary: '#062018',
    danger: '#FF8A80',
    warning: '#F3C46C',
    success: '#57C39B',
  },
} as const;

export const COLORS = {
  // Greens
  emerald: '#2C8A6B',
  green: '#4CAF50',
  teal: '#26A69A',
  forestGreen: '#2E7D32',
  mint: '#66BB6A',
  olive: '#827717',
  lime: '#9E9D24',

  // Reds
  red: '#E53935',
  brickRed: '#AD3B36',
  crimson: '#D22935',
  coral: '#FF6F61',
  rose: '#EC407A',
  darkRed: '#B71C1C',

  // Yellows & Oranges
  amber: '#F9A825',
  golden: '#D98E04',
  orange: '#EF6C00',
  deepOrange: '#E65100',
  peach: '#FFAB91',
  mustard: '#C0A000',

  // Purples
  purple: '#7E57C2',
  violet: '#673AB7',
  lavender: '#9575CD',
  indigo: '#3949AB',
  deepPurple: '#512DA8',

  // Blues
  blue: '#1976D2',
  skyBlue: '#29B6F6',
  navy: '#283593',
  cyan: '#00ACC1',
  steelBlue: '#546E7A',

  // Neutrals & Earth Tones
  slate: '#455A64',
  blueGray: '#78909C',
  brown: '#5D4037',
  chocolate: '#795548',
  charcoal: '#37474F',
  gray: '#757575',
  silver: '#BDBDBD',
  black: '#212121',

  // Additional colors
  turquoise: '#00BFA5',
  magenta: '#D81B60',
  plum: '#8E24AA',
  burgundy: '#880E4F',
  sand: '#D7CCC8',
  khaki: '#A1887F',
} as const;

export type ColorName = keyof typeof COLORS;
export type ColorValue = (typeof COLORS)[ColorName];

export type ThemeColors = (typeof colors)['light'] | (typeof colors)['dark'];
