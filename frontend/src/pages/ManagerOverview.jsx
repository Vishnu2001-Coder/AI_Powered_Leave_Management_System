import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getManagerDashboard, getPendingRequests } from '../services/managerService'
import { Loading, ErrorState } from '../components/UI'

export default function ManagerOverview() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [pending, setPending] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const [dashboardResponse, pendingResponse] = await Promise.all([
          getManagerDashboard(user.employeeId),
          getPendingRequests(user.employeeId),
        ])
        if (!active) return
        setData(dashboardResponse.data.data)
        setPending(pendingResponse.data.data || [])
      } catch (e) {
        if (active) setError(e?.response?.data?.message || 'Unable to load manager overview.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [user.employeeId])

  if (loading) return <Loading label="Loading manager overview..." />
  if (error) return <ErrorState message={error} />

  const dateText = (value) => value ? new Date(value).toLocaleDateString() : '—'

  return (
    <div className="manager-overview">
      <div className="manager-page-heading">
        <div><p>MANAGEMENT OVERVIEW</p><h1>Welcome back, {data.manager.name}</h1><span>{data.manager.employeeId} · {user.department}</span></div>
        <button type="button" onClick={() => navigate('/manager/requests')}>Review pending requests</button>
      </div>

      <div className="manager-stat-grid">
        <article><span>Total team requests</span><strong>{data.totalRequests}</strong><small>All recorded requests</small></article>
        <article className="manager-stat-warning"><span>Pending</span><strong>{data.pendingRequests}</strong><small>Requires attention</small></article>
        <article className="manager-stat-success"><span>Approved</span><strong>{data.approvedRequests}</strong><small>Confirmed leave</small></article>
        <article className="manager-stat-danger"><span>Rejected</span><strong>{data.rejectedRequests}</strong><small>Declined requests</small></article>
        <article><span>Team members</span><strong>{data.teamMembers}</strong><small>Active direct reports</small></article>
      </div>

      <div className="manager-dashboard-grid">
        <section className="manager-panel manager-recent-panel">
          <div className="manager-panel-heading"><div><p>TEAM ACTIVITY</p><h2>Recent leave requests</h2></div></div>
          {data.recentRequests?.length ? (
            <div className="manager-table-wrap"><table><thead><tr><th>Employee</th><th>Leave type</th><th>Dates</th><th>Days</th><th>Status</th></tr></thead><tbody>
              {data.recentRequests.map((request) => (
                <tr key={request._id}><td><strong>{request.userId?.name || '—'}</strong><small>{request.userId?.employeeId || '—'}</small></td><td>{request.leaveTypeId?.name || '—'}</td><td>{dateText(request.startDate)} – {dateText(request.endDate)}</td><td>{request.totalDays}</td><td><span className={`manager-status manager-status-${request.status?.toLowerCase()}`}>{request.status}</span></td></tr>
              ))}
            </tbody></table></div>
          ) : <p className="manager-empty-text">No recent team leave requests.</p>}
        </section>

        <section className="manager-panel manager-attention-panel">
          <div className="manager-panel-heading"><div><p>REQUESTS</p><h2>Needs attention</h2></div></div>
          {pending.length ? (
            <div className="manager-attention-list">
              {pending.slice(0, 5).map((request) => (
                <button type="button" key={request._id} onClick={() => navigate('/manager/requests')}>
                  <div><strong>{request.userId?.name || 'Employee'}</strong><small>{request.leaveTypeId?.name || 'Leave'} · {request.totalDays} day(s)</small></div>
                  <span>Review</span>
                </button>
              ))}
            </div>
          ) : <p className="manager-empty-text">No pending requests require attention.</p>}
        </section>
      </div>
    </div>
  )
}
