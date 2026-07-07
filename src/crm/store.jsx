import { createContext, useContext, useEffect, useState } from 'react';
import { initialContacts, initialDeals, initialTeam, activity, revenueByMonth } from './data.js';

const Ctx = createContext(null);

export const useCrm = () => useContext(Ctx);

export function CrmProvider({ children }) {
  const [contacts, setContacts] = useState(initialContacts);
  const [deals, setDeals] = useState(initialDeals);
  const [team, setTeam] = useState(initialTeam);
  const [settings, setSettings] = useState({
    name: 'Aditya Mittal',
    email: 'aditya@nimbuscrm.dev',
    theme: 'light',
    notifications: { email: true, push: false, digest: true },
  });

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  const addContact = (c) =>
    setContacts((cs) => [{ id: Date.now(), status: 'Lead', ...c }, ...cs]);

  const addDeal = (d) =>
    setDeals((ds) => ({ ...ds, qualified: [{ id: Date.now(), ...d }, ...ds.qualified] }));

  const inviteMember = (email) =>
    setTeam((t) => [
      ...t,
      { id: Date.now(), name: email.split('@')[0], email, role: 'Member', status: 'Invited' },
    ]);

  const updateSettings = (patch) => setSettings((s) => ({ ...s, ...patch }));

  const toggleNotification = (key) =>
    setSettings((s) => ({
      ...s,
      notifications: { ...s.notifications, [key]: !s.notifications[key] },
    }));

  return (
    <Ctx.Provider
      value={{
        contacts,
        deals,
        team,
        settings,
        activity,
        revenueByMonth,
        addContact,
        addDeal,
        inviteMember,
        updateSettings,
        toggleNotification,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
