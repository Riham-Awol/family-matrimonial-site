import { useEffect, useState, useRef, useCallback } from "react";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAuth } from "../state/auth.jsx";
import { fmtTime } from "../lib/ui.js";
import API from "../lib/api.js";

// Lightweight inline chat between a member and their matchmaker (couple↔matchmaker).
export default function CourseChat({ otherId, otherName }) {
  const { t } = useLang();
  const { errToast } = useToast();
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const boxRef = useRef(null);

  const load = useCallback(async () => {
    try { const { messages } = await API.thread(otherId); setMessages(messages); }
    catch (e) { /* not permitted / offline */ }
  }, [otherId]);

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => { if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight; }, [messages]);

  async function send(e) {
    e.preventDefault();
    const v = text.trim(); if (!v) return;
    setText("");
    try { await API.sendMessage(otherId, v); await load(); } catch (err) { errToast(err); }
  }

  return (
    <div className="cchat">
      <div className="cchat__head">💬 {t("Chat with", "ከ")} {otherName}</div>
      <div className="cchat__msgs" ref={boxRef}>
        {messages.length === 0 ? (
          <p className="cchat__empty">{t("No messages yet. Say hello 👋", "እስካሁን መልእክት የለም። ሰላም ይበሉ 👋")}</p>
        ) : messages.map((m) => (
          <div key={m.id} className={"cmsg " + (m.fromId === user.id ? "cmsg--me" : "")}>
            <span>{m.body}</span><time>{fmtTime(m.createdAt)}</time>
          </div>
        ))}
      </div>
      <form className="cchat__form" onSubmit={send}>
        <input className="cchat__input" placeholder={t("Type a message…", "መልእክት ይጻፉ…")} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
        <button type="submit" className="btn btn--primary btn--sm">{t("Send", "ላክ")}</button>
      </form>
    </div>
  );
}
