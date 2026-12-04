import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { login as loginRequest } from '../services/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('leave_session')) } catch { return null }
  })

  useEffect(() => {
    const expire = () => setSession(null)
    window.addEventListener('leave-session-expired', expire)
    return () => window.removeEventListener('leave-session-expired', expire)
  }, [])

  const login = async (email, password) => {
    const response = await loginRequest(email, password)
    const data = response.data
    localStorage.setItem('leave_token', data.token)
    localStorage.setItem('leave_session', JSON.stringify(data))
    setSession(data)
    return data
  }

  const logout = () => {
    localStorage.removeItem('leave_token')
    localStorage.removeItem('leave_session')
    setSession(null)
  }

  const hasPermission = (permission) => !!session?.permissions?.includes(permission)
  const hasWorkspace = (workspace) => !!session?.workspaces?.includes(workspace)

  const defaultWorkspace = useMemo(() => {
    const workspaces = session?.workspaces || []
    if (workspaces.includes('ADMIN')) return 'ADMIN'
    if (workspaces.includes('HR')) return 'HR'
    if (workspaces.includes('MANAGER')) return 'MANAGER'
    return 'EMPLOYEE'
  }, [session])

  const role = session?.user?.role?.toUpperCase()
  const department = session?.user?.department?.toUpperCase()
  const isITManager = role === 'MANAGER' && department === 'IT'
  const isHRManager = role === 'MANAGER' && department === 'HR'

  return (
    <AuthContext.Provider value={{ session, user: session?.user, permissions: session?.permissions || [], workspaces: session?.workspaces || [], login, logout, hasPermission, hasWorkspace, defaultWorkspace, isITManager, isHRManager }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
