import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppColors } from '../theme/appTheme';
import T from './AppText';

/**
 * showDialog(AlertDialog(...)) equivalent.
 * - `title`: string or node
 * - `children`: dialog content
 * - `actions`: node rendered bottom-right
 * - `dismissible` (barrierDismissible) default true
 * - `scrollable`: wrap content in a ScrollView (SingleChildScrollView in Flutter)
 */
export function AlertDialog({
  visible,
  onDismiss,
  title,
  children,
  actions,
  dismissible = true,
  scrollable,
  contentStyle,
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={dismissible ? onDismiss : () => {}}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <Pressable
          style={styles.backdrop}
          onPress={dismissible ? onDismiss : undefined}
        >
          <Pressable style={styles.dialog} onPress={() => {}}>
            {title ? (
              <View style={styles.titleWrap}>
                {typeof title === 'string' ? (
                  <T style={styles.title}>{title}</T>
                ) : (
                  title
                )}
              </View>
            ) : null}
            {scrollable ? (
              <ScrollView
                style={[styles.scroll, contentStyle]}
                keyboardShouldPersistTaps="handled"
              >
                {children}
              </ScrollView>
            ) : (
              <View style={contentStyle}>{children}</View>
            )}
            {actions ? <View style={styles.actions}>{actions}</View> : null}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** showModalBottomSheet(isScrollControlled: true, rounded top 18) equivalent. */
export function BottomSheet({ visible, onDismiss, children }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      <View style={styles.sheetRoot}>
        <Pressable style={styles.sheetBackdrop} onPress={onDismiss} />
        <View
          style={[
            styles.sheet,
            { paddingBottom: 20 + insets.bottom, maxHeight: '90%' },
          ]}
        >
          <ScrollView keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  dialog: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '90%',
    backgroundColor: AppColors.surface,
    borderRadius: 28,
    paddingTop: 24,
    paddingHorizontal: 24,
    paddingBottom: 18,
  },
  titleWrap: { marginBottom: 16 },
  title: { fontSize: 22, fontWeight: '400', color: AppColors.textPrimary },
  scroll: { flexGrow: 0 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 20,
  },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    backgroundColor: AppColors.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
});
