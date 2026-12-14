import { useState } from "react";

import AuthGate from "./components/auth/AuthGate";
import Sidebar from "./components/layout/Sidebar";
import Topbar from "./components/layout/Topbar";
import Dashboard from "./pages/Dashboard";
import AuditLogs from "./pages/AuditLogs";

function App() {
  const [activePage, setActivePage] = useState("dashboard");

  return (
    <AuthGate>
      <div className="app">
        <Sidebar activePage={activePage} setActivePage={setActivePage} />

        <main className="main">
          <Topbar />

          {activePage === "dashboard" && <Dashboard />}
          {activePage === "audit" && <AuditLogs />}
        </main>
      </div>
    </AuthGate>
  );
}

export default App;