import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppColors } from '../../theme/appTheme';

/**
 * The white bordered card used by every auth screen:
 * Container(padding 24, radius 16, border) + Column(crossAxisAlignment: stretch)
 */
export default function AuthCard({ children }) {
  return <View style={styles.card}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    padding: 24,
    backgroundColor: AppColors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: AppColors.border,
    alignItems: 'stretch',
  },
});
