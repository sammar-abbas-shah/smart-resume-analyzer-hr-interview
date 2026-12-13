import React, { useMemo, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, View } from 'react-native';
import { ApiConfig } from '../config/apiConfig';
import { AppColors, withAlpha } from '../theme/appTheme';
import T from './AppText';
import Icon from './Icon';
import { ElevatedButton, OutlinedButton, TextButton } from './Buttons';
import { CheckboxListTile, SwitchListTile, TextField } from './Inputs';
import { InputChip, Wrap } from './Chips';
import { AlertDialog } from './Dialogs';
import { Gap } from './Layout';

/**
 * Converted from flutter_app/lib/widgets/ui_components.dart
 */

/** Dart's num.toStringAsFixed(0) for possibly-null values */
export const fixed0 = v => {
  const n = Number(v ?? 0);
  return (Number.isFinite(n) ? n : 0).toFixed(0);
};

/** Dart's (x as List? ?? []).join(sep) */
export const joinList = (v, sep = ', ') =>
  Array.isArray(v) ? v.join(sep) : '';

/* ------------------------------- StatusBadge ------------------------------- */
export function StatusBadge({ label }) {
  const text = String(label ?? '');
  const lower = text.toLowerCase();
  let bg = AppColors.neutralBg;
  let fg = AppColors.neutralFg;
  if (
    (lower.includes('eligible') && !lower.includes('ineligible')) ||
    lower === 'open' ||
    lower === 'shortlisted' ||
    lower === 'selected' ||
    lower === 'approved' ||
    lower === 'completed' ||
    lower === 'clear'
  ) {
    bg = AppColors.successBg;
    fg = AppColors.successFg;
  } else if (
    lower.includes('pending') ||
    lower.includes('invited') ||
    lower.includes('scheduled') ||
    lower.includes('flagged') ||
    lower.includes('in progress')
  ) {
    bg = AppColors.warningBg;
    fg = AppColors.warningFg;
  } else if (
    lower.includes('reject') ||
    lower.includes('ineligible') ||
    lower === 'closed'
  ) {
    bg = AppColors.dangerBg;
    fg = AppColors.dangerFg;
  }
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <T style={[styles.badgeText, { color: fg }]}>{text}</T>
    </View>
  );
}

/* ------------------------------- MetricCard -------------------------------- */
export function MetricCard({ value, label, icon, highlight }) {
  return (
    <View
      style={[
        styles.metric,
        highlight
          ? { backgroundColor: AppColors.primarySoft, borderColor: '#BFE9D3' }
          : null,
      ]}
    >
      <Icon
        name={icon}
        size={18}
        color={highlight ? AppColors.primaryDark : AppColors.textPrimary}
      />
      <Gap h={6} />
      <T
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          styles.metricValue,
          { color: highlight ? AppColors.primaryDark : AppColors.textPrimary },
        ]}
      >
        {value}
      </T>
      <Gap h={2} />
      <T numberOfLines={1} ellipsizeMode="tail" style={styles.metricLabel}>
        {label}
      </T>
    </View>
  );
}

/* ---------------------------- MatchProgressRow ----------------------------- */
export function MatchProgressRow({ label, percentage }) {
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
  const isLow = clamped < 50;
  return (
    <View style={styles.matchRow}>
      <View style={styles.spaceBetween}>
        <T style={styles.matchLabel}>{label}</T>
        <T
          style={[
            styles.matchPct,
            { color: isLow ? AppColors.dangerFg : AppColors.primaryDark },
          ]}
        >
          {`${clamped.toFixed(0)}%`}
        </T>
      </View>
      <Gap h={6} />
      <View style={styles.matchTrack}>
        <View
          style={[
            styles.matchFill,
            {
              width: `${clamped}%`,
              backgroundColor: isLow ? AppColors.dangerFg : AppColors.primary,
            },
          ]}
        />
      </View>
    </View>
  );
}

/* -------------------------------- InfoBanner ------------------------------- */
export function InfoBanner({ text, tone = 'info' }) {
  let bg = AppColors.primarySoft;
  let fg = AppColors.primaryDark;
  let icon = 'verified';
  if (tone === 'warning') {
    bg = AppColors.warningBg;
    fg = AppColors.warningFg;
    icon = 'policy';
  } else if (tone === 'danger') {
    bg = AppColors.dangerBg;
    fg = AppColors.dangerFg;
    icon = 'error-outline';
  }
  return (
    <View style={[styles.banner, { backgroundColor: bg }]}>
      <Icon name={icon} size={18} color={fg} />
      <Gap w={10} />
      <T style={[styles.bannerText, { color: fg }]}>{String(text ?? '')}</T>
    </View>
  );
}

/* ------------------------------- KeyValueRow ------------------------------- */
export function KeyValueRow({ label, value }) {
  const v = value == null ? '' : String(value);
  return (
    <View style={styles.kv}>
      <T style={styles.kvLabel}>{label}</T>
      <T style={styles.kvValue}>{v.length === 0 ? '—' : v}</T>
    </View>
  );
}

/* ------------------------------- SectionCard ------------------------------- */
export function SectionCard({ title, children, padding = 16, style }) {
  return (
    <View style={[styles.section, { padding }, style]}>
      {title != null ? (
        <>
          <T style={styles.sectionTitle}>{title}</T>
          <Gap h={12} />
        </>
      ) : null}
      {children}
    </View>
  );
}

/* -------------------------- MultiSelectSkillsField ------------------------- */
export function MultiSelectSkillsField({
  label,
  options,
  selected,
  onChanged,
}) {
  const [open, setOpen] = useState(false);
  const [temp, setTemp] = useState([]);
  const [search, setSearch] = useState('');
  const [custom, setCustom] = useState('');

  const openPicker = () => {
    setTemp([...selected]);
    setSearch('');
    setCustom('');
    setOpen(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = Array.from(new Set([...options, ...temp])).sort();
    return q.length === 0 ? all : all.filter(s => s.toLowerCase().includes(q));
  }, [options, temp, search]);

  const toggle = (skill, val) => {
    setTemp(prev =>
      val
        ? prev.includes(skill)
          ? prev
          : [...prev, skill]
        : prev.filter(s => s !== skill),
    );
  };

  return (
    <View style={styles.msf}>
      <T style={styles.msfLabel}>{label}</T>
      <Gap h={6} />
      <Pressable onPress={openPicker} style={styles.msfBox}>
        <T
          style={[
            styles.msfBoxText,
            {
              color:
                selected.length === 0 ? AppColors.hint : AppColors.textPrimary,
            },
          ]}
        >
          {selected.length === 0
            ? 'Tap to select multiple skills...'
            : `${selected.length} skill(s) selected`}
        </T>
        <Icon
          name="arrow-drop-down"
          size={24}
          color={AppColors.textSecondary}
        />
      </Pressable>
      {selected.length > 0 ? (
        <>
          <Gap h={8} />
          <Wrap spacing={6} runSpacing={6}>
            {selected.map(s => (
              <InputChip
                key={s}
                label={s}
                onDeleted={() => onChanged(selected.filter(x => x !== s))}
              />
            ))}
          </Wrap>
        </>
      ) : null}

      <AlertDialog
        visible={open}
        onDismiss={() => setOpen(false)}
        title={`Select ${label} (${temp.length} selected)`}
        actions={
          <>
            <TextButton label="Cancel" onPress={() => setOpen(false)} />
            <Gap w={8} />
            <ElevatedButton
              label="Done"
              style={{ width: 110 }}
              onPress={() => {
                setOpen(false);
                onChanged([...temp]);
              }}
            />
          </>
        }
      >
        <View style={styles.msfDialogBody}>
          <TextField
            value={search}
            onChangeText={setSearch}
            hint="Search skills..."
            prefixIcon="search"
          />
          <Gap h={8} />
          <View style={styles.row}>
            <TextField
              value={custom}
              onChangeText={setCustom}
              hint="Add custom skill..."
              style={styles.flex}
            />
            <Gap w={8} />
            <OutlinedButton
              label="Add"
              style={{ width: 72 }}
              onPress={() => {
                const v = custom.trim();
                if (v.length > 0) {
                  setTemp(prev => (prev.includes(v) ? prev : [...prev, v]));
                  setCustom('');
                }
              }}
            />
          </View>
          <Gap h={8} />
          <FlatList
            style={styles.flex}
            data={filtered}
            keyExtractor={item => item}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <CheckboxListTile
                title={item}
                value={temp.includes(item)}
                onChange={val => toggle(item, val)}
              />
            )}
          />
        </View>
      </AlertDialog>
    </View>
  );
}

/* ----------------------------- Brand / Company ----------------------------- */

/** Parses a hex color string like '#137A4D' safely (fallback AppColors.primary). */
export function parseBrandColor(hex, fallback = AppColors.primary) {
  if (!hex) {
    return fallback;
  }
  const clean = String(hex).replace(/#/g, '').trim();
  if (clean.length === 6 && /^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean}`;
  }
  return fallback;
}

/** Displays a company's logo image (when PNG/JPG/WEBP) or styled brand-color monogram avatar. */
export function CompanyLogoAvatar({
  companyName = '',
  logoUrl = '',
  brandColor = '#2EB67D',
  size = 40,
}) {
  const [failed, setFailed] = useState(false);
  const color = parseBrandColor(brandColor);
  const url = String(logoUrl ?? '');

  const initials = (() => {
    const parts = String(companyName ?? '')
      .trim()
      .split(/\s+/)
      .filter(p => p.length > 0);
    if (parts.length === 0) {
      return 'CO';
    }
    if (parts.length === 1) {
      return parts[0].substring(0, parts[0].length >= 2 ? 2 : 1).toUpperCase();
    }
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  })();

  const isRaster =
    url.length > 0 &&
    (url.endsWith('.png') ||
      url.endsWith('.jpg') ||
      url.endsWith('.jpeg') ||
      url.endsWith('.webp'));

  if (isRaster && !failed) {
    const fullUrl = url.startsWith('http') ? url : `${ApiConfig.baseUrl}${url}`;
    return (
      <Image
        source={{ uri: fullUrl }}
        onError={() => setFailed(true)}
        style={{ width: size, height: size, borderRadius: size * 0.25 }}
        resizeMode="cover"
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.25,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <T
        style={{
          color: AppColors.white,
          fontWeight: '700',
          fontSize: size * 0.36,
        }}
      >
        {initials}
      </T>
    </View>
  );
}

/* ----------------------- RequirementFulfillmentCard ------------------------ */
/** Dedicated Analyzer #2 card: displays whether the applicant fulfills company job requirements. */
export function RequirementFulfillmentCard({ fulfillment }) {
  const verdict = String(
    fulfillment?.fulfillment_verdict ?? 'DOES_NOT_FULFILL',
  );
  const fulfills = fulfillment?.fulfills_requirements === true;
  const passedCount = fulfillment?.mandatory_passed ?? 0;
  const totalCount = fulfillment?.mandatory_total ?? 0;
  const summary = String(fulfillment?.summary ?? '');
  const passedChecks = Array.isArray(fulfillment?.passed_checks)
    ? fulfillment.passed_checks
    : [];
  const failedChecks = Array.isArray(fulfillment?.failed_checks)
    ? fulfillment.failed_checks
    : [];
  const reviewFlags = Array.isArray(fulfillment?.review_flags)
    ? fulfillment.review_flags
    : [];
  const pending = verdict === 'PENDING_HR_VERIFICATION';

  const badgeColor = fulfills
    ? AppColors.primaryDark
    : pending
    ? AppColors.warningFg
    : AppColors.dangerFg;
  const badgeBg = fulfills
    ? AppColors.primarySoft
    : pending
    ? AppColors.warningBg
    : AppColors.dangerBg;
  const badgeLabel = fulfills
    ? `Fulfills Company Requirements (${passedCount}/${totalCount})`
    : pending
    ? `Needs HR Policy Verification (${passedCount}/${totalCount})`
    : `Does Not Fulfill Requirements (${passedCount}/${totalCount})`;

  const line = (c, i, iconName, iconColor, textColor, size, mb) => (
    <View key={i} style={[styles.checkLine, { marginBottom: mb }]}>
      <Icon name={iconName} color={iconColor} size={17} />
      <Gap w={8} />
      <T
        style={{ flex: 1, fontSize: size, color: textColor }}
      >{`${c?.criterion}: ${c?.detail}`}</T>
    </View>
  );

  return (
    <View style={styles.rfCard}>
      <View style={styles.row}>
        <Icon name="verified-user" color={AppColors.primaryDark} size={20} />
        <Gap w={8} />
        <T style={styles.rfTitle}>Company Requirement Fulfillment Analyzer</T>
        <View style={[styles.rfBadge, { backgroundColor: badgeBg }]}>
          <T style={{ color: badgeColor, fontWeight: '700', fontSize: 11 }}>
            {badgeLabel}
          </T>
        </View>
      </View>
      {summary.length > 0 ? (
        <>
          <Gap h={8} />
          <T style={styles.rfSummary}>{summary}</T>
        </>
      ) : null}
      <Gap h={10} />
      {passedChecks.map((c, i) =>
        line(
          c,
          `p${i}`,
          'check-circle',
          AppColors.primary,
          AppColors.textPrimary,
          12.5,
          6,
        ),
      )}
      {failedChecks.map((c, i) =>
        line(
          c,
          `f${i}`,
          'cancel',
          AppColors.dangerFg,
          AppColors.dangerFg,
          12.5,
          6,
        ),
      )}
      {reviewFlags.map((f, i) =>
        line(
          f,
          `r${i}`,
          'info-outline',
          AppColors.warningFg,
          AppColors.warningFg,
          12,
          4,
        ),
      )}
    </View>
  );
}

/* ------------------------- NotificationCenterPanel ------------------------- */
export const NOTIF_ICONS = {
  cv_accepted: 'check-circle-outline',
  cv_rejected: 'cancel',
  cv_pending: 'hourglass-empty',
  interview_reminder: 'alarm',
  interview_invitation: 'event',
  interview_decision: 'how-to-reg',
  matching_job_alert: 'outlined-flag',
  new_job: 'work-outline',
  new_application: 'person-add',
  manual_audit: 'fact-check',
  correction_request: 'edit',
  interview_completed: 'assignment-turned-in',
  account_security: 'lock',
};

export function notifColor(category) {
  switch (category) {
    case 'cv_accepted':
    case 'matching_job_alert':
    case 'interview_completed':
    case 'interview_invitation':
    case 'new_application':
      return AppColors.primaryDark;
    case 'cv_rejected':
      return AppColors.dangerFg;
    case 'interview_reminder':
    case 'manual_audit':
    case 'cv_pending':
    case 'correction_request':
    case 'account_security':
      return AppColors.warningFg;
    default:
      return AppColors.primary;
  }
}

/**
 * Shared Notification Center panel for BOTH HR and Jobseeker Dashboards.
 * Optionally renders the Jobseeker CV-Matching Job Alert Flag toggle.
 */
export function NotificationCenterPanel({
  notifications,
  unreadCount,
  showMatchAlertToggle = false,
  matchAlertEnabled = true,
  matchAlertMinScore = 60,
  onToggleMatchAlert,
  onMarkAllRead,
  onMarkOneRead,
}) {
  return (
    <View style={styles.section}>
      <View style={styles.row}>
        <Icon
          name="notifications-active"
          color={AppColors.primaryDark}
          size={20}
        />
        <Gap w={8} />
        <T style={styles.notifTitle}>Notifications</T>
        {unreadCount > 0 ? (
          <View style={styles.unreadPill}>
            <T style={styles.unreadPillText}>{`${unreadCount} unread`}</T>
          </View>
        ) : null}
        {unreadCount > 0 && onMarkAllRead ? (
          <>
            <Gap w={6} />
            <TextButton
              compact
              label="Mark all read"
              textStyle={{ fontSize: 12 }}
              onPress={onMarkAllRead}
            />
          </>
        ) : null}
      </View>
      {showMatchAlertToggle ? (
        <>
          <Gap h={8} />
          <View
            style={[
              styles.alertToggle,
              {
                backgroundColor: matchAlertEnabled
                  ? AppColors.primarySoft
                  : AppColors.background,
              },
            ]}
          >
            <SwitchListTile
              dense
              secondary={
                <Icon
                  name="flag"
                  size={24}
                  color={
                    matchAlertEnabled
                      ? AppColors.primaryDark
                      : AppColors.textSecondary
                  }
                />
              }
              title="CV-Matching Job Alert Flag"
              titleStyle={{ fontWeight: '700', fontSize: 13 }}
              subtitle={
                <T style={{ fontSize: 11.5, color: AppColors.textSecondary }}>
                  {matchAlertEnabled
                    ? `ON — Notify me automatically when a new job matches ${fixed0(
                        matchAlertMinScore,
                      )}%+ of my CV.`
                    : 'OFF — Turn on to get notified when new jobs match your CV.'}
                </T>
              }
              value={matchAlertEnabled}
              onChange={onToggleMatchAlert}
            />
          </View>
        </>
      ) : null}
      <Gap h={10} />
      {notifications.length === 0 ? (
        <T style={{ color: AppColors.textSecondary, fontSize: 13 }}>
          No notifications yet.
        </T>
      ) : (
        notifications.slice(0, 6).map((n, idx) => {
          const isRead = n.is_read === true;
          const cat = String(n.category ?? '');
          const col = notifColor(cat);
          const canTap = !isRead && onMarkOneRead && Number.isInteger(n.id);
          return (
            <Pressable
              key={n.id ?? idx}
              onPress={canTap ? () => onMarkOneRead(n.id) : undefined}
              style={[
                styles.notifItem,
                {
                  backgroundColor: isRead
                    ? AppColors.background
                    : withAlpha(AppColors.primarySoft, 0.45),
                },
              ]}
            >
              <Icon
                name={NOTIF_ICONS[cat] || 'notifications-none'}
                size={18}
                color={col}
              />
              <Gap w={10} />
              <View style={styles.flex}>
                <View style={styles.row}>
                  <T
                    style={{
                      flex: 1,
                      fontWeight: isRead ? '600' : '700',
                      fontSize: 13,
                    }}
                  >
                    {String(n.title ?? '')}
                  </T>
                  {!isRead ? <View style={styles.unreadDot} /> : null}
                </View>
                <Gap h={2} />
                <T style={{ fontSize: 12, color: AppColors.textSecondary }}>
                  {String(n.message ?? '')}
                </T>
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  spaceBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    alignSelf: 'flex-start',
  },
  badgeText: { fontSize: 12, fontWeight: '600' },
  metric: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: AppColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: AppColors.border,
    justifyContent: 'center',
  },
  metricValue: { fontSize: 22, fontWeight: '700' },
  metricLabel: { fontSize: 12, color: AppColors.textSecondary },
  matchRow: { paddingVertical: 6, alignSelf: 'stretch' },
  matchLabel: { fontWeight: '600', fontSize: 13.5 },
  matchPct: { fontWeight: '700', fontSize: 13.5 },
  matchTrack: {
    height: 7,
    borderRadius: 6,
    backgroundColor: AppColors.progressTrack,
    overflow: 'hidden',
  },
  matchFill: { height: '100%', borderRadius: 6 },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: 10,
    alignSelf: 'stretch',
  },
  bannerText: { flex: 1, fontSize: 13, lineHeight: 13 * 1.35 },
  kv: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 0.8,
    borderBottomColor: AppColors.border,
    alignSelf: 'stretch',
  },
  kvLabel: { flex: 4, color: AppColors.textSecondary, fontSize: 13.5 },
  kvValue: {
    flex: 6,
    textAlign: 'right',
    color: AppColors.textPrimary,
    fontWeight: '600',
    fontSize: 13.5,
  },
  section: {
    alignSelf: 'stretch',
    backgroundColor: AppColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: AppColors.border,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: AppColors.textPrimary,
  },
  msf: { marginBottom: 12, alignSelf: 'stretch' },
  msfLabel: { fontWeight: '600', fontSize: 13 },
  msfBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: AppColors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppColors.inputBorder,
  },
  msfBoxText: { flex: 1, fontSize: 14 },
  msfDialogBody: { height: 400 },
  checkLine: { flexDirection: 'row', alignItems: 'flex-start' },
  rfCard: {
    alignSelf: 'stretch',
    padding: 14,
    backgroundColor: AppColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  rfTitle: {
    flex: 1,
    fontWeight: '700',
    fontSize: 14,
    color: AppColors.textPrimary,
  },
  rfBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    maxWidth: '45%',
  },
  rfSummary: { fontSize: 12.5, color: AppColors.textSecondary },
  notifTitle: { flex: 1, fontWeight: '700', fontSize: 15.5 },
  unreadPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    backgroundColor: AppColors.primarySoft,
    borderRadius: 20,
  },
  unreadPillText: {
    color: AppColors.primaryDark,
    fontWeight: '700',
    fontSize: 11.5,
  },
  alertToggle: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppColors.border,
    overflow: 'hidden',
  },
  notifItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: AppColors.primary,
  },
});
