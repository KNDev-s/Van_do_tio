import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, BusFront, Check, Flag, LogOut, MessageCircle, RefreshCcw, UserX, X } from 'lucide-react';
import { firstName, whatsappLink } from './whatsapp';
import { api, today, type Student, type TripMark } from './api';

type Shift = 'Manhã' | 'Tarde';
type Direction = 'Ida' | 'Volta';

// Turno e sentido sugeridos pela hora; o motorista pode trocar.
function suggested(): [Shift, Direction] {
  const hour = new Date().getHours();
  return hour < 10 ? ['Manhã', 'Ida'] : hour < 12 ? ['Manhã', 'Volta'] : hour < 15 ? ['Tarde', 'Ida'] : ['Tarde', 'Volta'];
}
// Quem é integral vai pela manhã e volta à tarde.
const rides = (s: Student, shift: Shift, direction: Direction) =>
  s.shift === shift || (s.shift === 'Integral' && ((shift === 'Manhã' && direction === 'Ida') || (shift === 'Tarde' && direction === 'Volta')));

// Texto para o responsável conforme o momento da viagem.
function notify(s: Student, direction: Direction, status?: TripMark['status']) {
  const name = firstName(s.fullName);
  if (status === 'Absent') return null;
  const text = status === 'Boarded' ? `${name} já está na van.`
    : status === 'Dropped' ? (direction === 'Ida' ? `${name} desceu na escola.` : `${name} foi entregue.`)
    : direction === 'Ida' ? `Estou chegando para buscar ${name}.` : `Vou buscar ${name} na escola agora.`;
  const href = whatsappLink(s.guardianPhone || '', `Olá! ${text}`);
  return href && { href, label: status === 'Boarded' ? 'Avisar embarque' : status === 'Dropped' ? 'Avisar chegada' : 'Avisar que estou indo' };
}

export default function Trip({ students }: { students: Student[] }) {
  const queryClient = useQueryClient();
  const [[shift, direction], setTrip] = useState(suggested);
  const [saving, setSaving] = useState(''); const [error, setError] = useState(''); const [closing, setClosing] = useState(false);
  const date = today();
  const marks = useQuery({ queryKey: ['trip-marks', date], queryFn: () => api.tripMarks(date) });
  const notices = useQuery({ queryKey: ['absences', date], queryFn: () => api.absences(date), refetchInterval: 60_000 });
  const list = students.filter(s => s.active && rides(s, shift, direction))
    .sort((a, b) => a.schoolName.localeCompare(b.schoolName) || a.fullName.localeCompare(b.fullName));
  const statusOf = (id: string, way: Direction) => marks.data?.find(m => m.studentId === id && m.direction === way)?.status;
  // Quem desceu continua contando como embarcado.
  const rode = (id: string) => ['Boarded', 'Dropped'].includes(statusOf(id, direction) || '');
  const pending = list.filter(s => !statusOf(s.id, direction) && !notices.data?.some(n => n.studentId === s.id && (n.period === direction || n.period === 'Dia inteiro')));
  // Todas as crianças ainda marcadas na van hoje, mesmo as de outro turno ou sentido.
  const onBoard = (marks.data || []).filter(m => m.status === 'Boarded').map(m => ({ ...m, name: students.find(s => s.id === m.studentId)?.fullName || 'Aluno' }));
  const elsewhere = onBoard.filter(m => m.direction !== direction || !list.some(s => s.id === m.studentId));
  const save = async (id: string, way: Direction, status: TripMark['status'] | null) => {
    await api.markTrip({ studentId: id, date, direction: way, status });
  };
  const run = async (key: string, work: () => Promise<unknown>) => {
    setSaving(key); setError('');
    try { await work(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.'); }
    finally { await queryClient.invalidateQueries({ queryKey: ['trip-marks', date] }); setSaving(''); }
  };
  const set = (id: string, status: TripMark['status'] | null) => void run(id, () => save(id, direction, status));
  const dropAll = () => void run('all', async () => { for (const m of onBoard) await save(m.studentId, m.direction, 'Dropped'); });
  const option = <T extends string>(value: T, current: T, label: string, pick: () => void) =>
    <button type="button" className={value === current ? 'on' : ''} aria-pressed={value === current} onClick={pick}>{label}</button>;
  return <>
    <div className="page-head"><div><div className="eyebrow">{date.split('-').reverse().join('/')}</div><h1>Viagem de hoje</h1><p>Marque quem embarcou e quem desceu. Toque de novo para desfazer.</p></div></div>
    <div className="trip-filters">
      <div className="segmented" role="group" aria-label="Turno">{(['Manhã', 'Tarde'] as Shift[]).map(v => <span key={v}>{option(v, shift, v, () => setTrip([v, direction]))}</span>)}</div>
      <div className="segmented" role="group" aria-label="Sentido">{(['Ida', 'Volta'] as Direction[]).map(v => <span key={v}>{option(v, direction, v, () => setTrip([shift, v]))}</span>)}</div>
    </div>
    {(error || marks.isError) && <div className="notice error" role="alert"><AlertCircle size={18}/>{error || 'Não foi possível carregar as marcações.'}</div>}
    {marks.isLoading ? <div className="loading"><RefreshCcw className="spin" size={20}/> Carregando...</div> : <>
      {elsewhere.length > 0 && <div className="notice error" role="alert"><AlertCircle size={18}/>Ainda consta na van: {elsewhere.map(m => `${m.name} (${m.direction.toLowerCase()})`).join(', ')}. Use “Encerrar viagem” para conferir.</div>}
      <div className="trip-count"><span><strong>{list.filter(s => rode(s.id)).length}</strong> embarcaram</span><span><strong>{list.filter(s => statusOf(s.id, direction) === 'Absent').length}</strong> ausentes</span><span><strong>{list.filter(s => !statusOf(s.id, direction)).length}</strong> pendentes</span></div>
      <div className="trip-list">{list.length ? list.map(s => {
        const status = statusOf(s.id, direction);
        const notice = notices.data?.find(n => n.studentId === s.id && (n.period === direction || n.period === 'Dia inteiro'));
        const missedGoing = direction === 'Volta' && statusOf(s.id, 'Ida') === 'Absent';
        const message = notify(s, direction, status);
        return <div className={'trip-card ' + (status?.toLowerCase() || '')} key={s.id}>
          <div><strong>{s.fullName}</strong><span>{direction === 'Ida' ? s.pickupAddress : s.schoolName}</span>
            {notice && <em>Avisaram que não vai{notice.reason ? ': ' + notice.reason : ''}</em>}
            {missedGoing && <em>Não veio na ida. Confirme antes de esperar.</em>}
            {message && <a className="whats" href={message.href} target="_blank" rel="noreferrer"><MessageCircle size={14}/> {message.label}</a>}</div>
          <div className="trip-actions">
            <button type="button" className={'trip-btn board' + (rode(s.id) ? ' on' : '')} aria-pressed={rode(s.id)} aria-label={'Embarcou: ' + s.fullName} disabled={!!saving || status === 'Dropped'} onClick={() => set(s.id, status === 'Boarded' ? null : 'Boarded')}><Check size={18}/> Embarcou</button>
            {rode(s.id)
              ? <button type="button" className={'trip-btn drop' + (status === 'Dropped' ? ' on' : '')} aria-pressed={status === 'Dropped'} aria-label={'Desceu: ' + s.fullName} disabled={!!saving} onClick={() => set(s.id, status === 'Dropped' ? 'Boarded' : 'Dropped')}><LogOut size={18}/> Desceu</button>
              : <button type="button" className={'trip-btn absent' + (status === 'Absent' ? ' on' : '')} aria-pressed={status === 'Absent'} aria-label={'Ausente: ' + s.fullName} disabled={!!saving} onClick={() => set(s.id, status === 'Absent' ? null : 'Absent')}><UserX size={18}/> Ausente</button>}
          </div>
        </div>;
      }) : <div className="empty"><div className="empty-illustration"><BusFront size={26}/></div><h3>Ninguém nesta viagem</h3><p>Não há alunos ativos neste turno.</p></div>}</div>
      <button type="button" className="btn btn-primary trip-close" onClick={() => setClosing(true)}><Flag size={17}/> Encerrar viagem</button>
    </>}
    {closing && <div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="close-heading">
      <header className="modal-header"><h2 id="close-heading">Encerrar viagem</h2><button type="button" className="icon-btn" aria-label="Fechar" onClick={() => setClosing(false)}><X/></button></header>
      <div className="modal-form">
        {onBoard.length > 0 && <div className="notice error" role="alert"><AlertCircle size={18}/>{onBoard.length} ainda na van: {onBoard.map(m => m.name).join(', ')}. Confira todos os bancos.</div>}
        {pending.length > 0 && <p>Sem marcação nesta viagem: {pending.map(s => s.fullName).join(', ')}.</p>}
        {!onBoard.length && <p><strong>Ninguém consta na van.</strong> Olhe os bancos antes de sair.</p>}
        {onBoard.length > 0 && <button type="button" className="btn btn-primary" disabled={!!saving} onClick={dropAll}>{saving ? 'Salvando...' : 'Conferi os bancos: todos desceram'}</button>}
        <button type="button" className="btn btn-outline" onClick={() => setClosing(false)}>{onBoard.length ? 'Voltar' : 'Concluir'}</button>
      </div>
    </section></div>}
  </>;
}
