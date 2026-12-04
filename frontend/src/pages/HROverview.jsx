import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { getEmployees } from '../services/employeeService'
import { getAllLeaveRequests } from '../services/leaveService'
import { Loading, ErrorState } from '../components/UI'

export default function HROverview() {
  const { user } = useAuth()
  const [employees, setEmployees] = useState([])
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const [employeeResponse, leaveResponse] = await Promise.all([getEmployees(), getAllLeaveRequests()])
        if (!active) return
        setEmployees(employeeResponse.data.data || [])
        setRequests(leaveResponse.data.data || [])
      } catch (e) {
        if (active) setError(e?.response?.data?.message || 'Unable to load HR overview.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [])

  if (loading) return <Loading label="Loading HR overview..." />
  if (error) return <ErrorState message={error} />

  const count = (status) => requests.filter((request) => request.status === status).length

  return (
    <div className="hr-overview">
      <div className="hr-page-heading"><div><p>PEOPLE OPERATIONS</p><h1>Welcome back, {user?.name}</h1><span>Organization employee and leave overview</span></div></div>
      <div className="hr-stat-grid">
        <article><span>Employees</span><strong>{employees.length}</strong><small>Current employee records</small></article>
        <article><span>All leave requests</span><strong>{requests.length}</strong><small>Organization-wide</small></article>
        <article className="hr-stat-warning"><span>Pending</span><strong>{count('PENDING')}</strong><small>Awaiting action</small></article>
        <article className="hr-stat-success"><span>Approved</span><strong>{count('APPROVED')}</strong><small>Confirmed leave</small></article>
        <article className="hr-stat-danger"><span>Rejected</span><strong>{count('REJECTED')}</strong><small>Declined requests</small></article>
      </div>
      <section className="hr-panel">
        <div className="hr-panel-heading"><p>RECENT ACTIVITY</p><h2>Latest leave requests</h2></div>
        {requests.length ? <div className="hr-table-wrap"><table><thead><tr><th>Employee</th><th>Leave type</th><th>Dates</th><th>Days</th><th>Status</th></tr></thead><tbody>{[...requests].sort((a,b) => new Date(b.createdAt || b.startDate) - new Date(a.createdAt || a.startDate)).slice(0,8).map((request) => <tr key={request._id}><td><strong>{request.userId?.name || '—'}</strong><small>{request.userId?.employeeId || '—'}</small></td><td>{request.leaveTypeId?.name || '—'}</td><td>{new Date(request.startDate).toLocaleDateString()} – {new Date(request.endDate).toLocaleDateString()}</td><td>{request.totalDays}</td><td><span className={`hr-status hr-status-${request.status?.toLowerCase()}`}>{request.status}</span></td></tr>)}</tbody></table></div> : <p className="hr-empty">No leave requests available.</p>}
      </section>
    </div>
  )
}
