export const initialContacts = [
  { id: 1, name: 'Sarah Chen', company: 'Brightloop', email: 'sarah@brightloop.io', status: 'Customer' },
  { id: 2, name: 'Marcus Reid', company: 'Fondor Labs', email: 'marcus@fondor.com', status: 'Lead' },
  { id: 3, name: 'Priya Nair', company: 'Zentrix', email: 'priya@zentrix.co', status: 'Customer' },
  { id: 4, name: 'Tom Okafor', company: 'Hexawave', email: 'tom@hexawave.dev', status: 'Lead' },
  { id: 5, name: 'Elena Vostra', company: 'Cloudmere', email: 'elena@cloudmere.com', status: 'Churned' },
  { id: 6, name: 'Dev Sharma', company: 'Kitefall', email: 'dev@kitefall.app', status: 'Customer' },
];

export const initialDeals = {
  qualified: [
    { id: 11, title: 'Brightloop expansion', company: 'Brightloop', value: 24000 },
    { id: 12, title: 'Hexawave starter plan', company: 'Hexawave', value: 6500 },
    { id: 13, title: 'Kitefall annual', company: 'Kitefall', value: 12800 },
  ],
  proposal: [
    { id: 21, title: 'Zentrix enterprise', company: 'Zentrix', value: 58000 },
    { id: 22, title: 'Fondor pilot', company: 'Fondor Labs', value: 9200 },
  ],
  closed: [
    { id: 31, title: 'Cloudmere renewal', company: 'Cloudmere', value: 31000 },
    { id: 32, title: 'Brightloop starter', company: 'Brightloop', value: 4800 },
  ],
};

export const initialTeam = [
  { id: 1, name: 'Aditya Mittal', email: 'aditya@nimbuscrm.dev', role: 'Owner', status: 'Active' },
  { id: 2, name: 'Sofia Lindqvist', email: 'sofia@nimbuscrm.dev', role: 'Admin', status: 'Active' },
  { id: 3, name: 'James Park', email: 'james@nimbuscrm.dev', role: 'Member', status: 'Active' },
];

export const activity = [
  { id: 1, text: 'Sarah Chen upgraded to the Pro plan', time: '12 min ago' },
  { id: 2, text: 'New deal created: Zentrix enterprise', time: '1 h ago' },
  { id: 3, text: 'Marcus Reid opened your proposal email', time: '3 h ago' },
  { id: 4, text: 'Tom Okafor was added as a lead', time: 'yesterday' },
  { id: 5, text: 'Cloudmere renewal marked as closed won', time: 'yesterday' },
];

export const revenueByMonth = [
  { month: 'Jan', value: 32 },
  { month: 'Feb', value: 41 },
  { month: 'Mar', value: 38 },
  { month: 'Apr', value: 55 },
  { month: 'May', value: 49 },
  { month: 'Jun', value: 68 },
];
