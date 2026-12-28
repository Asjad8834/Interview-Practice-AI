import { useCallback, useEffect, useRef, useState } from "react";
import {
  dismissNotification,
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../features/notifications/services/notification.api";
import "./notification-bell.scss";

const formatRelativeTime = (isoDate) => {
  if (!isoDate) return "";
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000)
  );
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(isoDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
};

const NotificationBell = ({ align = "right" }) => {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const wrapperRef = useRef(null);

  const loadNotifications = useCallback(async ({ showSpinner = false } = {}) => {
    if (showSpinner) setLoading(true);
    try {
      const data = await getMyNotifications();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Fail silently on background polls
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  // Fetch on mount + light 30s background poll while tab is visible
  useEffect(() => {
    let active = true;

    getMyNotifications()
      .then((data) => {
        if (!active) return;
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      })
      .catch(() => {});

    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadNotifications();
      }
    }, 30000);

    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, [loadNotifications]);

  // Close on click outside or Escape
  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      loadNotifications({ showSpinner: notifications.length === 0 });
    }
  };

  const handleItemClick = async (item) => {
    if (item.isRead) return;

    setNotifications((prev) =>
      prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await markNotificationRead(item._id);
    } catch {
      loadNotifications();
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;

    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);

    try {
      await markAllNotificationsRead();
    } catch {
      loadNotifications();
    }
  };

  const handleDismiss = async (e, item) => {
    e.stopPropagation();

    setNotifications((prev) => prev.filter((n) => n._id !== item._id));
    if (!item.isRead) {
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }

    try {
      await dismissNotification(item._id);
    } catch {
      loadNotifications();
    }
  };

  return (
    <div className="notif-bell" ref={wrapperRef}>
      <button
        type="button"
        className={`notif-bell__trigger ${
          unreadCount > 0 ? "notif-bell__trigger--unread" : ""
        }`}
        onClick={handleToggle}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        aria-expanded={open}
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>

        {unreadCount > 0 && (
          <span className="notif-bell__badge">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`notif-bell__dropdown notif-bell__dropdown--${align}`}
          role="dialog"
          aria-label="Notifications"
        >
          <div className="notif-bell__header">
            <h3>Notifications</h3>
            {unreadCount > 0 && (
              <button
                type="button"
                className="notif-bell__mark-all"
                onClick={handleMarkAllRead}
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="notif-bell__list">
            {loading ? (
              <p className="notif-bell__empty">Loading notifications&hellip;</p>
            ) : notifications.length === 0 ? (
              <p className="notif-bell__empty">
                You&apos;re all caught up &mdash; no notifications yet.
              </p>
            ) : (
              notifications.map((item) => (
                <div
                  key={item._id}
                  className={`notif-item ${
                    !item.isRead ? "notif-item--unread" : ""
                  }`}
                  onClick={() => handleItemClick(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleItemClick(item);
                    }
                  }}
                >
                  <div className="notif-item__top">
                    <span
                      className={`notif-item__type notif-item__type--${item.type}`}
                    >
                      {item.type}
                    </span>

                    <div className="notif-item__right">
                      <span className="notif-item__time">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                      <button
                        type="button"
                        className="notif-item__dismiss"
                        onClick={(e) => handleDismiss(e, item)}
                        aria-label="Dismiss notification"
                        title="Dismiss"
                      >
                        &times;
                      </button>
                    </div>
                  </div>

                  <p className="notif-item__title">
                    {!item.isRead && (
                      <span className="notif-item__dot" aria-hidden="true" />
                    )}
                    {item.title}
                  </p>

                  <p className="notif-item__message">{item.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
