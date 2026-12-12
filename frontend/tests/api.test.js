import test from 'node:test';
import assert from 'node:assert/strict';
import { api, eliminarToken } from '../src/servicios/api.js';
import { leerPerfil } from '../src/servicios/perfilApi.js';

function almacenamiento() {
  const valores = new Map();
  return {
    getItem: clave => valores.get(clave) ?? null,
    setItem: (clave, valor) => valores.set(clave, valor),
    removeItem: clave => valores.delete(clave),
  };
}

function prepararNavegador() {
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: almacenamiento(),
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: almacenamiento(),
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: new EventTarget(),
  });
}

test('La API envía el prefijo, el JWT y el cuerpo JSON al servidor real', async t => {
  prepararNavegador();
  sessionStorage.setItem('sical-jwt', 'jwt-de-prueba');
  const fetchAnterior = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = fetchAnterior;
    eliminarToken();
  });
  let llamada;
  globalThis.fetch = async (url, opciones) => {
    llamada = { url, opciones };
    return new Response(JSON.stringify({ mensaje: 'Guardado' }), { status: 200 });
  };

  const respuesta = await api('/perfil', {
    method: 'PATCH',
    body: JSON.stringify({ nombres: 'Ana' }),
  });

  assert.equal(llamada.url, '/api/perfil');
  assert.equal(llamada.opciones.headers.get('Authorization'), 'Bearer jwt-de-prueba');
  assert.equal(llamada.opciones.headers.get('Content-Type'), 'application/json');
  assert.equal(respuesta.mensaje, 'Guardado');
});

test('Una falla de conexión no cambia a la API de demostración', async t => {
  prepararNavegador();
  const fetchAnterior = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = fetchAnterior;
    eliminarToken();
  });
  let llamadas = 0;
  globalThis.fetch = async () => {
    llamadas += 1;
    throw new TypeError('conexión rechazada');
  };

  await assert.rejects(api('/agendas'), /No fue posible conectarse con Flask/);
  assert.equal(llamadas, 1);
});

test('Una respuesta 401 notifica que la sesión expiró y conserva el estado HTTP', async t => {
  prepararNavegador();
  const fetchAnterior = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = fetchAnterior;
    eliminarToken();
  });
  let expirada = 0;
  window.addEventListener('sical:sesion-expirada', () => expirada++);
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ mensaje: 'La sesión ya no es válida' }), {
      status: 401,
    });

  await assert.rejects(api('/perfil'), error => {
    assert.equal(error.status, 401);
    assert.equal(error.message, 'La sesión ya no es válida');
    return true;
  });
  assert.equal(expirada, 1);
});

test('El perfil sin contrato produce un estado vacío seguro', async t => {
  prepararNavegador();
  const fetchAnterior = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = fetchAnterior;
  });
  globalThis.fetch = async url => {
    if (url === '/api/perfil') {
      return new Response(JSON.stringify({
        perfil: {
          documento_usuario: 'DEMO-S1-003',
          nombres: 'Prueba03',
          apellidos: 'SENA',
          correo: 'prueba.s1.03@sena.edu.co',
          nombre_rol: 'Comisionado funcionario',
        },
      }), { status: 200 });
    }
    throw new Error(`URL inesperada: ${url}`);
  };

  const perfil = await leerPerfil();

  assert.equal(perfil.tipo, 'funcionario');
  assert.equal(perfil.contrato, null);
  assert.deepEqual(perfil.obligaciones, []);
});
