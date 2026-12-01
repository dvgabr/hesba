export const colors = {
  light: {
    background: '#F7F8F7',
    surface: '#FFFFFF',
    surfaceMuted: '#EEF2F0',
    text: '#153A30',
    textMuted: '#60746B',
    border: '#DCE5E0',
    primary: '#2C8A6B',
    primaryDark: '#1E6E55',
    onPrimary: '#FFFFFF',
    danger: '#C53D3D',
    warning: '#B26A00',
    success: '#2C8A6B',
  },
  dark: {
    background: '#02001A',
    surface: '#1A1934',
    surfaceMuted: '#302E63',
    text: '#F5F3FF',
    textMuted: '#B8B5D9',
    border: '#3B386F',
    primary: '#4DA785',
    primaryDark: '#7DC5A7',
    onPrimary: '#191835',
    danger: '#FF7B7B',
    warning: '#FFC46B',
    success: '#4DA785',
  },
} as const;

export type ThemeColors = (typeof colors)['light'] | (typeof colors)['dark'];
