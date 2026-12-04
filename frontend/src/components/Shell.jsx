import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'

const employeeLinks = [
  ['/employee/dashboard', 'Overview'], ['/employee/apply', 'Apply for Leave'], ['/employee/requests', 'My Leave Requests'], ['/employee/balance', 'Leave Balance'], ['/employee/history', 'Leave History'], ['/employee/types', 'Leave Types'], ['/employee/policies', 'Leave Policies'], ['/employee/ai-assistant', 'AI Policy Assistant'], ['/employee/ai-summary', 'AI Leave Summary'], ['/employee/ai-composer', 'AI Leave Composer'], ['/employee/copilot', 'Personal Copilot'],
]
const managerLinks = [
  ['/manager/dashboard', 'Manager Dashboard'], ['/manager/requests', 'Pending Requests'], ['/manager/team', 'Team Dashboard'], ['/manager/ai-review', 'AI Leave Review'], ['/manager/copilot', 'AI Workforce Copilot'],
]
const hrLinks = [
  ['/hr/dashboard', 'HR Dashboard'], ['/hr/employees', 'Employees'], ['/hr/create', 'Create Employee'], ['/hr/requests', 'All Leave Requests'], ['/hr/types', 'Leave Types'], ['/hr/policies', 'Leave Policies'],
]
const adminLinks = [
  ['/admin/dashboard', 'Admin Dashboard'], ['/admin/employees', 'Employees'], ['/admin/requests', 'All Leave Requests'], ['/admin/types', 'Leave Types'], ['/admin/policies', 'Leave Policies'],
]

export default function Shell() {
  const { user, workspaces, permissions, logout, isITManager, isHRManager } = useAuth()
  const navigate = useNavigate()
  const [workspace, setWorkspace] = useState(localStorage.getItem('leave_workspace') || '')
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    if (isITManager || isHRManager) {
      setWorkspace('EMPLOYEE')
      localStorage.setItem('leave_workspace', 'EMPLOYEE')
      return
    }
    if (!workspace || !workspaces.includes(workspace)) {
      const initial = workspaces.includes('ADMIN') ? 'ADMIN' : workspaces.includes('HR') ? 'HR' : workspaces.includes('MANAGER') ? 'MANAGER' : 'EMPLOYEE'
      setWorkspace(initial)
      localStorage.setItem('leave_workspace', initial)
    }
  }, [workspaces, workspace, isITManager, isHRManager])

  const switchWorkspace = (next) => {
    setWorkspace(next)
    localStorage.setItem('leave_workspace', next)
    if (isITManager && next === 'MANAGER') {
      navigate('/manager/dashboard')
      return
    }
    if (isHRManager && next === 'HR') {
      navigate('/hr/dashboard')
      return
    }
    navigate(`/${next.toLowerCase()}/dashboard`)
  }

  let links = employeeLinks
  if (isITManager) links = employeeLinks
  if (!isITManager && workspace === 'MANAGER') links = [...employeeLinks.map((item) => [item[0], `Employee · ${item[1]}`]), ...managerLinks]
  if (workspace === 'HR') links = [...employeeLinks.map((item) => [item[0], `Employee · ${item[1]}`]), ...hrLinks]
  if (workspace === 'ADMIN') links = [...employeeLinks.map((item) => [item[0], `Employee · ${item[1]}`]), ...adminLinks]

  if (workspace === 'MANAGER' && !permissions.includes('VIEW_TEAM_LEAVES')) links = links.filter(([,]) => true)

  const handleLogout = () => {
    localStorage.removeItem('leave_workspace')
    logout()
    navigate('/login', { replace: true })
  }

  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
      <div className="brand"><span className="brand-mark">L</span><span>Leave<span>Flow</span></span></div>
      <nav>{links.map(([path, label]) => <NavLink key={path} to={path} onClick={() => setMobileOpen(false)}>{label}</NavLink>)}</nav>
    </aside>
    {mobileOpen && <button className="sidebar-overlay" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <div className="main-shell">
      <header className="topbar">
        <button className="menu-button" onClick={() => setMobileOpen(true)} aria-label="Open navigation">☰</button>
        <div className="workspace-control"><span>Workspace</span><select value={workspace} onChange={(event) => switchWorkspace(event.target.value)}>{workspaces.map((item) => <option key={item} value={item}>{item[0]}{item.slice(1).toLowerCase()}</option>)}</select></div>
        <div className="profile"><div className="avatar">{user?.name?.charAt(0) || 'U'}</div><div><strong>{user?.name}</strong><small>{user?.department} · {user?.role}</small></div><button onClick={handleLogout} className="logout-button">Logout</button></div>
      </header>
      <main className="content"><Outlet /></main>
    </div>
  </div>
}
