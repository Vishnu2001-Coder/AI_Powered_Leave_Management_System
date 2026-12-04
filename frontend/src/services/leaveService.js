import api from './api'

export const applyLeave = (payload) => api.post('/leaves', payload)
export const getAllLeaveRequests = () => api.get('/leaves')
export const getMyLeaveRequests = (employeeId) => api.get(`/leaves/my-requests/${employeeId}`)
export const getLeaveTypes = () => api.get('/leaves/types')
export const getLeavePolicies = () => api.get('/leaves/policies')
export const getLeaveRequest = (id) => api.get(`/leaves/${id}`)
export const updateLeaveRequest = (id, payload) => api.put(`/leaves/${id}`, payload)
export const cancelLeaveRequest = (id) => api.patch(`/leaves/${id}/cancel`)
