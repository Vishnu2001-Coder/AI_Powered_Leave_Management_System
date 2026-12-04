import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import Shell from './components/Shell'
import ManagerShell from './components/ManagerShell'
import HRManagerShell from './components/HRManagerShell'
import { ProtectedRoute, PermissionRoute } from './components/RouteGuards'
import Login from './pages/Login'
import WorkspaceRedirect from './pages/WorkspaceRedirect'
import { EmployeeDashboard, HRDashboard, AdminDashboard } from './pages/Dashboards'
import { ApplyLeave, MyRequests, LeaveBalance, LeaveHistory, LeaveTypes, LeavePolicies, AIAssistant, AISummary, AIComposer, PersonalCopilot } from './pages/EmployeePages'
import { PendingRequests, TeamDashboard, AILeaveReview, AIManagerCopilot } from './pages/ManagerPages'
import { EmployeeManagement, CreateEmployee, AllLeaveRequests, ReadOnlyLeaveTypes, ReadOnlyPolicies } from './pages/HRPages'
import ManagerHome from './pages/ManagerHome'
import ManagerOverview from './pages/ManagerOverview'
import HRManagerHome from './pages/HRManagerHome'
import HROverview from './pages/HROverview'

function AppRoutes() {
  return <Routes>
    <Route path="/login" element={<Login />} />
    <Route element={<ProtectedRoute />}>
      <Route element={<Shell />}>
        <Route path="/workspace" element={<WorkspaceRedirect />} />

        <Route element={<ProtectedRoute workspace="EMPLOYEE" />}><Route path="/employee/dashboard" element={<EmployeeDashboard />} /></Route>
        <Route element={<ProtectedRoute workspace="EMPLOYEE" />}><Route path="/employee/apply" element={<PermissionRoute permission="APPLY_LEAVE"><ApplyLeave /></PermissionRoute>} /></Route>
        <Route element={<ProtectedRoute workspace="EMPLOYEE" />}><Route path="/employee/requests" element={<PermissionRoute permission="VIEW_OWN_LEAVE"><MyRequests /></PermissionRoute>} /></Route>
        <Route element={<ProtectedRoute workspace="EMPLOYEE" />}><Route path="/employee/balance" element={<PermissionRoute permission="VIEW_OWN_LEAVE"><LeaveBalance /></PermissionRoute>} /></Route>
        <Route element={<ProtectedRoute workspace="EMPLOYEE" />}><Route path="/employee/history" element={<PermissionRoute permission="VIEW_OWN_LEAVE"><LeaveHistory /></PermissionRoute>} /></Route>
        <Route element={<ProtectedRoute workspace="EMPLOYEE" />}><Route path="/employee/types" element={<PermissionRoute permission="VIEW_LEAVE_TYPES"><LeaveTypes /></PermissionRoute>} /></Route>
        <Route element={<ProtectedRoute workspace="EMPLOYEE" />}><Route path="/employee/policies" element={<PermissionRoute permission="VIEW_LEAVE_POLICIES"><LeavePolicies /></PermissionRoute>} /></Route>
        <Route element={<ProtectedRoute workspace="EMPLOYEE" />}><Route path="/employee/ai-assistant" element={<AIAssistant />} /></Route>
        <Route element={<ProtectedRoute workspace="EMPLOYEE" />}><Route path="/employee/ai-summary" element={<AISummary />} /></Route>
        <Route element={<ProtectedRoute workspace="EMPLOYEE" />}><Route path="/employee/ai-composer" element={<AIComposer />} /></Route>
        <Route element={<ProtectedRoute workspace="EMPLOYEE" />}><Route path="/employee/copilot" element={<PersonalCopilot />} /></Route>

        <Route element={<ProtectedRoute workspace="ADMIN" />}><Route path="/admin/dashboard" element={<AdminDashboard />} /></Route>
        <Route element={<ProtectedRoute workspace="ADMIN" />}><Route path="/admin/employees" element={<PermissionRoute permission="MANAGE_EMPLOYEES"><EmployeeManagement /></PermissionRoute>} /></Route>
        <Route element={<ProtectedRoute workspace="ADMIN" />}><Route path="/admin/requests" element={<PermissionRoute permission="VIEW_ALL_LEAVE_REQUESTS"><AllLeaveRequests /></PermissionRoute>} /></Route>
        <Route element={<ProtectedRoute workspace="ADMIN" />}><Route path="/admin/types" element={<PermissionRoute permission="VIEW_LEAVE_TYPES"><ReadOnlyLeaveTypes /></PermissionRoute>} /></Route>
        <Route element={<ProtectedRoute workspace="ADMIN" />}><Route path="/admin/policies" element={<PermissionRoute permission="VIEW_LEAVE_POLICIES"><ReadOnlyPolicies /></PermissionRoute>} /></Route>
      </Route>

      <Route element={<ProtectedRoute workspace="MANAGER" />}>
        <Route path="/manager/home" element={<ManagerHome />} />
        <Route element={<ManagerShell />}>
          <Route path="/manager/dashboard" element={<PermissionRoute permission="VIEW_TEAM_DASHBOARD"><ManagerOverview /></PermissionRoute>} />
          <Route path="/manager/requests" element={<PermissionRoute permission="VIEW_TEAM_LEAVES"><PendingRequests /></PermissionRoute>} />
          <Route path="/manager/team" element={<PermissionRoute permission="VIEW_TEAM_DASHBOARD"><TeamDashboard /></PermissionRoute>} />
          <Route path="/manager/ai-review" element={<AILeaveReview />} />
          <Route path="/manager/copilot" element={<AIManagerCopilot />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute workspace="HR" />}>
        <Route path="/hr/home" element={<HRManagerHome />} />
        <Route element={<HRManagerShell />}>
          <Route path="/hr/dashboard" element={<PermissionRoute permission="MANAGE_EMPLOYEES"><HROverview /></PermissionRoute>} />
          <Route path="/hr/employees" element={<PermissionRoute permission="MANAGE_EMPLOYEES"><EmployeeManagement /></PermissionRoute>} />
          <Route path="/hr/create" element={<PermissionRoute permission="MANAGE_EMPLOYEES"><CreateEmployee /></PermissionRoute>} />
          <Route path="/hr/requests" element={<PermissionRoute permission="VIEW_ALL_LEAVE_REQUESTS"><AllLeaveRequests /></PermissionRoute>} />
          <Route path="/hr/types" element={<PermissionRoute permission="VIEW_LEAVE_TYPES"><ReadOnlyLeaveTypes /></PermissionRoute>} />
          <Route path="/hr/policies" element={<PermissionRoute permission="VIEW_LEAVE_POLICIES"><ReadOnlyPolicies /></PermissionRoute>} />
        </Route>
      </Route>
    </Route>
    <Route path="/" element={<Navigate to="/workspace" replace />} />
    <Route path="*" element={<Navigate to="/workspace" replace />} />
  </Routes>
}

export default function App() {
  return <BrowserRouter><AuthProvider><AppRoutes /></AuthProvider></BrowserRouter>
}
