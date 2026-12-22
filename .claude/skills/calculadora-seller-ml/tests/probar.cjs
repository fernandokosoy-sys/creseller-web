// Uso: node tests/probar.cjs <ruta absoluta a la calculadora armada> <carpeta para las capturas>
// Supone una calculadora armada con los valores por defecto: cargo por vender vacío, reputación verde, Responsable Inscripto, créditos y débitos tildado.
const { chromium } = require('playwright');
const url = 'file://' + process.argv[2];
const ok = [], bad = [];
const near = (n, a, b, tol = 1.5) => (Math.abs(a - b) <= tol ? ok : bad).push(`${n}: obtenido ${Number(a).toFixed(2)} esperado ${b}`);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(url, { waitUntil: 'load' });
  const res = () => p.textContent('#resBody');
  // 0. No supone nada: pide el costo, después el cargo por vender, después el precio
  (/Cargá el costo/.test(await res()) ? ok : bad).push('0a estado inicial pide el costo');
  await p.fill('#costo', '10000');
  (/Cargá el cargo por vender/.test(await res()) ? ok : bad).push('0b sin cargo por vender no calcula (no supone un porcentaje)');
  await p.fill('#comision', '14,35');
  (/Cargá el precio de publicación/.test(await res()) ? ok : bad).push('0c pide el precio');
  (await p.inputValue('#rep') === 'verde' ? ok : bad).push('0d la reputación viene en Tienda Oficial / verde');
  (await p.isChecked('#cd') ? ok : bad).push('0e créditos y débitos tildado (persona jurídica)');
  // motor
  const cfg = (o) => ({ ri: true, costoBruto: 0, comision: 16, cupon: 0, pf: 0.1, rep: 'sin', envioBajo: false, envioManual: null, iibb: 3.5, ads: 0, otros: 0, cd: false, dineroMes: 0, dias: 14, logistica: 'me', flexCosto: 0, flexAcred: 0, fullTam: 'peq', fullDias: 0, fullColecta: 0, paso: 100, ...o });
  const run = (c, P, q = 0) => p.evaluate(([c, P, q]) => window.__calc.calc(P, c, q), [c, P, q]);
  // 1. Ejemplo de referencia (antes validado): costo 10.000 con IVA a $25.000, 16 %, sin créditos y débitos
  let r = await run(cfg({ costoBruto: 10000 }), 25000); near('1 queda', r.queda, 5624); near('1 costo fijo', r.fijo, 3320); near('1 IVA a pagar', r.ivaPagar, 1332.9);
  // 2. Venta real 1 (detalle de cobro): $37.929,70, cargo 14,35 %, envío $9.790
  r = await run(cfg({ costoBruto: 8000, comision: 14.35, envioManual: 9790, pf: 5, cd: true }), 37929.70);
  near('2 cargo por vender 14,35 % = $5.442,91', r.comision, 5442.91, 0.01); near('2 envío cargado a mano', r.envio, 9790, 0.01);
  near('2 depósito antes de retenciones', r.deposito, 22696.79, 0.01);
  near('2 créditos y débitos de la venta = 0,6 % del precio ($227,58)', r.cd - r.deposito * 0.006, 227.58, 0.01);
  // 3. Venta real 2 con cupón: publicado $51.951,90, cupón $2.500, cargo 15 % sobre el precio ya descontado
  r = await run(cfg({ costoBruto: 8000, comision: 15, cupon: 2500, pf: 5 }), 51951.90);
  near('3 precio de venta = publicado menos cupón', r.Pe, 49451.90, 0.01); near('3 cargo 15 % sobre el precio con cupón = $7.417,78', r.comision, 7417.78, 0.01);
  // 4. Los renglones en neto suman lo que queda
  r = await run(cfg({ costoBruto: 12100, pf: 0.4, ads: 2, otros: 1, cd: true, dineroMes: 3, dias: 10, iibb: 3.5, cupon: 500, logistica: 'full', fullTam: 'gra', fullDias: 20, fullColecta: 300 }), 28000, 6.5);
  near('4 neto menos todos los renglones = te queda', r.N - r.n.comision - r.n.fijo - r.n.envio - r.n.cuotas - r.n.full - r.n.flex - r.n.costo - r.n.ads - r.iibb - r.cd - r.otros - r.dinero, r.queda, 0.001);
  // 5. Full: almacenamiento por día y colecta (con IVA), se factura aparte del depósito
  const me = await run(cfg({ costoBruto: 10000 }), 25000);
  const fu = await run(cfg({ costoBruto: 10000, logistica: 'full', fullTam: 'ext', fullDias: 30, fullColecta: 500 }), 25000);
  near('5 Full extragrande 30 días + colecta = $2.450 con IVA', fu.full, 65 * 30 + 500, 0.01);
  near('5 Full resta su costo neto de lo que queda', me.queda - fu.queda, (65 * 30 + 500) / 1.21, 0.01);
  near('5 el depósito de la venta no incluye el costo de Full', fu.deposito, me.deposito, 0.01);
  // 6. Mercado Envíos y Flex por debajo de $33.000
  const m2 = await run(cfg({ costoBruto: 10000, pf: 0.4 }), 20000), f2 = await run(cfg({ costoBruto: 10000, pf: 0.4, logistica: 'flex' }), 20000);
  near('6 ME 0,4 kg a $20.000: costo fijo $2.760', m2.fijo, 2760, 0.01); near('6 Flex a $20.000: costo fijo $2.740', f2.fijo, 2740, 0.01);
  near('6 Flex desde $33.000: Mercado Libre no cobra envío', (await run(cfg({ costoBruto: 10000, logistica: 'flex' }), 60000)).envio, 0, 0.01);
  // 7. Envío por reputación
  const e = (rep, P, pf = 0.2) => run(cfg({ costoBruto: 1, pf, rep }), P).then(x => x.envio);
  near('7 Tienda Oficial/verde $40.000', await e('verde', 40000), 6190); near('7 sin reputación $60.000', await e('sin', 60000), 6790);
  near('7 naranja $60.000 (lista)', await e('naranja', 60000), 13580); near('7 amarilla $40.000', await e('amarilla', 40000), 7428);
  near('7 tabla: 3 a 4 kg a $37.929,70 (venta real 1) = $9.790', await e('verde', 37929.70, 3.5), 9790);
  near('7 tabla: 8 a 10 kg a $51.951,90 (venta real 2) = $14.190', await e('verde', 51951.90, 9), 14190);
  near('7 tabla: más de 180 kg desde $50.000 = $123.290', await e('verde', 60000, 200), 123290);
  near('7 tabla: sin reputación = verde (12 kg, $60.000: $15.190)', await e('sin', 60000, 12), 15190);
  near('7 tabla: precio menor a $33.000 con envío gratis opcional, 5 a 8 kg = $16.506', (await run(cfg({ costoBruto: 1, pf: 6, rep: 'verde', envioBajo: true }), 20000)).envio, 16506);
  near('7 tabla: naranja, 12 kg, $60.000 = precio de lista $30.380', await e('naranja', 60000, 12), 30380);
  near('7 tabla: amarilla, 12 kg, $40.000 = $16.548', await e('amarilla', 40000, 12), 16548);
  near('7 naranja entre $33.000 y $49.999 paga la tarifa base de $50.000 o más ($13.580 hasta 0,3 kg)', await e('naranja', 40000, 0.2), 13580);
  near('7 amarilla $60.000 hasta 0,3 kg = $8.148', await e('amarilla', 60000, 0.2), 8148);
  near('7 envío cargado a mano reemplaza a la tabla', (await run(cfg({ costoBruto: 1, pf: 12, envioManual: 14190 }), 60000)).envio, 14190, 0.01);
  // 8. Cuotas y solver
  near('8 costo 6 cuotas = 12,9 % del precio', (await run(cfg({ costoBruto: 1000 }), 48900, 12.9)).cuotas, 6308.1, 0.01);
  const base = await run(cfg({ costoBruto: 15000 * 1.21, pf: 0.2, paso: 10 }), 32999);
  for (const c of [5, 6.5, 12.9, 17.3, 20.8]) {
    const q = await p.evaluate(([cf, m, c]) => window.__calc.solve('margen', m, cf, c), [cfg({ costoBruto: 15000 * 1.21, pf: 0.2, paso: 10 }), base.margenN * 100, c]);
    const ant = await run(cfg({ costoBruto: 15000 * 1.21, pf: 0.2, paso: 10 }), q.P - 10, c);
    (q.margenN >= base.margenN - 1e-9 && ant.margenN < base.margenN ? ok : bad).push(`8 cuotas ${c} %: publicar a $${q.P} mantiene el margen`);
  }
  const sc = await p.evaluate((c) => window.__calc.solve('margen', 15, c, 0), cfg({ costoBruto: 15000 * 1.21, paso: 10, cupon: 1000 }));
  (sc.margenN >= 0.15 && sc.margenN < 0.153 && sc.P - sc.Pe === 1000 ? ok : bad).push('8 solver con cupón: precio de lista $' + sc.P + ' deja ' + (sc.margenN * 100).toFixed(2) + ' %');
  // 9. No RI: sin IVA a pagar
  near('9 monotributo: sin IVA a pagar', (await run(cfg({ ri: false, costoBruto: 6000 }), 20000)).ivaPagar, 0, 0.01);
  // 10. Interfaz
  await p.fill('#iibb', '3,5'); await p.uncheck('#cd');
  await p.fill('#costo', '10000'); await p.click('label:has(#costoBruto)'); await p.fill('#comision', '16'); await p.fill('#valor', '25000'); await p.fill('#peso', '0,1');
  const t10 = await res();
  (t10.includes('$5.624') ? ok : bad).push('10a la pantalla muestra $5.624 para el ejemplo de referencia');
  (/Ingreso neto/.test(t10) && !/IVA a pagar/.test(t10) && /El IVA no es un costo/.test(t10) ? ok : bad).push('10b tabla en neto con el IVA aparte');
  (/Mercado Envíos/.test(t10) && /Flex/.test(t10) && /Full/.test(t10) && /Según cómo lo envíes/.test(t10) ? ok : bad).push('10c comparación Mercado Envíos / Flex / Full');
  (/Cargá tus datos de entrega Flex/.test(t10) && /Cargá tus datos de Full/.test(t10) ? ok : bad).push('10c2 sin datos de Flex ni de Full, la comparación los pide en vez de mostrar números falsos');
  await p.selectOption('#logistica', 'flex'); await p.fill('#flexCosto', '3000'); await p.fill('#flexAcred', '5000');
  (!(/Cargá tus datos de entrega Flex/.test(await res())) ? ok : bad).push('10c3 con los datos de Flex, la fila se completa');
  await p.fill('#flexCosto', ''); await p.fill('#flexAcred', '');
  await p.selectOption('#logistica', 'full');
  (await p.isVisible('#fullCampos') && !(await p.isVisible('#flexCampos')) && await p.isVisible('#envioManualBox') ? ok : bad).push('10d Full muestra sus campos');
  await p.selectOption('#logistica', 'flex');
  (await p.isVisible('#flexCampos') && !(await p.isVisible('#fullCampos')) && !(await p.isVisible('#envioManualBox')) ? ok : bad).push('10e Flex muestra sus campos y oculta el envío manual');
  await p.selectOption('#logistica', 'me');
  (!(await p.isVisible('#fullCampos')) && !(await p.isVisible('#flexCampos')) ? ok : bad).push('10f Mercado Envíos oculta los de Flex y Full');
  await p.fill('#cupon', '2500');
  (/Cupón/.test(await res()) ? ok : bad).push('10g con cupón aparece el renglón');
  await p.fill('#cupon', '');
  await p.selectOption('#modo', 'margen'); await p.fill('#valor', '20');
  (/Precio a publicar/.test(await res()) ? ok : bad).push('10h modo margen');
  await p.selectOption('#modo', 'precio'); await p.fill('#valor', '9000');
  (/perdés/.test(await res()) ? ok : bad).push('10i aviso de pérdida');
  await p.fill('#peso', '12'); await p.fill('#valor', '60000');
  (/\$15\.190/.test(await res()) ? ok : bad).push('10j 12 kg a $60.000 con Tienda Oficial: envío $15.190 de la tabla');
  await p.fill('#envioManual', '14190');
  (/\$14\.190/.test(await res()) ? ok : bad).push('10k el envío cargado a mano reemplaza a la tabla');
  // salto en $33.000: avisa que por debajo te queda más
  await p.fill('#envioManual', ''); await p.fill('#peso', '0,7'); await p.fill('#valor', '33000');
  (/A \$32\.999 te quedarían/.test(await res()) ? ok : bad).push('10l precio de $33.000: avisa lo que quedaría a $32.999 y desde dónde se iguala');
  await p.fill('#valor', '60000');
  (!(/A \$32\.999 te quedarían/.test(await res())) ? ok : bad).push('10m precio alto: sin aviso del salto');
  // límites de medidas y peso por logística
  await p.fill('#envioManual', '');
  await p.fill('#largo', '100'); await p.fill('#ancho', '40'); await p.fill('#alto', '40'); await p.fill('#peso', '25');
  (!(/Con estas medidas/.test(await res())) ? ok : bad).push('11a 100x40x40 cm y 25 kg entran en Mercado Envíos sin aviso');
  await p.fill('#peso', '35');
  (/el peso físico supera los 30 kg/.test(await res()) ? ok : bad).push('11b más de 30 kg: avisa');
  await p.fill('#peso', '25'); await p.fill('#largo', '200');
  (/lado más largo supera los 150 cm/.test(await res()) ? ok : bad).push('11c lado de 200 cm en Mercado Envíos: avisa el límite de 150 cm');
  await p.fill('#largo', '130');
  (/Colecta, pero no por los centros de envío/.test(await res()) ? ok : bad).push('11d lado de 130 cm: entra por Colecta, no por Full ni centros');
  await p.selectOption('#logistica', 'full');
  (/lado más largo supera los 120 cm/.test(await res()) ? ok : bad).push('11e en Full el límite del lado es 120 cm');
  await p.fill('#largo', '120'); await p.fill('#ancho', '70'); await p.fill('#alto', '80');
  (/suma de los lados supera los 260 cm/.test(await res()) ? ok : bad).push('11f suma de lados de 270 cm: avisa');
  await p.selectOption('#logistica', 'flex'); await p.fill('#largo', '300');
  (!(/Con estas medidas/.test(await res())) ? ok : bad).push('11g Flex no tiene esos límites: sin aviso');
  await p.selectOption('#logistica', 'me'); await p.fill('#largo', ''); await p.fill('#ancho', ''); await p.fill('#alto', ''); await p.fill('#peso', '0,1');
  // guardar cálculos, descargar y recordar los datos fijos
  await p.fill('#producto', 'Producto de prueba'); await p.fill('#costo', '10000'); await p.fill('#comision', '14,5'); await p.fill('#valor', '60000');
  await p.fill('#iibb', '3,5'); await p.fill('#ads', '4');
  (await p.isHidden('#histSec') ? ok : bad).push('13a sin cálculos guardados, la lista está oculta');
  await p.click('#guardarBtn');
  (await p.isVisible('#histSec') && (await p.locator('#histBody tr').count()) === 1 ? ok : bad).push('13b guardar agrega una fila a Mis cálculos');
  (/Producto de prueba/.test(await p.textContent('#histBody')) ? ok : bad).push('13c la fila muestra el nombre del producto');
  const archivo = await p.evaluate(() => window.__csv());
  (archivo.charCodeAt(0) === 0xFEFF && /Te queda/.test(archivo) && /Producto de prueba/.test(archivo) && archivo.split('\r\n').length === 2 ? ok : bad).push('13d el archivo de Excel trae la cabecera y la fila guardada');
  await p.reload({ waitUntil: 'load' });
  ((await p.inputValue('#iibb')) === '3,5' && (await p.inputValue('#ads')) === '4' ? ok : bad).push('13e al volver, recuerda los datos fijos (Ingresos Brutos y publicidad)');
  ((await p.inputValue('#costo')) === '' && (await p.inputValue('#valor')) === '' ? ok : bad).push('13f no recuerda lo propio de cada producto (costo y precio)');
  (await p.isVisible('#histSec') && (await p.locator('#histBody tr').count()) === 1 ? ok : bad).push('13g al volver, la lista sigue guardada');
  p.once('dialog', d => d.accept());
  await p.click('#borrarTodo');
  (await p.isHidden('#histSec') ? ok : bad).push('13h borrar la lista la vacía');
  await p.fill('#iibb', ''); await p.fill('#ads', '');
  // selector de rubro (solo si el seller trae rubros): carga el cargo por vender
  if (await p.isVisible('#rubroBox')) {
    await p.fill('#comision', '');
    await p.selectOption('#rubro', { index: 1 });
    ((await p.inputValue('#comision')) !== '' ? ok : bad).push('12 elegir un rubro carga su cargo por vender');
  } else {
    (!(await p.isVisible('#rubroBox')) ? ok : bad).push('12 sin rubros configurados, el selector queda oculto');
  }
  await p.screenshot({ path: process.argv[3] + '/captura_escritorio.png', fullPage: true });
  await p.setViewportSize({ width: 390, height: 800 });
  const sw = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  (sw[0] <= sw[1] + 1 ? ok : bad).push('11 móvil sin scroll horizontal ' + sw.join('/'));
  await p.screenshot({ path: process.argv[3] + '/captura_movil.png', fullPage: true });
  await p.emulateMedia({ colorScheme: 'dark' }); await p.setViewportSize({ width: 1280, height: 900 });
  await p.screenshot({ path: process.argv[3] + '/captura_oscuro.png' });
  await b.close();
  console.log('OK:', ok.length, '| FALLAS:', bad.length); bad.forEach(x => console.log('  FALLA', x)); ok.forEach(x => console.log('  ok', x));
  console.log('Errores JS:', errs.length ? errs : 'ninguno');
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
