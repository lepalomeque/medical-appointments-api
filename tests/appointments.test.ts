import request from 'supertest';
import { futureDate, setupTestApp } from './helpers';

let ctx: Awaited<ReturnType<typeof setupTestApp>>;
let token: string;
let patientId: number;
let doctorId: number;

const auth = () => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  ctx = await setupTestApp();
  token = await ctx.login();

  const patient = await request(ctx.app).post('/api/patients').set(auth()).send({
    documentId: '1234567890',
    firstName: 'María',
    lastName: 'Pérez',
    birthDate: '1990-05-12',
    phone: '0991234567',
  });
  patientId = patient.body.id;

  const doctor = await request(ctx.app)
    .post('/api/doctors')
    .set(auth())
    .send({ fullName: 'Dr. Carlos Ruiz', specialty: 'Medicina general' });
  doctorId = doctor.body.id;
});
afterAll(() => ctx.teardown());

describe('Pacientes', () => {
  it('valida la cédula', async () => {
    const res = await request(ctx.app).post('/api/patients').set(auth()).send({
      documentId: '123',
      firstName: 'Juan',
      lastName: 'Loor',
      birthDate: '1985-01-01',
    });
    expect(res.status).toBe(400);
  });

  it('no permite cédulas repetidas', async () => {
    const res = await request(ctx.app).post('/api/patients').set(auth()).send({
      documentId: '1234567890',
      firstName: 'Otra',
      lastName: 'Persona',
      birthDate: '1980-01-01',
    });
    expect(res.status).toBe(409);
  });

  it('busca pacientes por apellido', async () => {
    const res = await request(ctx.app).get('/api/patients?search=pér').set(auth());
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].birthDate).toBe('1990-05-12');
  });
});

describe('Citas', () => {
  it('agenda una cita', async () => {
    const res = await request(ctx.app).post('/api/appointments').set(auth()).send({
      patientId,
      doctorId,
      startsAt: futureDate(3, 14),
      reason: 'Control anual',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'scheduled', patientName: 'María Pérez', durationMinutes: 30 });
  });

  it('rechaza una cita que se solapa con otra del mismo médico', async () => {
    const res = await request(ctx.app).post('/api/appointments').set(auth()).send({
      patientId,
      doctorId,
      startsAt: futureDate(3, 14, 15),
      reason: 'Dolor de cabeza',
    });
    expect(res.status).toBe(409);
  });

  it('permite una cita justo cuando termina la anterior', async () => {
    const res = await request(ctx.app).post('/api/appointments').set(auth()).send({
      patientId,
      doctorId,
      startsAt: futureDate(3, 14, 30),
      reason: 'Revisión de exámenes',
    });
    expect(res.status).toBe(201);
  });

  it('rechaza citas en el pasado', async () => {
    const res = await request(ctx.app).post('/api/appointments').set(auth()).send({
      patientId,
      doctorId,
      startsAt: '2020-01-01T10:00:00Z',
      reason: 'Consulta',
    });
    expect(res.status).toBe(422);
  });

  it('filtra la agenda por un rango con zona horaria', async () => {
    const day = futureDate(3, 0).slice(0, 10);
    const next = futureDate(4, 0).slice(0, 10);
    // Día local de Ecuador (UTC-5): las citas de las 14:00Z son las 09:00 locales
    const fullDay = await request(ctx.app)
      .get(`/api/appointments?from=${day}T00:00:00-05:00&to=${next}T00:00:00-05:00`)
      .set(auth());
    expect(fullDay.body).toHaveLength(2);

    const afternoon = await request(ctx.app)
      .get(`/api/appointments?from=${encodeURIComponent(`${day}T10:00:00-05:00`)}`)
      .set(auth());
    expect(afternoon.body).toHaveLength(0);

    const invalid = await request(ctx.app).get('/api/appointments?from=ayer').set(auth());
    expect(invalid.status).toBe(400);
  });

  it('filtra la agenda por día y permite cancelar una cita', async () => {
    const day = futureDate(3, 0).slice(0, 10);
    const list = await request(ctx.app).get(`/api/appointments?date=${day}`).set(auth());
    expect(list.body).toHaveLength(2);

    const cancel = await request(ctx.app)
      .patch(`/api/appointments/${list.body[0].id}/status`)
      .set(auth())
      .send({ status: 'cancelled' });
    expect(cancel.body.status).toBe('cancelled');

    const again = await request(ctx.app)
      .patch(`/api/appointments/${list.body[0].id}/status`)
      .set(auth())
      .send({ status: 'completed' });
    expect(again.status).toBe(422);
  });
});
