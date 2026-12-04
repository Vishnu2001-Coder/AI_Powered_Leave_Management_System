import api from './api'

export const askPolicyAssistant = (question) => api.post('/ai/assistant', { question })
export const getLeaveSummary = (employeeId) => api.get(`/ai/leave-summary/${employeeId}`)
export const composeLeave = (employeeId, message) => api.post('/ai/compose-leave', { employeeId, message })
export const employeeChat = (employeeId, message) => api.post('/ai/chat', { employeeId, message })
export const reviewLeaveRequest = (requestId, managerId) => api.get(`/ai/review/${requestId}`, { params: { managerId } })
export const managerCopilot = (managerId, question) => api.post('/ai/manager-copilot', { managerId, question })
