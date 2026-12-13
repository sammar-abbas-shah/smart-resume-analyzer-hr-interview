import React from 'react';
import { MaterialIcons } from '@react-native-vector-icons/material-icons/static';
import { AppColors } from '../theme/appTheme';

/**
 * Material Icons — the same icon family the Flutter app used via `Icons.*`.
 * Names use the Material Icons font naming, e.g. Icons.work_outline -> 'work-outline'.
 */
export default function Icon({
  name,
  size = 24,
  color = AppColors.textPrimary,
  style,
}) {
  return <MaterialIcons name={name} size={size} color={color} style={style} />;
}
