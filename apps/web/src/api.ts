export type School = { id: string; name: string; address: string; active: boolean };
export type Student = { id: string; fullName: string; schoolId: string; schoolName: string; shift: string; pickupAddress: string; dropoffAddress: string; guardianName: string; guardianPhone: string; active: boolean; pickupLat?: number | null; pickupLng?: number | null };
export type Contract = { id: string; studentId: string; studentName: string; monthlyAmount: number; dueDay: number; startsOn: string; installments: number; status: string };
export type Charge = { id: string; studentId: string; studentName: string; competence: string; dueDate: string; amount: number; paidAmount: number; status: string };
export type Expense = { id: string; category: string; description: string; amount: number; date: string; status: string };
export type Absence = { id: string; studentName: string; studentId: string; date: string; period: string; reason: string; acknowledged: boolean };
export type Summary = { activeStudents: number; activeSchools: number; expected: number; received: number; outstanding: number; overdue: number; expenses: number; balance: number; absencesToday: number };
export type Session = { email: string; operationName: string; isAdmin: boolean };
export type Client = { id: string; operationName: string; email: string; createdAtUtc: string };
export type Payment = { id: string; amount: number; method: string; paidAtUtc: string };
export type TripMark = { studentId: string; direction: 'Ida' | 'Volta'; status: 'Boarded' | 'Absent' | 'Dropped' | 'WithParents' };
export type GuardianView = { studentName: string; operationName: string; today: string; notices: { id: string; date: string; period: string; canCancel: boolean }[] };
export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
let csrf: string | null = null;
async function getCsrf(): Promise<string> {
  if (csrf) return csrf;
  const resp = await fetch('/api/v1/auth/antiforgery', { credentials: 'same-origin', cache: 'no-store' });
  if (!resp.ok) throw new ApiError(resp.status, 'Não foi possível preparar sua sessão segura.');
  const data = await resp.json() as { token: string };
  csrf = data.token;
  return csrf;
}
export async function request<T>(path: string, method = 'GET', body?: unknown, extra: Record<string, string> = {}): Promise<T> {
  const mutating = !['GET', 'HEAD'].includes(method);
  const headers: Record<string, string> = { Accept: 'application/json', ...extra };
  if (mutating) { headers['Content-Type'] = 'application/json'; headers['X-CSRF-TOKEN'] = await getCsrf(); }
  const resp = await fetch('/api/v1' + path, { method, credentials: 'same-origin', cache: 'no-store', headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!resp.ok) {
    const data: { detail?: string; title?: string; error?: string } = await resp.json().catch(() => ({}));
    if (resp.status === 403 && mutating) csrf = null;
    throw new ApiError(resp.status, data.detail || data.error || data.title || `Ocorreu um erro (${resp.status}).`);
  }
  if (resp.status === 204) return undefined as T;
  return resp.json() as Promise<T>;
}
export type Kind = 'schools' | 'students' | 'contracts' | 'charges' | 'expenses' | 'absences';
export const api = {
  me: () => request<Session>('/auth/me'),
  // O token CSRF é vinculado ao usuário: o obtido antes do login deixa de valer depois dele.
  login: async (email: string, password: string) => { const session = await request<Session>('/auth/login', 'POST', { email, password }); csrf = null; return session; },
  logout: async () => { await request<void>('/auth/logout', 'POST', {}); csrf = null; },
  clients: () => request<Client[]>('/admin/clients'),
  addClient: (input: unknown) => request<void>('/admin/clients', 'POST', input),
  tripMarks: (date: string) => request<TripMark[]>(`/trip-marks?date=${encodeURIComponent(date)}`),
  markTrip: (input: { studentId: string; date: string; direction: string; status: string | null }) => request<void>('/trip-marks', 'PUT', input),
  createGuardianLink: (studentId: string) => request<{ token: string }>(`/students/${studentId}/guardian-link`, 'POST', {}),
  revokeGuardianLink: (studentId: string) => request<void>(`/students/${studentId}/guardian-link`, 'DELETE'),
  settings: () => request<{ pixKey: string }>('/settings'),
  saveSettings: (pixKey: string) => request<void>('/settings', 'PUT', { pixKey }),
  savePickupPoint: (studentId: string, lat: number | null, lng: number | null) => request<void>(`/students/${studentId}/pickup-point`, 'PUT', { lat, lng }),
  schools: () => request<School[]>('/schools'),
  addSchool: (name: string, address: string) => request<School>('/schools', 'POST', { name, address }),
  students: () => request<Student[]>('/students'),
  addStudent: (input: unknown) => request<Student>('/students', 'POST', input),
  contracts: () => request<Contract[]>('/contracts'),
  addContract: (input: unknown) => request<Contract>('/contracts', 'POST', input),
  charges: (month: string) => request<Charge[]>(`/charges?month=${encodeURIComponent(month)}`),
  generateCharges: (month: string) => request<{ created: number }>('/billing/generate', 'POST', { month }),
  pay: (id: string, amount: number, method: string) => request<{ id: string }>(`/charges/${id}/payments`, 'POST', { amount, method, idempotencyKey: crypto.randomUUID() }),
  expenses: (month: string) => request<Expense[]>(`/expenses?month=${encodeURIComponent(month)}`),
  addExpense: (input: unknown) => request<Expense>('/expenses', 'POST', input),
  absences: (date: string) => request<Absence[]>(`/absences?date=${encodeURIComponent(date)}`),
  addAbsence: (input: unknown) => request<Absence>('/absences', 'POST', input),
  acknowledge: (id: string) => request<void>(`/absences/${id}/acknowledge`, 'POST', {}),
  update: (kind: Kind, id: string, input: unknown) => request<void>(`/${kind}/${id}`, 'PUT', input),
  remove: (kind: Kind | 'payments', id: string) => request<void>(`/${kind}/${id}`, 'DELETE'),
  payments: (chargeId: string) => request<Payment[]>(`/charges/${chargeId}/payments`),
  summary: (month: string) => request<Summary>(`/dashboard/summary?month=${encodeURIComponent(month)}`),
};
export const money = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);
export const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
export const thisMonth = () => today().slice(0, 7);
export const dateBr = (value: string) => value?.slice(0, 10).split('-').reverse().join('/') || '—';
// Área do responsável: o token vai no cabeçalho, nunca no endereço enviado ao servidor.
export const guardian = (token: string) => {
  const head = { 'X-Guardian-Token': token };
  return {
    view: () => request<GuardianView>('/guardian', 'GET', undefined, head),
    add: (date: string, period: string, reason: string) => request<void>('/guardian/absences', 'POST', { date, period, reason }, head),
    cancel: (id: string) => request<void>(`/guardian/absences/${id}`, 'DELETE', undefined, head),
  };
};
