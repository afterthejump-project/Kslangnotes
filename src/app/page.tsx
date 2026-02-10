"use client";

import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { auth, db } from "@/firebase";
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";

/** -----------------------------
 * Types
 * ------------------------------ */
type ActionGuide = "Safe" | "Caution" | "Avoid" | string;

type SlangItem = {
  id?: string;
  term: string;
  meaning?: string;
  category?: string | string[];
  actionGuide?: ActionGuide;

  // Action guide details
  safe?: string;
  caution?: string;
  avoid?: string;

  // New learning fields
  pronunciation?: string; // romanization
  origin?: string;        // where it started / context
  example?: string;       // example sentence
  tone?: string;          // e.g. playful / sarcastic / neutral
  ipa?: string;           // optional (later)

  updatedAt?: any;
};

type CategoryFilter = "All" | string;

/** -----------------------------
 * Helpers
 * ------------------------------ */
function getNormalizedCategories(cat: SlangItem["category"]): string[] {
  if (!cat) return [];
  if (Array.isArray(cat)) return cat.filter(Boolean).map(String);
  return String(cat)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function textIncludes(hay: unknown, needle: string): boolean {
  if (!needle) return true;
  if (hay == null) return false;
  return String(hay).toLowerCase().includes(needle.toLowerCase());
}

function getGuideLabel(guide?: ActionGuide) {
  if (guide === "Safe") return "🟢 SAFE";
  if (guide === "Caution") return "🟡 CAUTION";
  if (guide === "Avoid") return "🔴 AVOID";
  return "Action Guide";
}

function getGuideChipStyle(guide?: ActionGuide): React.CSSProperties {
  const base: React.CSSProperties = {
    ...chipStyle,
    fontWeight: 900,
    border: "none",
  };

  if (guide === "Safe") {
    return { ...base, background: "#e6f9ed", color: "#1b5e20" };
  }
  if (guide === "Caution") {
    return { ...base, background: "#fff8e1", color: "#8d6e00" };
  }
  if (guide === "Avoid") {
    return { ...base, background: "#fdecea", color: "#b71c1c" };
  }
  return { ...base, background: "#f3f3f3", color: "#333" };
}

/** -----------------------------
 * Page
 * ------------------------------ */
export default function HomePage() {
  // Auth
  const [user, setUser] = useState<User | null>(null);

  // Slang data
  const [items, setItems] = useState<SlangItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [qText, setQText] = useState("");

  // My pending questions
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingList, setPendingList] = useState<any[]>([]);

  // Details open/close state per card
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});

  const toggleOpen = (key: string) => {
    setOpenMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // 🔊 Speech (Web Speech API)
  const speakKo = (text: string) => {
    if (!text) return;
    if (typeof window === "undefined") return;
    const synth = window.speechSynthesis;
    if (!synth) return;

    // stop any current speech
    synth.cancel();

    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ko-KR";
    u.rate = 1;
    u.pitch = 1;

    // try to choose a Korean voice if available
    const voices = synth.getVoices?.() || [];
    const koVoice =
      voices.find((v) => v.lang?.toLowerCase().startsWith("ko")) ||
      voices.find((v) => v.lang?.toLowerCase() === "ko-kr");
    if (koVoice) u.voice = koVoice;

    synth.speak(u);
  };

  /** Auth listener */
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  /** Slang list realtime */
  useEffect(() => {
    setLoading(true);

    const qref = query(collection(db, "slang"), orderBy("updatedAt", "desc"));
    const unsub = onSnapshot(
      qref,
      (snap) => {
        const next = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as any),
        })) as SlangItem[];
        setItems(next);
        setLoading(false);
      },
      () => setLoading(false)
    );

    return () => unsub();
  }, []);

  /** My pending questions realtime (only when logged in) */
  useEffect(() => {
    if (!user) {
      setPendingCount(0);
      setPendingList([]);
      return;
    }

    const qref = query(
      collection(db, "questions"),
      where("uid", "==", user.uid),
      where("status", "==", "pending"),
      orderBy("createdAt", "desc"),
      limit(20)
    );

    const unsub = onSnapshot(qref, (snap) => {
      setPendingCount(snap.size);
      setPendingList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    return () => unsub();
  }, [user]);

  /** Category options */
  const CATEGORY_OPTIONS = useMemo(() => {
    const set = new Set<string>();
    items.forEach((it) =>
      getNormalizedCategories(it.category).forEach((c) => set.add(c))
    );
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [items]);

  /** Filtered list */
  const filtered = useMemo(() => {
    const needle = qText.trim().toLowerCase();
    return items.filter((it) => {
      const cats = getNormalizedCategories(it.category);

      const categoryOk =
        category === "All"
          ? true
          : cats.some((c) => c.toLowerCase() === category.toLowerCase());

      const textOk =
        !needle ||
        textIncludes(it.term, needle) ||
        textIncludes(it.meaning, needle) ||
        textIncludes(it.actionGuide, needle) ||
        textIncludes(it.safe, needle) ||
        textIncludes(it.caution, needle) ||
        textIncludes(it.avoid, needle) ||
        textIncludes(it.pronunciation, needle) ||
        textIncludes(it.origin, needle) ||
        textIncludes(it.example, needle) ||
        textIncludes(it.tone, needle) ||
        cats.some((c) => c.toLowerCase().includes(needle));

      return categoryOk && textOk;
    });
  }, [items, category, qText]);

  /** Auth actions */
  const handleSignIn = async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  return (
    <div style={{ maxWidth: 980, margin: "0 auto", padding: "24px 16px" }}>
      {/* Header */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          marginBottom: 12,
        }}
      >
        <Link
          href="/"
          style={{
            fontSize: 44,
            fontWeight: 900,
            color: "inherit",
            textDecoration: "none",
            letterSpacing: -1,
          }}
        >
          KSlangNotes.Com
        </Link>

        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {!user ? (
            <button style={secondaryButtonStyle} onClick={handleSignIn}>
              Sign in
            </button>
          ) : (
            <>
              <span style={{ fontSize: 13, opacity: 0.8 }}>
                Signed in as <b>{user.email}</b>
              </span>
              <button style={secondaryButtonStyle} onClick={handleSignOut}>
                Sign out
              </button>
            </>
          )}
        </div>
      </header>

      <p style={{ fontSize: 18, opacity: 0.85, marginBottom: 6 }}>
        Learn Korean slang safely with an Action Guide (🟢🟡🔴).
      </p>
      <p className="brand-message" style={{ marginBottom: 18 }}>
        You don’t need perfect Korean. You need courage.
      </p>

      {/* Ask CTA */}
      <section
        style={{
          border: "1px solid rgba(0,0,0,0.08)",
          borderRadius: 12,
          padding: 16,
          marginBottom: 18,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ fontWeight: 800, marginBottom: 6 }}>
              Can’t find a term?
            </div>
            <div style={{ opacity: 0.8 }}>
              Use <b>Ask</b> to ask about a Korean slang/phrase you saw. Not sure
              how to use it? Ask us. We’ll help you say it safely.
            </div>

            {user ? (
              <div style={{ marginTop: 8, fontSize: 14, opacity: 0.85 }}>
                Pending answers: <b>{pendingCount}</b>
              </div>
            ) : (
              <div style={{ marginTop: 8, fontSize: 14, opacity: 0.85 }}>
                Sign in to ask questions and track answers.
              </div>
            )}
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <Link href="/ask">
              <button style={primaryButtonStyle}>Ask</button>
            </Link>

            {user ? (
              <Link href="/my/questions">
                <button style={secondaryButtonStyle}>My questions</button>
              </Link>
            ) : null}
          </div>
        </div>

        {user && pendingList.length > 0 ? (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>
              Waiting for answer
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              {pendingList.slice(0, 5).map((q) => (
                <div
                  key={q.id}
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    background: "rgba(0,0,0,0.03)",
                  }}
                >
                  <div style={{ fontWeight: 800 }}>{q.term}</div>
                  {q.context ? (
                    <div style={{ opacity: 0.8, fontSize: 14 }}>{q.context}</div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* Controls */}
      <section
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
          marginBottom: 18,
        }}
      >
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          style={controlStyle}
        >
          {CATEGORY_OPTIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <input
          placeholder="Search: term / meaning / action guide / example / origin"
          value={qText}
          onChange={(e) => setQText(e.target.value)}
          style={{ ...controlStyle, minWidth: 280, flex: 1 }}
        />

        <div style={{ opacity: 0.75, fontSize: 14 }}>
          {loading ? "Loading…" : `${filtered.length} item(s)`}
        </div>
      </section>

      {/* Results */}
      {loading ? (
        <div style={emptyBox}>Loading…</div>
      ) : filtered.length === 0 ? (
        <div style={emptyBox}>No results.</div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {filtered.map((it) => {
            const cats = getNormalizedCategories(it.category);
            const key = it.id ?? it.term;
            const isOpen = !!openMap[key];

            const hasDetails =
              !!(it.safe || it.caution || it.avoid || it.pronunciation || it.origin || it.example || it.tone || it.ipa);

            return (
              <article key={key} style={cardStyle}>
                {/* Top row */}
                <div
                  style={{
                    display: "flex",
                    gap: 10,
                    alignItems: "baseline",
                    justifyContent: "space-between",
                  }}
                >
                  <div style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
                    <div style={{ fontSize: 22, fontWeight: 900 }}>{it.term}</div>
                    {it.meaning ? (
                      <div style={{ opacity: 0.75 }}>{it.meaning}</div>
                    ) : null}
                  </div>

                  {hasDetails ? (
                    <button
                      type="button"
                      style={detailsButtonStyle}
                      onClick={() => toggleOpen(key)}
                      aria-expanded={isOpen}
                      aria-controls={`details-${key}`}
                    >
                      {isOpen ? "Hide" : "Details"}
                    </button>
                  ) : null}
                </div>

                {/* Chips row */}
                <div
                  style={{
                    marginTop: 8,
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap",
                    alignItems: "center",
                  }}
                >
                  {cats.map((c) => (
                    <span key={c} style={chipStyle}>
                      {c}
                    </span>
                  ))}

                  {it.actionGuide ? (
                    <span
                      title="Overall signal for this term (quick summary)."
                      style={getGuideChipStyle(it.actionGuide)}
                    >
                      {getGuideLabel(it.actionGuide)}
                    </span>
                  ) : null}
                </div>

                {/* Details */}
                {isOpen ? (
                  <div
                    id={`details-${key}`}
                    style={{
                      marginTop: 12,
                      display: "grid",
                      gap: 10,
                      paddingTop: 10,
                      borderTop: "1px solid rgba(0,0,0,0.06)",
                    }}
                  >
                    {/* Pronunciation row + Audio */}
                    <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 900 }}>Pronunciation</span>
                      <span style={{ opacity: 0.85 }}>
                        {it.pronunciation ? it.pronunciation : "—"}
                      </span>

                      <button
                        type="button"
                        style={audioButtonStyle}
                        onClick={() => speakKo(it.term)}
                        title="Play pronunciation"
                      >
                        🔊 Term
                      </button>

                      {it.ipa ? (
                        <span style={{ fontSize: 13, opacity: 0.7 }}>
                          IPA: {it.ipa}
                        </span>
                      ) : null}
                    </div>

                    {/* Example + Audio */}
                    {it.example ? (
                      <div style={{ display: "grid", gap: 6 }}>
                        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 900 }}>Example</span>
                          <button
                            type="button"
                            style={audioButtonStyle}
                            onClick={() => speakKo(it.example!)}
                            title="Play example sentence"
                          >
                            🔊 Example
                          </button>
                        </div>
                        <div style={{ opacity: 0.9 }}>{it.example}</div>
                      </div>
                    ) : null}

                    {/* Origin */}
                    {it.origin ? (
                      <div style={{ display: "grid", gap: 6 }}>
                        <div style={{ fontWeight: 900 }}>Origin</div>
                        <div style={{ opacity: 0.9 }}>{it.origin}</div>
                      </div>
                    ) : null}

                    {/* Tone */}
                    {it.tone ? (
                      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 900 }}>Tone</span>
                        <span style={{ opacity: 0.9 }}>{it.tone}</span>
                      </div>
                    ) : null}

                    {/* Action Guide details */}
                    {it.safe ? (
                      <div>
                        <span
                          title="Safe in casual conversations. Comfortable among friends."
                          style={{ fontWeight: 800 }}
                        >
                          🟢 Safe:
                        </span>{" "}
                        {it.safe}
                      </div>
                    ) : null}

                    {it.caution ? (
                      <div>
                        <span
                          title="Use carefully. Depends on tone, relationship, or situation."
                          style={{ fontWeight: 800 }}
                        >
                          🟡 Caution:
                        </span>{" "}
                        {it.caution}
                      </div>
                    ) : null}

                    {it.avoid ? (
                      <div>
                        <span
                          title="May sound rude or inappropriate in many situations."
                          style={{ fontWeight: 800 }}
                        >
                          🔴 Avoid:
                        </span>{" "}
                        {it.avoid}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      <footer style={{ marginTop: 28, opacity: 0.7, fontSize: 13 }}>
        Admin can add new terms at <code>/admin</code>.
      </footer>
    </div>
  );
}

/** -----------------------------
 * Styles
 * ------------------------------ */
const controlStyle: React.CSSProperties = {
  padding: "10px 12px",
  border: "1px solid #ddd",
  borderRadius: 12,
  outline: "none",
};

const cardStyle: React.CSSProperties = {
  border: "1px solid #eee",
  borderRadius: 16,
  padding: 14,
  background: "white",
  boxShadow: "0 1px 10px rgba(0,0,0,0.03)",
};

const chipStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "6px 10px",
  borderRadius: 999,
  border: "1px solid #eee",
  background: "#fafafa",
  fontSize: 13,
};

const emptyBox: React.CSSProperties = {
  border: "1px dashed #ddd",
  borderRadius: 16,
  padding: 16,
  opacity: 0.85,
};

// Buttons (smaller, clearer)
const primaryButtonStyle: React.CSSProperties = {
  padding: "6px 12px",
  borderRadius: 8,
  border: "none",
  background: "#111",
  color: "white",
  fontWeight: 600,
  fontSize: 14,
  cursor: "pointer",
};

const secondaryButtonStyle: React.CSSProperties = {
  padding: "6px 12px",
  borderRadius: 8,
  border: "1px solid #ddd",
  background: "white",
  fontWeight: 600,
  fontSize: 14,
  cursor: "pointer",
};

const detailsButtonStyle: React.CSSProperties = {
  padding: "6px 10px",
  borderRadius: 8,
  border: "1px solid rgba(0,0,0,0.12)",
  background: "white",
  fontWeight: 600,
  fontSize: 13,
  cursor: "pointer",
  opacity: 0.9,
};

const audioButtonStyle: React.CSSProperties = {
  padding: "6px 10px",
  borderRadius: 8,
  border: "1px solid rgba(0,0,0,0.12)",
  background: "white",
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer",
};
