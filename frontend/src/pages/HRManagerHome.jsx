import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import '../styles/HRWorkspace.css'

export default function HRManagerHome() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    localStorage.removeItem('leave_workspace')
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="hr-home">
      <header className="hr-home-header">
        <div className="hr-home-brand"><span>HR</span><strong>LeaveFlow</strong></div>
        <div className="hr-home-profile">
          <div><strong>{user?.name}</strong><small>{user?.department} · HR Manager</small></div>
          <button type="button" onClick={handleLogout}>Logout</button>
        </div>
      </header>
      <main className="hr-home-content">
        <div className="hr-home-heading">
          <p>HR MANAGER WORKSPACE</p>
          <h1>Good day, {user?.name}</h1>
          <span>Choose how you want to continue.</span>
        </div>
        <div className="hr-choice-grid">
          <button type="button" className="hr-choice-card" onClick={() => navigate('/employee/dashboard')}>
            <div className="hr-choice-icon hr-choice-personal">M</div>
            <div><p>MY LEAVE</p><h2>Personal leave workspace</h2><span>Apply for leave and manage your personal leave information.</span></div>
            <strong aria-hidden="true">→</strong>
          </button>
          <button type="button" className="hr-choice-card" onClick={() => {
            localStorage.setItem('leave_workspace', 'HR')
            navigate('/hr/dashboard')
          }}>
            <div className="hr-choice-icon hr-choice-team">T</div>
            <div><p>MANAGE EMPLOYEES</p><h2>HR management workspace</h2><span>Manage employees and review organization leave information.</span></div>
            <strong aria-hidden="true">→</strong>
          </button>
        </div>
      </main>
    </div>
  )
}
