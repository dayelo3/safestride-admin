type StatCardProps = {
  title: string;
  value: string;
  change?: string;
  sub?: string;
  icon: React.ReactNode;
};

function StatCard({
  title,
  value,
  change,
  sub,
  icon,
}: StatCardProps) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{title}</span>

        <div className="stat-icon">
          {icon}
        </div>
      </div>

      <strong className="stat-value">
        {value}
      </strong>

      {change && (
        <div className="stat-change">
          ↗ <strong>{change}</strong>
          <span>vs last month</span>
        </div>
      )}

      {sub && (
        <div
          style={{
            marginTop: "6px",
            fontSize: "12px",
            color: "#9ca3af",
          }}
        >
          {sub}
        </div>
      )}
    </div>
  );
}

export default StatCard;