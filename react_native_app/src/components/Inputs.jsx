import React, { useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppColors } from '../theme/appTheme';
import T from './AppText';
import Icon from './Icon';
import { IconButton } from './Buttons';

/**
 * TextField with the Flutter InputDecorationTheme from app_theme.dart:
 * filled white, radius 10, inputBorder outline, focused primary (1.6),
 * content padding 14 x 13, floating `labelText`, `hintText`, prefix/suffix icon.
 * `maxLines` > 1 gives a fixed-height multi-line box (Flutter behaviour).
 */
export function TextField({
  value,
  onChangeText,
  label,
  hint,
  secure,
  keyboardType,
  maxLines = 1,
  prefixIcon,
  suffixIcon,
  onSuffixPress,
  onSubmitted,
  autoCapitalize,
  error,
  style,
  editable = true,
}) {
  const [focused, setFocused] = useState(false);
  const hasValue = value != null && String(value).length > 0;
  const floating = !!label && (focused || hasValue);
  const placeholder =
    label && !floating ? label : focused || !label ? hint : undefined;
  const multiline = maxLines > 1;
  const lineHeight = 22;

  return (
    <View style={[styles.fieldWrap, style]}>
      <View
        style={[
          styles.field,
          focused && styles.fieldFocused,
          error && styles.fieldError,
          multiline && { height: maxLines * lineHeight + 28 },
        ]}
      >
        {prefixIcon ? (
          <Icon
            name={prefixIcon}
            size={18}
            color={AppColors.textSecondary}
            style={styles.prefix}
          />
        ) : null}
        <TextInput
          value={value ?? ''}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={
            label && !floating ? AppColors.textSecondary : AppColors.hint
          }
          secureTextEntry={secure}
          keyboardType={keyboardType}
          autoCapitalize={
            autoCapitalize ??
            (secure || keyboardType === 'email-address' ? 'none' : 'sentences')
          }
          autoCorrect={!secure}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={onSubmitted ? () => onSubmitted(value) : undefined}
          returnKeyType={
            onSubmitted ? 'search' : multiline ? 'default' : 'done'
          }
          blurOnSubmit={!multiline}
          editable={editable}
          style={[styles.input, multiline && styles.inputMultiline]}
        />
        {suffixIcon ? (
          <IconButton
            icon={suffixIcon}
            onPress={onSuffixPress}
            size={24}
            style={styles.suffix}
          />
        ) : null}
      </View>
      {floating ? (
        <View pointerEvents="none" style={styles.floatingLabelWrap}>
          <T
            style={[
              styles.floatingLabel,
              focused && { color: AppColors.primary },
            ]}
          >
            {label}
          </T>
        </View>
      ) : null}
    </View>
  );
}

/**
 * DropdownButtonFormField equivalent. `items` = array of strings/numbers or {value, label}.
 * Opens a Material-style menu (modal list) and calls onChange(value).
 */
export function Dropdown({
  value,
  items,
  onChange,
  hint,
  label,
  style,
  disabled,
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const normalized = (items || []).map(it =>
    it != null && typeof it === 'object'
      ? it
      : { value: it, label: String(it) },
  );
  const selected = normalized.find(it => it.value === value);
  const showLabelFloating = !!label && selected != null;

  return (
    <View style={[styles.fieldWrap, style]}>
      <Pressable
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[
          styles.field,
          styles.dropdownField,
          open && styles.fieldFocused,
        ]}
      >
        <T
          numberOfLines={1}
          style={[
            styles.dropdownText,
            !selected && {
              color: label ? AppColors.textSecondary : AppColors.hint,
              fontSize: 14,
            },
          ]}
        >
          {selected ? selected.label : label || hint || ''}
        </T>
        <Icon
          name="arrow-drop-down"
          size={24}
          color={AppColors.textSecondary}
        />
      </Pressable>
      {showLabelFloating ? (
        <View pointerEvents="none" style={styles.floatingLabelWrap}>
          <T style={styles.floatingLabel}>{label}</T>
        </View>
      ) : null}

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.menuBackdrop} onPress={() => setOpen(false)}>
          <View
            style={[
              styles.menu,
              { marginTop: insets.top + 24, marginBottom: insets.bottom + 24 },
            ]}
          >
            {label || hint ? (
              <T style={styles.menuTitle} numberOfLines={2}>
                {label || hint}
              </T>
            ) : null}
            <FlatList
              data={normalized}
              keyExtractor={(it, i) => `${String(it.value)}_${i}`}
              initialNumToRender={30}
              renderItem={({ item }) => {
                const active = item.value === value;
                return (
                  <Pressable
                    android_ripple={{ color: 'rgba(0,0,0,0.06)' }}
                    onPress={() => {
                      setOpen(false);
                      if (onChange) {
                        onChange(item.value);
                      }
                    }}
                    style={[styles.menuItem, active && styles.menuItemActive]}
                  >
                    <T
                      style={[
                        styles.menuItemText,
                        active && styles.menuItemTextActive,
                      ]}
                    >
                      {item.label}
                    </T>
                  </Pressable>
                );
              }}
            />
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

/** SwitchListTile equivalent (title, subtitle, optional secondary/leading icon, trailing switch). */
export function SwitchListTile({
  title,
  subtitle,
  value,
  onChange,
  secondary,
  dense,
  contentPadding = 16,
  titleStyle,
}) {
  return (
    <Pressable
      onPress={onChange ? () => onChange(!value) : undefined}
      style={[
        styles.switchTile,
        { paddingHorizontal: contentPadding, minHeight: dense ? 48 : 56 },
      ]}
    >
      {secondary ? <View style={styles.switchLeading}>{secondary}</View> : null}
      <View style={styles.flex}>
        {typeof title === 'string' ? (
          <T style={[styles.switchTitle, titleStyle]}>{title}</T>
        ) : (
          title
        )}
        {subtitle ? (
          typeof subtitle === 'string' ? (
            <T style={styles.switchSubtitle}>{subtitle}</T>
          ) : (
            subtitle
          )
        ) : null}
      </View>
      <Switch
        value={!!value}
        onValueChange={onChange}
        thumbColor={value ? AppColors.primary : '#F4F3F0'}
        trackColor={{ false: AppColors.inputBorder, true: '#A6E1C6' }}
      />
    </Pressable>
  );
}

/** CheckboxListTile (dense) equivalent used in the multi-select skills dialog. */
export function CheckboxListTile({ title, value, onChange }) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      android_ripple={{ color: 'rgba(0,0,0,0.05)' }}
      style={styles.checkTile}
    >
      <T style={styles.checkTitle}>{title}</T>
      <Icon
        name={value ? 'check-box' : 'check-box-outline-blank'}
        size={22}
        color={value ? AppColors.primary : AppColors.textSecondary}
      />
    </Pressable>
  );
}

/** Small bold field label used above inputs in the Flutter forms. */
export function FieldLabel({ children, size = 13, style }) {
  return (
    <T style={[{ fontWeight: '600', fontSize: size, marginBottom: 6 }, style]}>
      {children}
    </T>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fieldWrap: { alignSelf: 'stretch', position: 'relative' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: AppColors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppColors.inputBorder,
    minHeight: 48,
  },
  fieldFocused: { borderColor: AppColors.primary, borderWidth: 1.6 },
  fieldError: { borderColor: AppColors.dangerFg },
  prefix: { marginLeft: 12 },
  suffix: { marginRight: 2 },
  input: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: AppColors.textPrimary,
  },
  inputMultiline: { height: '100%', paddingTop: 13 },
  floatingLabelWrap: {
    position: 'absolute',
    left: 10,
    top: -9,
    paddingHorizontal: 4,
    backgroundColor: AppColors.surface,
  },
  floatingLabel: { fontSize: 12, color: AppColors.textSecondary },
  dropdownField: { paddingLeft: 14, paddingRight: 8, paddingVertical: 12 },
  dropdownText: { flex: 1, fontSize: 16, color: AppColors.textPrimary },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  menu: {
    backgroundColor: AppColors.surface,
    borderRadius: 12,
    paddingVertical: 8,
    maxHeight: '80%',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  menuTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: AppColors.textSecondary,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
  },
  menuItem: { paddingHorizontal: 16, paddingVertical: 13 },
  menuItemActive: { backgroundColor: AppColors.primarySoft },
  menuItemText: { fontSize: 15 },
  menuItemTextActive: { color: AppColors.primaryDark, fontWeight: '700' },
  switchTile: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  switchLeading: { marginRight: 16 },
  switchTitle: { fontSize: 15 },
  switchSubtitle: {
    fontSize: 12.5,
    color: AppColors.textSecondary,
    marginTop: 2,
  },
  checkTile: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  checkTitle: { flex: 1, fontSize: 13.5 },
});
