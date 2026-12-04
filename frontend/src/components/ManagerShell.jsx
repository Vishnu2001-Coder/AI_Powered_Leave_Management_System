import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import '../styles/ManagerWorkspace.css'

const managerLinks = [
  ['/manager/dashboard', 'Manager Overview'],
  ['/manager/requests', 'Pending Leave Approvals'],
  ['/manager/team', 'Team Dashboard'],
  ['/manager/ai-review', 'AI Leave Review'],
  ['/manager/copilot', 'AI Workforce Copilot'],
]

export default function ManagerShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)

  const handleLogout = () => {
    localStorage.removeItem('leave_workspace')
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="manager-shell">
      <aside className={`manager-sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="manager-sidebar-brand"><span className="manager-brand-mark">LF</span><div><strong>LeaveFlow</strong><small>Management</small></div></div>
        <nav className="manager-sidebar-nav">
          {managerLinks.map(([path, label]) => (
            <NavLink key={path} to={path} onClick={() => setMobileOpen(false)}>{label}</NavLink>
          ))}
        </nav>
        <div className="manager-sidebar-actions">
          <button type="button" onClick={() => navigate('/employee/dashboard')}>My Leave</button>
          <button type="button" onClick={() => navigate('/manager/home')}>Back to Manager Home</button>
        </div>
      </aside>
      {mobileOpen && <button type="button" className="manager-sidebar-overlay" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}

      <div className="manager-main">
        <header className="manager-topbar">
          <button type="button" className="manager-menu-button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>☰</button>
          <div className="manager-context"><span>TEAM OPERATIONS</span><strong>IT Management</strong></div>
          <div className="manager-profile">
            <div className="manager-avatar">{user?.name?.charAt(0) || 'M'}</div>
            <div><strong>{user?.name}</strong><small>{user?.department} · IT Manager</small></div>
            <button type="button" onClick={handleLogout}>Logout</button>
          </div>
        </header>
        <main className="manager-content"><Outlet /></main>
      </div>
    </div>
  )
}
