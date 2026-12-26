import { Navigate, Route, Routes } from 'react-router-dom'
import LandingPage from './landing/LandingPage'
import DashboardLayout from './dashboard/DashboardLayout'
import Overview from './dashboard/pages/Overview'
import Policies from './dashboard/pages/Policies'
import Claims from './dashboard/pages/Claims'
import Cars from './dashboard/pages/Cars'
import Customers from './dashboard/pages/Customers'
import Reports from './dashboard/pages/Reports'
import AnalyticsApp from './analytics/AnalyticsApp'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/analytics" element={<AnalyticsApp />} />
      <Route path="/dashboard" element={<DashboardLayout />}>
        <Route index element={<Overview />} />
        <Route path="policies" element={<Policies />} />
        <Route path="claims" element={<Claims />} />
        <Route path="cars" element={<Cars />} />
        <Route path="vehicles" element={<Navigate to="/dashboard/cars" replace />} />
        <Route path="customers" element={<Customers />} />
        <Route path="reports" element={<Reports />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
