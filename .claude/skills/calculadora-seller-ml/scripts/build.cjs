#!/usr/bin/env node
/* Arma la calculadora de un seller a partir de:
 *   plantilla/calculadora.html   (motor y pantalla, iguales para todos)
 *   datos/tarifas.json           (tarifas oficiales de Mercado Libre)
 *   temas/<tema>.css             (identidad visual)
 *   vendedores/<slug>.json       (datos del seller)
 *
 * Uso: node scripts/build.cjs <slug> [carpeta de salida]
 * Deja el resultado en <salida>/Calculadora_<NOMBRE>.html (por defecto, ./salida)
 */
const fs = require('fs');
const path = require('path');

const raiz = path.resolve(__dirname, '..');
const slug = process.argv[2];
if (!slug) { console.error('Uso: node scripts/build.cjs <slug> [carpeta de salida]'); process.exit(1); }
const salida = path.resolve(process.argv[3] || path.join(process.cwd(), 'salida'));

const leer = (...p) => fs.readFileSync(path.join(raiz, ...p), 'utf8');
const v = JSON.parse(leer('vendedores', slug + '.json'));
const tarifas = JSON.parse(leer('datos', 'tarifas.json'));
let html = leer('plantilla', 'calculadora.html');
const tema = leer('temas', (v.tema || 'neutro') + '.css');

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = n => '$' + Number(n).toLocaleString('es-AR');
const pct = n => String(n).replace('.', ',') + ' %';

/* ---------- textos generados desde las tarifas ---------- */
const cf = tarifas.costo_fijo.me;
const fila = r => r.slice(1).map(money).join(', ').replace(/, ([^,]*)$/, ' o $1');
const cuotas = tarifas.cuotas.opciones.filter(o => o[2] > 0);
const cuotasTxt = cuotas.map(o => pct(o[2]) + ' ' + (o[0] === 'bajo' ? 'con interés bajo' : 'en ' + o[1].toLowerCase())).join(', ');
const full = tarifas.full.almacenamiento_dia;
const L = tarifas.limites;

const queUsa = v.que_usa || [
  `Costo fijo por unidad en Mercado Envíos, Colecta, puntos de despacho y Full: ${fila(cf[0])} según el precio (hasta 0,3 kg) y ${fila(cf[1])} de 0,3 a 0,5 kg; para paquetes más pesados la tabla sigue hasta más de 180 kg. En Flex depende solo del precio.`,
  `Desde ${money(tarifas.umbral_envio_gratis)} el costo fijo desaparece y el envío pasa al vendedor, con 50 % de descuento para reputación verde, MercadoLíder, Tienda Oficial o sin reputación (30 % por debajo de ${money(tarifas.umbral_envio_gratis)}, si ofrecés envío gratis). La tabla de envío llega hasta más de 180 kg.`,
  `Límites de cada envío: Colecta, centros de envío y Full aceptan hasta ${L.peso_fisico_kg} kg de peso físico y ${L.suma_lados_cm} cm de suma de lados; el lado más largo puede ser de hasta ${L.lado_colecta_cm} cm en Colecta y ${L.lado_full_cm} cm en centros de envío y Full; el peso volumétrico, hasta ${L.volumetrico_kg} kg en Colecta y centros de envío.`,
  `Costo de las cuotas sobre el precio: ${cuotasTxt}.`,
  `Almacenamiento en Full, por unidad y por día: pequeño ${money(full.peq).replace('.', ',')}, mediano ${money(full.med).replace('.', ',')}, grande ${money(full.gra)} y extragrande ${money(full.ext)}.`,
  'Los cargos de Mercado Libre se toman con el IVA incluido; el Responsable Inscripto descuenta ese IVA como crédito fiscal.',
  'Impuesto a créditos y débitos: 0,6 % sobre el precio al acreditarse el cobro y 0,6 % sobre el dinero que retirás.'
];
const aConfirmar = (v.datos_a_confirmar || [
  'El cargo por vender de tu categoría y tu alícuota de Ingresos Brutos: cargalos en los campos.',
  'Full: a partir de los ' + tarifas.full.meses_stock_antiguo + ' meses en el depósito hay cargos por stock antiguo que esta calculadora no incluye.'
]).concat(v.datos_a_confirmar_extra || []);
const fuentes = tarifas.meta.fuentes.map(f => f.nombre).join('; ');
const fecha = tarifas.meta.actualizado.split('-').reverse().join('/');
const li = a => a.map(t => '\n      <li>' + t + '</li>').join('');

const sel = (cond) => cond ? 'selected' : '';
const tam = { peq: 'Pequeño', med: 'Mediano', gra: 'Grande', ext: 'Extragrande' };
const fullOpc = Object.keys(tam).map(k => `              <option value="${k}">${tam[k]} (${money(full[k]).replace('.', ',')} por día)</option>`).join('\n');

const rubros = v.rubros || [];
const rubroOpc = '<option value="">' + (rubros.length ? 'Elegí un rubro, o cargá el cargo abajo' : '') + '</option>' +
  rubros.map(r => '<option value="' + String(r.comision).replace('.', ',') + '">' + esc(r.nombre) + ' (' + pct(r.comision) + ')</option>').join('');

const reemplazos = {
  CLAVE: 'calc_' + slug.replace(/[^a-z0-9]+/gi, '_').toLowerCase(),
  TITULO: 'Calculadora ' + (v.titulo || v.nombre),
  FONT_LINK: v.fuente_link || 'https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600&display=swap',
  ICONO_SVG: v.icono_svg || '',
  VENDEDOR: esc(v.nombre_visible || v.nombre),
  RUBRO_OCULTO: rubros.length ? '' : 'hidden',
  RUBRO_OPCIONES: rubroOpc,
  COMISION_PLACEHOLDER: v.comision ? '' : 'ej. 14,35',
  COMISION_VALOR: v.comision ? String(v.comision).replace('.', ',') : '',
  COMISION_HINT: v.comision_hint || 'Depende de la categoría. Lo ves en el detalle de cada venta, como "Cargo por vender (14,35 %)".',
  SEL_LOG_me: sel((v.logistica || 'me') === 'me'), SEL_LOG_flex: sel(v.logistica === 'flex'), SEL_LOG_full: sel(v.logistica === 'full'),
  SEL_REP_sin: sel(v.reputacion === 'sin'), SEL_REP_verde: sel((v.reputacion || 'verde') === 'verde'),
  SEL_REP_amarilla: sel(v.reputacion === 'amarilla'), SEL_REP_naranja: sel(v.reputacion === 'naranja'),
  SEL_COND_ri: sel((v.condicion || 'ri') === 'ri'), SEL_COND_otro: sel(v.condicion === 'otro'),
  CD_CHECKED: v.creditos_debitos === false ? '' : 'checked',
  FULL_OPCIONES: fullOpc,
  QUE_USA: li(queUsa),
  DATOS_A_CONFIRMAR: li(aConfirmar),
  FUENTES: 'Fuentes consultadas el ' + fecha + ': ' + esc(fuentes) + '. Es una estimación orientativa y no una cotización de Mercado Libre; los valores cambian y conviene verificarlos en el simulador de la plataforma.'
};
Object.keys(reemplazos).forEach(k => { html = html.split('{{' + k + '}}').join(reemplazos[k]); });
html = html.replace('/*TEMA_CSS*/', () => tema).replace('/*TARIFAS_JSON*/null', () => JSON.stringify(tarifas));
if (/\{\{[A-Z_a-z]+\}\}/.test(html)) { console.error('Quedaron marcas sin reemplazar: ' + html.match(/\{\{[A-Z_a-z]+\}\}/g).join(', ')); process.exit(2); }

fs.mkdirSync(salida, { recursive: true });
const archivo = path.join(salida, 'Calculadora_' + (v.archivo || v.nombre).replace(/[^A-Za-z0-9_-]+/g, '_') + '.html');
fs.writeFileSync(archivo, html, 'utf8');
console.log(archivo);
