import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { supabase } from "../../lib/supabaseClient";

type AuthGateProps = {
  children: ReactNode;
};

const boxStyle: React.CSSProperties = {
  minHeight: "100vh",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  background: "#0e1013",
  color: "#f4f4f5",
};

const cardStyle: React.CSSProperties = {
  width: "340px",
  background: "#14161a",
  border: "1px solid #272a30",
  borderRadius: "12px",
  padding: "28px",
  display: "flex",
  flexDirection: "column",
  gap: "12px",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  background: "#1a1d24",
  color: "#f4f4f5",
  border: "1px solid #2f3540",
  borderRadius: "7px",
  padding: "10px",
  fontSize: "13px",
  boxSizing: "border-box",
};

function AuthGate({ children }: AuthGateProps) {
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const allowedRef = useRef(false);

  // Is the current session an admin?
  const verifyAdmin = async (): Promise<boolean> => {
    if (!supabase) return false;
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return false;

    const { data, error } = await supabase.rpc("is_admin");
    if (error || data !== true) {
      await supabase.auth.signOut();
      return false;
    }
    return true;
  };

  // On load, restore an existing session
  useEffect(() => {
    verifyAdmin().then((ok) => {
      setAllowed(ok);
      setChecking(false);
    });

    if (!supabase) return;
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        // only wipe the form when an admin who was logged in signs out
        if (allowedRef.current) {
          setEmail("");
          setPassword("");
          setMessage(null);
        }
        setAllowed(false);
      }
    });
    return () => listener.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    allowedRef.current = allowed;
  }, [allowed]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setMessage("Supabase is not configured.");
      return;
    }

    setBusy(true);
    setMessage(null);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setMessage("Wrong email or password.");
      setBusy(false);
      return;
    }

    const ok = await verifyAdmin();
    setBusy(false);

    if (!ok) {
      setMessage("This account does not have admin access.");
      return;
    }
    await supabase.rpc("log_auth_event", { p_action: "admin_signed_in" });
    setPassword("");
    setAllowed(true);
  };

  if (checking) {
    return (
      <div style={boxStyle}>
        <p style={{ fontSize: "13px", color: "#9ca3af" }}>Loading...</p>
      </div>
    );
  }

  if (allowed) return <>{children}</>;

  return (
    <div style={boxStyle}>
      <form style={cardStyle} onSubmit={handleLogin}>
        <h1 style={{ margin: 0, fontSize: "20px" }}>SafeStride Admin</h1>
        <p style={{ margin: 0, fontSize: "12px", color: "#9ca3af" }}>
          Sign in with your admin account.
        </p>

        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          style={inputStyle}
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          style={inputStyle}
        />

        {message && (
          <p style={{ margin: 0, fontSize: "12px", color: "#fca5a5" }}>
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          style={{
            background: "#f97316",
            color: "#fff",
            border: "none",
            borderRadius: "8px",
            padding: "10px",
            fontSize: "13px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}

export default AuthGate;