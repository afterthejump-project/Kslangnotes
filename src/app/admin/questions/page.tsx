"use client";

import { useEffect, useState } from "react";
import { db, auth } from "@/firebase";
import {
  collection,
  getDocs,
  query,
  where,
  updateDoc,
  doc,
} from "firebase/firestore";

export default function AdminQuestions() {
  const [questions, setQuestions] = useState<any[]>([]);

  useEffect(() => {
    const fetch = async () => {
      const q = query(
        collection(db, "questions"),
        where("status", "==", "pending")
      );
      const snap = await getDocs(q);
      setQuestions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    };

    fetch();
  }, []);

  const answer = async (id: string) => {
    const answerText = prompt("Write answer:");
    if (!answerText) return;

    await updateDoc(doc(db, "questions", id), {
      status: "answered",
      answer: answerText,
    });

    alert("Answered!");
  };

  return (
    <div>
      <h1>Pending Questions</h1>
      {questions.map((q) => (
        <div key={q.id}>
          <p><b>{q.term}</b></p>
          <p>{q.context}</p>
          <button onClick={() => answer(q.id)}>Answer</button>
        </div>
      ))}
    </div>
  );
}
