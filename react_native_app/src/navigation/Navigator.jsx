import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, BackHandler, Easing, StyleSheet, View } from 'react-native';
import { AppColors } from '../theme/appTheme';

/**
 * Minimal equivalent of Flutter's Navigator for MaterialPageRoute pushes:
 *   await Navigator.push(context, MaterialPageRoute(builder: ...))  ->  await nav.push(() => <Screen/>)
 *   Navigator.pop(context, result)                                    ->  nav.pop(result)
 *   Navigator.popUntil((r) => r.isFirst)                              ->  nav.popToTop()
 * The root ("home") stays mounted underneath, exactly like Flutter keeps the first route alive.
 * The Android back button pops the top route (and exits the app on the root route).
 */
const NavigatorContext = createContext(null);
const RouteContext = createContext({ canPop: false });

let routeSeq = 0;

function RouteView({ children }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [anim]);
  return (
    <Animated.View
      style={[
        styles.route,
        {
          opacity: anim,
          transform: [
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [40, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function NavigatorHost({ children }) {
  const [stack, setStack] = useState([]);
  const stackRef = useRef(stack);
  stackRef.current = stack;

  const push = useCallback(
    builder =>
      new Promise(resolve => {
        routeSeq += 1;
        const route = { key: `route_${routeSeq}`, builder, resolve };
        setStack(prev => [...prev, route]);
      }),
    [],
  );

  const pop = useCallback(result => {
    const current = stackRef.current;
    if (current.length === 0) {
      return;
    }
    const top = current[current.length - 1];
    setStack(current.slice(0, -1));
    top.resolve(result);
  }, []);

  const popToTop = useCallback(() => {
    const current = stackRef.current;
    setStack([]);
    current
      .slice()
      .reverse()
      .forEach(r => r.resolve(undefined));
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stackRef.current.length > 0) {
        pop(undefined);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [pop]);

  const value = useMemo(
    () => ({ push, pop, popToTop, depth: stack.length }),
    [push, pop, popToTop, stack.length],
  );

  return (
    <NavigatorContext.Provider value={value}>
      <View style={styles.flex}>
        <RouteContext.Provider value={{ canPop: false }}>
          {children}
        </RouteContext.Provider>
        {stack.map(route => (
          <RouteView key={route.key}>
            <RouteContext.Provider value={{ canPop: true }}>
              {route.builder()}
            </RouteContext.Provider>
          </RouteView>
        ))}
      </View>
    </NavigatorContext.Provider>
  );
}

export function useNavigator() {
  const ctx = useContext(NavigatorContext);
  if (!ctx) {
    throw new Error('useNavigator must be used inside <NavigatorHost>');
  }
  return ctx;
}

/** ModalRoute.of(context)?.canPop — used by the AppBar to show the back arrow */
export function useRoute() {
  return useContext(RouteContext);
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  route: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: AppColors.background,
  },
});
