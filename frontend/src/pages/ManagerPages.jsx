import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { getPendingRequests, approveLeave, rejectLeave, getManagerDashboard } from '../services/managerService'
import { reviewLeaveRequest, managerCopilot } from '../services/aiService'
import { Table, StatusBadge, Loading, ErrorState, EmptyState, Modal, Toast } from '../components/UI'

export function PendingRequests() {
  const { user, hasPermission } = useAuth()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [action, setAction] = useState(null)
  const [comments, setComments] = useState('')
  const [toast, setToast] = useState(null)
  const [search, setSearch] = useState('')
  const [leaveType, setLeaveType] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const response = await getPendingRequests(user.employeeId)
      setRows(response.data.data || [])
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to load pending requests.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [user.employeeId])

  const execute = async () => {
    if (!selected || !action) return
    setError('')
    try {
      if (action === 'approve') await approveLeave(selected._id, comments)
      else await rejectLeave(selected._id, comments)
      setToast({ message: `Leave request ${action === 'approve' ? 'approved' : 'rejected'} successfully.` })
      setAction(null)
      setComments('')
      setSelected(null)
      load()
    } catch (err) {
      setError(err?.response?.data?.message || `Unable to ${action} leave request.`)
    }
  }

  const types = [...new Set(rows.map((row) => row.leaveTypeId?.name).filter(Boolean))]
  const filteredRows = rows.filter((row) =>
    (!leaveType || row.leaveTypeId?.name === leaveType) &&
    (!search || JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))
  )

  if (loading) return <Loading label="Loading pending requests..." />
  if (error) return <ErrorState message={error} />

  return (
    <div>
      <Toast toast={toast} />
      <div className="page-heading"><div><p className="eyebrow">MANAGER WORKSPACE</p><h1>Pending leave requests</h1><p>Requests assigned to you for review.</p></div></div>
      <div className="filters">
        <div className="filter-group">
          <label>Search</label>
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by employee name, ID, or request number" />
        </div>
        <div className="filter-group">
          <label>Leave type</label>
          <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
            <option value="">All leave types</option>
            {types.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </div>
      </div>
      {filteredRows.length ? <Table
        columns={[
          { key: 'employee', label: 'Employee', render: (row) => <div><strong>{row.userId?.name}</strong><small>{row.userId?.employeeId} · {row.userId?.department}</small></div> },
          { key: 'leaveType', label: 'Leave type', render: (row) => row.leaveTypeId?.name || '—' },
          { key: 'dates', label: 'Dates', render: (row) => `${new Date(row.startDate).toLocaleDateString()} – ${new Date(row.endDate).toLocaleDateString()}` },
          { key: 'totalDays', label: 'Days' },
          { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
          { key: 'reason', label: 'Reason', render: (row) => row.reason },
        ]}
        rows={filteredRows}
        actions={(row) => <div className="row-actions">
          <button className="text-button" onClick={() => setSelected(row)}>View</button>
          {hasPermission('APPROVE_LEAVE') && <button className="text-button" onClick={() => { setSelected(row); setAction('approve') }}>Approve</button>}
          {hasPermission('REJECT_LEAVE') && <button className="text-button danger" onClick={() => { setSelected(row); setAction('reject') }}>Reject</button>}
        </div>}
      /> : <EmptyState title="No pending requests" text="Requests assigned to you will appear here." />}

      <Modal open={!!selected && !action} title="Leave request details" onClose={() => setSelected(null)}>
        {selected && <div className="detail-grid">
          <div><span>Employee</span><strong>{selected.userId?.name}</strong></div>
          <div><span>Employee ID</span><strong>{selected.userId?.employeeId}</strong></div>
          <div><span>Department</span><strong>{selected.userId?.department}</strong></div>
          <div><span>Status</span><StatusBadge status={selected.status} /></div>
          <div><span>Leave type</span><strong>{selected.leaveTypeId?.name}</strong></div>
          <div><span>Duration</span><strong>{selected.totalDays} day(s)</strong></div>
          <div className="span-2"><span>Reason</span><p>{selected.reason}</p></div>
        </div>}
      </Modal>

      <Modal open={!!action} title={action === 'approve' ? 'Approve leave request' : 'Reject leave request'} onClose={() => { setAction(null); setSelected(null); setComments('') }} footer={<>
        <button className="button secondary" onClick={() => setAction(null)}>Cancel</button>
        <button className={`button ${action === 'approve' ? 'primary' : 'danger'}`} onClick={execute}>{action === 'approve' ? 'Confirm Approve' : 'Confirm Reject'}</button>
      </>}>
        <p>Request: <strong>{selected?.requestNumber}</strong></p>
        <label>Comments<textarea rows="4" value={comments} onChange={(event) => setComments(event.target.value)} placeholder={action === 'approve' ? 'Approval comments' : 'Reason for rejection'} /></label>
      </Modal>
    </div>
  )
}

export function TeamDashboard() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => { getManagerDashboard(user.employeeId).then((response) => setData(response.data.data)).catch((err) => setError(err?.response?.data?.message || 'Unable to load team dashboard.')).finally(() => setLoading(false)) }, [user.employeeId])
  if (loading) return <Loading />
  if (error) return <ErrorState message={error} />
  return <div><div className="page-heading"><h1>Team dashboard</h1><p>Leave request workload for {data.manager.name}</p></div><div className="stats-grid">
    <div className="card"><strong className="card-value">{data.totalRequests}</strong><p>Total requests</p></div>
    <div className="card"><strong className="card-value">{data.pendingRequests}</strong><p>Pending</p></div>
    <div className="card"><strong className="card-value">{data.approvedRequests}</strong><p>Approved</p></div>
    <div className="card"><strong className="card-value">{data.rejectedRequests}</strong><p>Rejected</p></div>
    <div className="card"><strong className="card-value">{data.cancelledRequests}</strong><p>Cancelled</p></div>
  </div></div>
}

export function AILeaveReview() {
  const { user } = useAuth()
  const [requestId, setRequestId] = useState('')
  const [review, setReview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const response = await reviewLeaveRequest(requestId.trim(), user.employeeId)
      setReview(response.data.review)
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to review leave request.')
    } finally { setLoading(false) }
  }

  return <div><div className="page-heading"><h1>AI leave review</h1><p>Generate a neutral review without approving or rejecting.</p></div>
    <form className="form-card" onSubmit={submit}><label>Leave request ID or request number<input value={requestId} onChange={(event) => setRequestId(event.target.value)} placeholder="MongoDB ID or LR-number" /></label><button className="button primary" disabled={loading || !requestId.trim()}>{loading ? 'Reviewing...' : 'Generate review'}</button></form>
    {error && <ErrorState message={error} />}
    {review && <section className="ai-result"><p className="eyebrow">{review.recommendation}</p><h2>{review.employee} · {review.leaveType}</h2><p>{review.aiReview}</p>{review.issues?.length > 0 && <div className="error-state">{review.issues.join(' ')}</div>}{review.warnings?.length > 0 && <div className="warning-state">{review.warnings.join(' ')}</div>}</section>}
  </div>
}

export function AIManagerCopilot() {
  const { user } = useAuth()
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)

  const send = async (event) => {
    event.preventDefault()
    if (!question.trim()) return
    const text = question.trim()
    setMessages((current) => [...current, { role: 'user', text }])
    setQuestion('')
    setLoading(true)
    try {
      const response = await managerCopilot(user.employeeId, text)
      setMessages((current) => [...current, { role: 'assistant', text: response.data.answer }])
    } catch (err) {
      setMessages((current) => [...current, { role: 'assistant', text: err?.response?.data?.message || 'Unable to answer.' }])
    } finally { setLoading(false) }
  }

  return <div><div className="page-heading"><h1>AI workforce copilot</h1><p>Ask about team availability and leave trends.</p></div>
    <div className="chat-panel"><div className="chat-messages">
      {messages.length === 0 && <EmptyState title="Ask your workforce copilot" text="For example: Who is pending approval?" />}
      {messages.map((message, index) => <div className={`chat-message ${message.role}`} key={index}><strong>{message.role === 'user' ? user.name : 'AI'}</strong><p>{message.text}</p></div>)}
      {loading && <Loading label="Analyzing team data..." />}
    </div><form className="chat-compose" onSubmit={send}><input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about your team..." /><button className="button primary" disabled={loading || !question.trim()}>Send</button></form></div>
  </div>
}
