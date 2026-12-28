import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

// Chave que vai escrita nas cobranças enviadas pelo WhatsApp.
export default function PixKey() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const [note, setNote] = useState('');
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const key = String(new FormData(e.currentTarget).get('pixKey') || '');
    try { await api.saveSettings(key); await queryClient.invalidateQueries({ queryKey: ['settings'] }); setNote('Salvo.'); }
    catch (err) { setNote(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
  };
  if (!settings.data) return null;
  return <form className="pix-form" onSubmit={save}><label>Sua chave PIX<input name="pixKey" maxLength={100} defaultValue={settings.data.pixKey} placeholder="Vai junto na cobrança" onChange={() => setNote('')}/></label><button type="submit" className="btn btn-outline">Salvar chave</button>{note && <span role="status">{note}</span>}</form>;
}
