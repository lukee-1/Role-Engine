"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-client";

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    const sb = supabaseBrowser();
    sb.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setEmail(s?.user?.email ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  const on = (p: string) => (path === p ? "navlink on" : "navlink");

  return (
    <header className="bar">
      <Link className="logo" href="/">Role Engine</Link>
      {email && (
        <nav>
          <Link className={on("/")} href="/">New run</Link>
          <Link className={on("/runs")} href="/runs">Runs</Link>
          <Link className={on("/profile")} href="/profile">You</Link>
        </nav>
      )}
      <span className="who">
        {email}
        {email && (
          <button
            className="signout"
            onClick={async () => {
              await supabaseBrowser().auth.signOut();
              router.push("/login");
              router.refresh();
            }}
          >
            Sign out
          </button>
        )}
      </span>
    </header>
  );
}
