// Staging-only destructive smoke test. NEVER run against a real client database.
// Usage: ALLOW_MUTATING_SMOKE=1 BASE_URL=https://staging.example.com SMOKE_EMAIL=... SMOKE_PASSWORD=... node tests/smoke.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const base = (process.env.BASE_URL || '').replace(/\/$/, '');
if (process.env.ALLOW_MUTATING_SMOKE !== '1' || !base || !process.env.SMOKE_EMAIL || !process.env.SMOKE_PASSWORD) {
  throw new Error('Teste cria registros. Requer ALLOW_MUTATING_SMOKE=1, BASE_URL, SMOKE_EMAIL, SMOKE_PASSWORD. Use só staging.');
}
const cookies = new Map(); let csrf = '';
const request = async (path, method='GET', payload) => {
  const headers = {accept:'application/json'};
  if (cookies.size) headers.cookie = [...cookies.entries()].map(([k,v])=>`${k}=${v}`).join('; ');
  if (method !== 'GET') {headers['content-type']='application/json';headers['x-csrf-token']=csrf;}
  const r = await fetch(`${base}/api/v1${path}`, {method,headers,body:payload===undefined?undefined:JSON.stringify(payload),redirect:'manual'});
  for (const sc of r.headers.getSetCookie?.() || []) {const cookie = sc.split(';')[0];const p=cookie.indexOf('=');if(p>0) cookies.set(cookie.slice(0,p),cookie.slice(p+1));}
  const out = await r.text();let data;try{data=JSON.parse(out)}catch{data=out}
  return {status:r.status,data};
};
const expect = (r, code) => {assert.equal(r.status,code,JSON.stringify(r.data));return r.data};
csrf = expect(await request('/auth/antiforgery'),200).token;
expect(await request('/auth/login','POST',{email:process.env.SMOKE_EMAIL,password:process.env.SMOKE_PASSWORD}),200);
csrf = expect(await request('/auth/antiforgery'),200).token; // o token muda com o usuário logado
assert.equal(expect(await request('/auth/me'),200).isAdmin,true); // SMOKE_EMAIL é o primeiro acesso (administrador)
const client={email:`cliente-${randomUUID().slice(0,8)}@exemplo.com`,operationName:'Cliente Teste',password:`Aa1!${randomUUID()}`};
expect(await request('/admin/clients','POST',{...client,password:'fraca'}),400);
expect(await request('/admin/clients','POST',client),204);
expect(await request('/admin/clients','POST',client),409);
assert.ok(expect(await request('/admin/clients'),200).some(x=>x.email===client.email));
const stamp=randomUUID().slice(0,8);
const school=expect(await request('/schools','POST',{name:`Smoke Test ${stamp}`,address:'Rua de teste 101, São Paulo'}),201);
const student=expect(await request('/students','POST',{fullName:`Aluno Teste ${stamp}`,schoolId:school.id,shift:'Manhã',pickupAddress:'Rua A, 1',dropoffAddress:'Rua B, 2',guardianName:'Responsável Exemplo',guardianPhone:'11999999999'}),201);
const now=new Date();const month=`${now.getUTCFullYear()}-${String(now.getUTCMonth()+1).padStart(2,'0')}`;
expect(await request('/contracts','POST',{studentId:student.id,monthlyAmount:123.45,dueDay:28,startsOn:`${month}-01`,installments:12}),201);
const run1=expect(await request('/billing/generate','POST',{month}),200);assert.ok(run1.created>=1);
const run2=expect(await request('/billing/generate','POST',{month}),200);assert.equal(run2.created,0);
const rows=expect(await request(`/charges?month=${month}`),200);const charge=rows.find(x=>x.studentId===student.id);assert.ok(charge,'Cobrança de teste não encontrada');
const key=randomUUID();const pay={amount:123.45,method:'PIX',idempotencyKey:key};
const once=expect(await request(`/charges/${charge.id}/payments`,'POST',pay),200);
const twice=expect(await request(`/charges/${charge.id}/payments`,'POST',pay),200);assert.equal(once.id,twice.id);
const after=expect(await request(`/charges?month=${month}`),200).find(x=>x.id===charge.id);assert.equal(after.status,'Paid');
// Edição e exclusão (CRUD) sobre um segundo conjunto de registros.
const s2=expect(await request('/schools','POST',{name:`Crud ${stamp}`,address:'Rua C, 300'}),201);
expect(await request(`/schools/${s2.id}`,'PUT',{name:`Crud editada ${stamp}`,address:'Rua D, 400'}),204);
const kid={fullName:`Aluno Crud ${stamp}`,schoolId:s2.id,shift:'Tarde',pickupAddress:'Rua A, 1',dropoffAddress:'Rua B, 2',guardianName:'Responsável Dois',guardianPhone:'11888888888'};
const st2=expect(await request('/students','POST',kid),201);
expect(await request(`/students/${st2.id}`,'PUT',{...kid,fullName:`Aluno Editado ${stamp}`,guardianName:'Responsável Editado'}),204);
const edited=expect(await request('/students'),200).find(x=>x.id===st2.id);
assert.equal(edited.guardianName,'Responsável Editado');
assert.equal(edited.dropoffAddress,'Rua D, 400'); // desembarque = endereço da escola
expect(await request(`/schools/${s2.id}`,'PUT',{name:`Crud editada ${stamp}`,address:'Rua E, 500'}),204);
assert.equal(expect(await request('/students'),200).find(x=>x.id===st2.id).dropoffAddress,'Rua E, 500');
expect(await request(`/students/${st2.id}`,'PUT',{...kid,shift:'Noite'}),400);
expect(await request(`/schools/${s2.id}`,'DELETE'),409);
const terms={studentId:st2.id,monthlyAmount:200,dueDay:10,startsOn:`${month}-01`,installments:12};
const k2=expect(await request('/contracts','POST',terms),201);
expect(await request('/billing/generate','POST',{month}),200);
const mine=async()=>expect(await request(`/charges?month=${month}`),200).find(x=>x.studentId===st2.id);
expect(await request(`/contracts/${k2.id}`,'PUT',{...terms,monthlyAmount:250}),204);
let c2=await mine();assert.equal(c2.amount,250);
expect(await request(`/charges/${c2.id}`,'PUT',{amount:240,dueDate:`${month}-15`}),204);
const p2=expect(await request(`/charges/${c2.id}/payments`,'POST',{amount:100,method:'PIX',idempotencyKey:randomUUID()}),200);
expect(await request(`/charges/${c2.id}`,'PUT',{amount:50,dueDate:`${month}-15`}),409);
expect(await request(`/charges/${c2.id}`,'DELETE'),409);
expect(await request(`/contracts/${k2.id}`,'DELETE'),409);
expect(await request(`/students/${st2.id}`,'DELETE'),409);
assert.equal(expect(await request(`/charges/${c2.id}/payments`),200).length,1);
expect(await request(`/payments/${p2.id}`,'DELETE'),204);
assert.equal((await mine()).paidAmount,0);
expect(await request(`/charges/${c2.id}`,'DELETE'),204);
expect(await request('/billing/generate','POST',{month}),200);
expect(await request(`/contracts/${k2.id}`,'DELETE'),204);
assert.equal(await mine(),undefined);
const exp={category:'Limpeza',description:'Lavagem',amount:50,date:`${month}-05`};
const e1=expect(await request('/expenses','POST',exp),201);
expect(await request(`/expenses/${e1.id}`,'PUT',{...exp,amount:60}),204);
expect(await request(`/expenses/${e1.id}`,'DELETE'),204);
assert.ok(!expect(await request(`/expenses?month=${month}`),200).some(x=>x.id===e1.id));
const away={studentId:st2.id,date:`${month}-06`,period:'Ida',reason:'Consulta'};
const n1=expect(await request('/absences','POST',away),201);
expect(await request(`/absences/${n1.id}`,'PUT',{...away,period:'Volta'}),204);
expect(await request(`/absences/${n1.id}`,'DELETE'),204);
const trip={studentId:st2.id,date:`${month}-06`,direction:'Ida',status:'Absent'};
const marks=async()=>expect(await request(`/trip-marks?date=${trip.date}`),200).filter(x=>x.studentId===st2.id);
expect(await request('/trip-marks','PUT',trip),204);
expect(await request('/trip-marks','PUT',{...trip,status:'Boarded'}),204);
assert.deepEqual((await marks()).map(x=>x.status),['Boarded']);
expect(await request('/trip-marks','PUT',{...trip,status:'Dropped'}),204);
assert.deepEqual((await marks()).map(x=>x.status),['Dropped']);
expect(await request('/trip-marks','PUT',{...trip,status:null}),204);
assert.equal((await marks()).length,0);
expect(await request('/trip-marks','PUT',{...trip,direction:'Lado'}),400);
expect(await request('/trip-marks','PUT',trip),204); // apagar o aluno remove as marcações
const spot=async()=>expect(await request('/students'),200).find(x=>x.id===st2.id);
expect(await request(`/students/${st2.id}/pickup-point`,'PUT',{lat:-23.55,lng:-46.63}),204);
assert.equal((await spot()).pickupLat,-23.55);
expect(await request(`/students/${st2.id}/pickup-point`,'PUT',{lat:-23.55,lng:null}),400);
expect(await request(`/students/${st2.id}`,'PUT',{...kid,pickupAddress:'Rua Nova, 9'}),204);
assert.equal((await spot()).pickupLat,null);
expect(await request('/trip-marks','PUT',{...trip,status:'WithParents'}),204);
const {token}=expect(await request(`/students/${st2.id}/guardian-link`,'POST',{}),200);
const parent=async(path,method='GET',body,key=token)=>{const h={accept:'application/json','x-guardian-token':key,cookie:[...cookies.entries()].map(([k,v])=>`${k}=${v}`).join('; ')};
  if(method!=='GET'){h['content-type']='application/json';h['x-csrf-token']=csrf;}
  const r=await fetch(`${base}/api/v1/guardian${path}`,{method,headers:h,body:body&&JSON.stringify(body)});const t=await r.text();let data;try{data=JSON.parse(t)}catch{data=t}return {status:r.status,data};};
const seen=expect(await parent(''),200);assert.equal(seen.studentName,'Aluno');
expect(await parent('','GET',undefined,'x'.repeat(43)),404);
expect(await parent('/absences','POST',{date:seen.today,period:'Ida'}),204);
expect(await parent('/absences','POST',{date:'2020-01-01',period:'Ida'}),400);
const [own]=expect(await parent(''),200).notices;assert.ok(own.canCancel);
expect(await parent(`/absences/${own.id}`,'DELETE'),204);
expect(await request(`/students/${st2.id}/guardian-link`,'DELETE'),204);
expect(await parent(''),404);
expect(await request(`/students/${st2.id}/guardian-link`,'POST',{}),200); // apagar o aluno remove o link
expect(await request(`/students/${st2.id}`,'DELETE'),204);
expect(await request(`/schools/${s2.id}`,'DELETE'),204);
expect(await request('/settings','PUT',{pixKey:'pix@exemplo.com'}),204);
assert.equal(expect(await request('/settings'),200).pixKey,'pix@exemplo.com');
console.log('CRUD OK');
expect(await request('/auth/logout','POST',{}),204);
const unauth=await request('/auth/me');assert.equal(unauth.status,401);
if (process.env.SMOKE_OTHER_EMAIL) {
  cookies.clear();
  csrf = expect(await request('/auth/antiforgery'),200).token;
  expect(await request('/auth/login','POST',{email:process.env.SMOKE_OTHER_EMAIL,password:process.env.SMOKE_OTHER_PASSWORD}),200);
  csrf = expect(await request('/auth/antiforgery'),200).token;
  assert.equal(expect(await request('/auth/me'),200).isAdmin,false);
  expect(await request('/admin/clients'),403);
  assert.equal(expect(await request('/settings'),200).pixKey,'');
  expect(await request('/admin/clients','POST',client),403);
  for (const path of ['/schools','/students','/contracts',`/charges?month=${month}`]) assert.deepEqual(expect(await request(path),200),[],`Outro acesso enxergou ${path}`);
  expect(await request(`/schools/${school.id}`,'PUT',{name:'Invasao',address:'Rua X, 1'}),404);
  expect(await request(`/schools/${school.id}`,'DELETE'),404);
  expect(await request(`/students/${student.id}`,'DELETE'),404);
  expect(await request(`/charges/${charge.id}`,'DELETE'),404);
  expect(await request(`/students/${student.id}/guardian-link`,'POST',{}),404);
  expect(await request(`/students/${student.id}/pickup-point`,'PUT',{lat:1,lng:1}),404);
  expect(await request('/trip-marks','PUT',{studentId:student.id,date:`${month}-06`,direction:'Ida',status:'Boarded'}),404);
  console.log('ISOLAMENTO OK: o segundo acesso não vê os dados do primeiro.');
}
console.log('SMOKE OK (staging): login, CRUD mínimo, billing idempotente, pagamento idempotente, logout.');
