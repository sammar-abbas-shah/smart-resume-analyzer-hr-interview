import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppColors } from '../theme/appTheme';
import T from './AppText';
import Icon from './Icon';

/** Material 3 ChoiceChip (selectedColor + labelStyle, check mark when selected). */
export function ChoiceChip({
  label,
  selected,
  onSelected,
  selectedColor = AppColors.primary,
  selectedTextColor = AppColors.white,
  textColor = AppColors.textPrimary,
  fontSize = 14,
  fontWeight = '600',
  selectedFontWeight = '600',
  style,
}) {
  const color = selected ? selectedTextColor : textColor;
  return (
    <Pressable
      onPress={onSelected}
      android_ripple={{ color: 'rgba(0,0,0,0.06)' }}
      style={[
        styles.choice,
        selected
          ? { backgroundColor: selectedColor, borderColor: selectedColor }
          : null,
        style,
      ]}
    >
      {selected ? (
        <Icon name="check" size={18} color={color} style={styles.check} />
      ) : null}
      <T
        style={{
          color,
          fontSize,
          fontWeight: selected ? selectedFontWeight : fontWeight,
        }}
      >
        {label}
      </T>
    </Pressable>
  );
}

/** Material Chip with onDeleted (used for selected skills / universities). */
export function InputChip({
  label,
  onDeleted,
  backgroundColor = AppColors.primarySoft,
  color = AppColors.primaryDark,
}) {
  return (
    <View style={[styles.input, { backgroundColor }]}>
      <T style={[styles.inputText, { color }]}>{label}</T>
      {onDeleted ? (
        <Pressable onPress={onDeleted} hitSlop={8} style={styles.deleteBtn}>
          <Icon name="clear" size={18} color={color} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Wrap(spacing, runSpacing) equivalent. */
export function Wrap({ spacing = 8, runSpacing = 0, children, style }) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View
      style={[
        styles.wrap,
        { marginRight: -spacing, marginBottom: -runSpacing },
        style,
      ]}
    >
      {items.map((child, i) => (
        <View
          key={child.key ?? i}
          style={{ marginRight: spacing, marginBottom: runSpacing }}
        >
          {child}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#C3C8C0',
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  check: { marginRight: 6, marginLeft: -4 },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: AppColors.border,
    paddingLeft: 12,
    paddingRight: 8,
    minHeight: 32,
    paddingVertical: 4,
  },
  inputText: { fontWeight: '600', fontSize: 12.5, flexShrink: 1 },
  deleteBtn: { marginLeft: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
