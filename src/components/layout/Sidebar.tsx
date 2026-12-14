import {
  LayoutDashboard,
  LogOut,
  ScrollText,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "../../lib/supabaseClient";

type SidebarProps = {
  activePage: string;
  setActivePage: (page: string) => void;
};

function Sidebar({ activePage, setActivePage }: SidebarProps) {
  const handleSignOut = async () => {
    await supabase?.auth.signOut(); // AuthGate shows the login again
  };

  return (
    <aside className="sidebar">
      {/* LOGO */}
      <div>
        <div className="logo">
          <div className="logo-icon">
            <ShieldCheck size={17} />
          </div>

          <span>SafeStride</span>
        </div>

        {/* NAVIGATION */}
        <nav className="sidebar-nav">
          <button
            className={activePage === "dashboard" ? "active" : ""}
            onClick={() => setActivePage("dashboard")}
          >
            <LayoutDashboard size={17} />
            <span>Dashboard Overview</span>
          </button>

          <button
            className={activePage === "audit" ? "active" : ""}
            onClick={() => setActivePage("audit")}
          >
            <ScrollText size={17} />
            <span>Audit Logs</span>
          </button>
        </nav>
      </div>

      {/* SIGN OUT */}
      <button className="sign-out" onClick={handleSignOut}>
        <LogOut size={17} />
        <span>Sign Out</span>
      </button>
    </aside>
  );
}

export default Sidebar;