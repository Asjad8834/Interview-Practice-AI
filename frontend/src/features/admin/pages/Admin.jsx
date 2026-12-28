import { useCallback, useEffect, useState } from "react";
import BrandLogo from "../../../components/BrandLogo";
import LogoutIcon from "../../../components/LogoutIcon";
import {
  adminLogin,
  adminLogout,
  deleteAdminNotification,
  deleteAdminReport,
  deleteAdminUser,
  fetchAdminMe,
  fetchAdminNotifications,
  fetchAdminOverview,
  fetchAdminReports,
  fetchAdminUsers,
  getStoredAdminToken,
  sendAdminNotification,
  setStoredAdminToken,
  verifyAdminUser,
} from "../services/admin.api";
import "../styles/admin.scss";

const formatUptime = (seconds = 0) => {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);

  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
};

const formatDate = (iso) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const getScoreClass = (score) => {
  if (score >= 80) return "score--high";
  if (score >= 60) return "score--mid";
  return "score--low";
};

const Admin = () => {
  const [admin, setAdmin] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Login state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  // Dashboard state
  const [overview, setOverview] = useState(null);
  const [activeTab, setActiveTab] = useState("users");
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState({ type: "", text: "" });

  // Users table state
  const [users, setUsers] = useState([]);
  const [usersPagination, setUsersPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });
  const [userSearch, setUserSearch] = useState("");
  const [userStatus, setUserStatus] = useState("all");
  const [usersLoading, setUsersLoading] = useState(false);

  // Reports table state
  const [reports, setReports] = useState([]);
  const [reportsPagination, setReportsPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });
  const [reportSearch, setReportSearch] = useState("");
  const [reportsLoading, setReportsLoading] = useState(false);

  // Notifications history state
  const [notifications, setNotifications] = useState([]);
  const [notificationsPagination, setNotificationsPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });
  const [notificationSearch, setNotificationSearch] = useState("");
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  // Notify composer modal state
  const [notifyTarget, setNotifyTarget] = useState(null);
  const [notifyType, setNotifyType] = useState("info");
  const [notifyTitle, setNotifyTitle] = useState("");
  const [notifyMessage, setNotifyMessage] = useState("");
  const [notifySendEmail, setNotifySendEmail] = useState(false);
  const [notifyError, setNotifyError] = useState("");
  const [sendingNotify, setSendingNotify] = useState(false);

  const [busyId, setBusyId] = useState(null);

  const showBanner = useCallback((type, text) => {
    setBanner({ type, text });
  }, []);

  // Check existing admin session on mount
  useEffect(() => {
    let cancelled = false;

    const verifySession = async () => {
      if (!getStoredAdminToken()) {
        if (!cancelled) {
          setAdmin(null);
          setCheckingAuth(false);
        }
        return;
      }

      try {
        const data = await fetchAdminMe();
        if (!cancelled) {
          setAdmin(data.admin ?? null);
        }
      } catch {
        setStoredAdminToken(null);
        if (!cancelled) {
          setAdmin(null);
        }
      } finally {
        if (!cancelled) {
          setCheckingAuth(false);
        }
      }
    };

    verifySession();

    const handleUnauthorized = () => {
      setAdmin(null);
      setOverview(null);
    };

    window.addEventListener("admin:unauthorized", handleUnauthorized);
    return () => {
      cancelled = true;
      window.removeEventListener("admin:unauthorized", handleUnauthorized);
    };
  }, []);

  const loadOverview = useCallback(async () => {
    const data = await fetchAdminOverview();
    setOverview(data);
  }, []);

  const loadUsers = useCallback(
    async ({ search = userSearch, status = userStatus, page = 1 } = {}) => {
      setUsersLoading(true);
      try {
        const data = await fetchAdminUsers({ search, status, page, limit: 15 });
        setUsers(data.users || []);
        setUsersPagination(
          data.pagination || { page: 1, totalPages: 1, total: 0 }
        );
      } catch (err) {
        showBanner(
          "error",
          err.response?.data?.message || "Failed to load users."
        );
      } finally {
        setUsersLoading(false);
      }
    },
    [userSearch, userStatus, showBanner]
  );

  const loadReports = useCallback(
    async ({ search = reportSearch, page = 1 } = {}) => {
      setReportsLoading(true);
      try {
        const data = await fetchAdminReports({ search, page, limit: 12 });
        setReports(data.reports || []);
        setReportsPagination(
          data.pagination || { page: 1, totalPages: 1, total: 0 }
        );
      } catch (err) {
        showBanner(
          "error",
          err.response?.data?.message || "Failed to load interview plans."
        );
      } finally {
        setReportsLoading(false);
      }
    },
    [reportSearch, showBanner]
  );

  const loadNotifications = useCallback(
    async ({ search = notificationSearch, page = 1 } = {}) => {
      setNotificationsLoading(true);
      try {
        const data = await fetchAdminNotifications({
          search,
          page,
          limit: 15,
        });
        setNotifications(data.notifications || []);
        setNotificationsPagination(
          data.pagination || { page: 1, totalPages: 1, total: 0 }
        );
      } catch (err) {
        showBanner(
          "error",
          err.response?.data?.message || "Failed to load notifications."
        );
      } finally {
        setNotificationsLoading(false);
      }
    },
    [notificationSearch, showBanner]
  );

  const loadAllDashboardData = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        loadOverview(),
        loadUsers({ page: 1 }),
        loadReports({ page: 1 }),
        loadNotifications({ page: 1 }),
      ]);
    } catch (err) {
      showBanner(
        "error",
        err.response?.data?.message || "Unable to refresh admin data."
      );
    } finally {
      setRefreshing(false);
    }
  }, [loadOverview, loadUsers, loadReports, loadNotifications, showBanner]);

  useEffect(() => {
    if (!admin) return undefined;
    let cancelled = false;

    fetchAdminOverview()
      .then((data) => {
        if (!cancelled) setOverview(data);
      })
      .catch((err) => {
        if (!cancelled) {
          showBanner(
            "error",
            err.response?.data?.message || "Unable to load admin overview."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [admin, showBanner]);

  // Debounced user filter/search reload
  useEffect(() => {
    if (!admin) return undefined;
    const timer = setTimeout(() => {
      loadUsers({ search: userSearch, status: userStatus, page: 1 });
    }, 250);
    return () => clearTimeout(timer);
  }, [admin, userSearch, userStatus, loadUsers]);

  // Debounced report search reload
  useEffect(() => {
    if (!admin) return undefined;
    const timer = setTimeout(() => {
      loadReports({ search: reportSearch, page: 1 });
    }, 250);
    return () => clearTimeout(timer);
  }, [admin, reportSearch, loadReports]);

  // Debounced notifications search reload
  useEffect(() => {
    if (!admin) return undefined;
    const timer = setTimeout(() => {
      loadNotifications({ search: notificationSearch, page: 1 });
    }, 250);
    return () => clearTimeout(timer);
  }, [admin, notificationSearch, loadNotifications]);

  // Close notify modal on Escape
  useEffect(() => {
    if (!notifyTarget) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !sendingNotify) {
        setNotifyTarget(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [notifyTarget, sendingNotify]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginError("");
    setLoggingIn(true);

    try {
      const data = await adminLogin({
        email: email.trim(),
        password,
      });

      if (data.token) {
        setStoredAdminToken(data.token);
      }
      setAdmin(data.admin);
      setPassword("");
    } catch (err) {
      setLoginError(
        err.response?.data?.message ||
          "Invalid admin credentials. Please try again."
      );
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await adminLogout();
    } catch {
      // Clear local admin session regardless
    } finally {
      setStoredAdminToken(null);
      setAdmin(null);
      setOverview(null);
      setUsers([]);
      setReports([]);
      setNotifications([]);
      setNotifyTarget(null);
      setBanner({ type: "", text: "" });
    }
  };

  const handleVerifyUser = async (user) => {
    setBusyId(user._id);
    setBanner({ type: "", text: "" });
    try {
      const data = await verifyAdminUser(user._id);
      showBanner("success", data.message || "User verified.");
      await Promise.all([
        loadOverview(),
        loadUsers({ page: usersPagination.page }),
      ]);
    } catch (err) {
      showBanner(
        "error",
        err.response?.data?.message || "Failed to verify user."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (user) => {
    const confirmed = window.confirm(
      `Delete user "${user.username}" (${user.email}) and all of their interview plans? This cannot be undone.`
    );
    if (!confirmed) return;

    setBusyId(user._id);
    setBanner({ type: "", text: "" });
    try {
      const data = await deleteAdminUser(user._id);
      showBanner("success", data.message || "User deleted.");
      await Promise.all([
        loadOverview(),
        loadUsers({ page: usersPagination.page }),
        loadReports({ page: reportsPagination.page }),
      ]);
    } catch (err) {
      showBanner(
        "error",
        err.response?.data?.message || "Failed to delete user."
      );
    } finally {
      setBusyId(null);
    }
  };

  const openNotifyModal = (targetUser) => {
    setNotifyTarget(targetUser);
    setNotifyType("info");
    setNotifyTitle("");
    setNotifyMessage("");
    setNotifySendEmail(false);
    setNotifyError("");
  };

  const handleSendNotification = async (e) => {
    e.preventDefault();
    if (!notifyTarget) return;

    const title = notifyTitle.trim();
    const message = notifyMessage.trim();
    if (!title || !message) {
      setNotifyError("Please enter both a title and a message.");
      return;
    }

    setSendingNotify(true);
    setNotifyError("");

    try {
      const data = await sendAdminNotification(notifyTarget._id, {
        title,
        message,
        type: notifyType,
        sendEmail: notifySendEmail,
      });

      setNotifyTarget(null);
      showBanner("success", data.message || "Notification sent.");
      await loadNotifications({ page: 1 });
    } catch (err) {
      setNotifyError(
        err.response?.data?.message || "Unable to send notification."
      );
    } finally {
      setSendingNotify(false);
    }
  };

  const handleDeleteNotification = async (notif) => {
    const confirmed = window.confirm(
      `Delete notification "${notif.title}" sent to ${notif.user.username}?`
    );
    if (!confirmed) return;

    setBusyId(notif._id);
    setBanner({ type: "", text: "" });
    try {
      await deleteAdminNotification(notif._id);
      showBanner("success", "Notification deleted.");
      await loadNotifications({ page: notificationsPagination.page });
    } catch (err) {
      showBanner(
        "error",
        err.response?.data?.message || "Failed to delete notification."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteReport = async (report) => {
    const confirmed = window.confirm(
      `Delete interview plan "${report.title}"? This cannot be undone.`
    );
    if (!confirmed) return;

    setBusyId(report._id);
    setBanner({ type: "", text: "" });
    try {
      await deleteAdminReport(report._id);
      showBanner("success", "Interview plan deleted.");
      await Promise.all([
        loadOverview(),
        loadReports({ page: reportsPagination.page }),
        loadUsers({ page: usersPagination.page }),
      ]);
    } catch (err) {
      showBanner(
        "error",
        err.response?.data?.message || "Failed to delete report."
      );
    } finally {
      setBusyId(null);
    }
  };

  if (checkingAuth) {
    return (
      <main className="admin-auth-page">
        <div className="admin-auth-card">
          <div className="admin-auth-logo">
            <BrandLogo innerFill="#0d1117" />
          </div>
          <p className="admin-muted">Checking admin session&hellip;</p>
        </div>
      </main>
    );
  }

  if (!admin) {
    return (
      <main className="admin-auth-page">
        <div className="admin-auth-card">
          <div className="admin-auth-logo">
            <BrandLogo innerFill="#0d1117" />
          </div>

          <span className="admin-pill">Restricted Access</span>
          <h1>Admin Console</h1>
          <p className="admin-muted">
            Sign in with your administrator credentials to view analytics and
            manage accounts.
          </p>

          <form className="admin-auth-form" onSubmit={handleLoginSubmit}>
            {loginError && (
              <p className="admin-alert admin-alert--error" role="alert">
                {loginError}
              </p>
            )}

            <div className="admin-field">
              <label htmlFor="admin-email">Admin Email</label>
              <input
                id="admin-email"
                type="email"
                autoComplete="username"
                placeholder="admin@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (loginError) setLoginError("");
                }}
                required
              />
            </div>

            <div className="admin-field">
              <label htmlFor="admin-password">Admin Password</label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter admin password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (loginError) setLoginError("");
                }}
                required
              />
            </div>

            <button
              type="submit"
              className="admin-submit-btn"
              disabled={loggingIn}
            >
              {loggingIn ? "Signing in..." : "Sign In to Admin Panel"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const kpis = overview?.kpis;
  const health = overview?.systemHealth;
  const trend = overview?.dailyTrend || [];
  const maxTrendValue = Math.max(
    1,
    ...trend.map((d) => Math.max(d.signups, d.reports))
  );
  const totalScored =
    (kpis?.scoreDistribution?.high || 0) +
    (kpis?.scoreDistribution?.mid || 0) +
    (kpis?.scoreDistribution?.low || 0);

  return (
    <div className="admin-page">
      <div className="admin-container">
        {/* Top Bar */}
        <header className="admin-topbar">
          <div className="admin-topbar__brand">
            <div className="admin-topbar__logo">
              <BrandLogo innerFill="#0d1117" />
            </div>
            <div>
              <h1>
                AI Interview Prep <span className="admin-tag">Admin</span>
              </h1>
              <p className="admin-topbar__sub">{admin.email}</p>
            </div>
          </div>

          <div className="admin-topbar__actions">
            <button
              type="button"
              className="admin-secondary-btn"
              onClick={loadAllDashboardData}
              disabled={refreshing}
            >
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>

            <button
              type="button"
              className="admin-logout-btn"
              onClick={handleLogout}
            >
              <LogoutIcon size={15} />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* System Health Strip */}
        {health && (
          <section className="health-strip" aria-label="System Health">
            <span
              className={`health-pill ${
                health.mongoConnected ? "health-pill--ok" : "health-pill--bad"
              }`}
            >
              <i /> MongoDB: {health.mongoConnected ? "Connected" : "Offline"}
            </span>
            <span
              className={`health-pill ${
                health.emailConfigured ? "health-pill--ok" : "health-pill--bad"
              }`}
            >
              <i /> Email:{" "}
              {health.emailConfigured ? "Configured" : "Not configured"}
            </span>
            <span
              className={`health-pill ${
                health.aiConfigured ? "health-pill--ok" : "health-pill--bad"
              }`}
            >
              <i /> Gemini AI: {health.aiConfigured ? "Ready" : "Missing key"}
            </span>
            <span className="health-pill">
              Uptime: {formatUptime(health.uptimeSeconds)}
            </span>
            <span className="health-pill">
              RAM: {health.memoryMb.rss} MB (Heap {health.memoryMb.heapUsed} MB)
            </span>
          </section>
        )}

        {banner.text && (
          <div
            className={`admin-alert admin-alert--${banner.type}`}
            role="status"
          >
            <span>{banner.text}</span>
            <button
              type="button"
              className="admin-alert__close"
              onClick={() => setBanner({ type: "", text: "" })}
              aria-label="Dismiss message"
            >
              &times;
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <section className="kpi-grid">
          <article className="kpi-card">
            <span className="kpi-card__label">Total Users</span>
            <strong className="kpi-card__value">
              {kpis ? kpis.totalUsers : "—"}
            </strong>
            <div className="kpi-card__meta">
              <span className="text-green">
                {kpis?.verifiedUsers ?? 0} verified
              </span>
              <span>&bull;</span>
              <span className="text-amber">
                {kpis?.unverifiedUsers ?? 0} pending
              </span>
              <span>({kpis?.verificationRate ?? 0}%)</span>
            </div>
          </article>

          <article className="kpi-card">
            <span className="kpi-card__label">New Signups (7 Days)</span>
            <strong className="kpi-card__value">
              {kpis ? kpis.newUsers7d : "—"}
            </strong>
            <div className="kpi-card__meta">
              <span>{kpis?.newUsers30d ?? 0} in the last 30 days</span>
            </div>
          </article>

          <article className="kpi-card">
            <span className="kpi-card__label">Interview Plans</span>
            <strong className="kpi-card__value">
              {kpis ? kpis.totalReports : "—"}
            </strong>
            <div className="kpi-card__meta">
              <span className="text-pink">
                +{kpis?.reports7d ?? 0} generated this week
              </span>
            </div>
          </article>

          <article className="kpi-card">
            <span className="kpi-card__label">Avg Match Score</span>
            <strong className="kpi-card__value">
              {kpis ? `${kpis.avgMatchScore}%` : "—"}
            </strong>
            <div className="score-bar" aria-label="Score distribution">
              {totalScored > 0 ? (
                <>
                  <span
                    className="score-bar__seg score-bar__seg--high"
                    style={{
                      width: `${
                        (kpis.scoreDistribution.high / totalScored) * 100
                      }%`,
                    }}
                    title={`High (>=80%): ${kpis.scoreDistribution.high}`}
                  />
                  <span
                    className="score-bar__seg score-bar__seg--mid"
                    style={{
                      width: `${
                        (kpis.scoreDistribution.mid / totalScored) * 100
                      }%`,
                    }}
                    title={`Medium (60-79%): ${kpis.scoreDistribution.mid}`}
                  />
                  <span
                    className="score-bar__seg score-bar__seg--low"
                    style={{
                      width: `${
                        (kpis.scoreDistribution.low / totalScored) * 100
                      }%`,
                    }}
                    title={`Low (<60%): ${kpis.scoreDistribution.low}`}
                  />
                </>
              ) : (
                <span className="score-bar__empty" />
              )}
            </div>
          </article>
        </section>

        {/* 14-Day Activity Chart */}
        <section className="admin-panel">
          <div className="admin-panel__head">
            <h2>14-Day Activity</h2>
            <div className="chart-legend">
              <span>
                <i className="legend-dot legend-dot--signups" /> Signups
              </span>
              <span>
                <i className="legend-dot legend-dot--reports" /> Plans Generated
              </span>
            </div>
          </div>

          <div className="trend-chart">
            {trend.map((day) => (
              <div
                key={day.date}
                className="trend-col"
                title={`${day.label}: ${day.signups} signup(s), ${day.reports} plan(s)`}
              >
                <div className="trend-bars">
                  <div
                    className="trend-bar trend-bar--signups"
                    style={{
                      height: `${Math.max(
                        day.signups > 0 ? 10 : 3,
                        (day.signups / maxTrendValue) * 100
                      )}%`,
                    }}
                  />
                  <div
                    className="trend-bar trend-bar--reports"
                    style={{
                      height: `${Math.max(
                        day.reports > 0 ? 10 : 3,
                        (day.reports / maxTrendValue) * 100
                      )}%`,
                    }}
                  />
                </div>
                <span className="trend-label">{day.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Insights Row */}
        <section className="insights-grid">
          <div className="admin-panel">
            <div className="admin-panel__head">
              <h2>Top Targeted Roles</h2>
            </div>

            {overview?.topRoles?.length ? (
              <ul className="insight-list">
                {overview.topRoles.map((role) => (
                  <li key={role.title} className="insight-item">
                    <span className="insight-item__title">{role.title}</span>
                    <div className="insight-item__meta">
                      <span
                        className={`score-chip ${getScoreClass(role.avgScore)}`}
                      >
                        {role.avgScore}% avg
                      </span>
                      <span className="count-chip">{role.count}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="admin-empty">No interview plans generated yet.</p>
            )}
          </div>

          <div className="admin-panel">
            <div className="admin-panel__head">
              <h2>Most Common Skill Gaps</h2>
            </div>

            {overview?.topSkillGaps?.length ? (
              <ul className="insight-list">
                {overview.topSkillGaps.map((gap) => (
                  <li key={gap.skill} className="insight-item">
                    <span className="insight-item__title">{gap.skill}</span>
                    <div className="insight-item__meta">
                      {gap.highSeverity > 0 && (
                        <span className="severity-chip">
                          {gap.highSeverity} high
                        </span>
                      )}
                      <span className="count-chip">{gap.count}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="admin-empty">No skill gap data yet.</p>
            )}
          </div>
        </section>

        {/* Users & Reports Management */}
        <section className="admin-panel">
          <div className="admin-tabs">
            <button
              type="button"
              className={`admin-tab ${
                activeTab === "users" ? "admin-tab--active" : ""
              }`}
              onClick={() => setActiveTab("users")}
            >
              Users ({usersPagination.total})
            </button>
            <button
              type="button"
              className={`admin-tab ${
                activeTab === "reports" ? "admin-tab--active" : ""
              }`}
              onClick={() => setActiveTab("reports")}
            >
              Interview Plans ({reportsPagination.total})
            </button>
            <button
              type="button"
              className={`admin-tab ${
                activeTab === "notifications" ? "admin-tab--active" : ""
              }`}
              onClick={() => setActiveTab("notifications")}
            >
              Notifications ({notificationsPagination.total})
            </button>
          </div>

          {activeTab === "users" && (
            <>
              <div className="table-controls">
                <input
                  type="search"
                  className="admin-search"
                  placeholder="Search username or email..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />

                <div className="filter-group">
                  {["all", "verified", "unverified"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`filter-pill ${
                        userStatus === st ? "filter-pill--active" : ""
                      }`}
                      onClick={() => setUserStatus(st)}
                    >
                      {st === "all"
                        ? "All"
                        : st === "verified"
                          ? "Verified"
                          : "Pending"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Status</th>
                      <th>Plans</th>
                      <th>Joined</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersLoading ? (
                      <tr>
                        <td colSpan={5} className="table-empty">
                          Loading users&hellip;
                        </td>
                      </tr>
                    ) : users.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="table-empty">
                          No matching users found.
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr key={u._id}>
                          <td>
                            <div className="user-cell">
                              <strong>{u.username}</strong>
                              <span>{u.email}</span>
                            </div>
                          </td>
                          <td>
                            <span
                              className={`status-badge ${
                                u.isVerified
                                  ? "status-badge--verified"
                                  : "status-badge--pending"
                              }`}
                            >
                              {u.isVerified ? "Verified" : "Pending"}
                            </span>
                          </td>
                          <td>{u.reportCount ?? 0}</td>
                          <td>{formatDate(u.createdAt)}</td>
                          <td>
                            <div className="row-actions">
                              <button
                                type="button"
                                className="row-btn row-btn--notify"
                                disabled={busyId === u._id}
                                onClick={() => openNotifyModal(u)}
                              >
                                Notify
                              </button>
                              {!u.isVerified && (
                                <button
                                  type="button"
                                  className="row-btn row-btn--verify"
                                  disabled={busyId === u._id}
                                  onClick={() => handleVerifyUser(u)}
                                >
                                  Verify
                                </button>
                              )}
                              <button
                                type="button"
                                className="row-btn row-btn--delete"
                                disabled={busyId === u._id}
                                onClick={() => handleDeleteUser(u)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {usersPagination.totalPages > 1 && (
                <div className="pagination">
                  <button
                    type="button"
                    disabled={usersPagination.page <= 1}
                    onClick={() =>
                      loadUsers({ page: usersPagination.page - 1 })
                    }
                  >
                    Previous
                  </button>
                  <span>
                    Page {usersPagination.page} of {usersPagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={
                      usersPagination.page >= usersPagination.totalPages
                    }
                    onClick={() =>
                      loadUsers({ page: usersPagination.page + 1 })
                    }
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}

          {activeTab === "reports" && (
            <>
              <div className="table-controls">
                <input
                  type="search"
                  className="admin-search"
                  placeholder="Search by job role title..."
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                />
              </div>

              <div className="table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Role Title</th>
                      <th>User</th>
                      <th>Match</th>
                      <th>Gaps</th>
                      <th>Generated</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportsLoading ? (
                      <tr>
                        <td colSpan={6} className="table-empty">
                          Loading interview plans&hellip;
                        </td>
                      </tr>
                    ) : reports.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="table-empty">
                          No matching interview plans found.
                        </td>
                      </tr>
                    ) : (
                      reports.map((r) => (
                        <tr key={r._id}>
                          <td>
                            <strong>{r.title}</strong>
                          </td>
                          <td>
                            <div className="user-cell">
                              <strong>{r.user.username}</strong>
                              {r.user.email && <span>{r.user.email}</span>}
                            </div>
                          </td>
                          <td>
                            <span
                              className={`score-chip ${getScoreClass(
                                r.matchScore
                              )}`}
                            >
                              {r.matchScore}%
                            </span>
                          </td>
                          <td>{r.skillGapsCount}</td>
                          <td>{formatDate(r.createdAt)}</td>
                          <td>
                            <button
                              type="button"
                              className="row-btn row-btn--delete"
                              disabled={busyId === r._id}
                              onClick={() => handleDeleteReport(r)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {reportsPagination.totalPages > 1 && (
                <div className="pagination">
                  <button
                    type="button"
                    disabled={reportsPagination.page <= 1}
                    onClick={() =>
                      loadReports({ page: reportsPagination.page - 1 })
                    }
                  >
                    Previous
                  </button>
                  <span>
                    Page {reportsPagination.page} of{" "}
                    {reportsPagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={
                      reportsPagination.page >= reportsPagination.totalPages
                    }
                    onClick={() =>
                      loadReports({ page: reportsPagination.page + 1 })
                    }
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}

          {activeTab === "notifications" && (
            <>
              <div className="table-controls">
                <input
                  type="search"
                  className="admin-search"
                  placeholder="Search notification title or message..."
                  value={notificationSearch}
                  onChange={(e) => setNotificationSearch(e.target.value)}
                />
              </div>

              <div className="table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Recipient</th>
                      <th>Type</th>
                      <th>Message</th>
                      <th>Status</th>
                      <th>Sent</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {notificationsLoading ? (
                      <tr>
                        <td colSpan={6} className="table-empty">
                          Loading notifications&hellip;
                        </td>
                      </tr>
                    ) : notifications.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="table-empty">
                          No notifications sent yet. Click &ldquo;Notify&rdquo;
                          next to any user to send one.
                        </td>
                      </tr>
                    ) : (
                      notifications.map((n) => (
                        <tr key={n._id}>
                          <td>
                            <div className="user-cell">
                              <strong>{n.user.username}</strong>
                              {n.user.email && <span>{n.user.email}</span>}
                            </div>
                          </td>
                          <td>
                            <span
                              className={`notif-type-badge notif-type-badge--${n.type}`}
                            >
                              {n.type}
                            </span>
                          </td>
                          <td>
                            <div className="notif-preview">
                              <strong>{n.title}</strong>
                              <span>{n.message}</span>
                            </div>
                          </td>
                          <td>
                            <div className="notif-status-stack">
                              <span
                                className={`status-badge ${
                                  n.isRead
                                    ? "status-badge--verified"
                                    : "status-badge--pending"
                                }`}
                              >
                                {n.isRead ? "Read" : "Unread"}
                              </span>
                              {n.emailed && (
                                <span className="emailed-tag">+ Emailed</span>
                              )}
                            </div>
                          </td>
                          <td>{formatDate(n.createdAt)}</td>
                          <td>
                            <button
                              type="button"
                              className="row-btn row-btn--delete"
                              disabled={busyId === n._id}
                              onClick={() => handleDeleteNotification(n)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {notificationsPagination.totalPages > 1 && (
                <div className="pagination">
                  <button
                    type="button"
                    disabled={notificationsPagination.page <= 1}
                    onClick={() =>
                      loadNotifications({
                        page: notificationsPagination.page - 1,
                      })
                    }
                  >
                    Previous
                  </button>
                  <span>
                    Page {notificationsPagination.page} of{" "}
                    {notificationsPagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={
                      notificationsPagination.page >=
                      notificationsPagination.totalPages
                    }
                    onClick={() =>
                      loadNotifications({
                        page: notificationsPagination.page + 1,
                      })
                    }
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Send Notification Modal */}
      {notifyTarget && (
        <div
          className="admin-modal-backdrop"
          onClick={() => {
            if (!sendingNotify) setNotifyTarget(null);
          }}
        >
          <div
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="notify-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-modal__header">
              <div>
                <h2 id="notify-modal-title">Send Notification</h2>
                <p className="admin-modal__recipient">
                  To <strong>{notifyTarget.username}</strong> (
                  {notifyTarget.email})
                </p>
              </div>
              <button
                type="button"
                className="admin-modal__close"
                onClick={() => setNotifyTarget(null)}
                disabled={sendingNotify}
                aria-label="Close modal"
              >
                &times;
              </button>
            </div>

            <form
              className="admin-modal__form"
              onSubmit={handleSendNotification}
            >
              {notifyError && (
                <p className="admin-alert admin-alert--error" role="alert">
                  {notifyError}
                </p>
              )}

              <div className="admin-field">
                <label>Notification Type</label>
                <div className="type-selector">
                  {["info", "success", "warning", "announcement"].map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`type-pill type-pill--${t} ${
                        notifyType === t ? "type-pill--active" : ""
                      }`}
                      onClick={() => setNotifyType(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="admin-field">
                <label htmlFor="notify-title">Title</label>
                <input
                  id="notify-title"
                  type="text"
                  maxLength={120}
                  placeholder="e.g. Your account is ready, or Important update"
                  value={notifyTitle}
                  onChange={(e) => {
                    setNotifyTitle(e.target.value);
                    if (notifyError) setNotifyError("");
                  }}
                  required
                />
              </div>

              <div className="admin-field">
                <label htmlFor="notify-message">
                  Message ({notifyMessage.length}/1000)
                </label>
                <textarea
                  id="notify-message"
                  rows={4}
                  maxLength={1000}
                  placeholder="Write your personalized message for this user..."
                  value={notifyMessage}
                  onChange={(e) => {
                    setNotifyMessage(e.target.value);
                    if (notifyError) setNotifyError("");
                  }}
                  required
                />
              </div>

              <label className="admin-checkbox">
                <input
                  type="checkbox"
                  checked={notifySendEmail}
                  onChange={(e) => setNotifySendEmail(e.target.checked)}
                />
                <span>Also send an email copy to {notifyTarget.email}</span>
              </label>

              <div className="admin-modal__actions">
                <button
                  type="button"
                  className="admin-secondary-btn"
                  onClick={() => setNotifyTarget(null)}
                  disabled={sendingNotify}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="admin-submit-btn admin-modal__submit"
                  disabled={sendingNotify}
                >
                  {sendingNotify ? "Sending..." : "Send Notification"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Admin;
