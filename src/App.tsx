import { useState } from "react";

import AuthGate from "./components/auth/AuthGate";
import Sidebar from "./components/layout/Sidebar";
import Topbar from "./components/layout/Topbar";
import Dashboard from "./pages/Dashboard";
import RoutesMap from "./pages/RoutesMap";
import UserManagement from "./pages/UserManagement";
import SystemSettings from "./pages/SystemSettings";

function App() {
  const [activePage, setActivePage] = useState("dashboard");

  return (
    <AuthGate>
      <div className="app">
        <Sidebar activePage={activePage} setActivePage={setActivePage} />

        <main className="main">
          <Topbar />

          {activePage === "dashboard" && <Dashboard />}
          {activePage === "routes" && <RoutesMap />}
          {activePage === "users" && <UserManagement />}
          {activePage === "settings" && <SystemSettings />}
        </main>
      </div>
    </AuthGate>
  );
}

export default App;