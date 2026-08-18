import { createContext, useContext, useState, useCallback, useRef } from "react";
import { useLang } from "../lib/i18n.jsx";

const ConfirmContext = createContext(null);

// In-app confirmation card (replaces window.confirm). Returns a promise<boolean>.
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null); // { icon,title,message,confirmText,cancelText,danger }
  const resolver = useRef(null);
  const { t } = useLang();

  const confirm = useCallback((opts) => {
    return new Promise((resolve) => { resolver.current = resolve; setState(opts || {}); });
  }, []);

  const close = (val) => { setState(null); if (resolver.current) { resolver.current(val); resolver.current = null; } };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <div className="cmodal open" onClick={(e) => { if (e.target.classList.contains("cmodal")) close(false); }}>
          <div className="cmodal__card" role="dialog" aria-modal="true">
            {state.icon && <div className="cmodal__icon" dangerouslySetInnerHTML={{ __html: state.icon }} />}
            <div className="cmodal__title">{state.title}</div>
            <p className="cmodal__msg">{state.message}</p>
            <div className="cmodal__actions">
              <button className="btn btn--ghost cmodal__cancel" onClick={() => close(false)}>
                {state.cancelText || t("Cancel", "ተወው")}
              </button>
              <button className={"btn " + (state.danger ? "btn--danger" : "btn--gold") + " cmodal__ok"} onClick={() => close(true)}>
                {state.confirmText || t("Confirm", "አረጋግጥ")}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used within ConfirmProvider");
  return ctx;
}
