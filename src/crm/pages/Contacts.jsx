import { useState } from 'react';
import { useCrm } from '../store.jsx';

const emptyForm = { name: '', company: '', email: '', status: 'Lead' };

export default function Contacts() {
  const { contacts, addContact } = useCrm();
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = () => {
    addContact({
      name: form.name.trim() || 'New Contact',
      company: form.company.trim() || '—',
      email: form.email.trim() || 'unknown@example.com',
      status: form.status,
    });
    setForm(emptyForm);
    setModal(false);
  };

  return (
    <div className="page">
      <div className="page-actions">
        <p className="muted">{contacts.length} contacts in your workspace</p>
        <button className="btn primary" data-guide-id="contacts-add-btn" onClick={() => setModal(true)}>
          + Add Contact
        </button>
      </div>

      <div className="card table-card">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Company</th>
              <th>Email</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {contacts.map((c) => (
              <tr key={c.id}>
                <td className="strong">{c.name}</td>
                <td>{c.company}</td>
                <td>{c.email}</td>
                <td>
                  <span className={`badge ${c.status.toLowerCase()}`}>{c.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Add Contact</h3>
            <label>
              Name
              <input
                data-guide-id="contact-name-input"
                value={form.name}
                onChange={set('name')}
                placeholder="e.g. Jane Doe"
                autoFocus
              />
            </label>
            <label>
              Company
              <input
                data-guide-id="contact-company-input"
                value={form.company}
                onChange={set('company')}
                placeholder="e.g. Acme Inc"
              />
            </label>
            <label>
              Email
              <input
                data-guide-id="contact-email-input"
                value={form.email}
                onChange={set('email')}
                placeholder="e.g. jane@acme.com"
              />
            </label>
            <label>
              Status
              <select data-guide-id="contact-status-select" value={form.status} onChange={set('status')}>
                <option>Lead</option>
                <option>Customer</option>
                <option>Churned</option>
              </select>
            </label>
            <div className="modal-footer">
              <button className="btn" data-guide-id="contact-cancel-btn" onClick={() => setModal(false)}>
                Cancel
              </button>
              <button className="btn primary" data-guide-id="contact-save-btn" onClick={save}>
                Save Contact
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
