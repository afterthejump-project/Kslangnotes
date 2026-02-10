"use client";

import { useEffect, useState } from "react";
import { auth, db } from "@/firebase";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";

export default function AskPage() {
  const [user, setUser] = useState<any>(null);
  const [term, setTerm] = useState("");
  const [context, setContext] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  const handleSubmit = async () => {
    if (!user) {
      alert("Login required.");
      return;
    }
    if (!term.trim()) {
      alert("Please enter a term.");
      return;
    }

    await addDoc(collection(db, "questions"), {
      uid: user.uid,
      userEmail: user.email ?? null,
      displayName: user.displayName ?? null,
      photoURL: user.photoURL ?? null,
      term: term.trim(),
      context: context.trim(),
      status: "pending",
      createdAt: serverTimestamp(),
    });

    alert("Question submitted!");
    setTerm("");
    setContext("");
  };

  return (
    <div>
      <h1>Ask a Question</h1>
      <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Term" />
      <textarea value={context} onChange={(e) => setContext(e.target.value)} placeholder="Where did you see it?" />
      <button onClick={handleSubmit}>Submit</button>
    </div>
  );
}
