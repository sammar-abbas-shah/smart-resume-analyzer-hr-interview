import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotifications } from '../context/NotificationsContext';
import { AppColors } from '../theme/appTheme';
import T from './AppText';
import Icon from './Icon';
import { Gap } from './Layout';
import { NOTIF_ICONS, notifColor } from './ui';

/** Bell for the top bar, with the unread count. */
export function NotificationBell({ onPress, color = AppColors.white }) {
  const { unreadCount } = useNotifications();
  const label =
    unreadCount > 0
      ? `Notifications, ${unreadCount} unread`
      : 'Notifications';
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: 'rgba(255,255,255,0.25)', borderless: true }}
      style={styles.bell}
    >
      <Icon
        name={unreadCount > 0 ? 'notifications-active' : 'notifications-none'}
        size={24}
        color={color}
      />
      {unreadCount > 0 ? (
        <View style={styles.badge}>
          <T style={styles.badgeText}>
            {unreadCount > 99 ? '99+' : String(unreadCount)}
          </T>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * In-app banner that slides down when a new notification arrives.
 * Tap opens it; it hides by itself after a few seconds.
 */
export function NotificationBanner({ onOpen, topOffset = 0 }) {
  const { banner, dismissBanner } = useNotifications();
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!banner) {
      return undefined;
    }
    slide.setValue(0);
    Animated.spring(slide, {
      toValue: 1,
      useNativeDriver: true,
      friction: 8,
    }).start();
    const t = setTimeout(() => {
      Animated.timing(slide, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start(() => dismissBanner());
    }, 5500);
    return () => clearTimeout(t);
  }, [banner, slide, dismissBanner]);

  if (!banner) {
    return null;
  }
  const cat = String(banner.category ?? '');
  return (
    <Animated.View
      style={[
        styles.bannerWrap,
        {
          top: insets.top + topOffset + 6,
          opacity: slide,
          transform: [
            {
              translateY: slide.interpolate({
                inputRange: [0, 1],
                outputRange: [-24, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`New notification: ${banner.title}`}
        onPress={() => {
          dismissBanner();
          onOpen && onOpen(banner);
        }}
        style={styles.banner}
      >
        <View style={[styles.bannerIcon, { backgroundColor: AppColors.primarySoft }]}>
          <Icon
            name={NOTIF_ICONS[cat] || 'notifications-none'}
            size={20}
            color={notifColor(cat)}
          />
        </View>
        <Gap w={10} />
        <View style={styles.flex}>
          <T style={styles.bannerTitle} numberOfLines={1}>
            {String(banner.title ?? '')}
          </T>
          <T style={styles.bannerMsg} numberOfLines={2}>
            {String(banner.message ?? '')}
          </T>
          {banner.extraCount > 0 ? (
            <T style={styles.bannerMore}>{`+${banner.extraCount} more`}</T>
          ) : null}
        </View>
        <Pressable
          hitSlop={10}
          accessibilityLabel="Dismiss notification"
          onPress={dismissBanner}
        >
          <Icon name="close" size={18} color={AppColors.textSecondary} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bell: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 6,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: AppColors.dangerFg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: AppColors.white,
  },
  badgeText: { color: AppColors.white, fontSize: 10.5, fontWeight: '700' },
  bannerWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 50,
    elevation: 12,
  },
  banner: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: AppColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: AppColors.border,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 12,
  },
  bannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: { fontWeight: '700', fontSize: 13.5 },
  bannerMsg: { fontSize: 12.5, color: AppColors.textSecondary, marginTop: 2 },
  bannerMore: {
    fontSize: 11.5,
    color: AppColors.primaryDark,
    fontWeight: '600',
    marginTop: 3,
  },
});
