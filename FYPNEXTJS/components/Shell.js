import Link from "next/link";
import { useRouter } from "next/router";
import { useRef } from "react";
import {
  Home,
  BriefcaseBusiness,
  SquarePlus,
  Users,
  ClipboardCheck,
  BadgeCheck,
  CircleX,
  Clock,
  Gavel,
  MessagesSquare,
  ChartColumn,
  Settings,
  LogOut,
  Upload,
  Contact,
  History,
  Menu,
  X,
} from "lucide-react";
import { navigation } from "../lib/navigation";
import { api, useAction } from "../lib/client";
import { Brand, Logo, Notice } from "./ui";
import NotificationBell from "./NotificationBell";
import { NotificationsProvider } from "../lib/notifications";
const icons = {
  dashboard: Home,
  "post-job": SquarePlus,
  "manage-jobs": BriefcaseBusiness,
  "browse-jobs": BriefcaseBusiness,
  "all-applicants": Users,
  "cv-analyzer": ClipboardCheck,
  "eligible-cvs": BadgeCheck,
  "rejected-cvs": CircleX,
  "pending-review": Clock,
  "manual-audit": Gavel,
  "ai-interviews": MessagesSquare,
  "interview-results": ChartColumn,
  "upload-cv": Upload,
  "ai-interview": MessagesSquare,
  "interview-history": History,
  profile: Contact,
  settings: Settings,
};
export default function Shell({ user, screen, title, children }) {
  const router = useRouter(),
    dialog = useRef(null),
    action = useAction(),
    role = user.role,
    nav = navigation[role],
    prefix = "/" + role + "/";
  const shortcuts =
    role === "hr"
      ? ["dashboard", "manage-jobs", "cv-analyzer", "settings"]
      : ["dashboard", "browse-jobs", "ai-interview", "profile"];
  const logout = () =>
    action.run(async () => {
      await api("session/logout", "POST");
      await router.replace("/");
    });
  const menu = (
    <>
      <div className="person">
        <span className="avatar">{user.full_name.slice(0, 1)}</span>
        <div>
          <strong>{user.full_name}</strong>
          <small>{role === "hr" ? "HR / Recruiter" : "Jobseeker"}</small>
        </div>
      </div>
      <nav aria-label="Workspace">
        {nav.map(([key, label, section], i) => {
          const Icon = icons[key] || ClipboardCheck;
          return (
            <div key={key}>
              {nav[i - 1]?.[2] !== section && <h3>{section}</h3>}
              <Link
                aria-current={key === screen ? "page" : undefined}
                href={prefix + key}
                onClick={() => dialog.current?.close()}
              >
                <Icon size={18} />
                {label}
              </Link>
            </div>
          );
        })}
      </nav>
      <button className="logout" onClick={logout}>
        <LogOut size={16} />
        Sign out
      </button>
      <Notice state={action} />
    </>
  );
  return (
    <NotificationsProvider key={user.id}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <button
          className="menubtn"
          aria-label="Open navigation"
          onClick={() => dialog.current.showModal()}
        >
          <Menu />
        </button>
        {role === "hr" && user.company_name ? (
          <span className="brand">
            <Logo url={user.company_logo_url} name={user.company_name} />
            {user.company_name}
            <small>Smart Resume Analyzer</small>
          </span>
        ) : (
          <Brand />
        )}
        <div className="top-actions">
          <span className="topuser">{user.full_name}</span>
          <NotificationBell hr={role === "hr"} />
        </div>
      </header>
      <aside className="sidebar">{menu}</aside>
      <dialog ref={dialog} className="drawer">
        <button
          className="right"
          aria-label="Close navigation"
          onClick={() => dialog.current.close()}
        >
          <X />
        </button>
        {menu}
      </dialog>
      <main id="main" className="workspace">
        <div className="content">
          <h1>{title}</h1>
          {children}
        </div>
      </main>
      <nav className="bottomnav" aria-label="Quick navigation">
        {shortcuts.map((k, i) => {
          const Icon = icons[k];
          return (
            <Link
              key={k}
              href={prefix + k}
              aria-current={screen === k ? "page" : undefined}
            >
              <Icon size={20} />
              {
                [
                  "Home",
                  "Jobs",
                  role === "hr" ? "Candidates" : "Interview",
                  "Profile",
                ][i]
              }
            </Link>
          );
        })}
      </nav>
    </NotificationsProvider>
  );
}
