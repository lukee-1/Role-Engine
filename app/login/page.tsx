"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-client";

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setNote("");
    const sb = supabaseBrowser();
    const { error } =
      mode === "in"
        ? await sb.auth.signInWithPassword({ email, password: pw })
        : await sb.auth.signUp({ email, password: pw });
    setBusy(false);
    if (error) { setNote(error.message); return; }
    if (mode === "up") { setNote("Account made. Check your email if confirmation is on, then sign in."); setMode("in"); return; }
    router.push("/profile");
    router.refresh();
  }

  return (
    <div className="authwrap">
      <h1>{mode === "in" ? "Sign in" : "Make an account"}</h1>
      <p>Your background and every run stay on your account and nowhere else.</p>
      <form onSubmit={go}>
        <input type="email" placeholder="Email" value={email} required
               onChange={(e) => setEmail(e.target.value)} />
        <input type="password" placeholder="Password, 8 characters or more" value={pw} required minLength={8}
               onChange={(e) => setPw(e.target.value)} />
        <button className="go" disabled={busy}>
          {busy ? "Working" : mode === "in" ? "Sign in" : "Create account"}
        </button>
      </form>
      {note && <p className="note err" style={{ marginTop: 14 }}>{note}</p>}
      <p className="alt">
        <button className="linky" onClick={() => { setMode(mode === "in" ? "up" : "in"); setNote(""); }}>
          {mode === "in" ? "No account? Make one" : "Already have an account? Sign in"}
        </button>
      </p>
    </div>
  );
}
