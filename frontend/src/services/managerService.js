import api from './api'

export const getPendingRequests = (managerId) => api.get(`/manager/pending-requests/${managerId}`)
export const approveLeave = (id, comments) => api.patch(`/manager/${id}/approve`, { comments })
export const rejectLeave = (id, comments) => api.patch(`/manager/${id}/reject`, { comments })
export const getManagerDashboard = (managerId) => api.get(`/manager/${managerId}/dashboard`)
