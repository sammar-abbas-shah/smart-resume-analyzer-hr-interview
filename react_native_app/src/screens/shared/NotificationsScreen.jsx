import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  notificationTarget,
  useNotifications,
} from '../../context/NotificationsContext';
import { AppColors, withAlpha } from '../../theme/appTheme';
import T from '../../components/AppText';
import Icon from '../../components/Icon';
import { TextButton } from '../../components/Buttons';
import { LoadingCenter } from '../../components/Feedback';
import { Gap } from '../../components/Layout';
import { NOTIF_ICONS, SectionCard, notifColor } from '../../components/ui';

function timeAgo(iso) {
  const t = Date.parse(String(iso ?? ''));
  if (Number.isNaN(t)) {
    return '';
  }
  const sec = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (sec < 60) {
    return 'Just now';
  }
  const min = Math.round(sec / 60);
  if (min < 60) {
    return `${min} min ago`;
  }
  const hr = Math.round(min / 60);
  if (hr < 24) {
    return `${hr} h ago`;
  }
  const d = Math.round(hr / 24);
  if (d < 7) {
    return `${d} d ago`;
  }
  return new Date(t).toLocaleDateString();
}

/** Full list of in-app notifications for HR and jobseekers. */
export default function NotificationsScreen({ isHr, onNavigate }) {
  const { items, unreadCount, loading, refresh, markRead, markAllRead } =
    useNotifications();
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    refresh();
  }, [refresh]);

  const shown = filter === 'unread' ? items.filter(n => !n.is_read) : items;

  const open = n => {
    if (!n.is_read && Number.isInteger(n.id)) {
      markRead(n.id);
    }
    const target = notificationTarget(n.category, isHr);
    if (target && onNavigate) {
      onNavigate(target);
    }
  };

  return (
    <View>
      <View style={styles.header}>
        <View style={styles.flex}>
          <T style={styles.h23}>Notifications</T>
          <T style={styles.muted}>
            {unreadCount > 0
              ? `${unreadCount} unread`
              : 'You are all caught up.'}
          </T>
        </View>
        {unreadCount > 0 ? (
          <TextButton label="Mark all read" onPress={markAllRead} />
        ) : null}
      </View>
      <Gap h={12} />
      <View style={styles.tabs}>
        {[
          ['all', `All (${items.length})`],
          ['unread', `Unread (${unreadCount})`],
        ].map(([key, label]) => {
          const active = filter === key;
          return (
            <Pressable
              key={key}
              onPress={() => setFilter(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.tab, active && styles.tabActive]}
            >
              <T
                style={[
                  styles.tabText,
                  active && { color: AppColors.white, fontWeight: '700' },
                ]}
              >
                {label}
              </T>
            </Pressable>
          );
        })}
      </View>
      <Gap h={12} />
      {loading && items.length === 0 ? (
        <LoadingCenter padding={32} />
      ) : shown.length === 0 ? (
        <SectionCard>
          <View style={styles.empty}>
            <Icon
              name="notifications-none"
              size={34}
              color={AppColors.textSecondary}
            />
            <Gap h={8} />
            <T style={styles.muted}>
              {filter === 'unread'
                ? 'No unread notifications.'
                : isHr
                ? 'New applications, finished interviews and correction requests will appear here.'
                : 'Interview invitations, application updates and job alerts will appear here.'}
            </T>
          </View>
        </SectionCard>
      ) : (
        <SectionCard padding={6}>
          {shown.map((n, idx) => {
            const cat = String(n.category ?? '');
            const unread = !n.is_read;
            const target = notificationTarget(cat, isHr);
            return (
              <Pressable
                key={n.id ?? idx}
                onPress={() => open(n)}
                accessibilityRole="button"
                accessibilityHint={
                  target ? 'Opens the related page' : 'Marks it as read'
                }
                style={[
                  styles.item,
                  unread && {
                    backgroundColor: withAlpha(AppColors.primarySoft, 0.6),
                  },
                  idx < shown.length - 1 && styles.itemBorder,
                ]}
              >
                <View style={styles.iconWrap}>
                  <Icon
                    name={NOTIF_ICONS[cat] || 'notifications-none'}
                    size={20}
                    color={notifColor(cat)}
                  />
                </View>
                <Gap w={12} />
                <View style={styles.flex}>
                  <View style={styles.row}>
                    <T
                      style={[
                        styles.title,
                        { fontWeight: unread ? '700' : '600' },
                      ]}
                    >
                      {String(n.title ?? '')}
                    </T>
                    {unread ? <View style={styles.dot} /> : null}
                  </View>
                  <Gap h={3} />
                  <T style={styles.message}>{String(n.message ?? '')}</T>
                  <Gap h={4} />
                  <T style={styles.time}>{timeAgo(n.created_at)}</T>
                </View>
                {target ? (
                  <Icon
                    name="chevron-right"
                    size={20}
                    color={AppColors.textSecondary}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </SectionCard>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center' },
  h23: { fontSize: 23, fontWeight: '700' },
  muted: { color: AppColors.textSecondary, fontSize: 13 },
  tabs: { flexDirection: 'row' },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
    marginRight: 8,
  },
  tabActive: {
    backgroundColor: AppColors.primary,
    borderColor: AppColors.primary,
  },
  tabText: { fontSize: 13, color: AppColors.textPrimary },
  empty: { alignItems: 'center', paddingVertical: 18 },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: 10,
  },
  itemBorder: { borderBottomWidth: 1, borderBottomColor: AppColors.border },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: AppColors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontSize: 14 },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: AppColors.primary,
    marginLeft: 8,
  },
  message: { fontSize: 13, color: AppColors.textSecondary, lineHeight: 18 },
  time: { fontSize: 11.5, color: AppColors.textSecondary },
});
