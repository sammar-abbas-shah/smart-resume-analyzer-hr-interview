import React from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppBarTheme, AppColors } from '../theme/appTheme';
import { useNavigator, useRoute } from '../navigation/Navigator';
import T from './AppText';
import Icon from './Icon';
import { ContentWidthContext } from './Layout';

/**
 * Flutter AppBar under AppTheme.appBarTheme: emerald background, white title (18 / w600),
 * extends behind the status bar. Shows the back arrow automatically on pushed routes.
 */
export function AppBar({
  title,
  centerTitle = false,
  leadingIcon,
  onLeadingPress,
  actions,
}) {
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const nav = useNavigator();

  let leading = null;
  if (leadingIcon) {
    leading = { icon: leadingIcon, onPress: onLeadingPress };
  } else if (route.canPop) {
    leading = { icon: 'arrow-back', onPress: () => nav.pop() };
  }

  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />
      <View style={styles.inner}>
        {leading ? (
          <Pressable
            onPress={leading.onPress}
            hitSlop={8}
            android_ripple={{
              color: 'rgba(255,255,255,0.25)',
              borderless: true,
            }}
            style={styles.leading}
          >
            <Icon name={leading.icon} size={24} color={AppColors.white} />
          </Pressable>
        ) : (
          <View style={styles.leadingSpacer} />
        )}
        <View style={[styles.titleWrap, centerTitle && styles.titleCenter]}>
          <T numberOfLines={1} style={AppBarTheme.titleStyle}>
            {title}
          </T>
        </View>
        {centerTitle || actions ? (
          <View style={styles.actions}>{actions}</View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Scaffold(appBar: AppBar(...), body: SingleChildScrollView(padding, Center(ConstrainedBox(maxWidth))))
 * Used for every pushed route and for the auth screens.
 */
export function PageScaffold({
  title,
  centerTitle,
  maxWidth = 820,
  padding = 16,
  centerVertically,
  children,
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const contentWidth = Math.min(width - padding * 2, maxWidth);
  return (
    <View style={styles.page}>
      <AppBar title={title} centerTitle={centerTitle} />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            { padding, paddingBottom: padding + insets.bottom },
            centerVertically && styles.centerVertically,
          ]}
        >
          <View style={{ width: contentWidth, alignSelf: 'center' }}>
            <ContentWidthContext.Provider value={contentWidth}>
              {children}
            </ContentWidthContext.Provider>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, backgroundColor: AppColors.background },
  bar: { backgroundColor: AppBarTheme.backgroundColor },
  inner: {
    height: AppBarTheme.height,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  leading: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leadingSpacer: { width: 12 },
  titleWrap: { flex: 1, paddingHorizontal: 8 },
  titleCenter: { alignItems: 'center' },
  actions: {
    minWidth: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  scrollContent: { flexGrow: 1 },
  centerVertically: { justifyContent: 'center' },
});
