const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

test('produção mantém API somente leitura, mesmo com administração solicitada', async (t) => {
  process.env.NODE_ENV = 'production';
  process.env.ENABLE_ADMIN = 'true';
  const app = require('../server');
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const health = await fetch(base + '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('x-powered-by'), null);
  assert.equal((await health.json()).adminEnabled, false);
  for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
    const response = await fetch(base + '/api/equipamentos', { method });
    assert.equal(response.status, 403, method);
    await response.json();
  }
});
