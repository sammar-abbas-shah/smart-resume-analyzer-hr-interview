import { Bell, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useRouter } from "next/router";
import { useAction } from "../lib/client";
import { markNotifications, notificationDestination, useNotifications } from "../lib/notifications";
import { Load, Notice } from "./ui";

export default function NotificationBell({ hr }) {
  const dialog = useRef(null);
  const headingId = useId();
  const dialogId = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const resource = useNotifications();
  const action = useAction();
  const unread = resource.data?.unread_count ?? 0;

  function mark(id) {
    action.run(async () => {
      await markNotifications(id);
      resource.refresh();
    });
  }

  function follow(item, destination) {
    action.run(async () => {
      if (!item.is_read) {
        await markNotifications(item.id);
        resource.refresh();
      }
      dialog.current?.close();
      await router.push(destination.href);
    });
  }

  return (
    <>
      <button
        type="button"
        className="notification-trigger"
        aria-label={unread ? "Notifications, " + unread + " unread" : "Notifications"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={dialogId}
        onClick={() => {
          resource.refresh();
          dialog.current.showModal();
          setOpen(true);
        }}
      >
        <Bell size={20} aria-hidden="true" />
        {unread > 0 && <span className="notification-count" aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
      </button>
      <dialog
        ref={dialog}
        id={dialogId}
        aria-labelledby={headingId}
        className="notification-dialog"
        onClose={() => setOpen(false)}
      >
        <div className="notification-heading">
          <div>
            <h2 id={headingId}>Notifications</h2>
            <small>{unread ? unread + " unread" : "You're all caught up"}</small>
          </div>
          <button type="button" aria-label="Close notifications" onClick={() => dialog.current.close()}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <Load resource={resource}>
          {({ notifications }) => (
            <>
              {unread > 0 && (
                <button type="button" disabled={action.busy} onClick={() => mark()}>
                  Mark all as read
                </button>
              )}
              <Notice state={action} />
              {notifications.length ? (
                <div className="notification-list">
                  {notifications.map((item) => {
                    const destination = notificationDestination(item, hr);
                    return (
                      <article key={item.id} className="notification-item" data-unread={!item.is_read}>
                        <strong>{item.title}</strong>
                        {!item.is_read && <small className="notification-unread">Unread</small>}
                        <p>{item.message}</p>
                        <time dateTime={item.created_at}>
                          {new Date(item.created_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                        </time>
                        <div className="actions">
                          {destination && (
                            <button type="button" disabled={action.busy} onClick={() => follow(item, destination)}>
                              {destination.label}
                            </button>
                          )}
                          {!item.is_read && (
                            <button type="button" disabled={action.busy} onClick={() => mark(item.id)}>
                              Mark as read
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : <p>No notifications yet.</p>}
            </>
          )}
        </Load>
      </dialog>
    </>
  );
}
