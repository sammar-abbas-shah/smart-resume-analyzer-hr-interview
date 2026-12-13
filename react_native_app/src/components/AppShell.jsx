import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { AppColors } from '../theme/appTheme';
import T from './AppText';
import Icon from './Icon';
import { AppBar } from './AppBar';
import { ContentWidthContext, Divider, Gap } from './Layout';
import { CompanyLogoAvatar } from './ui';
import { NotificationBanner, NotificationBell } from './Notifications';

/**
 * Converted from flutter_app/lib/widgets/app_shell.dart
 *  - width >= 900: Emerald desktop top bar + white left sidebar
 *  - otherwise:   Emerald AppBar + Drawer + Emerald bottom navigation bar
 *
 * NavItem = { keyName, label, icon, section }
 */
export default function AppShell({
  title,
  activeKey,
  navItems,
  onSelect,
  body,
  isHr,
  onOpenNotifications,
}) {
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;

  if (isDesktop) {
    const contentWidth = Math.min(width - 240 - 48, 1120);
    const showCompany = isHr && (auth.user?.companyName ?? '').length > 0;
    return (
      <View style={styles.root}>
        <StatusBar
          barStyle="light-content"
          backgroundColor="transparent"
          translucent
        />
        {/* Emerald Desktop Top Bar (Pages 34-35) */}
        <View style={[styles.topBar, { paddingTop: insets.top }]}>
          <View style={styles.topBarInner}>
            {showCompany ? (
              <>
                <CompanyLogoAvatar
                  companyName={auth.user.companyName}
                  logoUrl={auth.user.companyLogoUrl}
                  brandColor={auth.user.companyBrandColor}
                  size={32}
                />
                <Gap w={10} />
                <T style={styles.topBarTitle}>{auth.user.companyName}</T>
                <Gap w={12} />
                <T style={styles.topBarSub}>· Smart Resume Analyzer</T>
              </>
            ) : (
              <>
                <Icon name="description" color={AppColors.white} size={22} />
                <Gap w={10} />
                <T style={styles.topBarTitle}>Smart Resume Analyzer</T>
                <Gap w={24} />
                <T style={styles.topBarSub}>
                  {isHr ? 'Recruiter workspace' : 'Jobseeker workspace'}
                </T>
              </>
            )}
            <View style={styles.flex} />
            {onOpenNotifications ? (
              <>
                <NotificationBell onPress={onOpenNotifications} />
                <Gap w={8} />
              </>
            ) : null}
            <T style={styles.topBarUser}>{auth.user?.fullName ?? ''}</T>
          </View>
        </View>
        <View style={[styles.flex, styles.row]}>
          {/* Left White Sidebar */}
          <View style={[styles.sidebar, { paddingBottom: insets.bottom }]}>
            <SidebarContent
              userName={auth.user?.fullName ?? ''}
              roleLabel={isHr ? 'HR / Recruiter' : 'Jobseeker'}
              navItems={navItems}
              activeKey={activeKey}
              onSelect={onSelect}
              onLogout={() => auth.logout()}
            />
          </View>
          <KeyboardAvoidingView style={styles.flex} behavior="padding">
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                padding: 24,
                paddingBottom: 24 + insets.bottom,
              }}
            >
              <View style={{ width: contentWidth, alignSelf: 'center' }}>
                <ContentWidthContext.Provider value={contentWidth}>
                  {body}
                </ContentWidthContext.Provider>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
        {onOpenNotifications ? (
          <NotificationBanner
            topOffset={54}
            onOpen={() => onOpenNotifications()}
          />
        ) : null}
      </View>
    );
  }

  // Mobile layout with Emerald AppBar + Drawer + Emerald BottomNavBar (Pages 04-33)
  const bottomTabs = isHr
    ? [
        ['dashboard', 'Home', 'home'],
        ['manage_jobs', 'Jobs', 'work-outline'],
        ['cv_analyzer', 'Candidates', 'people-outline'],
        ['settings', 'Profile', 'person-outline'],
      ]
    : [
        ['dashboard', 'Home', 'home'],
        ['browse_jobs', 'Jobs', 'work-outline'],
        ['ai_interview', 'Interview', 'chat-bubble-outline'],
        ['profile', 'Profile', 'person-outline'],
      ];
  let currentIdx = bottomTabs.findIndex(t => t[0] === activeKey);
  if (currentIdx < 0) {
    currentIdx = 0;
  }

  return (
    <MobileShell
      title={title}
      bottomTabs={bottomTabs}
      currentIdx={currentIdx}
      onSelect={onSelect}
      contentWidth={width - 32}
      onOpenNotifications={onOpenNotifications}
      drawer={close => (
        <SidebarContent
          userName={auth.user?.fullName ?? ''}
          roleLabel={isHr ? 'HR / Recruiter' : 'Jobseeker'}
          navItems={navItems}
          activeKey={activeKey}
          onSelect={k => {
            close();
            onSelect(k);
          }}
          onLogout={() => {
            close();
            auth.logout();
          }}
        />
      )}
    >
      {body}
    </MobileShell>
  );
}

function MobileShell({
  title,
  bottomTabs,
  currentIdx,
  onSelect,
  contentWidth,
  drawer,
  onOpenNotifications,
  children,
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(304, width - 56);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const slide = useRef(new Animated.Value(0)).current;

  const openDrawer = () => {
    setDrawerOpen(true);
    Animated.timing(slide, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };
  const closeDrawer = () => {
    Animated.timing(slide, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(() => setDrawerOpen(false));
  };

  useEffect(() => {
    if (!drawerOpen) {
      return undefined;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeDrawer();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerOpen]);

  return (
    <View style={styles.root}>
      <AppBar
        title={title}
        leadingIcon="menu"
        onLeadingPress={openDrawer}
        actions={
          onOpenNotifications ? (
            <NotificationBell onPress={onOpenNotifications} />
          ) : null
        }
      />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.mobileBody}
        >
          <ContentWidthContext.Provider value={contentWidth}>
            {children}
          </ContentWidthContext.Provider>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Emerald BottomNavigationBar (type: fixed) */}
      <View style={[styles.bottomNav, { paddingBottom: insets.bottom }]}>
        {bottomTabs.map((t, i) => {
          const active = i === currentIdx;
          const color = active ? AppColors.white : AppColors.white70;
          return (
            <Pressable
              key={t[0]}
              onPress={() => onSelect(t[0])}
              android_ripple={{
                color: 'rgba(255,255,255,0.2)',
                borderless: true,
              }}
              style={styles.bottomItem}
            >
              <Icon name={t[2]} size={24} color={color} />
              <T
                style={[
                  styles.bottomLabel,
                  { color, fontSize: active ? 14 : 12 },
                ]}
              >
                {t[1]}
              </T>
            </Pressable>
          );
        })}
      </View>

      {onOpenNotifications ? (
        <NotificationBanner topOffset={56} onOpen={() => onOpenNotifications()} />
      ) : null}

      {/* Drawer */}
      <Modal
        visible={drawerOpen}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={closeDrawer}
      >
        <View style={styles.flex}>
          <Animated.View style={[styles.scrim, { opacity: slide }]}>
            <Pressable style={styles.flex} onPress={closeDrawer} />
          </Animated.View>
          <Animated.View
            style={[
              styles.drawer,
              {
                width: drawerWidth,
                paddingTop: insets.top,
                paddingBottom: insets.bottom,
                transform: [
                  {
                    translateX: slide.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-drawerWidth, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            {drawer(closeDrawer)}
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

function SidebarContent({
  userName,
  roleLabel,
  navItems,
  activeKey,
  onSelect,
  onLogout,
}) {
  const sections = [];
  const bySection = {};
  navItems.forEach(item => {
    if (!bySection[item.section]) {
      bySection[item.section] = [];
      sections.push(item.section);
    }
    bySection[item.section].push(item);
  });

  return (
    <View style={styles.flex}>
      <View style={styles.sidebarHeader}>
        <T style={styles.sidebarName}>{userName}</T>
        <Gap h={2} />
        <T style={styles.sidebarRole}>{roleLabel}</T>
      </View>
      <Divider />
      <ScrollView style={styles.flex} contentContainerStyle={styles.navList}>
        {sections.map(section => (
          <View key={section}>
            <T style={styles.sectionHeader}>{section.toUpperCase()}</T>
            {bySection[section].map(item => {
              const active = item.keyName === activeKey;
              const color = active
                ? AppColors.primaryDark
                : AppColors.textPrimary;
              return (
                <Pressable
                  key={item.keyName}
                  onPress={() => onSelect(item.keyName)}
                  android_ripple={{ color: 'rgba(0,0,0,0.05)' }}
                  style={[styles.navItem, active && styles.navItemActive]}
                >
                  <Icon name={item.icon} size={19} color={color} />
                  <Gap w={10} />
                  <T
                    style={[
                      styles.navLabel,
                      { color, fontWeight: active ? '700' : '500' },
                    ]}
                  >
                    {item.label}
                  </T>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
      <Divider />
      <View style={styles.sidebarFooter}>
        <Pressable
          onPress={() => onSelect('settings')}
          style={styles.footerItem}
        >
          <Icon name="settings" size={18} color={AppColors.textPrimary} />
          <Gap w={8} />
          <T style={styles.footerText}>Settings</T>
        </Pressable>
        <Pressable onPress={onLogout} style={styles.footerItem}>
          <Icon name="logout" size={18} color={AppColors.dangerFg} />
          <Gap w={8} />
          <T
            style={[
              styles.footerText,
              { fontWeight: '600', color: AppColors.dangerFg },
            ]}
          >
            Logout
          </T>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  root: { flex: 1, backgroundColor: AppColors.background },
  topBar: { backgroundColor: AppColors.primary },
  topBarInner: {
    height: 54,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  topBarTitle: { color: AppColors.white, fontSize: 17, fontWeight: '700' },
  topBarSub: { color: AppColors.white70, fontSize: 13.5 },
  topBarUser: { color: AppColors.white, fontWeight: '600', fontSize: 13.5 },
  sidebar: {
    width: 240,
    backgroundColor: AppColors.surface,
    borderRightWidth: 1,
    borderRightColor: AppColors.border,
  },
  mobileBody: { padding: 16 },
  bottomNav: {
    backgroundColor: AppColors.primary,
    flexDirection: 'row',
    elevation: 8,
  },
  bottomItem: {
    flex: 1,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomLabel: { marginTop: 2 },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.54)',
  },
  drawer: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: AppColors.surface,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
    elevation: 16,
  },
  sidebarHeader: { paddingTop: 18, paddingHorizontal: 16, paddingBottom: 10 },
  sidebarName: {
    fontSize: 16,
    fontWeight: '700',
    color: AppColors.textPrimary,
  },
  sidebarRole: { fontSize: 12.5, color: AppColors.textSecondary },
  navList: { paddingVertical: 10, paddingHorizontal: 10 },
  sectionHeader: {
    paddingTop: 10,
    paddingHorizontal: 8,
    paddingBottom: 6,
    fontSize: 11,
    fontWeight: '700',
    color: AppColors.textSecondary,
    letterSpacing: 0.7,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    marginBottom: 2,
    overflow: 'hidden',
  },
  navItemActive: { backgroundColor: AppColors.primarySoft },
  navLabel: { flex: 1, fontSize: 13.5 },
  sidebarFooter: { padding: 12 },
  footerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  footerText: { fontSize: 13.5, fontWeight: '500' },
});
