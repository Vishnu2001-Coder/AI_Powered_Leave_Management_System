import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import '../styles/HRWorkspace.css'

const hrLinks = [
  ['/hr/dashboard', 'HR Overview'],
  ['/hr/employees', 'Employees'],
  ['/hr/create', 'Create Employee'],
  ['/hr/requests', 'All Leave Requests'],
  ['/hr/types', 'Leave Types'],
  ['/hr/policies', 'Leave Policies'],
]

export default function HRManagerShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)

  const handleLogout = () => {
    localStorage.removeItem('leave_workspace')
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="hr-shell">
      <aside className={`hr-sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="hr-sidebar-brand"><span>HR</span><div><strong>LeaveFlow</strong><small>Human Resources</small></div></div>
        <nav className="hr-sidebar-nav">
          {hrLinks.map(([path, label]) => <NavLink key={path} to={path} onClick={() => setMobileOpen(false)}>{label}</NavLink>)}
        </nav>
        <div className="hr-sidebar-actions">
          <button type="button" onClick={() => navigate('/employee/dashboard')}>My Leave</button>
          <button type="button" onClick={() => navigate('/hr/home')}>Back to HR Manager Home</button>
        </div>
      </aside>
      {mobileOpen && <button type="button" className="hr-sidebar-overlay" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <div className="hr-main">
        <header className="hr-topbar">
          <button type="button" className="hr-menu-button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>☰</button>
          <div className="hr-context"><span>PEOPLE OPERATIONS</span><strong>HR Management</strong></div>
          <div className="hr-profile">
            <div className="hr-avatar">{user?.name?.charAt(0) || 'H'}</div>
            <div><strong>{user?.name}</strong><small>{user?.department} · HR Manager</small></div>
            <button type="button" onClick={handleLogout}>Logout</button>
          </div>
        </header>
        <main className="hr-content"><Outlet /></main>
      </div>
    </div>
  )
}
