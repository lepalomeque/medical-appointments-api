import request from 'supertest';
import { setupTestApp } from './helpers';

let ctx: Awaited<ReturnType<typeof setupTestApp>>;

beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(() => ctx.teardown());

describe('Autenticación', () => {
  it('devuelve un token con credenciales correctas', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'admin@clinica.test', password: 'Admin1234' });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.role).toBe('admin');
  });

  it('rechaza una contraseña incorrecta', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'admin@clinica.test', password: 'otra' });
    expect(res.status).toBe(401);
  });

  it('protege las rutas sin token', async () => {
    const res = await request(ctx.app).get('/api/patients');
    expect(res.status).toBe(401);
  });

  it('solo el administrador puede crear usuarios', async () => {
    const adminToken = await ctx.login();
    const created = await request(ctx.app)
      .post('/api/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'recepcion@clinica.test', password: 'Recepcion1', fullName: 'Ana Recepción', role: 'receptionist' });
    expect(created.status).toBe(201);

    const receptionToken = await ctx.login('recepcion@clinica.test', 'Recepcion1');
    const denied = await request(ctx.app)
      .post('/api/auth/users')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ email: 'otro@clinica.test', password: 'Otro12345', fullName: 'Otro Usuario', role: 'admin' });
    expect(denied.status).toBe(403);
  });
});
