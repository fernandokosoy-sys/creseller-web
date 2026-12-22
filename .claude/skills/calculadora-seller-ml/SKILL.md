---
name: calculadora-seller-ml
description: Arma la calculadora de rentabilidad de Mercado Libre Argentina para un seller o prospecto de Creseller (cuánto le queda por venta, a qué precio publicar, costo de envío, cuotas, Full, impuestos), con la identidad visual del seller, las tarifas oficiales y pruebas automáticas. Usar con "hacé la calculadora para el seller X", "calculadora de rentabilidad para X" o al actualizar las tarifas de Mercado Libre.
---

# Calculadora de seller (Mercado Libre Argentina)

Genera un archivo HTML único, sin servidor, que el seller abre en el navegador: carga el costo de su producto y la calculadora le devuelve lo que le queda por venta, o el precio que tiene que publicar para ganar un margen o un monto.

## Piezas (cada una se edita por separado)

| Carpeta | Qué contiene | Quién la cambia |
|---|---|---|
| `plantilla/calculadora.html` | Pantalla y motor de cálculo, iguales para todos los sellers | Solo si cambia la lógica |
| `datos/tarifas.json` | Tarifas oficiales de Mercado Libre, con fecha y fuente | Cuando Mercado Libre cambia algo |
| `temas/<tema>.css` | Colores, tipografía y cabecera de cada seller | Un tema nuevo por seller |
| `vendedores/<slug>.json` | Datos del seller: nombre, rubro, logística, reputación, condición fiscal | Uno por seller |
| `scripts/build.cjs` | Junta todo y deja el HTML | No se toca |
| `tests/probar.cjs` | 62 pruebas automáticas con navegador | Se amplía al sumar funciones |

## Reglas que no se rompen

1. **No suponer costos del seller.** La calculadora arranca vacía y pide, en orden: costo del producto, cargo por vender y precio. No se carga un cargo por vender, una alícuota de Ingresos Brutos ni un costo de envío "de ejemplo". Si el dato no está, se pregunta.
2. **IVA no es costo.** Se calcula sobre el ingreso neto de IVA; el IVA va en una nota aparte.
3. **No asustar al seller.** Textos livianos, con viñetas, explicando cada término para alguien que recién empieza. Nada de lenguaje de riesgo.
4. **No mencionar el impuesto a las Ganancias.** Lo que sobra de la venta se llama "Te queda" (antes de los gastos fijos del negocio).
5. **No mencionar el abono de Creseller** ni otros acuerdos comerciales.
6. **Privacidad.** No nombrar a otras empresas, CUIT ni números de factura de otros clientes. Los casos reales se muestran anonimizados.
7. Las tarifas se copian de las páginas de ayuda de Mercado Libre. Cada cambio lleva fecha y fuente en `datos/tarifas.json`.

## Flujo para un seller nuevo

1. **Preguntar** (en una sola vez, con opciones, no una por una):
   - Rubro o categoría principal.
   - Cómo envía: Mercado Envíos, Flex, Full o mezcla.
   - Condición fiscal: Responsable Inscripto o Monotributo; persona jurídica o humana.
   - Si ya tiene reputación (verde, MercadoLíder, Tienda Oficial) o es nuevo.
   - Si el cargo de Mercado Libre se toma con IVA incluido (por defecto, sí).
   - Un link o captura de su tienda, para copiar la identidad visual.
2. **Crear `vendedores/<slug>.json`** copiando `vendedores/_plantilla.json`. Si no se conoce el cargo por vender, dejar `"comision": null`. Si el seller vende varios rubros, listarlos en `"rubros": [{"nombre": "...", "comision": 14.5}]`: la calculadora muestra un selector que carga el porcentaje de cada uno (se obtiene del simulador de costos de la cuenta, publicación por publicación). Las cuotas no se suman al porcentaje del rubro: se eligen aparte.
3. **Crear el tema** `temas/<slug>.css`: copiar `temas/neutro.css` y cambiar los colores y la tipografía según la tienda del seller (fondo, banda de la cabecera, color de acento, tipografía y un ícono simple en `icono_svg`). Mantener el modo oscuro.
4. **Armar**:
   ```bash
   node scripts/build.cjs <slug> <carpeta de salida>
   ```
5. **Probar**:
   ```bash
   node tests/probar.cjs <ruta absoluta al HTML> <carpeta para las capturas>
   ```
   Debe dar 0 fallas y ningún error de JavaScript. Mirar las capturas de escritorio, móvil y oscuro. Las pruebas suponen cargo por vender vacío, reputación verde, Responsable Inscripto y créditos y débitos tildado: si el seller tiene otros valores por defecto, probar con una versión armada con los valores por defecto.
6. **Entregar**: publicar el HTML como Artifact (privado hasta que el usuario lo comparta) y mandar también el archivo con SendUserFile. Decirle al usuario qué dato falta para dejarla lista (casi siempre el cargo por vender de su categoría y la alícuota de Ingresos Brutos, que sale del contador).

## Actualizar las tarifas

1. Abrir la ayuda de Mercado Libre desde una cuenta de vendedor (las tarifas dependen de la reputación y del tipo de cuenta) y copiar los valores a `datos/tarifas.json`, con la fecha en `meta`.
2. Volver a armar la calculadora de cada seller y correr las pruebas.
3. Si las pruebas fallan por un valor que cambió, actualizar la prueba, no al revés.

Páginas de referencia:
- Costos de envío para MercadoLíderes, con reputación verde o sin reputación.
- Costo por unidad vendida para Envíos Full, correo, colecta y puntos de despacho.
- Costos por vender un producto y opciones de cuotas (ayuda 870).
- Medidas y peso máximos permitidos para enviar paquetes.
- Cómo calculamos cuánto recibís por venta.
- Curso "Qué saber sobre impuestos vendiendo en Mercado Libre" (impuestos por provincia, percepciones y retenciones).

## Qué calcula el motor

- Ingreso neto = precio con cupón del vendedor / 1,21.
- Cargo por vender = porcentaje x precio con cupón. IVA incluido.
- Costo fijo por unidad (solo por debajo de $33.000): por precio y peso en Mercado Envíos; solo por precio en Flex.
- Envío a cargo del vendedor desde $33.000, por peso y precio, con el descuento de la reputación.
- Cuotas: porcentaje del precio según la opción elegida.
- Full: almacenamiento por día y tamaño, más la colecta, en la parte económica (no cambia el depósito).
- Costos fijos mensuales (por ejemplo "Mi página"), repartidos entre las unidades que se venden por mes.
- Créditos y débitos: 0,6 % del precio al acreditar y 0,6 % del depósito al retirar.
- Ingresos Brutos y otras retenciones sobre el ingreso neto; las percepciones son pagos a cuenta, no costo.
- Costo del dinero según los días hasta cobrar.
- Límites de peso y medidas de cada logística, con aviso si se superan.
- Modos: "tengo el precio", "quiero un margen" y "quiero ganar un monto" (resuelve el precio).

## Pendiente de resolver

- Pasar calculadoras anteriores al motor nuevo (créditos y débitos en dos tramos, cupón, tabla de envío completa).
- Full Súper (datos cargados en `tarifas.json`, todavía sin usar en la pantalla).
- Impuestos por provincia y percepciones: ya están transcriptos en `datos/impuestos.json` (curso de Mercado Libre del 22/12/2026), pero la pantalla todavía no los usa. Falta decidir cómo pedirlos al seller (provincia de venta, padrón, inscripción) y mostrarlos como pagos a cuenta, no como costo.
- Créditos y débitos: confirmar la relación entre la fila de retiros en efectivo (1,2 %) y el 0,6 % verificado al retirar con ventas reales; hoy la calculadora lo cuenta todo como costo, aunque una parte es computable como pago a cuenta.
- Costo de las cuotas: el simulador del 05/11/2026 mostraba 6,5 % para 3 cuotas y la ayuda del 22/12/2026 dice 8,50 %. Se usa el más reciente; confirmar con el simulador.
