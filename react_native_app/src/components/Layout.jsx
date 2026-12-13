import React, { createContext, useContext, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppColors } from '../theme/appTheme';
import T from './AppText';

/** SizedBox(height/width) */
export function Gap({ h = 0, w = 0 }) {
  return <View style={{ height: h, width: w }} />;
}

/** Divider(height: 1, color: AppColors.border) */
export function Divider({ color = AppColors.border }) {
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth * 2,
        backgroundColor: color,
        alignSelf: 'stretch',
      }}
    />
  );
}

/** CircleAvatar (default radius 20) */
export function CircleAvatar({
  radius = 20,
  backgroundColor = AppColors.primarySoft,
  children,
}) {
  return (
    <View
      style={{
        width: radius * 2,
        height: radius * 2,
        borderRadius: radius,
        backgroundColor,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children}
    </View>
  );
}

/**
 * Material ListTile (contentPadding: EdgeInsets.zero in every Flutter usage).
 * title / subtitle may be strings or nodes.
 */
export function ListTile({
  leading,
  title,
  subtitle,
  trailing,
  onPress,
  titleStyle,
  subtitleStyle,
}) {
  const content = (
    <View style={[styles.tile, { minHeight: subtitle ? 64 : 48 }]}>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.flex}>
        {typeof title === 'string' ? (
          <T style={[styles.title, titleStyle]}>{title}</T>
        ) : (
          title
        )}
        {subtitle != null ? (
          typeof subtitle === 'string' ? (
            <T style={[styles.subtitle, subtitleStyle]}>{subtitle}</T>
          ) : (
            subtitle
          )
        ) : null}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
  );
  if (!onPress) {
    return content;
  }
  return (
    <Pressable onPress={onPress} android_ripple={{ color: 'rgba(0,0,0,0.05)' }}>
      {content}
    </Pressable>
  );
}

/**
 * GridView.count(crossAxisCount, mainAxisSpacing, crossAxisSpacing, childAspectRatio, shrinkWrap)
 * `columns` may be a function of the available width (LayoutBuilder in Flutter).
 */
export function GridCount({
  columns,
  spacing = 12,
  runSpacing = 12,
  aspectRatio = 1,
  children,
}) {
  const contentWidth = useContext(ContentWidthContext);
  const [measured, setWidth] = useState(0);
  const width = measured > 0 ? measured : contentWidth;
  const items = React.Children.toArray(children).filter(Boolean);
  const cols = typeof columns === 'function' ? columns(width) : columns;
  const ratio =
    typeof aspectRatio === 'function' ? aspectRatio(width) : aspectRatio;
  const itemW = width > 0 ? (width - spacing * (cols - 1)) / cols : 0;
  return (
    <View
      style={styles.grid}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0
        ? items.map((child, i) => (
            <View
              key={child.key ?? i}
              style={{
                width: itemW,
                height: itemW / ratio,
                marginRight: (i + 1) % cols === 0 ? 0 : spacing,
                marginBottom:
                  i < items.length - (items.length % cols || cols)
                    ? runSpacing
                    : 0,
              }}
            >
              {child}
            </View>
          ))
        : null}
    </View>
  );
}

/** Width available to the page body (LayoutBuilder constraints.maxWidth in Flutter). */
export const ContentWidthContext = createContext(360);
export const useContentWidth = () => useContext(ContentWidthContext);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tile: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  leading: { marginRight: 16 },
  trailing: { marginLeft: 16 },
  title: { fontSize: 16, color: AppColors.textPrimary },
  subtitle: { fontSize: 14, color: AppColors.textSecondary, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'stretch' },
});
