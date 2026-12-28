import { useEffect, useState } from 'react';

const SECONDS = 40;
// Pergunta grande, para tocar com a van parada. Sem resposta, o aluno continua pendente.
export default function ProximityPrompt({ title, options, onTimeout }: { title: string; options: { label: string; tone: string; pick: () => void }[]; onTimeout: () => void }) {
  const [left, setLeft] = useState(SECONDS);
  useEffect(() => { const t = window.setInterval(() => setLeft(v => v - 1), 1000); return () => window.clearInterval(t); }, []);
  useEffect(() => { if (left <= 0) onTimeout(); }, [left, onTimeout]);
  return <div className="modal-backdrop"><section className="modal prompt" role="alertdialog" aria-modal="true" aria-labelledby="prompt-title">
    <h2 id="prompt-title">{title}</h2>
    {options.map(o => <button key={o.label} type="button" className={'prompt-btn ' + o.tone} onClick={o.pick}>{o.label}</button>)}
    <div className="prompt-bar"><span style={{ width: `${left / SECONDS * 100}%` }}/></div>
    <small>Fecha em {Math.max(left, 0)} s</small>
  </section></div>;
}
