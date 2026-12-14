import { ScrollText } from "lucide-react";
import AuditLog from "../components/dashboard/AuditLog";

function AuditLogs() {
  return (
    <div className="content">
      <section className="page-heading">
        <div className="home-icon">
          <ScrollText size={20} />
        </div>

        <div>
          <h1>Audit Logs</h1>

          <div className="breadcrumb">
            <span>SafeStride</span>
            <b>/</b>
            <span>Admin Dashboard</span>
            <b>/</b>
            <strong>audit logs</strong>
          </div>
        </div>
      </section>

      <section style={{ marginTop: "20px" }}>
        <AuditLog />
      </section>
    </div>
  );
}

export default AuditLogs;