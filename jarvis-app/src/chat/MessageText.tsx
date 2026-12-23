// A link, an address or a phone number in a message is a door, as it is in Messages and Mail (the standard audit, 22 December 2026). The
// words stay exactly as they were written; only http and https open a page, so nothing else in a message can run.
const DOOR = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'])|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|((?:\+?1[ .-]?)?(?:\(\d{3}\) ?|\d{3}[.-])\d{3}[.-]\d{4})(?!\d)/g;

export default function MessageText({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(DOOR)) {
    if (m.index! > at) out.push(text.slice(at, m.index));
    const [said, web, mail] = m;
    out.push(web
      ? <a key={m.index} href={web} target="_blank" rel="noopener noreferrer">{said}</a>
      : <a key={m.index} href={mail ? "mailto:" + mail : "tel:" + said.replace(/[^\d+]/g, "")}>{said}</a>);
    at = m.index! + said.length;
  }
  if (!out.length) return <>{text}</>;
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}
