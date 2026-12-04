import api from './api'

export const getEmployees = () => api.get('/employees')
export const getEmployee = (employeeId) => api.get(`/employees/${employeeId}`)
export const createEmployee = (payload) => api.post('/employees', payload)
export const updateEmployee = (employeeId, payload) => api.patch(`/employees/${employeeId}`, payload)
export const deleteEmployee = (employeeId) => api.delete(`/employees/${employeeId}`)
export const getLeaveBalance = (employeeId) => api.get(`/employees/${employeeId}/leave-balance`)
export const getLeaveHistory = (mongoId) => api.get(`/employees/${mongoId}/leave-history`)
