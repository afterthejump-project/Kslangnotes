"use client";

import React, { useEffect, useMemo, useState } from "react";
import { auth, db } from "@/firebase";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from "firebase/auth";

type ActionGuide = "🟢" | "🟡" | "🔴";

const CATEGORY_OPTIONS = ["SNS", "YouTube", "Office", "Generation"] as const;
type CategoryOption = (typeof CATEGORY_OPTIONS)[number];

export default function AdminPage() {
  const [user, setUser] = useState<User | null>(null);
  const [authMsg, setAuthMsg] = useState<string>("");

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthMsg("");
    });
  }, []);

  const login = async () => {
    setAuthMsg("");
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (e: any) {
      setAuthMsg(`❌ Sign-in failed: ${e?.message || "unknown error"}`);
    }
  };

  const logout = async () => {
    setAuthMsg("");
    try {
      await signOut(auth);
    } catch (e: any) {
      setAuthMsg(`❌ Sign-out failed: ${e?.message || "unknown error"}`);
    }
  };

  // Form state
  const [term, setTerm] = useState("");
  const [meaning, setMeaning] = useState("");
  const [category, setCategory] = useState<CategoryOption>("SNS");
  const [actionGuide, setActionGuide] = useState<ActionGuide>("🟢");
  const [safe, setSafe] = useState("");
  const [caution, setCaution] = useState("");
  const [avoid, setAvoid] = useState("");
  const [msg, setMsg] = useState<string>("");

  const termTrim = useMemo(() => term.trim(), [term]);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setMsg("Saving…");

    if (!user) {
      setMsg("❌ Please sign in to add a term.");
      return;
    }

    if (!termTrim) {
      setMsg("❌ Please enter a term.");
      return;
    }

    try {
      const ref = doc(db, "slang", termTrim);

      await setDoc(
        ref,
        {
          term: termTrim,
          meaning: meaning.trim(),
          category: [category], // ✅ store ENGLISH categories from now on
          actionGuide,
          safe: safe.trim(),
          caution: caution.trim(),
          avoid: avoid.trim(),
          updatedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedBy: user.email || user.uid,
        },
        { merge: true }
      );

      setMsg("✅ Saved!");
      setTerm("");
      setMeaning("");
      setSafe("");
      setCaution("");
      setAvoid("");
    } catch (err: any) {
      setMsg(`❌ Save failed: ${err?.message || "unknown error"}`);
    }
  }

  return (
    <main style={{ maxWidth: 760, margin: "40px auto", padding: 16 }}>
      <h1 style={{ fontSize: 28, fontWeight: 900, marginBottom: 8 }}>Admin · KSlangNotes</h1>

      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
        {!user ? (
          <button onClick={login} style={buttonStyle}>
            Sign in with Google
          </button>
        ) : (
          <>
            <span style={{ opacity: 0.85 }}>
              Signed in as <b>{user.email || user.uid}</b>
            </span>
            <button onClick={logout} style={buttonStyle}>
              Sign out
            </button>
          </>
        )}
        {authMsg ? <span style={{ marginLeft: 4 }}>{authMsg}</span> : null}
      </div>

      <p style={{ marginBottom: 20, opacity: 0.8 }}>
        Set the Action Guide (🟢🟡🔴) first, then fill in the details.
      </p>

      {!user ? (
        <div style={{ padding: 12, border: "1px solid #eee", borderRadius: 12 }}>
          Please sign in to add new terms.
        </div>
      ) : (
        <form onSubmit={onSave} style={{ display: "grid", gap: 12 }}>
          <label>
            Term (Korean) *
            <input value={term} onChange={(e) => setTerm(e.target.value)} required style={inputStyle} />
          </label>

          <label>
            Meaning (English)
            <input value={meaning} onChange={(e) => setMeaning(e.target.value)} style={inputStyle} />
          </label>

          <label>
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value as CategoryOption)} style={inputStyle}>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label>
            Action Guide *
            <select value={actionGuide} onChange={(e) => setActionGuide(e.target.value as ActionGuide)} style={inputStyle}>
              <option value="🟢">🟢 Safe</option>
              <option value="🟡">🟡 Caution</option>
              <option value="🔴">🔴 Avoid</option>
            </select>
          </label>

          <label>
            🟢 Safe (When/where/who is it okay with?)
            <textarea value={safe} onChange={(e) => setSafe(e.target.value)} style={textareaStyle} />
          </label>

          <label>
            🟡 Caution (When should learners be careful?)
            <textarea value={caution} onChange={(e) => setCaution(e.target.value)} style={textareaStyle} />
          </label>

          <label>
            🔴 Avoid (When should learners avoid using it?)
            <textarea value={avoid} onChange={(e) => setAvoid(e.target.value)} style={textareaStyle} />
          </label>

          <button type="submit" style={buttonStyle}>
            Save
          </button>

          {msg ? <div style={{ paddingTop: 6 }}>{msg}</div> : null}
        </form>
      )}
    </main>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid #ddd",
  borderRadius: 10,
  marginTop: 6,
};

const textareaStyle: React.CSSProperties = {
  ...inputStyle,
  minHeight: 90,
};

const buttonStyle: React.CSSProperties = {
  padding: "12px 14px",
  borderRadius: 12,
  border: "none",
  cursor: "pointer",
  fontWeight: 900,
};
