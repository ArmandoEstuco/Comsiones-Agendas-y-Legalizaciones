import test from 'node:test';
import assert from 'node:assert/strict';
import { demoApi } from '../src/servicios/demoApi.js';

// Las pruebas ejercitan el mismo servicio que usan las pantallas, sin un servidor.
function almacenamiento() {
  const valores = new Map();
  return {
    getItem: clave => valores.get(clave) ?? null,
    setItem: (clave, valor) => valores.set(clave, valor),
    removeItem: clave => valores.delete(clave),
  };
}

function iniciarPrueba() {
  for (const clave of ['localStorage', 'sessionStorage']) {
    Object.defineProperty(globalThis, clave, { configurable: true, value: almacenamiento() });
  }
}

function enviar(ruta, method, datos) {
  return demoApi(ruta, { method, body: JSON.stringify(datos) });
}

function ingresar(cuenta, mantenerSesion = false) {
  return enviar('/auth/ingresar', 'POST', {
    correo: cuenta + '@sena.edu.co', clave: 'Demo2026!', mantenerSesion,
  });
}

test('El administrador crea, edita y elimina un municipio y puede mantener la sesión', async () => {
  iniciarPrueba();
  await ingresar('admin', true);
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: almacenamiento() });
  assert.equal((await demoApi('/auth/yo')).usuario.rol, 'administrador');

  const municipio = { nombre: 'Prueba', departamento: 'Valle del Cauca', activo: true };
  await enviar('/admin/municipios', 'POST', municipio);
  const creado = (await demoApi('/admin/municipios')).find(item => item.nombre === 'Prueba');
  const ruta = '/admin/municipios/' + creado.id_municipio;
  await enviar(ruta, 'PUT', { ...municipio, nombre: 'Editado' });
  assert.ok((await demoApi('/admin/municipios')).some(item => item.nombre === 'Editado'));
  await enviar(ruta, 'DELETE');
  assert.ok(!(await demoApi('/admin/municipios')).some(item => item.nombre === 'Editado'));
});

test('El contratista guarda el perfil y reabre su borrador sin exponerlo a otro comisionado', async () => {
  iniciarPrueba();
  await ingresar('contratista');
  const perfil = await demoApi('/perfil');
  assert.equal(perfil.tipo, 'contratista');
  await enviar('/perfil', 'PUT', { ...perfil, telefono: '3000000000' });
  assert.equal((await demoApi('/perfil')).telefono, '3000000000');

  const { id } = await enviar('/agendas/contratista', 'POST', {
    destinoId: '2', entidadDestino: 'Centro de prueba', obligaciones: [perfil.obligaciones[0].id],
  });
  assert.equal((await demoApi('/agendas/borradores'))[0].tipo, 'contratista');
  assert.equal((await demoApi('/agendas/' + id)).agenda.entidadDestino, 'Centro de prueba');

  await ingresar('luna');
  assert.equal((await demoApi('/perfil')).contrato, null);
  assert.deepEqual(await demoApi('/agendas/borradores'), []);
  await assert.rejects(() => enviar('/agendas/' + id, 'PUT', {}), { status: 403 });
  await assert.rejects(() => demoApi('/admin/municipios'), { status: 403 });
});

test('La vista previa muestra peajes al cambiar a vehículo SENA', async () => {
  iniciarPrueba();
  await ingresar('luna');
  const dias = [{ fecha: '2026-11-24', ida: { medio: 'terrestre' } }];
  const transporte = await enviar('/agendas/liquidacion/preview', 'POST', { dias });
  const peaje = await enviar('/agendas/liquidacion/preview', 'POST', { dias, usaVehiculoSena: true });
  assert.notEqual(transporte.total, peaje.total);
  assert.match(peaje.conceptos[0].concepto, /Peajes/);
});

