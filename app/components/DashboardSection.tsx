"use client";

type ActivityPoint = { day: string; value: number };

export default function DashboardSection({ total, completed, active, average, chartData, maxActivity }: {
  total: number; completed: number; active: number; average: number;
  chartData: ActivityPoint[]; maxActivity: number;
}) {
  return (
    <>
      <div className="stats-grid">
        <article className="stat-card"><div className="stat-top"><span>Total experiments</span><span className="stat-icon">⚗</span></div><strong>{total}</strong><small>Experiments in workspace</small></article>
        <article className="stat-card"><div className="stat-top"><span>Completed</span><span className="stat-icon green">✓</span></div><strong>{completed}</strong><small>Finished experiments</small></article>
        <article className="stat-card"><div className="stat-top"><span>In progress</span><span className="stat-icon orange">◷</span></div><strong>{active}</strong><small>Active experiments</small></article>
        <article className="stat-card"><div className="stat-top"><span>Average result</span><span className="stat-icon purple">↗</span></div><strong style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}>{Number.isFinite(average) ? Number(average.toFixed(2)) : "—"}%</strong><small>Completed experiments only</small></article>
      </div>
      <section className="chart-card">
        <div className="section-header"> <div className="activity-header-content"></div><div><h2>Research activity</h2></div><span className="chart-label">Last 7 days</span></div>
        <div className="chart">{chartData.map((item) => <div className="chart-column" key={item.day}>
          <span className="bar-value">{item.value}</span><div className="bar-track"><div className="bar" style={{ height: `${(item.value / maxActivity) * 100}%`, minHeight: item.value > 0 ? "4px" : "0" }} /></div><span className="bar-label">{item.day}</span>
        </div>)}</div>
      </section>
    </>
  );
}
