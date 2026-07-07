// Option B: pre-scripted fallback flows, used when there is no API key or
// the LLM fails mid-flight.

const flows = [
  {
    id: 'add-contact',
    label: 'How do I add a new contact?',
    keywords: ['add contact', 'new contact', 'create contact', 'contact', 'lead', 'add a person'],
    successMessage: '✅ Done — the new contact is now in your list!',
    steps: [
      { targetId: 'sidebar-contacts', instruction: 'First, open the Contacts page.' },
      { targetId: 'contacts-add-btn', instruction: 'Click “Add Contact”.' },
      { targetId: 'contact-name-input', instruction: 'Click the Name field and type the contact’s name.' },
      { targetId: 'contact-save-btn', instruction: 'Now click “Save Contact”.' },
    ],
  },
  {
    id: 'email-notifications',
    label: 'How do I turn off email notifications?',
    keywords: ['notification', 'notifications', 'email', 'mute', 'unsubscribe', 'alerts'],
    successMessage: '✅ Done — your email notification setting is updated!',
    steps: [
      { targetId: 'sidebar-settings', instruction: 'First, open the Settings page.' },
      { targetId: 'settings-tab-notifications', instruction: 'Open the Notifications tab.' },
      { targetId: 'toggle-email-notifications', instruction: 'Click this switch to change email notifications.' },
    ],
  },
  {
    id: 'change-theme',
    label: 'How do I switch to dark mode?',
    keywords: ['theme', 'dark mode', 'dark', 'light mode', 'appearance', 'color'],
    successMessage: '✅ Done — enjoy your new theme!',
    steps: [
      { targetId: 'sidebar-settings', instruction: 'First, open the Settings page.' },
      { targetId: 'settings-tab-profile', instruction: 'Open the Profile tab.' },
      { targetId: 'theme-select', instruction: 'Pick a theme from this dropdown.', event: 'change' },
    ],
  },
  {
    id: 'invite-teammate',
    label: 'How do I invite a teammate?',
    keywords: ['invite', 'teammate', 'team member', 'add member', 'team', 'colleague', 'coworker'],
    successMessage: '✅ Done — the invite has been sent!',
    steps: [
      { targetId: 'sidebar-settings', instruction: 'First, open the Settings page.' },
      { targetId: 'settings-tab-team', instruction: 'Open the Team tab.' },
      { targetId: 'team-invite-email-input', instruction: 'Click here and type their email address.' },
      { targetId: 'team-invite-btn', instruction: 'Click “Send Invite”.' },
    ],
  },
];

export function matchFlow(question) {
  const q = question.toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const flow of flows) {
    const score = flow.keywords.reduce((s, kw) => (q.includes(kw) ? s + kw.length : s), 0);
    if (score > bestScore) {
      best = flow;
      bestScore = score;
    }
  }
  return best;
}

export function flowSuggestions() {
  return flows.map((f) => f.label);
}
