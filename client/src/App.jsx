import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Home, Calendar, MapPin, Wallet, Users, ClipboardCheck, ClipboardList, UserCog, Database, FileBarChart, LayoutDashboard, Map, Target, BarChart3, Settings, ScrollText, MessageSquare, Sparkles, CalendarCheck, Package } from "lucide-react";

import { useAuth } from "./context/AuthContext.jsx";
import ManagerVisits from "./pages/manager/ManagerVisits.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import Layout from "./components/Layout.jsx";
import Login from "./pages/Login.jsx";

import MrHome from "./pages/mr/MrHome.jsx";
import TourPlan from "./pages/mr/TourPlan.jsx";
import MrPlanDetail from "./pages/mr/MrPlanDetail.jsx";
import MrLogVisit from "./pages/mr/MrLogVisit.jsx";
import MrVisitDetail from "./pages/mr/MrVisitDetail.jsx";
import MrAttendance from "./pages/mr/Attendance.jsx";
import MrExpenses from "./pages/mr/Expenses.jsx";

import ManagerDashboard from "./pages/manager/ManagerDashboard.jsx";
import Approvals from "./pages/manager/Approvals.jsx";
import PlanDetail from "./pages/manager/PlanDetail.jsx";
import ManagerExpenseDetail from "./pages/manager/ManagerExpenseDetail.jsx";
import Team from "./pages/manager/Team.jsx";
import TeamMap from "./pages/manager/TeamMap.jsx";

import AdminDashboard from "./pages/admin/AdminDashboard.jsx";
import AdminUsers from "./pages/admin/Users.jsx";
import UserDetail from "./pages/admin/UserDetail.jsx";
import MasterData from "./pages/admin/MasterData.jsx";
import ContactDetail from "./pages/admin/ContactDetail.jsx";
import ProductDetail from "./pages/admin/ProductDetail.jsx";
import Reports from "./pages/admin/Reports.jsx";
import LogDetail from "./pages/admin/LogDetail.jsx";
import ExpenseDetail from "./pages/admin/ExpenseDetail.jsx";
import CompanyMap from "./pages/admin/CompanyMap.jsx";
import SettingsPage from "./pages/admin/SettingsPage.jsx";
import AuditLog from "./pages/admin/AuditLog.jsx";
import TargetsStock from "./pages/manager/TargetsStock.jsx";
import Analytics from "./pages/Analytics.jsx";
import Profile from "./pages/Profile.jsx";
import Messages from "./pages/Messages.jsx";
import Assistant from "./pages/Assistant.jsx";
import MrTargets from "./pages/mr/MrTargets.jsx";
import MrAnalytics from "./pages/mr/MrAnalytics.jsx";
import MrSamples from "./pages/mr/MrSamples.jsx";
import MrMap from "./pages/mr/MrMap.jsx";
import AttendanceOverview from "./pages/manager/AttendanceOverview.jsx";

const mrNav = [
  { to: "/mr", label: "Home", icon: Home, end: true },
  { to: "/mr/plan", label: "Tour Plan", icon: Calendar },
  { to: "/mr/attendance", label: "Attendance", icon: MapPin },
  { to: "/mr/expenses", label: "Expenses", icon: Wallet },
  { to: "/mr/targets", label: "Targets", icon: Target },
  { to: "/mr/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/mr/samples", label: "Samples", icon: Package },
  { to: "/mr/map", label: "Map", icon: Map },
  { to: "/messages", label: "Messages", icon: MessageSquare },
  { to: "/assistant", label: "AI Assistant", icon: Sparkles },
];

const managerNav = [
  { to: "/manager", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/manager/approvals", label: "Approvals", icon: ClipboardCheck },
  { to: "/manager/visits", label: "Visits", icon: ClipboardList },
  { to: "/manager/team", label: "Team", icon: Users },
  { to: "/manager/attendance", label: "Attendance", icon: CalendarCheck },
  { to: "/manager/targets", label: "Targets", icon: Target },
  { to: "/manager/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/manager/map", label: "Map", icon: Map },
  { to: "/messages", label: "Messages", icon: MessageSquare },
  { to: "/assistant", label: "AI Assistant", icon: Sparkles },
];

const adminNav = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/users", label: "Users", icon: UserCog },
  { to: "/admin/master-data", label: "Master Data", icon: Database },
  { to: "/admin/map", label: "Map", icon: Map },
  { to: "/admin/reports", label: "Reports", icon: FileBarChart },
  { to: "/admin/attendance", label: "Attendance", icon: CalendarCheck },
  { to: "/admin/targets", label: "Targets", icon: Target },
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/admin/settings", label: "Settings", icon: Settings },
  { to: "/admin/audit", label: "Audit Log", icon: ScrollText },
  { to: "/messages", label: "Messages", icon: MessageSquare },
  { to: "/assistant", label: "AI Assistant", icon: Sparkles },
];

function ProfileRoute() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const nav = user.role === "Admin" ? adminNav : user.role === "Manager" ? managerNav : mrNav;
  return <Layout navItems={nav} portalLabel={`${user.role === "MR" ? "MR" : user.role} Portal`}><Profile /></Layout>;
}

function MessagesRoute() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const nav = user.role === "Admin" ? adminNav : user.role === "Manager" ? managerNav : mrNav;
  return <Layout navItems={nav} portalLabel={`${user.role === "MR" ? "MR" : user.role} Portal`}><Messages /></Layout>;
}

function AssistantRoute() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const nav = user.role === "Admin" ? adminNav : user.role === "Manager" ? managerNav : mrNav;
  return <Layout navItems={nav} portalLabel={`${user.role === "MR" ? "MR" : user.role} Portal`}><Assistant /></Layout>;
}

function NotFound() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const home = user.role === "MR" ? "/mr" : user.role === "Manager" ? "/manager" : "/admin";
  return (
    <div style={{ padding: 48, textAlign: "center" }}>
      <h2>Page not found</h2>
      <p style={{ margin: "8px 0 16px" }}>{window.location.pathname}</p>
      <a href={home} className="btn btn-primary">Go to home</a>
    </div>
  );
}

function HomeRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "MR") return <Navigate to="/mr" replace />;
  if (user.role === "Manager") return <Navigate to="/manager" replace />;
  return <Navigate to="/admin" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<Login />} />

      <Route path="/mr" element={<ProtectedRoute allow={["MR"]}><Layout navItems={mrNav} portalLabel="MR Portal"><MrHome /></Layout></ProtectedRoute>} />
      <Route path="/mr/plan" element={<ProtectedRoute allow={["MR"]}><Layout navItems={mrNav} portalLabel="MR Portal"><TourPlan /></Layout></ProtectedRoute>} />
      <Route path="/mr/plan/:id" element={<ProtectedRoute allow={["MR"]}><Layout navItems={mrNav} portalLabel="MR Portal"><MrPlanDetail /></Layout></ProtectedRoute>} />
      <Route path="/mr/visits/new" element={<ProtectedRoute allow={["MR"]}><Layout navItems={mrNav} portalLabel="MR Portal"><MrLogVisit /></Layout></ProtectedRoute>} />
      <Route path="/mr/visits/:id" element={<ProtectedRoute allow={["MR"]}><Layout navItems={mrNav} portalLabel="MR Portal"><MrVisitDetail /></Layout></ProtectedRoute>} />
      <Route path="/mr/attendance" element={<ProtectedRoute allow={["MR"]}><Layout navItems={mrNav} portalLabel="MR Portal"><MrAttendance /></Layout></ProtectedRoute>} />
      <Route path="/mr/expenses" element={<ProtectedRoute allow={["MR"]}><Layout navItems={mrNav} portalLabel="MR Portal"><MrExpenses /></Layout></ProtectedRoute>} />

      <Route path="/manager" element={<ProtectedRoute allow={["Manager"]}><Layout navItems={managerNav} portalLabel="Manager Portal"><ManagerDashboard /></Layout></ProtectedRoute>} />
      <Route path="/manager/approvals" element={<ProtectedRoute allow={["Manager"]}><Layout navItems={managerNav} portalLabel="Manager Portal"><Approvals /></Layout></ProtectedRoute>} />
      <Route path="/manager/approvals/plans/:id" element={<ProtectedRoute allow={["Manager"]}><Layout navItems={managerNav} portalLabel="Manager Portal"><PlanDetail /></Layout></ProtectedRoute>} />
      <Route path="/manager/approvals/expenses/:id" element={<ProtectedRoute allow={["Manager"]}><Layout navItems={managerNav} portalLabel="Manager Portal"><ManagerExpenseDetail /></Layout></ProtectedRoute>} />
      <Route path="/manager/visits" element={<ProtectedRoute allow={["Manager"]}><Layout navItems={managerNav} portalLabel="Manager Portal"><ManagerVisits /></Layout></ProtectedRoute>} />
      <Route path="/manager/team" element={<ProtectedRoute allow={["Manager"]}><Layout navItems={managerNav} portalLabel="Manager Portal"><Team /></Layout></ProtectedRoute>} />
      <Route path="/manager/map" element={<ProtectedRoute allow={["Manager"]}><Layout navItems={managerNav} portalLabel="Manager Portal"><TeamMap /></Layout></ProtectedRoute>} />

      <Route path="/admin" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><AdminDashboard /></Layout></ProtectedRoute>} />
      <Route path="/admin/users" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><AdminUsers /></Layout></ProtectedRoute>} />
      <Route path="/admin/users/:id" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><UserDetail /></Layout></ProtectedRoute>} />
      <Route path="/admin/master-data" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><MasterData /></Layout></ProtectedRoute>} />
      <Route path="/admin/master-data/contacts/:id" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><ContactDetail /></Layout></ProtectedRoute>} />
      <Route path="/admin/master-data/products/:id" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><ProductDetail /></Layout></ProtectedRoute>} />
      <Route path="/admin/map" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><CompanyMap /></Layout></ProtectedRoute>} />
      <Route path="/admin/reports" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><Reports /></Layout></ProtectedRoute>} />
      <Route path="/admin/reports/logs/:id" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><LogDetail /></Layout></ProtectedRoute>} />
      <Route path="/admin/reports/expenses/:id" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><ExpenseDetail /></Layout></ProtectedRoute>} />

      <Route path="/manager/targets" element={<ProtectedRoute allow={["Manager"]}><Layout navItems={managerNav} portalLabel="Manager Portal"><TargetsStock /></Layout></ProtectedRoute>} />
      <Route path="/manager/analytics" element={<ProtectedRoute allow={["Manager"]}><Layout navItems={managerNav} portalLabel="Manager Portal"><Analytics /></Layout></ProtectedRoute>} />
      <Route path="/admin/targets" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><TargetsStock /></Layout></ProtectedRoute>} />
      <Route path="/admin/analytics" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><Analytics /></Layout></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><SettingsPage /></Layout></ProtectedRoute>} />
      <Route path="/admin/audit" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><AuditLog /></Layout></ProtectedRoute>} />
      <Route path="/mr/targets" element={<ProtectedRoute allow={["MR"]}><Layout navItems={mrNav} portalLabel="MR Portal"><MrTargets /></Layout></ProtectedRoute>} />
      <Route path="/mr/analytics" element={<ProtectedRoute allow={["MR"]}><Layout navItems={mrNav} portalLabel="MR Portal"><MrAnalytics /></Layout></ProtectedRoute>} />
      <Route path="/mr/map" element={<ProtectedRoute allow={["MR"]}><Layout navItems={mrNav} portalLabel="MR Portal"><MrMap /></Layout></ProtectedRoute>} />
      <Route path="/mr/samples" element={<ProtectedRoute allow={["MR"]}><Layout navItems={mrNav} portalLabel="MR Portal"><MrSamples /></Layout></ProtectedRoute>} />
      <Route path="/manager/attendance" element={<ProtectedRoute allow={["Manager"]}><Layout navItems={managerNav} portalLabel="Manager Portal"><AttendanceOverview /></Layout></ProtectedRoute>} />
      <Route path="/admin/attendance" element={<ProtectedRoute allow={["Admin"]}><Layout navItems={adminNav} portalLabel="Admin Portal"><AttendanceOverview /></Layout></ProtectedRoute>} />
      <Route path="/profile" element={<ProfileRoute />} />
      <Route path="/messages" element={<ProtectedRoute allow={["MR", "Manager", "Admin"]}><MessagesRoute /></ProtectedRoute>} />
      <Route path="/assistant" element={<ProtectedRoute allow={["MR", "Manager", "Admin"]}><AssistantRoute /></ProtectedRoute>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
