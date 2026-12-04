import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import '../styles/ManagerWorkspace.css'

export default function ManagerHome() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    localStorage.removeItem('leave_workspace')
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="manager-home">
      <header className="manager-home-header">
        <div className="manager-home-brand"><span className="manager-brand-mark">LF</span><span>LeaveFlow</span></div>
        <div className="manager-home-profile">
          <div><strong>{user?.name}</strong><small>{user?.department} · IT Manager</small></div>
          <button type="button" onClick={handleLogout}>Logout</button>
        </div>
      </header>

      <main className="manager-home-content">
        <div className="manager-home-heading">
          <p>MANAGER WORKSPACE</p>
          <h1>Good day, {user?.name}</h1>
          <span>Choose how you want to continue.</span>
        </div>

        <div className="manager-choice-grid">
          <button type="button" className="manager-choice-card" onClick={() => navigate('/employee/dashboard')}>
            <div className="manager-choice-icon manager-choice-icon-personal">M</div>
            <div>
              <p>MY LEAVE</p>
              <h2>Personal leave workspace</h2>
              <span>Apply for leave and manage your personal leave information.</span>
            </div>
            <strong className="manager-choice-arrow" aria-hidden="true">→</strong>
          </button>

          <button type="button" className="manager-choice-card" onClick={() => {
            localStorage.setItem('leave_workspace', 'MANAGER')
            navigate('/manager/dashboard')
          }}>
            <div className="manager-choice-icon manager-choice-icon-team">T</div>
            <div>
              <p>TEAM APPROVALS</p>
              <h2>Management workspace</h2>
              <span>Review and manage leave requests submitted by your team.</span>
            </div>
            <strong className="manager-choice-arrow" aria-hidden="true">→</strong>
          </button>
        </div>
      </main>
    </div>
  )
}
