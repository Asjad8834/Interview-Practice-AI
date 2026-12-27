import "./user-badge.scss";

const getInitials = (username, email) => {
  const source = (username || email || "U").trim();
  const parts = source.split(/[\s._-]+/).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  return source.slice(0, 2).toUpperCase();
};

const UserBadge = ({ user, variant = "topbar" }) => {
  if (!user) return null;

  const displayName = user.username || "Account";
  const email = user.email || "";
  const initials = getInitials(user.username, user.email);

  return (
    <div
      className={`user-badge user-badge--${variant}`}
      aria-label={`Signed in as ${displayName}`}
    >
      <div className="user-badge__avatar" aria-hidden="true">
        <span>{initials}</span>
        <i className="user-badge__status" />
      </div>

      <div className="user-badge__info">
        <span className="user-badge__name" title={displayName}>
          {displayName}
        </span>
        {email && (
          <span className="user-badge__email" title={email}>
            {email}
          </span>
        )}
      </div>
    </div>
  );
};

export default UserBadge;
