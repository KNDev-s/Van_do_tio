import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, BusFront, Check, RefreshCcw, UserX } from 'lucide-react';
import { api, today, type Student } from './api';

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

export default function Trip({ students }: { students: Student[] }) {
  const queryClient = useQueryClient();
  const [[shift, direction], setTrip] = useState(suggested);
  const [saving, setSaving] = useState(''); const [error, setError] = useState('');
  const date = today();
  const marks = useQuery({ queryKey: ['trip-marks', date], queryFn: () => api.tripMarks(date) });
  const notices = useQuery({ queryKey: ['absences', date], queryFn: () => api.absences(date) });
  const list = students.filter(s => s.active && rides(s, shift, direction))
    .sort((a, b) => a.schoolName.localeCompare(b.schoolName) || a.fullName.localeCompare(b.fullName));
  const statusOf = (id: string, way: Direction) => marks.data?.find(m => m.studentId === id && m.direction === way)?.status;
  const count = (status?: string) => list.filter(s => statusOf(s.id, direction) === status).length;
  const mark = async (id: string, status: 'Boarded' | 'Absent') => {
    setSaving(id); setError('');
    try {
      await api.markTrip({ studentId: id, date, direction, status: statusOf(id, direction) === status ? null : status });
      await queryClient.invalidateQueries({ queryKey: ['trip-marks', date] });
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.'); }
    finally { setSaving(''); }
  };
  const option = <T extends string>(value: T, current: T, label: string, pick: () => void) =>
    <button type="button" className={value === current ? 'on' : ''} aria-pressed={value === current} onClick={pick}>{label}</button>;
  return <>
    <div className="page-head"><div><div className="eyebrow">{date.split('-').reverse().join('/')}</div><h1>Viagem de hoje</h1><p>Marque quem embarcou. Toque de novo para desfazer.</p></div></div>
    <div className="trip-filters">
      <div className="segmented" role="group" aria-label="Turno">{(['Manhã', 'Tarde'] as Shift[]).map(v => <span key={v}>{option(v, shift, v, () => setTrip([v, direction]))}</span>)}</div>
      <div className="segmented" role="group" aria-label="Sentido">{(['Ida', 'Volta'] as Direction[]).map(v => <span key={v}>{option(v, direction, v, () => setTrip([shift, v]))}</span>)}</div>
    </div>
    {(error || marks.isError) && <div className="notice error" role="alert"><AlertCircle size={18}/>{error || 'Não foi possível carregar as marcações.'}</div>}
    {marks.isLoading ? <div className="loading"><RefreshCcw className="spin" size={20}/> Carregando...</div> : <>
      <div className="trip-count"><span><strong>{count('Boarded')}</strong> embarcaram</span><span><strong>{count('Absent')}</strong> ausentes</span><span><strong>{count(undefined)}</strong> pendentes</span></div>
      <div className="trip-list">{list.length ? list.map(s => {
        const status = statusOf(s.id, direction);
        const notice = notices.data?.find(n => n.studentId === s.id && (n.period === direction || n.period === 'Dia inteiro'));
        const missedGoing = direction === 'Volta' && statusOf(s.id, 'Ida') === 'Absent';
        return <div className={'trip-card ' + (status?.toLowerCase() || '')} key={s.id}>
          <div><strong>{s.fullName}</strong><span>{direction === 'Ida' ? s.pickupAddress : s.schoolName}</span>
            {notice && <em>Avisaram que não vai{notice.reason ? ': ' + notice.reason : ''}</em>}
            {missedGoing && <em>Não veio na ida. Confirme antes de esperar.</em>}</div>
          <div className="trip-actions">
            <button type="button" className={'trip-btn board' + (status === 'Boarded' ? ' on' : '')} aria-pressed={status === 'Boarded'} aria-label={'Embarcou: ' + s.fullName} disabled={saving === s.id} onClick={() => void mark(s.id, 'Boarded')}><Check size={18}/> Embarcou</button>
            <button type="button" className={'trip-btn absent' + (status === 'Absent' ? ' on' : '')} aria-pressed={status === 'Absent'} aria-label={'Ausente: ' + s.fullName} disabled={saving === s.id} onClick={() => void mark(s.id, 'Absent')}><UserX size={18}/> Ausente</button>
          </div>
        </div>;
      }) : <div className="empty"><div className="empty-illustration"><BusFront size={26}/></div><h3>Ninguém nesta viagem</h3><p>Não há alunos ativos neste turno.</p></div>}</div>
    </>}
  </>;
}
