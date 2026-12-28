import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, BusFront, CheckCircle2 } from 'lucide-react';
import { dateBr, guardian } from './api';

// Página aberta pelo link enviado ao responsável. Não exige login.
export default function Guardian() {
  const [token] = useState(() => window.location.hash.slice(1));
  const client = guardian(token);
  const view = useQuery({ queryKey: ['guardian', token], queryFn: client.view, retry: false });
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const [error, setError] = useState('');
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true); setError(''); setMessage('');
    try { await work(); setMessage(done); await view.refetch(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.'); }
    finally { setBusy(false); }
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    void run(() => client.add(String(f.get('date')), String(f.get('period')), String(f.get('reason') || '').trim()), 'Aviso enviado ao motorista.');
  };
  const data = view.data;
  return <main className="guardian">
    <div className="brand"><div className="brand-symbol"><BusFront size={22}/></div><div>van<span>escolar</span></div></div>
    {view.isLoading && <p>Carregando...</p>}
    {view.isError && <div className="notice error"><AlertCircle size={18}/>{view.error.message}</div>}
    {data && <>
      <h1>{data.studentName} não vai?</h1>
      <p>Avise {data.operationName} para a van não esperar.</p>
      {message && <div className="notice success" role="status"><CheckCircle2 size={18}/>{message}</div>}
      {error && <div className="notice error" role="alert"><AlertCircle size={18}/>{error}</div>}
      <form className="guardian-card modal-form" onSubmit={submit}>
        <label>Dia<input type="date" name="date" required defaultValue={data.today} min={data.today}/></label>
        <label>Quando<select name="period" defaultValue="Dia inteiro"><option>Dia inteiro</option><option value="Ida">Só a ida</option><option value="Volta">Só a volta</option></select></label>
        <label>Motivo (opcional)<input name="reason" maxLength={250}/></label>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Enviando...' : 'Avisar falta'}</button>
      </form>
      {data.notices.length > 0 && <div className="guardian-card"><h2>Avisos enviados</h2>{data.notices.map(n => <div className="guardian-row" key={n.id}>
        <span>{dateBr(n.date)} • {n.period}</span>
        {n.canCancel && <button type="button" className="text-link" disabled={busy} onClick={() => void run(() => client.cancel(n.id), 'Aviso cancelado.')}>Cancelar</button>}
      </div>)}</div>}
    </>}
  </main>;
}
