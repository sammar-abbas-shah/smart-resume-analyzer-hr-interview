import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { TextStyles } from '../theme/appTheme';

/**
 * Flutter `Text` widget equivalent: defaults to the theme's bodyMedium
 * (14px, textPrimary) exactly like Text() under AppTheme.build().
 */
export default function T({ style, children, ...rest }) {
  return (
    <Text style={[styles.base, style]} {...rest}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: TextStyles.bodyMedium,
});
