"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-client";

const FIELDS = ["name","email","linkedin","github","eligibility","resume","proof","voice","targets"] as const;
type Field = (typeof FIELDS)[number];
type Form = Record<Field, string>;
const EMPTY = Object.fromEntries(FIELDS.map((f) => [f, ""])) as Form;

export default function Profile() {
  const router = useRouter();
  const [form, setForm] = useState<Form>(EMPTY);
  const [note, setNote] = useState("");
  const [bad, setBad] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const sb = supabaseBrowser();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) { router.push("/login"); return; }
      const { data } = await sb.from("profiles").select("*").eq("id", user.id).single();
      if (data) setForm({ ...EMPTY, ...Object.fromEntries(FIELDS.map((f) => [f, data[f] ?? ""])) } as Form);
      else setForm({ ...EMPTY, email: user.email ?? "" });
      setReady(true);
    })();
  }, [router]);

  const set = (f: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((p) => ({ ...p, [f]: e.target.value }));

  async function save() {
    if (!form.resume.trim()) { setBad(true); setNote("Paste your resume. Nothing works well without it."); return; }
    const sb = supabaseBrowser();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { router.push("/login"); return; }
    const { error } = await sb.from("profiles")
      .upsert({ id: user.id, ...form, updated_at: new Date().toISOString() });
    setBad(!!error);
    setNote(error ? "Could not save: " + error.message : "Saved.");
  }

  if (!ready) return <div className="wrap narrow"><p className="status">Loading</p></div>;

  return (
    <div className="wrap narrow">
      <h2 className="pagetitle">You</h2>
      <p className="sub tight">Saved once. Every run reads it. Nothing leaves this page until you send it.</p>

      <div className="block">
        <h3>Who you are</h3>
        <div className="pair">
          <label>Name<input value={form.name} onChange={set("name")} /></label>
          <label>Email you send from<input type="email" value={form.email} onChange={set("email")} /></label>
        </div>
        <div className="pair">
          <label>LinkedIn<input type="url" value={form.linkedin} onChange={set("linkedin")} /></label>
          <label>GitHub<input type="url" value={form.github} onChange={set("github")} /></label>
        </div>
      </div>

      <div className="block flag">
        <h3>Where you can legally work</h3>
        <p className="hint">Checked before anything is written. Security-cleared and government roles need
          years of residence or citizenship and rarely say so in the advert. This is what stops you
          spending a week on a role that was never open to you.</p>
        <label className="full"><textarea rows={4} value={form.eligibility} onChange={set("eligibility")}
          placeholder="Nationality. Visa. How long you have lived in the country you are applying in. Whether you need sponsorship. Earliest start date." /></label>
      </div>

      <div className="block">
        <h3>Your background</h3>
        <label className="full">Resume, in full
          <textarea rows={12} value={form.resume} onChange={set("resume")}
            placeholder="Paste the whole thing. Roles, projects, stack, education." /></label>
        <label className="full">What you actually shipped
          <textarea rows={6} value={form.proof} onChange={set("proof")}
            placeholder="One per line. Real numbers only — these get quoted word for word into documents a hiring manager reads." /></label>
      </div>

      <div className="block">
        <h3>How you write</h3>
        <p className="hint">Paste one email you have actually sent. Anything, to anyone. Drafts get written
          to match your sentence length, your openings, how blunt you are when you ask for something.
          Leave it empty and the drafts read like every other AI email in that inbox.</p>
        <label className="full"><textarea rows={6} value={form.voice} onChange={set("voice")} /></label>
        <label className="full">Roles you want<input value={form.targets} onChange={set("targets")} /></label>
      </div>

      <div className="save">
        <span className={bad ? "note err" : "note ok"}>{note}</span>
        <button className="go" onClick={save}>Save</button>
      </div>
    </div>
  );
}
