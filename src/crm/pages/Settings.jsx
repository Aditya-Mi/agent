import { useState } from 'react';
import { useCrm } from '../store.jsx';

const tabs = [
  { key: 'profile', id: 'settings-tab-profile', label: 'Profile' },
  { key: 'notifications', id: 'settings-tab-notifications', label: 'Notifications' },
  { key: 'team', id: 'settings-tab-team', label: 'Team' },
];

function Switch({ guideId, label, hint, on, onToggle }) {
  return (
    <div className="setting-row">
      <div>
        <div className="strong">{label}</div>
        <div className="muted">{hint}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        data-guide-id={guideId}
        className={'switch' + (on ? ' on' : '')}
        onClick={onToggle}
      >
        <span className="knob" />
      </button>
    </div>
  );
}

export default function Settings() {
  const { settings, updateSettings, toggleNotification, team, inviteMember } = useCrm();
  const [tab, setTab] = useState('profile');
  const [saved, setSaved] = useState(false);
  const [invite, setInvite] = useState('');

  const saveProfile = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const sendInvite = () => {
    inviteMember(invite.trim() || 'new.member@example.com');
    setInvite('');
  };

  return (
    <div className="page">
      <div className="tabs">
        {tabs.map((t) => (
          <button
            key={t.key}
            data-guide-id={t.id}
            className={'tab' + (tab === t.key ? ' active' : '')}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <div className="card settings-card">
          <h3>Profile</h3>
          <label>
            Display name
            <input
              data-guide-id="profile-name-input"
              value={settings.name}
              onChange={(e) => updateSettings({ name: e.target.value })}
            />
          </label>
          <label>
            Email
            <input
              data-guide-id="profile-email-input"
              value={settings.email}
              onChange={(e) => updateSettings({ email: e.target.value })}
            />
          </label>
          <label>
            Theme
            <select
              data-guide-id="theme-select"
              value={settings.theme}
              onChange={(e) => updateSettings({ theme: e.target.value })}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <div className="modal-footer">
            <button className="btn primary" data-guide-id="profile-save-btn" onClick={saveProfile}>
              {saved ? 'Saved ✓' : 'Save changes'}
            </button>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="card settings-card">
          <h3>Notifications</h3>
          <Switch
            guideId="toggle-email-notifications"
            label="Email notifications"
            hint="Get an email when a deal or contact changes"
            on={settings.notifications.email}
            onToggle={() => toggleNotification('email')}
          />
          <Switch
            guideId="toggle-push-notifications"
            label="Push notifications"
            hint="Browser push alerts for mentions"
            on={settings.notifications.push}
            onToggle={() => toggleNotification('push')}
          />
          <Switch
            guideId="toggle-weekly-digest"
            label="Weekly digest"
            hint="A summary of your pipeline every Monday"
            on={settings.notifications.digest}
            onToggle={() => toggleNotification('digest')}
          />
        </div>
      )}

      {tab === 'team' && (
        <div className="card settings-card">
          <h3>Team members</h3>
          <ul className="team-list">
            {team.map((m) => (
              <li key={m.id}>
                <div className="avatar small">
                  {m.name
                    .split(' ')
                    .map((w) => w[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div className="team-info">
                  <div className="strong">{m.name}</div>
                  <div className="muted">{m.email}</div>
                </div>
                <span className={'badge ' + (m.status === 'Invited' ? 'lead' : 'customer')}>
                  {m.status === 'Invited' ? 'Invited' : m.role}
                </span>
              </li>
            ))}
          </ul>
          <div className="invite-row">
            <input
              data-guide-id="team-invite-email-input"
              value={invite}
              onChange={(e) => setInvite(e.target.value)}
              placeholder="teammate@company.com"
              aria-label="Invite email"
            />
            <button className="btn primary" data-guide-id="team-invite-btn" onClick={sendInvite}>
              Send Invite
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
