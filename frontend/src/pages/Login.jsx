import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getErrorMessage } from '../services/api'

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await login(form.email.trim(), form.password)
      const workspaces = data.workspaces || []
      const role = data.user?.role?.toUpperCase()
      const department = data.user?.department?.toUpperCase()
      const isHRManager = role === 'MANAGER' && department === 'HR'
      const isITManager = role === 'MANAGER' && department === 'IT'

      if (isHRManager) {
        localStorage.setItem('leave_workspace', 'HR')
        navigate('/hr/home', { replace: true })
        return
      }

      if (isITManager) {
        localStorage.setItem('leave_workspace', 'MANAGER')
        navigate('/manager/home', { replace: true })
        return
      }

      if (role === 'EMPLOYEE') {
        localStorage.setItem('leave_workspace', 'EMPLOYEE')
        navigate('/employee/dashboard', { replace: true })
        return
      }

      const workspace = workspaces.includes('ADMIN') ? 'ADMIN' : workspaces.includes('HR') ? 'HR' : workspaces.includes('MANAGER') ? 'MANAGER' : 'EMPLOYEE'
      localStorage.setItem('leave_workspace', workspace)
      navigate(`/${workspace.toLowerCase()}/dashboard`, { replace: true })
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to sign in.'))
    } finally { setLoading(false) }
  }

  return <div className="login-page"><section className="login-brand"><div className="brand large"><span className="brand-mark">L</span><span>Leave<span>Flow</span></span></div><div><p className="eyebrow">ENTERPRISE LEAVE MANAGEMENT</p><h1>Plan better.<br />Stay connected.</h1><p>Apply, review and manage leave from one simple workspace.</p></div></section><section className="login-form-side"><form className="login-card" onSubmit={handleSubmit}><p className="eyebrow">WELCOME BACK</p><h2>Sign in to your account</h2>{error && <div className="error-state">{error}</div>}<label>Email address<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@company.com" /></label><label>Password<input type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Enter your password" /></label><button className="button primary wide" disabled={loading}>{loading ? 'Signing in...' : 'Sign in'}</button></form></section></div>
}
