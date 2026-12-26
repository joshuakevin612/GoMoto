// In the order the data hangs together: a customer holds policies, a policy covers a car, a car has claims.
export const NAV = [
  { to: '/dashboard', label: 'Overview', end: true },
  { to: '/dashboard/customers', label: 'Customers' },
  { to: '/dashboard/policies', label: 'Policies' },
  { to: '/dashboard/cars', label: 'Cars' },
  { to: '/dashboard/claims', label: 'Claims' },
  { to: '/dashboard/reports', label: 'Reports' },
  { to: '/analytics', label: 'Analytics' },
] as const
