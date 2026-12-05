# Control de muestras master

Aplicación web para controlar **muestras master OK/NG** de una planta de manufactura: folios únicos, vigencia automática, etiquetas imprimibles e historial de cambios.

*English: web app to control OK/NG master samples on a manufacturing floor: unique IDs, automatic expiry, printable labels and a change log.*

## Qué resuelve

Un listado en Excel y etiquetas armadas a mano terminan con fechas distintas para la misma muestra, sin forma rápida de saber qué está vencido y sin registro de cambios. Esta app centraliza eso.

| Antes (Excel) | Con la app |
|---|---|
| Folio capturado a mano | Consecutivo automático, sin reutilizar huecos |
| Etiqueta armada a mano | Impresión directa, 4 por hoja carta |
| Vigencia revisada a mano | Estatus calculado: vigente, por vencer (≤ 30 días) o vencida |
| Resistencias calculadas a mano | MIN / MAX automáticos desde MED con ±9 % y 3 decimales |
| Sin registro de cambios | Historial por folio y por modelo |

## Secciones

- **Arnés:** modelos individuales y compartidos, familias, tablero de progreso y renovación de lotes. Incluye el **panel de Calidad** (ver abajo).
- **Ensamble Final:** hasta 3 resistencias por modelo (R1 a R3), con rango automático o manual y "N/A" si el modelo no la tiene.
- **Bordadoras:** igual que Arnés, sin resistencias.

Cada sección tiene su propio prefijo de folio (`HRN-`, `ASM-`, `EMB-`), tabla e historial, para que no se mezclen.

## Panel de Calidad

En Arnés, un selector **Ingeniería / Calidad** cambia de rol:

- **Ingeniería** crea y renueva masters. Lo nuevo o renovado nace **pendiente** de aprobación.
- **Calidad** ve la **cola de aprobación**, revisa cada folio y lo **aprueba o rechaza** (el rechazo exige motivo).
- El estado de aprobación es **independiente de la vigencia** por fecha.
- Hay vista de todos los folios, historial de resoluciones y notificaciones de resolución para Ingeniería.
- Renovar una master la regresa a la cola de Calidad.

En la demo, HX-100 llega pendiente y un folio de HX-150 aparece rechazado.

## Reglas de negocio

- El **vencimiento siempre se calcula** (creación + 1 año); nunca se captura.
- Se pueden editar fecha de creación, producido por y aprobado por, y cada cambio queda en el historial.
- **Folio nuevo = máximo existente + 1.**
- El set de defectos NG varía por modelo.
- Los modelos que comparten arnés físico **no** comparten folios.

## Capturas

| Arnés | Ensamble Final | Bordadoras |
|---|---|---|
| ![Arnés](docs/arnes.png) | ![Ensamble Final](docs/ensamble.png) | ![Bordadoras](docs/bordadoras.png) |

**Panel de Calidad:**

![Cola de aprobación de Calidad](docs/calidad-cola.png)

## Tecnología

React 18 (hooks) · JavaScript (JSX) · Vite 6 · lucide-react · CSS de impresión (`@page`, unidades físicas en pulgadas).

## Cómo correrlo

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera dist/
```

## Limitaciones

- Los datos viven en memoria: al recargar la página se pierden las ediciones.
- El cambio Ingeniería / Calidad es una **simulación de rol** con un botón: no hay login ni permisos reales. Con autenticación, el rol vendría de la sesión.
- El panel de Calidad solo existe en Arnés; Ensamble Final y Bordadoras no tienen flujo de aprobación.
- No hay firma electrónica.
- Los datos iniciales son de ejemplo y sus fechas son relativas a hoy, para que siempre haya folios vigentes, por vencer y vencidos.

## Licencia

MIT. Ver [LICENSE](LICENSE).
