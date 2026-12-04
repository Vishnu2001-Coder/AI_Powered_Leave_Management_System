import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getLeaveBalance, getEmployees } from '../services/employeeService'
import { getMyLeaveRequests, getAllLeaveRequests } from '../services/leaveService'
import { getManagerDashboard, getPendingRequests } from '../services/managerService'
import { Card, Loading, ErrorState } from '../components/UI'

function countRequests(requests) { return {
  total: requests.length,
  pending: requests.filter((r) => r.status === 'PENDING').length,
  approved: requests.filter((r) => r.status === 'APPROVED').length,
  rejected: requests.filter((r) => r.status === 'REJECTED').length,
  cancelled: requests.filter((r) => r.status === 'CANCELLED').length,
}}

export function EmployeeDashboard() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [balances, setBalances] = useState([])
  const [requests, setRequests] = useState([])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const [balanceResponse, requestResponse] = await Promise.all([
          getLeaveBalance(user.employeeId),
          getMyLeaveRequests(user.employeeId),
        ])
        if (!active) return
        setBalances(balanceResponse.data.data || [])
        setRequests(requestResponse.data.data || [])
      } catch (e) {
        if (active) setError(e?.response?.data?.message || 'Unable to load your dashboard.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [user.employeeId])

  if (loading) return <Loading label="Loading employee dashboard..." />
  if (error) return <ErrorState message={error} />

  const counts = countRequests(requests)
  const totalAvailable = balances.reduce((sum, item) => sum + Number(item.availableLeaves || 0), 0)
  const totalUsed = balances.reduce((sum, item) => sum + Number(item.usedLeaves || 0), 0)
  const today = new Date()
  const upcoming = requests
    .filter((item) => item.status === 'APPROVED' && new Date(item.startDate) >= today)
    .sort((a, b) => new Date(a.startDate) - new Date(b.startDate))
    .slice(0, 5)
  const recent = [...requests].sort((a, b) => new Date(b.createdAt || b.startDate) - new Date(a.createdAt || a.startDate)).slice(0, 8)

  return <div>
    <div className="page-heading">
      <div><p className="eyebrow">EMPLOYEE WORKSPACE</p><h1>Welcome back, {user.name}</h1><p>{user.employeeId} · {user.department} · {user.role}</p></div>
      <div className="quick-actions"><NavLink className="button primary" to="/employee/apply">Apply for leave</NavLink><NavLink className="button secondary" to="/employee/history">View history</NavLink></div>
    </div>

    <div className="stats-grid stats-grid-six">
      <Card title="Total requests" value={counts.total} subtitle="all time" />
      <Card title="Approved" value={counts.approved} subtitle="confirmed leave" tone="green" />
      <Card title="Pending" value={counts.pending} subtitle="awaiting review" tone="amber" />
      <Card title="Rejected" value={counts.rejected} subtitle="not approved" tone="red" />
      <Card title="Available leaves" value={totalAvailable} subtitle="days remaining" tone="green" />
      <Card title="Used leaves" value={totalUsed} subtitle="days taken" />
    </div>

    <section className="dashboard-grid">
      <article className="card-section balance-overview">
        <div className="section-heading"><div><p className="eyebrow">LEAVE ALLOCATION</p><h2>Balance overview</h2></div></div>
        {balances.length ? <div className="balance-progress-list">{balances.map((item) => {
          const total = Number(item.totalLeaves || 0)
          const used = Number(item.usedLeaves || 0)
          const available = Number(item.availableLeaves || 0)
          const usedPercent = total ? Math.min(100, Math.max(0, (used / total) * 100)) : 0
          return <div className="balance-progress" key={item._id || `${item.leaveTypeId?._id}-${item.year}`}>
            <div className="balance-progress-head"><div><strong>{item.leaveTypeId?.name || 'Leave'}</strong><small>{item.year}</small></div><strong>{available} available</strong></div>
            <div className="balance-bar"><span style={{ width: `${usedPercent}%` }} /></div>
            <div className="balance-meta"><span>Total: {total}</span><span>Used: {used}</span><span>Available: {available}</span></div>
          </div>
        })}</div> : <p className="muted">No leave balances are available.</p>}
      </article>

      <article className="card-section upcoming-leaves">
        <div className="section-heading"><div><p className="eyebrow">UPCOMING</p><h2>Approved leave</h2></div></div>
        {upcoming.length ? <div className="activity-list">{upcoming.map((item) => <div className="activity" key={item._id}><div><strong>{item.leaveTypeId?.name || 'Leave'}</strong><small>{new Date(item.startDate).toLocaleDateString()} – {new Date(item.endDate).toLocaleDateString()} · {item.totalDays} day(s)</small></div><span className="status status-approved">APPROVED</span></div>)}</div> : <p className="muted">No upcoming approved leave.</p>}
      </article>
    </section>

    <section className="card-section">
      <div className="section-heading"><div><p className="eyebrow">ACTIVITY</p><h2>Recent leave requests</h2></div><NavLink className="text-button" to="/employee/requests">View all</NavLink></div>
      {recent.length ? <div className="table-wrap"><table><thead><tr><th>Request number</th><th>Leave type</th><th>Start date</th><th>End date</th><th>Days</th><th>Status</th></tr></thead><tbody>{recent.map((item) => <tr key={item._id}><td><strong>{item.requestNumber}</strong></td><td>{item.leaveTypeId?.name || '—'}</td><td>{new Date(item.startDate).toLocaleDateString()}</td><td>{new Date(item.endDate).toLocaleDateString()}</td><td>{item.totalDays}</td><td><span className={`status status-${item.status?.toLowerCase()}`}>{item.status}</span></td></tr>)}</tbody></table></div> : <p className="muted">No leave requests yet.</p>}
    </section>
  </div>
}

export function ManagerDashboard() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => { (async () => { try { const [dash, pending] = await Promise.all([getManagerDashboard(user.employeeId), getPendingRequests(user.employeeId)]); setData({ ...dash.data.data, pendingCount: pending.data.count }) } catch (e) { setError(e?.response?.data?.message || 'Unable to load manager dashboard.') } finally { setLoading(false) } })() }, [user])
  if (loading) return <Loading label="Loading manager dashboard..." />
  if (error) return <ErrorState message={error} />
  return <div><div className="page-heading"><div><p className="eyebrow">MANAGER WORKSPACE</p><h1>Team overview</h1><p>{data.manager.name} · {user.department}</p></div></div><div className="stats-grid"><Card title="Total requests" value={data.totalRequests} /><Card title="Pending" value={data.pendingRequests} tone="amber" /><Card title="Approved" value={data.approvedRequests} tone="green" /><Card title="Rejected" value={data.rejectedRequests} tone="red" /><Card title="Cancelled" value={data.cancelledRequests} /></div><section className="card-section"><h2>Team leave overview</h2><p className="muted">There are {data.pendingRequests} pending leave request(s) assigned to you. Use Pending Requests to review and take action.</p></section></div>
}

export function HRDashboard() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => { (async () => { try { const [employees, leaves] = await Promise.all([getEmployees(), getAllLeaveRequests()]); setData({ employees: employees.data.data || [], requests: leaves.data.data || [] }) } catch (e) { setError(e?.response?.data?.message || 'Unable to load HR dashboard.') } finally { setLoading(false) } })() }, [])
  if (loading) return <Loading label="Loading HR dashboard..." />
  if (error) return <ErrorState message={error} />
  const counts = countRequests(data.requests)
  return <div><div className="page-heading"><div><p className="eyebrow">HR WORKSPACE</p><h1>People & leave operations</h1><p>{user.name} · Human Resources</p></div></div><div className="stats-grid"><Card title="Employees" value={data.employees.length} /><Card title="All leave requests" value={counts.total} /><Card title="Pending" value={counts.pending} tone="amber" /><Card title="Approved" value={counts.approved} tone="green" /><Card title="Rejected" value={counts.rejected} tone="red" /></div></div>
}

export function AdminDashboard() {
  const { user, permissions, workspaces } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    (async () => {
      try {
        const employeesResponse = permissions.includes('MANAGE_EMPLOYEES') ? await getEmployees() : null
        const requestsResponse = permissions.includes('VIEW_ALL_LEAVE_REQUESTS') ? await getAllLeaveRequests() : null
        setData({
          employees: employeesResponse?.data?.data || [],
          requests: requestsResponse?.data?.data || [],
        })
      } catch (e) {
        setError(e?.response?.data?.message || 'Unable to load admin dashboard.')
      } finally {
        setLoading(false)
      }
    })()
  }, [permissions])
  if (loading) return <Loading label="Loading admin dashboard..." />
  if (error) return <ErrorState message={error} />
  const counts = countRequests(data.requests)
  return <div><div className="page-heading"><div><p className="eyebrow">ADMIN WORKSPACE</p><h1>Administration</h1><p>{user.name} · System Administrator</p></div></div><div className="stats-grid"><Card title="Employees" value={data.employees.length} /><Card title="Leave requests" value={counts.total} /><Card title="Available workspaces" value={workspaces.length} /><Card title="Permissions" value={permissions.length} /></div></div>
}
