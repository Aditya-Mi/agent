import { useCrm } from '../store.jsx';

export default function Dashboard() {
  const { contacts, deals, activity, revenueByMonth } = useCrm();

  const openDeals = deals.qualified.length + deals.proposal.length;
  const pipeline = [...deals.qualified, ...deals.proposal].reduce((s, d) => s + d.value, 0);
  const won = deals.closed.reduce((s, d) => s + d.value, 0);
  const max = Math.max(...revenueByMonth.map((m) => m.value));

  return (
    <div className="page">
      <div className="stat-grid">
        <div className="card stat">
          <span className="stat-label">Total contacts</span>
          <span className="stat-value">{contacts.length}</span>
          <span className="stat-delta up">+2 this week</span>
        </div>
        <div className="card stat">
          <span className="stat-label">Open deals</span>
          <span className="stat-value">{openDeals}</span>
          <span className="stat-delta up">+1 this week</span>
        </div>
        <div className="card stat">
          <span className="stat-label">Pipeline value</span>
          <span className="stat-value">${(pipeline / 1000).toFixed(1)}k</span>
          <span className="stat-delta up">+12%</span>
        </div>
        <div className="card stat">
          <span className="stat-label">Closed won</span>
          <span className="stat-value">${(won / 1000).toFixed(1)}k</span>
          <span className="stat-delta">this quarter</span>
        </div>
      </div>

      <div className="dash-grid">
        <div className="card">
          <h3>Revenue (last 6 months)</h3>
          <div className="chart">
            {revenueByMonth.map((m) => (
              <div className="chart-col" key={m.month}>
                <div
                  className="chart-bar"
                  style={{ height: `${(m.value / max) * 100}%` }}
                  title={`$${m.value}k`}
                />
                <span className="chart-label">{m.month}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <h3>Recent activity</h3>
          <ul className="activity">
            {activity.map((a) => (
              <li key={a.id}>
                <span className="activity-dot" />
                <div>
                  <div>{a.text}</div>
                  <div className="muted">{a.time}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
