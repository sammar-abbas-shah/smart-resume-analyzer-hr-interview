/**
 * Converted from flutter_app/lib/theme/app_theme.dart
 * Exact visual identity preserved from Smart_Resume_Analyzer_UI_Screens.pdf
 */
export const AppColors = {
  primary: '#2EB67D',
  primaryDark: '#137A4D',
  primarySoft: '#E6F7EE',
  background: '#F6F5F0',
  surface: '#FFFFFF',
  border: '#E6E4DD',
  inputBorder: '#D6D3C9',
  textPrimary: '#1A1D1A',
  textSecondary: '#666B66',

  // Semantic status badge colors
  successBg: '#E6F7EE',
  successFg: '#137A4D',
  warningBg: '#FDF3DF',
  warningFg: '#9A6300',
  dangerBg: '#FDECEC',
  dangerFg: '#B91C1C',
  neutralBg: '#EFECE6',
  neutralFg: '#555555',

  // Extra values used by the Flutter theme / widgets
  hint: '#8C918C',
  white: '#FFFFFF',
  white70: 'rgba(255,255,255,0.70)',
  disabledBg: 'rgba(26,29,26,0.12)',
  disabledFg: 'rgba(26,29,26,0.38)',
  progressTrack: '#EBE9E2',
};

/** Equivalent of AppTheme.build().textTheme */
export const TextStyles = {
  headlineMedium: {
    color: AppColors.textPrimary,
    fontSize: 24,
    fontWeight: '700',
  },
  titleLarge: { color: AppColors.textPrimary, fontSize: 18, fontWeight: '700' },
  titleMedium: {
    color: AppColors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  bodyMedium: { color: AppColors.textPrimary, fontSize: 14 },
  bodySmall: { color: AppColors.textSecondary, fontSize: 12.5 },
  // Material 3 defaults that the Flutter widgets fall back to
  bodyLarge: { color: AppColors.textPrimary, fontSize: 16 },
};

/** Equivalent of AppTheme.build().appBarTheme */
export const AppBarTheme = {
  backgroundColor: AppColors.primary,
  foregroundColor: AppColors.white,
  height: 56,
  titleStyle: { color: AppColors.white, fontSize: 18, fontWeight: '600' },
};

/** withValues(alpha: x) helper for '#RRGGBB' colors */
export function withAlpha(hex, alpha) {
  const clean = String(hex).replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
