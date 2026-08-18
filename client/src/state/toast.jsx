import { createContext, useContext, useState, useCallback, useRef } from "react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [msg, setMsg] = useState("");
  const [show, setShow] = useState(false);
  const timer = useRef(null);

  const toast = useCallback((m) => {
    setMsg(m);
    setShow(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setShow(false), 2800);
  }, []);

  const errToast = useCallback(
    (e) => toast("⚠️ " + (e && e.message ? e.message : "Something went wrong")),
    [toast]
  );

  return (
    <ToastContext.Provider value={{ toast, errToast }}>
      {children}
      <div id="toast" className={"toast" + (show ? " show" : "")} dangerouslySetInnerHTML={{ __html: msg }} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
