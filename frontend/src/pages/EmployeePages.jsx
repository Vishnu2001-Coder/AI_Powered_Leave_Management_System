import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { getLeaveBalance, getLeaveHistory } from '../services/employeeService'
import { applyLeave, getMyLeaveRequests, getLeaveTypes, getLeavePolicies, getLeaveRequest, updateLeaveRequest, cancelLeaveRequest } from '../services/leaveService'
import { askPolicyAssistant, getLeaveSummary, composeLeave, employeeChat } from '../services/aiService'
import { Card, StatusBadge, Loading, ErrorState, EmptyState, Modal, Table, Toast } from '../components/UI'

const dateText = (value) => value ? new Date(value).toLocaleDateString() : '—'

export function ApplyLeave() {
  const [types, setTypes] = useState([])
  const [policies, setPolicies] = useState([])
  const [form, setForm] = useState({ leaveTypeId: '', startDate: '', endDate: '', reason: '', medicalCertificateUrl: '' })
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState(null)

  useEffect(() => {
    Promise.all([getLeaveTypes(), getLeavePolicies()])
      .then(([typesResponse, policiesResponse]) => {
        setTypes(typesResponse.data.data || [])
        setPolicies(policiesResponse.data.data || [])
      })
      .catch((e) => setError(e?.response?.data?.message || 'Unable to load leave options.'))
      .finally(() => setLoading(false))
  }, [])

  const selectedType = types.find((item) => item._id === form.leaveTypeId)
  const selectedPolicy = policies.find((policy) => (policy.leaveTypeId?._id || policy.leaveTypeId) === form.leaveTypeId)
  let duration = 0
  if (form.startDate && form.endDate) {
    const start = new Date(`${form.startDate}T00:00:00Z`)
    const end = new Date(`${form.endDate}T00:00:00Z`)
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end >= start) {
      duration = Math.floor((end - start) / 86400000) + 1
    }
  }
  const isSickLeave = selectedType?.name?.trim().toLowerCase() === 'sick leave'
  const documentThreshold = selectedPolicy?.documentThreshold ?? 2
  const documentRequired = isSickLeave ? duration > documentThreshold : selectedPolicy?.requiresDocument === true

  const submitLeave = async (event) => {
    event.preventDefault()
    setError('')
    if (!form.leaveTypeId || !form.startDate || !form.endDate || !form.reason.trim()) {
      setError('Complete all required fields.')
      return
    }
    if (form.endDate < form.startDate) {
      setError('End date cannot be before start date.')
      return
    }
    if (selectedPolicy?.maxConsecutiveDays && duration > selectedPolicy.maxConsecutiveDays) {
      setError(`Maximum consecutive leave allowed is ${selectedPolicy.maxConsecutiveDays} days.`)
      return
    }
    if (documentRequired && !form.medicalCertificateUrl.trim()) {
      setError('Medical certificate URL is required for sick leave exceeding 2 days.')
      return
    }

    setSubmitting(true)
    try {
      await applyLeave({ ...form, reason: form.reason.trim(), medicalCertificateUrl: form.medicalCertificateUrl.trim() || undefined })
      setToast({ message: 'Leave request submitted successfully.' })
      setForm({ leaveTypeId: '', startDate: '', endDate: '', reason: '', medicalCertificateUrl: '' })
    } catch (e) {
      setError(e?.response?.data?.message || 'Unable to submit leave request.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <Loading label="Loading leave form..." />

  return <div>
    <Toast toast={toast} />
    <div className="page-heading"><div><p className="eyebrow">EMPLOYEE · LEAVE</p><h1>Apply for leave</h1><p>Submit a request for approval.</p></div></div>
    {error && <ErrorState message={error} />}
    <form className="form-card" onSubmit={submitLeave}>
      <div className="form-grid">
        <label>Leave type *<select value={form.leaveTypeId} onChange={(e) => setForm({ ...form, leaveTypeId: e.target.value })}><option value="">Select leave type</option>{types.map((item) => <option key={item._id} value={item._id}>{item.name} · {item.annualAllowance} days</option>)}</select></label>
        <label>Start date *<input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></label>
        <label>End date *<input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></label>
        <label>{documentRequired ? 'Supporting document URL *' : 'Supporting document URL'}<input type="url" required={documentRequired} value={form.medicalCertificateUrl} onChange={(e) => setForm({ ...form, medicalCertificateUrl: e.target.value })} placeholder="https://..." /></label>
        <label className="span-2">Reason *<textarea rows="4" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Briefly explain the reason for leave" /></label>
      </div>
      {isSickLeave && duration > 0 && <div className={`policy-preview ${documentRequired ? 'policy-required' : ''}`}><strong>{documentRequired ? 'Medical certificate is required for sick leave exceeding 2 days.' : 'Medical certificate is not required for sick leave of up to 2 days.'}</strong><small>Calculated duration: {duration} day(s)</small></div>}
      {selectedPolicy && !isSickLeave && <div className="policy-preview"><strong>Applicable policy: {selectedPolicy.policyName}</strong><p>{selectedPolicy.description}</p><small>Maximum consecutive days: {selectedPolicy.maxConsecutiveDays || 'Not specified'} · Document required: {selectedPolicy.requiresDocument ? 'Yes' : 'No'}</small></div>}
      <button className="button primary" disabled={submitting}>{submitting ? 'Submitting...' : 'Submit request'}</button>
    </form>
  </div>
}

export function MyRequests() {
  const { user, hasPermission } = useAuth()
  const [rows, setRows] = useState([])
  const [types, setTypes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState(null)
  const [detail, setDetail] = useState(null)
  const [edit, setEdit] = useState(null)
  const [toast, setToast] = useState(null)
  const load = async () => { setLoading(true); try { const [r,t] = await Promise.all([getMyLeaveRequests(user.employeeId), getLeaveTypes()]); setRows(r.data.data || []); setTypes(t.data.data || []) } catch(e){setError(e?.response?.data?.message || 'Unable to load leave requests.')} finally{setLoading(false)} }
  useEffect(() => { load() }, [user.employeeId])
  const openDetail = async (row) => { setSelected(row); try { const r=await getLeaveRequest(row._id); setDetail(r.data.data) } catch { setDetail(row) } }
  const cancel = async (row) => { if (!window.confirm('Cancel this pending leave request?')) return; try { await cancelLeaveRequest(row._id); setToast({message:'Leave request cancelled.'}); setSelected(null); load() } catch(e){setError(e?.response?.data?.message || 'Unable to cancel request.')} }
  const saveEdit = async (event) => { event.preventDefault(); try { await updateLeaveRequest(edit._id, {leaveTypeId:edit.leaveTypeId, startDate:edit.startDate?.slice(0,10), endDate:edit.endDate?.slice(0,10), reason:edit.reason, medicalCertificateUrl:edit.medicalCertificateUrl || undefined}); setToast({message:'Leave request updated.'}); setEdit(null); load() } catch(e){setError(e?.response?.data?.message || 'Unable to update request.')} }
  const filtered = rows.filter((r) => (!status || r.status === status) && (!search || JSON.stringify(r).toLowerCase().includes(search.toLowerCase())))
  if (loading) return <Loading label="Loading leave requests..." />
  return <div><Toast toast={toast}/><div className="page-heading"><div><p className="eyebrow">EMPLOYEE · LEAVE</p><h1>My leave requests</h1><p>Track and manage your submitted requests.</p></div></div>{error && <ErrorState message={error}/>}<div className="toolbar"><input className="search" value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search requests..."/><select value={status} onChange={(e)=>setStatus(e.target.value)}><option value="">All statuses</option><option>PENDING</option><option>APPROVED</option><option>REJECTED</option><option>CANCELLED</option></select></div>{filtered.length ? <Table columns={[{key:'requestNumber',label:'Request',render:r=><strong>{r.requestNumber}</strong>},{key:'leaveType',label:'Leave type',render:r=>r.leaveTypeId?.name||'—'},{key:'dates',label:'Dates',render:r=>`${dateText(r.startDate)} – ${dateText(r.endDate)}`},{key:'totalDays',label:'Days'},{key:'status',label:'Status',render:r=><StatusBadge status={r.status}/>}]} rows={filtered} actions={(r)=><div className="row-actions"><button className="text-button" onClick={()=>openDetail(r)}>View</button>{r.status==='PENDING'&&hasPermission('UPDATE_OWN_LEAVE')&&<button className="text-button" onClick={()=>setEdit({...r,leaveTypeId:r.leaveTypeId?._id||r.leaveTypeId,startDate:r.startDate?.slice(0,10),endDate:r.endDate?.slice(0,10),medicalCertificateUrl:r.medicalCertificateUrl||''})}>Edit</button>}{r.status==='PENDING'&&hasPermission('CANCEL_OWN_LEAVE')&&<button className="text-button danger" onClick={()=>cancel(r)}>Cancel</button>}</div>}/>:<EmptyState text="No leave requests match your filters."/>}<Modal open={!!selected} title="Leave request details" onClose={()=>setSelected(null)}>{detail&&<div className="detail-grid"><div><span>Request number</span><strong>{detail.requestNumber}</strong></div><div><span>Status</span><StatusBadge status={detail.status}/></div><div><span>Leave type</span><strong>{detail.leaveTypeId?.name||'—'}</strong></div><div><span>Duration</span><strong>{detail.totalDays} day(s)</strong></div><div className="span-2"><span>Reason</span><p>{detail.reason}</p></div></div>}</Modal><Modal open={!!edit} title="Update pending request" onClose={()=>setEdit(null)}><form className="form-grid" onSubmit={saveEdit}><label>Leave type<select value={edit?.leaveTypeId||''} onChange={(e)=>setEdit({...edit,leaveTypeId:e.target.value})}>{types.map((t)=><option key={t._id} value={t._id}>{t.name}</option>)}</select></label><label>Start date<input type="date" value={edit?.startDate||''} onChange={(e)=>setEdit({...edit,startDate:e.target.value})}/></label><label>End date<input type="date" value={edit?.endDate||''} onChange={(e)=>setEdit({...edit,endDate:e.target.value})}/></label><label>Supporting document URL<input type="url" value={edit?.medicalCertificateUrl||''} onChange={(e)=>setEdit({...edit,medicalCertificateUrl:e.target.value})} placeholder="https://..."/></label><label className="span-2">Reason<textarea value={edit?.reason||''} onChange={(e)=>setEdit({...edit,reason:e.target.value})}/></label><button className="button primary span-2">Save changes</button></form></Modal></div>
}

export function LeaveBalance() {
  const { user } = useAuth(); const [rows,setRows]=useState([]); const [loading,setLoading]=useState(true); const [error,setError]=useState('')
  useEffect(()=>{getLeaveBalance(user.employeeId).then(r=>setRows(r.data.data||[])).catch(e=>setError(e?.response?.data?.message||'Unable to load balances.')).finally(()=>setLoading(false))},[user.employeeId])
  if(loading)return <Loading label="Loading leave balance..."/>; if(error)return <ErrorState message={error}/>
  return <div><div className="page-heading"><div><p className="eyebrow">EMPLOYEE · LEAVE</p><h1>Leave balance</h1><p>Available, used and total leave days.</p></div></div>{rows.length?<div className="balance-grid">{rows.map((b)=><Card key={b._id} title={b.leaveTypeId?.name||'Leave'} value={`${b.availableLeaves} available`} tone="green"><div className="balance-bar"><span style={{width:`${b.totalLeaves?Math.min(100,(b.usedLeaves/b.totalLeaves)*100):0}%`}}/></div><div className="balance-meta"><span>Used: {b.usedLeaves}</span><span>Total: {b.totalLeaves}</span><span>Year: {b.year}</span></div></Card>)}</div>:<EmptyState text="No leave balances are available."/>}</div>
}

export function LeaveHistory() {
  const { user } = useAuth()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [year, setYear] = useState('')
  const [leaveType, setLeaveType] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    getLeaveHistory(user._id)
      .then((response) => setRows(response.data.data || []))
      .catch((e) => setError(e?.response?.data?.message || 'Unable to load history.'))
      .finally(() => setLoading(false))
  }, [user._id])

  if (loading) return <Loading label="Loading leave history..." />
  if (error) return <ErrorState message={error} />

  const years = [...new Set(rows.map((row) => new Date(row.startDate).getFullYear()).filter(Boolean))].sort((a, b) => b - a)
  const types = [...new Set(rows.map((row) => row.leaveTypeId?.name).filter(Boolean))]
  const filtered = rows.filter((row) =>
    (!year || new Date(row.startDate).getFullYear().toString() === year) &&
    (!leaveType || row.leaveTypeId?.name === leaveType) &&
    (!status || row.status === status)
  )
  const approvedDays = rows.filter((row) => row.status === 'APPROVED').reduce((sum, row) => sum + Number(row.totalDays || 0), 0)
  const approvedCount = rows.filter((row) => row.status === 'APPROVED').length
  const pendingCount = rows.filter((row) => row.status === 'PENDING').length
  const rejectedCount = rows.filter((row) => row.status === 'REJECTED').length

  return <div>
    <div className="page-heading"><div><p className="eyebrow">EMPLOYEE · LEAVE</p><h1>Leave history</h1><p>Review past and current leave requests.</p></div></div>
    <div className="stats-grid">
      <Card title="Approved leave days" value={approvedDays} subtitle="total approved days" tone="green" />
      <Card title="Approved requests" value={approvedCount} tone="green" />
      <Card title="Pending requests" value={pendingCount} tone="amber" />
      <Card title="Rejected requests" value={rejectedCount} tone="red" />
    </div>
    <div className="toolbar">
      <select value={year} onChange={(event) => setYear(event.target.value)}><option value="">All years</option>{years.map((item) => <option key={item} value={item}>{item}</option>)}</select>
      <select value={leaveType} onChange={(event) => setLeaveType(event.target.value)}><option value="">All leave types</option>{types.map((item) => <option key={item}>{item}</option>)}</select>
      <select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option>APPROVED</option><option>PENDING</option><option>REJECTED</option><option>CANCELLED</option></select>
    </div>
    {filtered.length ? <Table
      columns={[
        { key: 'requestNumber', label: 'Request number', render: (row) => <strong>{row.requestNumber}</strong> },
        { key: 'leaveType', label: 'Leave type', render: (row) => row.leaveTypeId?.name || '—' },
        { key: 'startDate', label: 'Start date', render: (row) => dateText(row.startDate) },
        { key: 'endDate', label: 'End date', render: (row) => dateText(row.endDate) },
        { key: 'totalDays', label: 'Days' },
        { key: 'appliedDate', label: 'Applied date', render: (row) => row.createdAt ? dateText(row.createdAt) : '—' },
        { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
      ]}
      rows={filtered}
      actions={(row) => <button className="text-button" onClick={() => setSelected(row)}>View</button>}
    /> : <EmptyState title="No leave history" text="No requests match the selected filters." />}
    <Modal open={!!selected} title="Leave request details" onClose={() => setSelected(null)}>{selected && <div className="detail-grid"><div><span>Request</span><strong>{selected.requestNumber}</strong></div><div><span>Status</span><StatusBadge status={selected.status} /></div><div><span>Leave type</span><strong>{selected.leaveTypeId?.name || '—'}</strong></div><div><span>Duration</span><strong>{selected.totalDays} day(s)</strong></div><div><span>Start date</span><strong>{dateText(selected.startDate)}</strong></div><div><span>End date</span><strong>{dateText(selected.endDate)}</strong></div><div className="span-2"><span>Reason</span><p>{selected.reason || '—'}</p></div></div>}</Modal>
  </div>
}

export function LeaveTypes(){const [rows,setRows]=useState([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');useEffect(()=>{getLeaveTypes().then(r=>setRows(r.data.data||[])).catch(e=>setError(e?.response?.data?.message||'Unable to load leave types.')).finally(()=>setLoading(false))},[]);if(loading)return <Loading/>;if(error)return <ErrorState message={error}/>;return <div><div className="page-heading"><h1>Leave types</h1><p>Active leave categories.</p></div>{rows.length?<div className="resource-grid">{rows.map(r=><article className="resource-card" key={r._id}><div className="resource-icon">L</div><h3>{r.name}</h3><p>{r.description||'No description provided.'}</p><strong>{r.annualAllowance} days annually</strong></article>)}</div>:<EmptyState/>}</div>}

export function LeavePolicies(){const [rows,setRows]=useState([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');useEffect(()=>{getLeavePolicies().then(r=>setRows(r.data.data||[])).catch(e=>setError(e?.response?.data?.message||'Unable to load policies.')).finally(()=>setLoading(false))},[]);if(loading)return <Loading/>;if(error)return <ErrorState message={error}/>;return <div><div className="page-heading"><h1>Leave policies</h1><p>Active policy rules.</p></div>{rows.length?<div className="resource-grid">{rows.map(r=>{const sick=(r.leaveTypeId?.name||'').toLowerCase()==='sick leave';return <article className="resource-card" key={r._id}><p className="eyebrow">{r.leaveTypeId?.name||'Leave policy'}</p><h3>{r.policyName}</h3><p>{r.description}</p><div className="policy-meta"><span>Maximum: {r.maxConsecutiveDays??'Not specified'} days</span><span>{sick?'Document: Required beyond 2 days':'Document: '+(r.requiresDocument?'Required':'Not required')}</span></div></article>})}</div>:<EmptyState/>}</div>}

export function AIAssistant(){const [question,setQuestion]=useState('');const [answer,setAnswer]=useState('');const [loading,setLoading]=useState(false);const [error,setError]=useState('');const submit=async(e)=>{e.preventDefault();setError('');setLoading(true);try{const r=await askPolicyAssistant(question);setAnswer(r.data.answer)}catch(e){setError(e?.response?.data?.message||'Unable to generate a policy answer.')}finally{setLoading(false)}};return <ChatPage title="AI Leave Assistant" subtitle="Ask questions grounded in active leave policies." question={question} setQuestion={setQuestion} submit={submit} loading={loading} error={error} answer={answer} placeholder="How many annual leave days am I entitled to?"/>}

export function AISummary() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    getLeaveSummary(user.employeeId)
      .then((response) => setData(response.data))
      .catch((e) => setError(e?.response?.data?.message || 'Unable to generate summary.'))
      .finally(() => setLoading(false))
  }, [user.employeeId])

  if (loading) return <Loading label="Generating leave summary..." />
  if (error) return <ErrorState message={error} />

  const cleanSummary = (data.summary || '')
    .replace(/\*{1,3}/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^[-•]\s*/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return <div>
    <div className="page-heading"><div><p className="eyebrow">EMPLOYEE · AI INSIGHT</p><h1>Employee leave summary</h1><p>Generated from actual leave requests and balances.</p></div></div>
    <section className="summary-profile card-section">
      <p className="eyebrow">Employee details</p>
      <div className="detail-grid"><div><span>Name</span><strong>{data.employee.name}</strong></div><div><span>Employee ID</span><strong>{data.employee.employeeId}</strong></div><div><span>Department</span><strong>{data.employee.department}</strong></div></div>
    </section>
    <div className="stats-grid">
      <Card title="Total requests" value={data.statistics.totalRequests} />
      <Card title="Pending" value={data.statistics.pending} tone="amber" />
      <Card title="Approved" value={data.statistics.approved} tone="green" />
      <Card title="Rejected" value={data.statistics.rejected} tone="red" />
      <Card title="Used leaves" value={data.totalUsed} />
      <Card title="Available leaves" value={data.totalAvailable} tone="green" />
    </div>
    <section className="card-section"><div className="section-heading"><div><p className="eyebrow">REQUEST STATUS</p><h2>Status breakdown</h2></div></div><div className="status-breakdown"><span>Approved: <strong>{data.statistics.approved}</strong></span><span>Pending: <strong>{data.statistics.pending}</strong></span><span>Rejected: <strong>{data.statistics.rejected}</strong></span><span>Cancelled: <strong>{data.statistics.cancelled}</strong></span></div></section>
    <section className="card-section"><div className="section-heading"><div><p className="eyebrow">BALANCES</p><h2>Leave balance by type and year</h2></div></div>{data.balances?.length ? <Table columns={[{ key: 'leaveType', label: 'Leave type' }, { key: 'year', label: 'Year' }, { key: 'totalLeaves', label: 'Total' }, { key: 'usedLeaves', label: 'Used' }, { key: 'availableLeaves', label: 'Available' }]} rows={data.balances} /> : <EmptyState text="No leave balances are available." />}</section>
    <section className="ai-result ai-summary-result"><p className="eyebrow">Overall summary</p>{cleanSummary ? <p>{cleanSummary}</p> : <p className="muted">No AI explanation was returned.</p>}</section>
  </div>
}

export function AIComposer() {
  const { user } = useAuth()
  const [message, setMessage] = useState('')
  const [draft, setDraft] = useState(null)
  const [clarification, setClarification] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState(null)

  const generate = async (event) => {
    event.preventDefault()
    setError('')
    setClarification(null)
    setDraft(null)
    setLoading(true)
    try {
      const response = await composeLeave(user.employeeId, message)
      if (response.data.needsMoreInformation) {
        setClarification({
          message: response.data.message,
          missingInformation: response.data.missingInformation || [],
          extractedDetails: response.data.extractedDetails || null,
        })
      } else if (response.data.draft) {
        setDraft({ ...response.data.draft, medicalCertificateUrl: '' })
      } else {
        setError(response.data.message || 'More information is required.')
      }
    } catch (e) {
      setError(e?.response?.data?.message || 'Unable to compose leave.')
    } finally {
      setLoading(false)
    }
  }

  const submit = async () => {
    if (!draft) return
    if (draft.blockingIssues?.length) {
      setError(draft.blockingIssues.join(' '))
      return
    }
    try {
      await applyLeave({
        leaveTypeId: draft.leaveTypeId,
        startDate: draft.startDate,
        endDate: draft.endDate,
        reason: draft.reason,
        medicalCertificateUrl: draft.medicalCertificateUrl?.trim() || undefined,
      })
      setToast({ message: 'Leave request submitted successfully.' })
      setDraft(null)
      setMessage('')
      setError('')
    } catch (e) {
      setError(e?.response?.data?.message || 'Unable to submit leave request.')
    }
  }

  const updateDraftDate = (field, value) => {
    const next = { ...draft, [field]: value }
    if (next.startDate && next.endDate) {
      const start = new Date(`${next.startDate}T00:00:00Z`)
      const end = new Date(`${next.endDate}T00:00:00Z`)
      if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end >= start) {
        const totalDays = Math.floor((end - start) / 86400000) + 1
        const isSick = next.leaveType?.trim().toLowerCase() === 'sick leave'
        const requiresDocument = isSick ? totalDays > 2 : Boolean(next.requiresDocument)
        const crossYear = start.getUTCFullYear() !== end.getUTCFullYear()
        setDraft({
          ...next,
          totalDays,
          requiresDocument,
          readyToSubmit: !crossYear,
          blockingIssues: crossYear
            ? ['The leave request crosses two calendar years.']
            : (next.blockingIssues || []).filter((item) => item !== 'The leave request crosses two calendar years.')
        })
        return
      }
    }
    setDraft(next)
  }

  const canConfirmDraft = !!draft &&
    !draft.blockingIssues?.length &&
    !!draft.leaveTypeId &&
    !!draft.startDate &&
    !!draft.endDate &&
    draft.endDate >= draft.startDate &&
    new Date(draft.startDate).getUTCFullYear() === new Date(draft.endDate).getUTCFullYear() &&
    !!draft.reason?.trim() &&
    (!draft.requiresDocument || !!draft.medicalCertificateUrl?.trim())

  return <div>
    <Toast toast={toast} />
    <div className="page-heading"><div><p className="eyebrow">EMPLOYEE · AI</p><h1>AI leave composer</h1><p>Describe your leave requirement and review the generated draft before submission.</p></div></div>
    <form className="form-card" onSubmit={generate}><label>Describe your leave<textarea rows="4" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="I need 3 days of casual leave from 2027-01-08 for a family trip." /></label><button className="button primary" disabled={loading || !message.trim()}>{loading ? 'Generating...' : 'Generate draft'}</button></form>
    {error && <ErrorState message={error} />}
    {clarification && <section className="clarification-card"><p className="eyebrow">More information needed</p><h2>{clarification.message}</h2>{clarification.missingInformation.length > 0 && <ul>{clarification.missingInformation.map((item) => <li key={item}>{item}</li>)}</ul>}<p className="muted">Add the missing details to your description, then generate the draft again.</p></section>}
    {draft && <section className="draft-card">
      <p className="eyebrow">Draft preview</p><h2>Review leave draft</h2>
      <div className="form-grid">
        <label>Leave type<input value={draft.leaveType || ''} disabled /></label>
        <label>Start date<input type="date" value={draft.startDate || ''} onChange={(event) => updateDraftDate('startDate', event.target.value)} /></label>
        <label>End date<input type="date" value={draft.endDate || ''} onChange={(event) => updateDraftDate('endDate', event.target.value)} /></label>
        <label>Supporting document URL<input type="url" required={draft.requiresDocument} value={draft.medicalCertificateUrl || ''} onChange={(event) => setDraft({ ...draft, medicalCertificateUrl: event.target.value })} placeholder="https://..." /></label>
        <label className="span-2">Reason<textarea rows="3" value={draft.reason || ''} onChange={(event) => setDraft({ ...draft, reason: event.target.value })} /></label>
      </div>
      <div className="detail-grid"><div><span>Total days</span><strong>{draft.totalDays}</strong></div><div><span>Available balance</span><strong>{draft.balance?.availableLeaves ?? '—'}</strong></div></div>
      {draft.blockingIssues?.length > 0 && <div className="error-state">{draft.blockingIssues.join(' ')}</div>}
      {draft.warnings?.length > 0 && <div className="warning-state">{draft.warnings.join(' ')}</div>}
      {draft.requiresDocument && <div className="warning-state">A medical certificate URL is required for this sick leave duration.</div>}
      <button className="button primary" disabled={!canConfirmDraft} onClick={submit}>Confirm and submit leave</button>
    </section>}
  </div>
}

export function PersonalCopilot(){const {user}=useAuth();const [messages,setMessages]=useState([]);const [message,setMessage]=useState('');const [loading,setLoading]=useState(false);const send=async(e)=>{e.preventDefault();if(!message.trim())return;const text=message.trim();setMessages(m=>[...m,{role:'user',text}]);setMessage('');setLoading(true);try{const r=await employeeChat(user.employeeId,text);setMessages(m=>[...m,{role:'assistant',text:r.data.answer}])}catch(e){setMessages(m=>[...m,{role:'assistant',text:e?.response?.data?.message||'Unable to answer.'}])}finally{setLoading(false)}};return <ChatInterface title="Personal AI leave copilot" messages={messages} message={message} setMessage={setMessage} send={send} loading={loading} />}

function ChatPage({title,subtitle,question,setQuestion,submit,loading,error,answer,placeholder}){return <div><div className="page-heading"><h1>{title}</h1><p>{subtitle}</p></div><form className="chat-panel" onSubmit={submit}><div className="chat-answer">{loading?<Loading label="Generating response..."/>:answer?<><strong>AI response</strong><p>{answer}</p></>:<p className="muted">Your answer will appear here.</p>}</div>{error&&<ErrorState message={error}/>}<div className="chat-compose"><input value={question} onChange={(e)=>setQuestion(e.target.value)} placeholder={placeholder}/><button className="button primary" disabled={loading||!question.trim()}>Send</button></div></form></div>}

function ChatInterface({title,messages,message,setMessage,send,loading}){return <div><div className="page-heading"><h1>{title}</h1><p>Ask about your balances, requests and leave policies.</p></div><div className="chat-panel"><div className="chat-messages">{messages.length===0&&<EmptyState title="Start a conversation" text="Ask a leave-related question."/>}{messages.map((m,i)=><div key={i} className={`chat-message ${m.role}`}><strong>{m.role==='user'?'You':'AI'}</strong><p>{m.text}</p></div>)}{loading&&<Loading label="Thinking..."/>}</div><form className="chat-compose" onSubmit={send}><input value={message} onChange={(e)=>setMessage(e.target.value)} placeholder="Ask about your leave..."/><button className="button primary" disabled={loading||!message.trim()}>Send</button></form></div></div>}
