import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppColors } from '../theme/appTheme';
import T from './AppText';
import Icon from './Icon';

/**
 * Button equivalents of the Flutter theme in app_theme.dart:
 *  - ElevatedButton  (primary fill, white text, min height 46, radius 10)
 *  - OutlinedButton  (white fill, primaryDark text, inputBorder side, min height 44)
 *  - TextButton      (no fill, primary text)
 *  - IconButton
 * All accept `icon` (ElevatedButton.icon / OutlinedButton.icon / TextButton.icon),
 * `loading` (spinner in place of the label) and `disabled` (onPressed: null).
 */

function ButtonContent({
  icon,
  iconSize = 18,
  label,
  color,
  loading,
  textStyle,
  children,
}) {
  if (loading) {
    return <ActivityIndicator size="small" color={color} />;
  }
  return (
    <View style={styles.row}>
      {icon ? (
        <Icon name={icon} size={iconSize} color={color} style={styles.icon} />
      ) : null}
      {children ?? (
        <T style={[styles.label, { color }, textStyle]} numberOfLines={2}>
          {label}
        </T>
      )}
    </View>
  );
}

export function ElevatedButton({
  label,
  onPress,
  disabled,
  loading,
  icon,
  iconSize,
  backgroundColor = AppColors.primary,
  style,
  textStyle,
  children,
}) {
  const isDisabled = disabled || !onPress;
  const fg = isDisabled ? AppColors.disabledFg : AppColors.white;
  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      android_ripple={
        isDisabled ? undefined : { color: 'rgba(255,255,255,0.25)' }
      }
      style={({ pressed }) => [
        styles.base,
        styles.elevated,
        {
          backgroundColor: isDisabled ? AppColors.disabledBg : backgroundColor,
        },
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      <ButtonContent
        icon={icon}
        iconSize={iconSize}
        label={label}
        color={loading ? AppColors.white : fg}
        loading={loading}
        textStyle={[styles.elevatedText, textStyle]}
      >
        {children}
      </ButtonContent>
    </Pressable>
  );
}

export function OutlinedButton({
  label,
  onPress,
  disabled,
  icon,
  iconSize,
  color = AppColors.primaryDark,
  style,
  textStyle,
  children,
}) {
  const isDisabled = disabled || !onPress;
  const fg = isDisabled ? AppColors.disabledFg : color;
  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      android_ripple={
        isDisabled ? undefined : { color: 'rgba(19,122,77,0.12)' }
      }
      style={({ pressed }) => [
        styles.base,
        styles.outlined,
        isDisabled && styles.outlinedDisabled,
        pressed && !isDisabled && styles.pressedLight,
        style,
      ]}
    >
      <ButtonContent
        icon={icon}
        iconSize={iconSize}
        label={label}
        color={fg}
        textStyle={[styles.outlinedText, textStyle]}
      >
        {children}
      </ButtonContent>
    </Pressable>
  );
}

export function TextButton({
  label,
  onPress,
  disabled,
  icon,
  iconSize = 18,
  color = AppColors.primary,
  compact,
  style,
  textStyle,
  children,
}) {
  const isDisabled = disabled || !onPress;
  const fg = isDisabled ? AppColors.disabledFg : color;
  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      android_ripple={
        isDisabled ? undefined : { color: 'rgba(46,182,125,0.12)' }
      }
      style={({ pressed }) => [
        styles.textBtn,
        compact && styles.textBtnCompact,
        pressed && !isDisabled && styles.pressedLight,
        style,
      ]}
    >
      <ButtonContent
        icon={icon}
        iconSize={iconSize}
        label={label}
        color={fg}
        textStyle={[styles.textBtnText, textStyle]}
      >
        {children}
      </ButtonContent>
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  color = AppColors.textSecondary,
  size = 24,
  style,
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      android_ripple={{ color: 'rgba(0,0,0,0.08)', borderless: true }}
      style={({ pressed }) => [
        styles.iconBtn,
        pressed && styles.pressedLight,
        style,
      ]}
    >
      <Icon name={icon} size={size} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  icon: { marginRight: 8 },
  label: { textAlign: 'center' },
  elevated: { minHeight: 46, minWidth: 64, paddingVertical: 8 },
  elevatedText: { fontSize: 15, fontWeight: '600' },
  outlined: {
    minHeight: 44,
    minWidth: 64,
    paddingVertical: 8,
    backgroundColor: AppColors.surface,
    borderWidth: 1,
    borderColor: AppColors.inputBorder,
  },
  outlinedDisabled: { borderColor: AppColors.disabledBg },
  outlinedText: { fontSize: 14, fontWeight: '600' },
  textBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  textBtnCompact: { minHeight: 0, paddingHorizontal: 8, paddingVertical: 2 },
  textBtnText: { fontSize: 14, fontWeight: '600' },
  iconBtn: {
    padding: 8,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.88 },
  pressedLight: { opacity: 0.7 },
});
