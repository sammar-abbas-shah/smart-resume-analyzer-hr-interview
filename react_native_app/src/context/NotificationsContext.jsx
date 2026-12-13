import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { ApiService } from '../services/apiService';

/**
 * In-app notifications for both workspaces.
 *  - Polls the small /unread-count endpoint while the app is open (and right away when it
 *    comes back to the foreground), so the bell badge stays current.
 *  - When a notification arrives that is newer than the last one seen, it loads the list and
 *    raises an in-app banner for it.
 *  - Exposes markRead / markAllRead so every screen that shows notifications stays in step.
 */
const POLL_MS = 15000;

const NotificationsContext = createContext({
  items: [],
  unreadCount: 0,
  loading: false,
  banner: null,
  refresh: async () => {},
  markRead: async () => {},
  markAllRead: async () => {},
  dismissBanner: () => {},
  subscribe: () => () => {},
});

export function NotificationsProvider({ children }) {
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState(null);
  const latestSeenId = useRef(null); // null until the first load, so old notifications never pop up
  const listeners = useRef(new Set());
  const busy = useRef(false);

  const notifyListeners = useCallback(() => {
    listeners.current.forEach(fn => {
      try {
        fn();
      } catch (_) {
        // a screen's refresh failing must not stop the others
      }
    });
  }, []);

  const loadList = useCallback(async () => {
    const res = await ApiService.get('/api/notifications?limit=100');
    const list = Array.isArray(res.notifications) ? res.notifications : [];
    setItems(list);
    setUnreadCount(Number(res.unread_count ?? 0));
    return list;
  }, []);

  const refresh = useCallback(async () => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    try {
      const count = await ApiService.get('/api/notifications/unread-count');
      const latestId = Number(count.latest_id ?? 0);
      setUnreadCount(Number(count.unread_count ?? 0));
      if (latestSeenId.current === null) {
        setLoading(true);
        await loadList();
        latestSeenId.current = latestId;
        return;
      }
      if (latestId > latestSeenId.current) {
        const previous = latestSeenId.current;
        const list = await loadList();
        latestSeenId.current = latestId;
        const fresh = list.filter(n => Number(n.id) > previous && !n.is_read);
        if (fresh.length > 0) {
          setBanner({ ...fresh[0], extraCount: fresh.length - 1, key: Date.now() });
        }
        notifyListeners();
      }
    } catch (_) {
      // offline or signed out: keep what we have and try again on the next tick
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [loadList, notifyListeners]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, POLL_MS);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [refresh]);

  const markRead = useCallback(
    async id => {
      setItems(prev =>
        prev.map(n => (n.id === id ? { ...n, is_read: true } : n)),
      );
      setUnreadCount(c => Math.max(0, c - 1));
      try {
        await ApiService.post(`/api/notifications/${id}/read`, {});
      } finally {
        await loadList().catch(() => {});
        notifyListeners();
      }
    },
    [loadList, notifyListeners],
  );

  const markAllRead = useCallback(async () => {
    setItems(prev => prev.map(n => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await ApiService.post('/api/notifications/read-all', {});
    } finally {
      await loadList().catch(() => {});
      notifyListeners();
    }
  }, [loadList, notifyListeners]);

  const dismissBanner = useCallback(() => setBanner(null), []);

  /** Lets a screen (e.g. a dashboard) reload itself when notifications change. */
  const subscribe = useCallback(fn => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);

  const value = useMemo(
    () => ({
      items,
      unreadCount,
      loading,
      banner,
      refresh,
      markRead,
      markAllRead,
      dismissBanner,
      subscribe,
    }),
    [
      items,
      unreadCount,
      loading,
      banner,
      refresh,
      markRead,
      markAllRead,
      dismissBanner,
      subscribe,
    ],
  );

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationsContext);
}

/** Where tapping a notification takes the user, per workspace. */
export function notificationTarget(category, isHr) {
  const c = String(category ?? '');
  if (isHr) {
    if (c === 'interview_completed') {
      return 'interview_results';
    }
    if (c === 'manual_audit') {
      return 'manual_audit';
    }
    if (c === 'correction_request') {
      return 'pending_review';
    }
    if (c === 'new_application') {
      return 'all_applicants';
    }
    return null;
  }
  if (c === 'interview_invitation' || c === 'interview_reminder') {
    return 'ai_interview';
  }
  if (c === 'interview_completed' || c === 'interview_decision') {
    return 'interview_history';
  }
  if (c === 'new_job' || c === 'matching_job_alert') {
    return 'browse_jobs';
  }
  if (c.startsWith('cv_')) {
    return 'my_applications';
  }
  return null;
}
