import { lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import AdminLayout from './layouts/AdminLayout'
import PALayout from './layouts/PALayout'
import CourseSelectionPage from './pages/CourseSelectionPage'
import EnquiryPage from './pages/EnquiryPage'
import LoginPage from './pages/LoginPage'
import { LOGIN_PATH, ROLES } from './utils/constants'

const DashboardPage = lazy(() => import('./pages/admin/DashboardPage'))
const EnquiriesPage = lazy(() => import('./pages/admin/EnquiriesPage'))
const MetaSyncPage = lazy(() => import('./pages/admin/MetaSyncPage'))
const PAManagementPage = lazy(() => import('./pages/admin/PAManagementPage'))
const CoursesPage = lazy(() => import('./pages/admin/CoursesPage'))

const PADashboardPage = lazy(() => import('./pages/pa/PADashboardPage'))
const PAEnquiriesPage = lazy(() => import('./pages/pa/PAEnquiriesPage'))

const isPanelHost = typeof window !== 'undefined' && window.location.hostname.startsWith('panel.')
const DEFAULT_ROUTE = isPanelHost ? LOGIN_PATH : '/courses'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={isPanelHost ? <Navigate to={LOGIN_PATH} replace /> : <CourseSelectionPage />} />
          <Route path="/courses" element={<CourseSelectionPage />} />
          <Route path="/enquiry" element={<EnquiryPage />} />
          <Route path={LOGIN_PATH} element={<LoginPage />} />
          <Route path="/admin/login" element={<Navigate to={LOGIN_PATH} replace />} />
          <Route path="/pa/login" element={<Navigate to={LOGIN_PATH} replace />} />

          {/* Admin Protected Routes */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute role={ROLES.ADMIN}>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="enquiries" element={<EnquiriesPage />} />
            <Route path="meta-sync" element={<MetaSyncPage />} />
            <Route path="pa-management" element={<PAManagementPage />} />
            <Route path="courses" element={<CoursesPage />} />
          </Route>

          {/* PA Protected Routes */}
          <Route
            path="/pa"
            element={
              <ProtectedRoute role={ROLES.PA}>
                <PALayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<PADashboardPage />} />
            <Route path="enquiries" element={<PAEnquiriesPage />} />
          </Route>

          <Route path="*" element={<Navigate to={DEFAULT_ROUTE} replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
