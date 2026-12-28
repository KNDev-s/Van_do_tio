import { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { api, type Student } from './api';

export default function GuardianLinkModal({ student, onClose }: { student: Student; onClose: () => void }) {
  const [url, setUrl] = useState(''); const [busy, setBusy] = useState(false); const [note, setNote] = useState(''); const [error, setError] = useState('');
  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError(''); setNote('');
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível concluir.'); } finally { setBusy(false); }
  };
  const create = () => run(async () => { const { token } = await api.createGuardianLink(student.id); setUrl(`${window.location.origin}/pais#${token}`); });
  const revoke = () => run(async () => { await api.revokeGuardianLink(student.id); setUrl(''); setNote('Link cancelado.'); });
  const copy = () => run(async () => { await navigator.clipboard.writeText(url); setNote('Link copiado.'); });
  return <div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="link-heading">
    <header className="modal-header"><h2 id="link-heading">Link dos pais</h2><button type="button" className="icon-btn" aria-label="Fechar" onClick={onClose}><X/></button></header>
    <div className="modal-form">
      <p>Com este link, o responsável por <strong>{student.fullName}</strong> avisa faltas sem precisar de senha. Envie só para ele.</p>
      {error && <div className="notice error" role="alert"><AlertCircle size={18}/>{error}</div>}
      {note && <p role="status">{note}</p>}
      {url ? <>
        <label>Link<input readOnly value={url} onFocus={e => e.target.select()}/></label>
        <button type="button" className="btn btn-primary" onClick={() => void copy()}>Copiar link</button>
      </> : <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void create()}>Gerar link</button>}
      <small>Gerar um novo link faz o anterior parar de funcionar.</small>
      <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void revoke()}>Cancelar o link atual</button>
    </div>
  </section></div>;
}
