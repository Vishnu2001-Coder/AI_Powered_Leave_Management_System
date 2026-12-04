import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function ProtectedRoute({ workspace }) {
  const { session, workspaces } = useAuth()
  const location = useLocation()
  if (!session) return <Navigate to="/login" replace state={{ from: location }} />
  if (workspace && !workspaces.includes(workspace)) return <Navigate to="/workspace" replace />
  return <Outlet />
}

export function PermissionRoute({ permission, children }) {
  const { hasPermission } = useAuth()
  if (!hasPermission(permission)) return <Navigate to="/workspace" replace />
  return children
}
