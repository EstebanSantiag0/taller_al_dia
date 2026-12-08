// Node con módulos estándar. El puerto identifica la instancia QA en loopback.
import http from 'node:http';
import os from 'node:os';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { setTimeout as pausa } from 'node:timers/promises';

const puerto = Number(process.argv[2]);
if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) throw Error('Indica un puerto local válido.');
const base = `http://127.0.0.1:${puerto}`;
const credenciales = Object.fromEntries(readFileSync(new URL('.env', import.meta.url), 'utf8')
  .split(/\r?\n/).filter(linea => /^[A-Z0-9_]+=/.test(linea)).map(linea => {
    const i = linea.indexOf('=');
    return [linea.slice(0, i), linea.slice(i + 1).trim().replace(/^("(.*)"|'(.*)')$/, '$2$3')];
  }));
const cuentas = ['PROP', 'REC', 'MEC1', 'MEC2', 'MEC3'].map(prefijo => {
  const usuario = credenciales[`${prefijo}_USER`];
  const contrasena = credenciales[`${prefijo}_PASSWORD`];
  if (!usuario || !contrasena) throw Error('Falta una cuenta de prueba.');
  return { usuario, contrasena };
});
const clientes = [];
const duracionMs = 10000;
const esperaMs = 100;
const reloj = Number(execFileSync('getconf', ['CLK_TCK'], { encoding: 'utf8' }));
const pid = Number(process.argv[3]);
function recursos() {
  if (!Number.isInteger(pid) || pid < 1) return null;
  const stat = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ').pop().split(' ');
  const rss = readFileSync(`/proc/${pid}/status`, 'utf8').match(/^VmRSS:\s+(\d+)/m);
  return { cpu: (Number(stat[11]) + Number(stat[12])) / reloj, mib: Number(rss[1]) / 1024 };
}
function solicitud(cliente, metodo, ruta, cuerpo) {
  return new Promise((resolve, reject) => {
    const headers = { Origin: base };
    if (cliente.cookie) headers.Cookie = cliente.cookie;
    if (cuerpo) headers['Content-Type'] = 'application/json';
    const req = http.request(base + ruta, { method: metodo, headers, agent: cliente.agent }, res => {
      let texto = '';
      res.setEncoding('utf8');
      res.on('data', pedazo => { texto += pedazo; });
      res.on('error', reject);
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(Error(`HTTP ${res.statusCode}`));
        try { resolve({ json: JSON.parse(texto), cookie: res.headers['set-cookie']?.[0]?.split(';')[0] }); }
        catch { reject(Error('JSON inválido')); }
      });
    });
    const limite = setTimeout(() => req.destroy(Error('Tiempo agotado')), 3000);
    req.on('close', () => clearTimeout(limite));
    req.on('error', reject);
    req.end(cuerpo ? JSON.stringify(cuerpo) : undefined);
  });
}
async function preparar(n) {
  while (clientes.length < n) {
    const cuenta = cuentas[clientes.length % cuentas.length];
    const cliente = { usuario: cuenta.usuario, agent: new http.Agent({ keepAlive: true, maxSockets: 1 }) };
    clientes.push(cliente);
    const login = await solicitud(cliente, 'POST', '/api/sesion', cuenta);
    cliente.cookie = login.cookie;
    if (!cliente.cookie || login.json.usuario?.usuario !== cuenta.usuario) throw Error('Sesión inválida');
    const ordenes = (await solicitud(cliente, 'GET', '/api/ordenes')).json.ordenes;
    if (!Array.isArray(ordenes)) throw Error('Listado inválido');
    cliente.ordenes = ordenes.length;
  }
  if (new Set(clientes.map(c => c.cookie)).size !== n) throw Error('Sesiones repetidas');
}
async function medir(n) {
  const ms = [];
  const fallos = {};
  const rutas = { sesion: 0, ordenes: 0 };
  let interrupcion = '';
  const antes = recursos();
  let rss = antes?.mib ?? null;
  const inicio = performance.now();
  const monitor = setInterval(() => { if (antes) rss = Math.max(rss, recursos().mib); }, 250);
  try {
    await Promise.all(clientes.map(async (c, i) => {
      let indice = i;
      while (!interrupcion && performance.now() < inicio + duracionMs) {
        const ruta = indice++ % 2 ? 'sesion' : 'ordenes';
        const t = performance.now();
        try {
          const { json } = await solicitud(c, 'GET', `/api/${ruta}`);
          if (ruta === 'sesion' ? c.usuario !== json.usuario?.usuario : !Array.isArray(json.ordenes)) {
            throw Error('Respuesta inesperada');
          }
        } catch (e) {
          interrupcion = e.message;
          fallos[e.message] = (fallos[e.message] || 0) + 1;
        }
        const latencia = performance.now() - t;
        ms.push(latencia);
        rutas[ruta]++;
        if (latencia >= 2000) interrupcion ||= 'Respuesta de al menos 2 segundos';
        const restante = inicio + duracionMs - performance.now();
        if (!interrupcion && restante > 0) await pausa(Math.min(esperaMs, restante));
      }
    }));
  } finally { clearInterval(monitor); }
  const segundos = (performance.now() - inicio) / 1000;
  const despues = recursos();
  const redondear = x => Math.round(x * 100) / 100;
  const errores = Object.values(fallos).reduce((a, b) => a + b, 0);
  ms.sort((a, b) => a - b);
  const pct = p => redondear(ms[Math.ceil(ms.length * p) - 1]);
  if (pct(0.95) > 500) interrupcion ||= 'p95 superior a 500 ms';
  return { vu: n, segundos: redondear(segundos), solicitudes: ms.length, rutas, p50_ms: pct(0.50), p95_ms: pct(0.95),
    p99_ms: pct(0.99), rps: redondear(ms.length / segundos), errores, errores_pct: redondear(100 * errores / ms.length),
    fallos, cpu_app_pct_un_nucleo: antes ? redondear(100 * (despues.cpu - antes.cpu) / segundos) : null,
    rss_app_max_mib: antes ? redondear(Math.max(rss, despues.mib)) : null, interrupcion };
}
const evidencia = { inicio: new Date().toISOString(), cliente: process.version, plataforma: os.platform(), cpu: os.cpus()[0].model,
  nucleos_logicos_visibles: os.cpus().length, memoria_host_gib: +(os.totalmem() / 1024 ** 3).toFixed(1),
  duracion_objetivo_ms: duracionMs, pausa_por_vu_ms: esperaMs, escenarios: [] };
try {
  for (const n of [5, 10, 20, 50, 100]) {
    await preparar(n);
    if (n === 5) evidencia.ordenes_visibles_por_rol = clientes.map(c => c.ordenes);
    const fila = await medir(n);
    evidencia.escenarios.push(fila);
    if (fila.interrupcion) { process.exitCode = 1; break; }
    if (n < 100) await pausa(1000);
  }
} catch (e) { evidencia.error_preparacion = e.message; process.exitCode = 1; }
finally {
  let fallosCierre = 0;
  for (const cliente of clientes) {
    if (cliente.cookie) try { await solicitud(cliente, 'DELETE', '/api/sesion'); } catch { fallosCierre++; }
    cliente.agent.destroy();
  }
  evidencia.fallos_cierre = fallosCierre;
  console.log(JSON.stringify(evidencia, null, 2));
}
