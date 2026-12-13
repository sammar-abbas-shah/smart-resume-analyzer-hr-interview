import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppColors } from '../theme/appTheme';
import T from './AppText';

/** const Center(child: Padding(padding: EdgeInsets.all(n), child: CircularProgressIndicator())) */
export function LoadingCenter({ padding = 32 }) {
  return (
    <View style={{ padding, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator size="large" color={AppColors.primary} />
    </View>
  );
}

/**
 * LinearProgressIndicator. `value` 0..1, or null/undefined for the indeterminate animation.
 */
export function LinearProgress({
  value,
  height = 4,
  color = AppColors.primary,
  backgroundColor = AppColors.progressTrack,
  radius = 0,
  style,
}) {
  const indeterminate = value == null;
  const anim = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!indeterminate) {
      return undefined;
    }
    const loop = Animated.loop(
      Animated.timing(anim, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [indeterminate, anim]);

  const clamped = Math.max(0, Math.min(1, Number(value) || 0));
  return (
    <View
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      style={[
        {
          height,
          backgroundColor,
          borderRadius: radius,
          overflow: 'hidden',
          alignSelf: 'stretch',
        },
        style,
      ]}
    >
      {indeterminate ? (
        <Animated.View
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            width: width * 0.4,
            backgroundColor: color,
            borderRadius: radius,
            transform: [
              {
                translateX: anim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-width * 0.4, width],
                }),
              },
            ],
          }}
        />
      ) : (
        <View
          style={{
            width: `${clamped * 100}%`,
            height: '100%',
            backgroundColor: color,
            borderRadius: radius,
          }}
        />
      )}
    </View>
  );
}

/* ---------------- ScaffoldMessenger.showSnackBar equivalent ---------------- */

const SnackbarContext = createContext({ showSnackBar: () => {} });

export function SnackbarProvider({ children }) {
  const insets = useSafeAreaInsets();
  const [snack, setSnack] = useState(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);

  const showSnackBar = useCallback(
    (message, options = {}) => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
      setSnack({
        message: String(message ?? ''),
        backgroundColor: options.backgroundColor,
      });
      opacity.setValue(0);
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }).start(() => setSnack(null));
      }, 4000);
    },
    [opacity],
  );

  useEffect(() => () => timer.current && clearTimeout(timer.current), []);

  const value = useMemo(() => ({ showSnackBar }), [showSnackBar]);

  return (
    <SnackbarContext.Provider value={value}>
      {children}
      {snack ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.snack,
            { bottom: insets.bottom + 72, opacity },
            snack.backgroundColor && { backgroundColor: snack.backgroundColor },
          ]}
        >
          <T style={styles.snackText}>{snack.message}</T>
        </Animated.View>
      ) : null}
    </SnackbarContext.Provider>
  );
}

export function useSnackbar() {
  return useContext(SnackbarContext);
}

const styles = StyleSheet.create({
  snack: {
    position: 'absolute',
    left: 12,
    right: 12,
    backgroundColor: '#2F312E',
    borderRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 14,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  snackText: { color: AppColors.white, fontSize: 14 },
});
