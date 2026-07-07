import { useCrm } from '../store.jsx';

const columns = [
  { key: 'qualified', label: 'Qualified' },
  { key: 'proposal', label: 'Proposal' },
  { key: 'closed', label: 'Closed Won' },
];

export default function Deals() {
  const { deals, addDeal } = useCrm();

  return (
    <div className="page">
      <div className="page-actions">
        <p className="muted">Your sales pipeline</p>
        <button
          className="btn primary"
          data-guide-id="deals-new-btn"
          onClick={() => addDeal({ title: 'Untitled deal', company: 'New prospect', value: 5000 })}
        >
          + New Deal
        </button>
      </div>

      <div className="kanban">
        {columns.map((col) => (
          <div className="kanban-col" key={col.key}>
            <div className="kanban-head">
              {col.label}
              <span className="count">{deals[col.key].length}</span>
            </div>
            {deals[col.key].map((d) => (
              <div className="card deal" key={d.id}>
                <div className="strong">{d.title}</div>
                <div className="muted">{d.company}</div>
                <div className="deal-value">${d.value.toLocaleString()}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
