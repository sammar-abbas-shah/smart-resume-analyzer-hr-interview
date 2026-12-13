import { createContext, useContext, useEffect } from "react";
import { api, useData } from "./client";

const NotificationsContext = createContext(null);

export function NotificationsProvider({ children }) {
  const resource = useData("notifications");
  const { refresh } = resource;
  useEffect(() => {
    const refreshVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const timer = window.setInterval(refreshVisible, 15_000);
    document.addEventListener("visibilitychange", refreshVisible);
    window.addEventListener("focus", refreshVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
      window.removeEventListener("focus", refreshVisible);
    };
  }, [refresh]);
  return (
    <NotificationsContext.Provider value={resource}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationsContext);
}

export function markNotifications(id) {
  return api("notifications/" + (id == null ? "read-all" : id + "/read"), "POST", {});
}

export function notificationDestination(item, hr) {
  if (item.related_interview_id) {
    return {
      href: (hr ? "/hr/interview-results" : "/jobseeker/ai-interview") +
        "?interview=" + item.related_interview_id,
      label: "View interview",
    };
  }
  if (item.related_application_id) {
    return {
      href: (hr ? "/hr" : "/jobseeker") + "/report?id=" + item.related_application_id,
      label: "View application",
    };
  }
  if (!hr && item.related_job_id) {
    return { href: "/jobseeker/upload-cv?job=" + item.related_job_id, label: "View job" };
  }
  return null;
}
