import { useState } from "react";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";

export default function Contact() {
  const { t } = useLang();
  const { toast } = useToast();
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function submit(e) {
    e.preventDefault();
    setForm({ name: "", email: "", message: "" });
    toast(t("Thanks! We'll be in touch soon.", "አመሰግናለሁ! በቅርቡ እናገኝዎታለን።"));
  }

  return (
    <section className="view view--active" id="view-contact">
      <div className="page__head">
        <h1>{t("Contact Us", "አግኙን")}</h1>
        <p>{t("We'd love to hear from you.", "ከእርስዎ መስማት እንወዳለን።")}</p>
      </div>
      <div className="contact">
        <div className="contact__info">
          <div className="contact__item"><span className="contact__ic">📍</span><div><b>{t("Address", "አድራሻ")}</b><p>Bole Road, Addis Ababa, Ethiopia</p></div></div>
          <div className="contact__item"><span className="contact__ic">✉</span><div><b>{t("Email", "ኢሜይል")}</b><p>hello@entewawek.example</p></div></div>
          <div className="contact__item"><span className="contact__ic">📞</span><div><b>{t("Phone", "ስልክ")}</b><p>+251 900 000 000</p></div></div>
        </div>
        <form className="card form contact__form" onSubmit={submit}>
          <div className="field"><label>{t("Your name", "ስምዎ")}</label><input type="text" value={form.name} onChange={set("name")} required /></div>
          <div className="field"><label>{t("Email", "ኢሜይል")}</label><input type="email" value={form.email} onChange={set("email")} required /></div>
          <div className="field"><label>{t("Message", "መልዕክት")}</label><textarea rows="4" value={form.message} onChange={set("message")} required /></div>
          <button type="submit" className="btn btn--primary btn--full">{t("Send Message", "መልዕክት ላክ")}</button>
        </form>
      </div>
    </section>
  );
}
