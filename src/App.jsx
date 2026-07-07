import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { CrmProvider } from './crm/store.jsx';
import Layout from './crm/Layout.jsx';
import Dashboard from './crm/pages/Dashboard.jsx';
import Contacts from './crm/pages/Contacts.jsx';
import Deals from './crm/pages/Deals.jsx';
import Settings from './crm/pages/Settings.jsx';
import GuideAgent from './guide/GuideAgent.jsx';

export default function App() {
  return (
    <CrmProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/contacts" element={<Contacts />} />
            <Route path="/deals" element={<Deals />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </Layout>
        <GuideAgent />
      </BrowserRouter>
    </CrmProvider>
  );
}
