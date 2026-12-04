import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function WorkspaceRedirect() {
  const { session, defaultWorkspace, isITManager, isHRManager } = useAuth()
  if (!session) return <Navigate to="/login" replace />
  if (isHRManager) return <Navigate to="/hr/home" replace />
  if (isITManager) return <Navigate to="/manager/home" replace />
  return <Navigate to={`/${defaultWorkspace.toLowerCase()}/dashboard`} replace />
}
