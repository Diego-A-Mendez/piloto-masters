import { useState, useMemo } from "react";
import { Printer, Plus, ArrowLeft, AlertTriangle, CheckCircle2, Clock, Pencil, Save, History, X, Trash2 } from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// ENSAMBLE FINAL — Muestras master de resistencia (calentadores)
// Namespace propio: folios ASM-###, tabla propia, historial propio.
// Independiente de Arnés (HRN-###) y de Bordadoras.
// ─────────────────────────────────────────────────────────────────────────────

const FORMATO = "FORM-02 Rev. 0";
const PREFIJO = "ASM-";
const TOL = 0.09; // tolerancia sobre MED: ±9 %
const PRODUCIDO_DEFAULT = "Operador A";
const APROBADO_DEFAULT = "Aprobador A";

const RES_KEYS = ["R1", "R2", "R3"];

// Características que se validan en una master OK (fijas, según la etiqueta física)
const CARACT_OK = ["Prueba de resistencia", "Apariencia", "Componentes", "Patron de bordado"];

// Defectos NG (causa) vistos en las etiquetas piloto. Se puede escribir uno distinto.
const DEFECTOS_NG = [
  "Terminal zafada",
  "Terminal invertida",
  "Faltante de soldadura",
  "Hilo Termico Roto",
  "Filamento Reventado",
];

// ── Resistencias ─────────────────────────────────────────────────────────────
// spec = { med, manual, min, max } | null  (null = el modelo no tiene esa resistencia → N/A)
const r3 = (n) => Math.round(n * 1000) / 1000;

function rangoDe(spec) {
  if (!spec || spec.med == null) return null;
  if (spec.manual) return { min: spec.min, med: spec.med, max: spec.max };
  return { min: r3(spec.med * (1 - TOL)), med: spec.med, max: r3(spec.med * (1 + TOL)) };
}

const fmtR = (n) => (n == null ? "N/A" : Number(n).toFixed(3));

// ── Datos de ejemplo ─────────────────────────────────────────────
const MODELOS_SEED = {
  "ASM-E1": {
    R1: { med: 2.9 },
    R2: { med: 3.0 },
    // Ejemplo de override manual: el rango NO sigue el ±9 % automático.
    R3: { med: 9.6, manual: true, min: 8.7, max: 10.5 },
  },
  "ASM-E2": {
    R1: { med: 4.6 },
    R2: null,
    R3: null,
  },
};

const F = (() => { const d = new Date(); d.setDate(d.getDate() - 60); return d.toISOString().slice(0, 10); })();
const mk = (n, modelo, tipo, defecto, efectos) => ({
  folio: `${PREFIJO}${n}`,
  modelo,
  tipo,
  defecto,
  efectos,
  fecha_creacion: F,
  producido_por: PRODUCIDO_DEFAULT,
  aprobado_por: APROBADO_DEFAULT,
});

const SEED = [
  mk(1, "ASM-E1", "OK", null, []),
  mk(2, "ASM-E1", "NG", "Terminal zafada", ["Sin resultado en resistencia R2"]),
  mk(3, "ASM-E1", "NG", "Terminal invertida", ["Falla en resistencia R2"]),
  mk(4, "ASM-E1", "NG", "Faltante de soldadura", ["Alta resistencia R1", "Alta resistencia R2"]),
  mk(5, "ASM-E1", "NG", "Hilo Termico Roto", ["Alta resistencia R1", "Alta resistencia R2"]),
  mk(6, "ASM-E2", "OK", null, []),
  mk(7, "ASM-E2", "NG", "Terminal zafada", ["Sin resultado en resistencia R1"]),
  mk(8, "ASM-E2", "NG", "Faltante de soldadura", ["Alta resistencia R1"]),
  mk(9, "ASM-E2", "NG", "Hilo Termico Roto", ["Alta resistencia R1"]),
  mk(22, "ASM-E2", "NG", "Filamento Reventado", ["Sin resultado en resistencia R1"]),
];

// ── Utilidades de fecha / folio / estatus ────────────────────────────────────
function addYears(dateStr, years) {
  const d = new Date(dateStr + "T00:00:00");
  d.setFullYear(d.getFullYear() + years);
  return d;
}
function fmt(date) {
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" }).replace(/ /g, "-");
}
function getEstatus(fechaCreacion) {
  const vence = addYears(fechaCreacion, 1);
  const diff = Math.floor((vence - new Date()) / 86400000);
  if (diff < 0) return "vencida";
  if (diff <= 30) return "por_vencer";
  return "vigente";
}
const ESTATUS_CONFIG = {
  vigente: { label: "Vigente", color: "#16a34a", border: "#bbf7d0", Icon: CheckCircle2 },
  por_vencer: { label: "Por vencer", color: "#b45309", border: "#fde68a", Icon: Clock },
  vencida: { label: "Vencida", color: "#dc2626", border: "#fecaca", Icon: AlertTriangle },
  sin_masters: { label: "Sin masters aún", color: "#6b7280", border: "#2d3340", Icon: Plus },
};

const numFolio = (f) => parseInt(String(f).replace(PREFIJO, ""), 10);
function nextFolio(masters) {
  const nums = masters.map((m) => numFolio(m.folio)).filter((n) => !isNaN(n));
  return `${PREFIJO}${String(nums.length ? Math.max(...nums) + 1 : 1).padStart(3, "0")}`;
}

// Efectos de resistencia que se pueden marcar en una NG — solo para resistencias que el modelo SÍ tiene.
function efectosDisponibles(cfg) {
  const out = [];
  RES_KEYS.forEach((k) => {
    if (cfg && cfg[k] && cfg[k].med != null) {
      out.push(`Sin resultado en resistencia ${k}`, `Falla en resistencia ${k}`, `Alta resistencia ${k}`);
    }
  });
  return out;
}

// ── Etiqueta física: 3.00" ancho × 4.30" alto (medidas reales, no zoom) ──────
const BOX = { border: "1px solid #000", textAlign: "center", fontSize: "9pt", padding: "1px 0", background: "#fff" };

function Label({ m, cfg }) {
  const crea = new Date(m.fecha_creacion + "T00:00:00");
  const vence = addYears(m.fecha_creacion, 1);
  const esOK = m.tipo === "OK";
  return (
    <div
      className="etiqueta-ens"
      style={{
        width: "3in",
        height: "4.3in",
        border: "3px solid #000",
        boxSizing: "border-box",
        padding: "0.07in 0.1in 0.05in",
        fontFamily: "Calibri, Carlito, Arial, sans-serif",
        background: "#fff",
        color: "#000",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <div>
        <div style={{ background: "#d9d9d9", border: "1px solid #000", textAlign: "center", fontWeight: 700, fontSize: "9pt", padding: "1px 0" }}>
          MUESTRA MASTER DE RESISTENCIA
        </div>
        <div style={{ textAlign: "center", fontWeight: 700, fontSize: "10pt", marginTop: "3px" }}>{m.modelo}</div>
        <div style={{ textAlign: "center", fontSize: "10pt" }}>{m.folio}</div>
        <div style={{ textAlign: "center", fontSize: "10pt" }}>RESULTADOS {m.tipo}</div>
      </div>

      {/* Tabla de resistencias */}
      <div style={{ marginTop: "0.14in" }}>
        <div style={{ display: "grid", gridTemplateColumns: "0.3in 1fr 1fr 1fr", columnGap: "6px", marginBottom: "3px" }}>
          <span />
          {["MIN", "MED", "MAX"].map((h) => (
            <span key={h} style={{ background: "#4a86c7", color: "#fff", textAlign: "center", fontSize: "8pt", padding: "1px 0" }}>{h}</span>
          ))}
        </div>
        {RES_KEYS.map((k) => {
          const r = rangoDe(cfg && cfg[k]);
          return (
            <div key={k} style={{ display: "grid", gridTemplateColumns: "0.3in 1fr 1fr 1fr", columnGap: "6px", alignItems: "center", marginBottom: "5px" }}>
              <span style={{ fontSize: "9pt" }}>{k}</span>
              <span style={BOX}>{r ? fmtR(r.min) : "N/A"}</span>
              <span style={BOX}>{r ? fmtR(r.med) : "N/A"}</span>
              <span style={BOX}>{r ? fmtR(r.max) : "N/A"}</span>
            </div>
          );
        })}
      </div>

      {/* Características a validar */}
      <div style={{ fontSize: "8pt", marginTop: "0.14in", minHeight: "0.95in" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "9pt", marginBottom: "2px" }}>
          <span>Caracteristicas a validar</span>
          <span style={{ width: "0.55in", textAlign: "center" }}>Condición</span>
        </div>
        {esOK ? (
          CARACT_OK.map((c) => (
            <div key={c} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", lineHeight: 1.25 }}>
              <span>{c}</span>
              <span style={{ width: "0.55in", textAlign: "center", background: "#00b050", color: "#000", fontSize: "8pt" }}>OK</span>
            </div>
          ))
        ) : (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", lineHeight: 1.25 }}>
              <span>{m.defecto}</span>
              <span style={{ width: "0.55in", textAlign: "center", background: "#ff0000", color: "#000", fontSize: "8pt" }}>NG</span>
            </div>
            {(m.efectos || []).map((e) => (
              <div key={e} style={{ textAlign: "center", fontWeight: 700, lineHeight: 1.35 }}>{e}</div>
            ))}
          </>
        )}
      </div>

      <div style={{ flex: 1 }} />

      {/* Fechas */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: "0.2in" }}>
        <div style={{ textAlign: "center", fontSize: "8pt" }}>Creación</div>
        <div style={{ textAlign: "center", fontSize: "8pt" }}>Vigencia</div>
        <div style={BOX}>{fmt(crea)}</div>
        <div style={BOX}>{fmt(vence)}</div>
      </div>

      {/* Firmas */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: "8pt", marginTop: "0.12in" }}>
        <div style={{ lineHeight: 1.45 }}>
          <div>Elaboró: &nbsp;{m.producido_por}</div>
          <div>Aprobó: &nbsp;&nbsp;{m.aprobado_por || "—"}</div>
        </div>
        <span style={{ fontSize: "6pt" }}>{FORMATO}</span>
      </div>
    </div>
  );
}

// ── Estilos compartidos (mismo look oscuro que Arnés) ────────────────────────
const inputSt = { padding: "9px 10px", borderRadius: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", fontSize: "13px", fontFamily: "inherit" };
const btn = (bg, color = "#fff", extra = {}) => ({ display: "inline-flex", alignItems: "center", gap: "6px", padding: "9px 14px", borderRadius: "8px", border: "none", background: bg, color, fontWeight: 600, fontSize: "13px", ...extra });
const card = { background: "#161a22", border: "1px solid #262c38", borderRadius: "10px", padding: "16px" };
const lbl = { display: "block", fontSize: "11px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "5px" };

// Editor de resistencias (usado al crear y al editar un modelo)
function EditorResistencias({ valores, setValores }) {
  function set(k, patch) {
    setValores((prev) => ({ ...prev, [k]: { ...prev[k], ...patch } }));
  }
  return (
    <div style={{ display: "grid", gap: "10px" }}>
      {RES_KEYS.map((k) => {
        const v = valores[k];
        const med = parseFloat(v.med);
        const tiene = v.med !== "" && !isNaN(med);
        const auto = tiene ? rangoDe({ med, manual: false }) : null;
        return (
          <div key={k} style={{ display: "grid", gridTemplateColumns: "36px 130px 1fr", gap: "10px", alignItems: "center", background: "#1a1f29", borderRadius: "8px", padding: "10px 12px" }}>
            <span style={{ fontWeight: 800, color: "#fff" }}>{k}</span>
            <div>
              <input
                type="number"
                step="0.001"
                min="0"
                placeholder="MED (vacío = N/A)"
                value={v.med}
                onChange={(e) => set(k, { med: e.target.value })}
                style={{ ...inputSt, width: "100%" }}
              />
            </div>
            <div style={{ fontSize: "12px", color: "#9ca3af" }}>
              {!tiene ? (
                <span>N/A — el modelo no tiene esta resistencia</span>
              ) : v.manual ? (
                <span style={{ display: "inline-flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  MIN <input type="number" step="0.001" value={v.min} onChange={(e) => set(k, { min: e.target.value })} style={{ ...inputSt, width: "90px", padding: "6px" }} />
                  MAX <input type="number" step="0.001" value={v.max} onChange={(e) => set(k, { max: e.target.value })} style={{ ...inputSt, width: "90px", padding: "6px" }} />
                  <button type="button" onClick={() => set(k, { manual: false })} style={{ ...btn("#262c38", "#9ca3af"), padding: "5px 9px", fontSize: "11px" }}>Volver a ±9 %</button>
                </span>
              ) : (
                <span style={{ display: "inline-flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                  <span>MIN <b style={{ color: "#fff" }}>{fmtR(auto.min)}</b></span>
                  <span>MAX <b style={{ color: "#fff" }}>{fmtR(auto.max)}</b></span>
                  <span style={{ color: "#6b7280" }}>(±9 % automático)</span>
                  <button
                    type="button"
                    onClick={() => set(k, { manual: true, min: String(auto.min), max: String(auto.max) })}
                    style={{ ...btn("#262c38", "#9ca3af"), padding: "5px 9px", fontSize: "11px" }}
                  >
                    Ajustar manual
                  </button>
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const resVacia = () => ({ med: "", manual: false, min: "", max: "" });
const cfgAForm = (cfg) =>
  Object.fromEntries(
    RES_KEYS.map((k) => {
      const s = cfg && cfg[k];
      return [k, s && s.med != null ? { med: String(s.med), manual: !!s.manual, min: s.min != null ? String(s.min) : "", max: s.max != null ? String(s.max) : "" } : resVacia()];
    })
  );

// Convierte el formulario en cfg; devuelve { cfg } o { error }
function formACfg(valores) {
  const cfg = {};
  let alguna = false;
  for (const k of RES_KEYS) {
    const v = valores[k];
    if (v.med === "" || isNaN(parseFloat(v.med))) {
      cfg[k] = null;
      continue;
    }
    const med = parseFloat(v.med);
    if (med <= 0) return { error: `${k}: el MED debe ser mayor a 0.` };
    alguna = true;
    if (v.manual) {
      const min = parseFloat(v.min), max = parseFloat(v.max);
      if (isNaN(min) || isNaN(max)) return { error: `${k}: captura MIN y MAX o vuelve a ±9 %.` };
      if (!(min < med && med < max)) return { error: `${k}: se requiere MIN < MED < MAX.` };
      cfg[k] = { med: r3(med), manual: true, min: r3(min), max: r3(max) };
    } else {
      cfg[k] = { med: r3(med) };
    }
  }
  if (!alguna) return { error: "El modelo necesita al menos una resistencia (R1)." };
  if (cfg.R1 == null) return { error: "R1 es obligatoria — no se permite R2/R3 sin R1." };
  if (cfg.R3 && !cfg.R2) return { error: "No se permite R3 sin R2." };
  return { cfg };
}

// ─────────────────────────────────────────────────────────────────────────────
export default function EnsambleFinal() {
  const [masters, setMasters] = useState(SEED);
  const [modelosCfg, setModelosCfg] = useState(MODELOS_SEED);
  const [historial, setHistorial] = useState({}); // folio o "modelo:NOMBRE" -> [{campo, anterior, nuevo, fecha}]
  const [view, setView] = useState("inicio"); // inicio | lista | imprimir | imprimir-lote | nueva | nuevo-modelo | editar-modelo
  const [modeloActivo, setModeloActivo] = useState(Object.keys(MODELOS_SEED)[0]);
  const [selectedFolio, setSelectedFolio] = useState(null);
  const [selectedFolios, setSelectedFolios] = useState([]);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [showHistorial, setShowHistorial] = useState(false);
  const [filtro, setFiltro] = useState("");

  const hoyISO = () => new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ tipo: "NG", defecto: DEFECTOS_NG[0], defectoCustom: "", efectos: [], fecha_creacion: hoyISO() });
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [resForm, setResForm] = useState({ R1: resVacia(), R2: resVacia(), R3: resVacia() });
  const [errorModelo, setErrorModelo] = useState("");

  const modelos = useMemo(() => Object.keys(modelosCfg).sort(), [modelosCfg]);
  const cfgActivo = modelosCfg[modeloActivo];

  const rows = useMemo(
    () => masters.filter((m) => m.modelo === modeloActivo).map((m) => ({ ...m, estatus: getEstatus(m.fecha_creacion) })).sort((a, b) => numFolio(a.folio) - numFolio(b.folio)),
    [masters, modeloActivo]
  );
  const selected = rows.find((r) => r.folio === selectedFolio);
  const seleccionadas = rows.filter((r) => selectedFolios.includes(r.folio));

  const resumen = useMemo(() => {
    const orden = { vencida: 3, por_vencer: 2, vigente: 1 };
    return modelos.map((modelo) => {
      const fs = masters.filter((m) => m.modelo === modelo).map((m) => getEstatus(m.fecha_creacion));
      if (!fs.length) return { modelo, total: 0, vigentes: 0, por_vencer: 0, vencidas: 0, peor: "sin_masters" };
      return {
        modelo,
        total: fs.length,
        vigentes: fs.filter((e) => e === "vigente").length,
        por_vencer: fs.filter((e) => e === "por_vencer").length,
        vencidas: fs.filter((e) => e === "vencida").length,
        peor: fs.reduce((a, e) => (orden[e] > orden[a] ? e : a), "vigente"),
      };
    });
  }, [masters, modelos]);

  const progreso = useMemo(() => {
    const t = masters.length;
    const e = masters.map((m) => getEstatus(m.fecha_creacion));
    const n = (x) => e.filter((v) => v === x).length;
    const pct = (x) => (t ? Math.round((x / t) * 100) : 0);
    return { total: t, vigentes: n("vigente"), porVencer: n("por_vencer"), vencidas: n("vencida"), pV: pct(n("vigente")), pP: pct(n("por_vencer")), pX: pct(n("vencida")) };
  }, [masters]);

  // ── Acciones ──
  function irLista(modelo) {
    setModeloActivo(modelo);
    setSelectedFolios([]);
    setFiltro("");
    setView("lista");
  }
  function openLabel(folio) {
    setSelectedFolio(folio);
    setView("imprimir");
    setEditMode(false);
    setShowHistorial(false);
  }
  const toggleSel = (f) => setSelectedFolios((p) => (p.includes(f) ? p.filter((x) => x !== f) : [...p, f]));
  function toggleAll(list) {
    const ids = list.map((r) => r.folio);
    const todas = ids.every((f) => selectedFolios.includes(f));
    setSelectedFolios(todas ? selectedFolios.filter((f) => !ids.includes(f)) : [...new Set([...selectedFolios, ...ids])]);
  }

  function handleCrear() {
    const defecto = form.tipo === "OK" ? null : form.defectoCustom.trim() || form.defecto;
    if (form.tipo === "NG" && !defecto) return;
    const folio = nextFolio(masters); // máximo global del namespace + 1, nunca se reusa un hueco
    setMasters((p) => [
      ...p,
      {
        folio,
        modelo: modeloActivo,
        tipo: form.tipo,
        defecto,
        efectos: form.tipo === "NG" ? form.efectos : [],
        fecha_creacion: form.fecha_creacion,
        producido_por: PRODUCIDO_DEFAULT,
        aprobado_por: APROBADO_DEFAULT,
      },
    ]);
    openLabel(folio);
  }

  function handleCrearModelo() {
    const nombre = nuevoNombre.trim().toUpperCase();
    if (!nombre) return setErrorModelo("Captura el nombre del modelo.");
    if (modelosCfg[nombre]) return setErrorModelo("Ese modelo ya existe en Ensamble Final.");
    const { cfg, error } = formACfg(resForm);
    if (error) return setErrorModelo(error);
    setModelosCfg((p) => ({ ...p, [nombre]: cfg }));
    setNuevoNombre("");
    setResForm({ R1: resVacia(), R2: resVacia(), R3: resVacia() });
    setErrorModelo("");
    irLista(nombre);
  }

  function handleGuardarModelo() {
    const { cfg, error } = formACfg(resForm);
    if (error) return setErrorModelo(error);
    const n = masters.filter((m) => m.modelo === modeloActivo).length;
    const hayCambio = JSON.stringify(cfg) !== JSON.stringify(modelosCfg[modeloActivo]);
    if (!hayCambio) { setView("lista"); return; }
    if (n > 0 && !window.confirm(`Cambiar las resistencias de ${modeloActivo} afecta a sus ${n} etiqueta(s). Las que ya están impresas y pegadas quedarían con valores distintos a los del sistema; habría que reimprimirlas. ¿Continuar?`)) return;
    const key = `modelo:${modeloActivo}`;
    setHistorial((p) => ({ ...p, [key]: [...(p[key] || []), { campo: "resistencias", anterior: JSON.stringify(modelosCfg[modeloActivo]), nuevo: JSON.stringify(cfg), fecha: new Date().toISOString() }] }));
    setModelosCfg((p) => ({ ...p, [modeloActivo]: cfg }));
    // Quitar efectos que apunten a una resistencia que ya no existe
    const validos = new Set(efectosDisponibles(cfg));
    setMasters((p) => p.map((m) => (m.modelo === modeloActivo && m.efectos ? { ...m, efectos: m.efectos.filter((e) => validos.has(e)) } : m)));
    setErrorModelo("");
    setView("lista");
  }

  function handleEliminarModelo(modelo) {
    const fs = masters.filter((m) => m.modelo === modelo);
    const msg = fs.length === 0 ? `¿Eliminar el modelo "${modelo}"?` : `¿Eliminar el modelo "${modelo}"? Borrará permanentemente sus ${fs.length} folio(s): ${fs.map((f) => f.folio).join(", ")}. No se puede deshacer.`;
    if (!window.confirm(msg)) return;
    setMasters((p) => p.filter((m) => m.modelo !== modelo));
    setModelosCfg((p) => { const n = { ...p }; delete n[modelo]; return n; });
    setView("inicio");
  }

  function handleRenovar() {
    const hoy = hoyISO();
    const aRenovar = seleccionadas.filter((r) => r.fecha_creacion !== hoy);
    if (!aRenovar.length) return alert("Las seleccionadas ya tienen fecha de hoy — nada que renovar.");
    if (!window.confirm(`¿Renovar ${aRenovar.length} master(s) a hoy? Nuevo vencimiento: ${fmt(addYears(hoy, 1))}.\n\n${aRenovar.map((r) => r.folio).join(", ")}`)) return;
    setMasters((p) => p.map((m) => (aRenovar.some((r) => r.folio === m.folio) ? { ...m, fecha_creacion: hoy } : m)));
    setHistorial((p) => {
      const n = { ...p };
      aRenovar.forEach((r) => { n[r.folio] = [...(n[r.folio] || []), { campo: "fecha_creacion", anterior: r.fecha_creacion, nuevo: hoy, fecha: new Date().toISOString() }]; });
      return n;
    });
    setView("imprimir-lote");
  }

  function startEdit() {
    setEditForm({ fecha_creacion: selected.fecha_creacion, producido_por: selected.producido_por, aprobado_por: selected.aprobado_por });
    setEditMode(true);
  }
  function saveEdit() {
    const cambios = [];
    ["fecha_creacion", "producido_por", "aprobado_por"].forEach((c) => {
      if (editForm[c] !== selected[c]) cambios.push({ campo: c, anterior: selected[c], nuevo: editForm[c], fecha: new Date().toISOString() });
    });
    if (cambios.length) {
      setMasters((p) => p.map((m) => (m.folio === selectedFolio ? { ...m, ...editForm } : m)));
      setHistorial((p) => ({ ...p, [selectedFolio]: [...(p[selectedFolio] || []), ...cambios] }));
    }
    setEditMode(false);
  }

  function abrirEditarModelo() {
    setResForm(cfgAForm(cfgActivo));
    setErrorModelo("");
    setView("editar-modelo");
  }

  const filtradas = rows.filter((r) => !filtro.trim() || `${r.folio} ${r.defecto || ""}`.toUpperCase().includes(filtro.trim().toUpperCase()));
  const efectosOpc = efectosDisponibles(cfgActivo);
  const grupos = [
    ["vencida", "Vencidas", "#f87171"],
    ["por_vencer", "Por vencer", "#fbbf24"],
    ["vigente", "Vigentes", "#4ade80"],
    ["sin_masters", "Sin masters aún", "#9ca3af"],
  ];

  const titulo = view === "inicio" ? "Modelos" : view === "nuevo-modelo" ? "Nuevo modelo" : modeloActivo;

  return (
    <div className="app-shell" style={{ fontFamily: "'Inter', -apple-system, sans-serif", background: "#0f1115", minHeight: "600px", color: "#e5e7eb", padding: "24px" }}>
      <style>{`
        * { box-sizing: border-box; }
        button { font-family: inherit; cursor: pointer; }
        @page { size: letter portrait; margin: 0.4in; }
        .grid-etiquetas { display: grid; grid-template-columns: repeat(auto-fill, 3in); gap: 0.15in; justify-content: start; }
        @media print {
          .no-print { display: none !important; }
          html, body { background: #fff !important; }
          .app-shell { background: #fff !important; padding: 0 !important; min-height: 0 !important; }
          /* Hoja carta: 2 columnas x 2 filas de etiquetas a tamaño real 3.00" x 4.30" */
          .grid-etiquetas { grid-template-columns: repeat(2, 3in) !important; gap: 0.15in !important; }
          .grid-etiquetas > div, .etiqueta-ens { break-inside: avoid; page-break-inside: avoid; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; color-adjust: exact !important; }
        }
      `}</style>

      {/* Encabezado */}
      <div className="no-print" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px", gap: "12px", flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: "11px", color: "#6b7280", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>Piloto · Ensamble Final · Muestras de resistencia</div>
          <h1 style={{ fontSize: "22px", fontWeight: 800, margin: "2px 0 0", color: "#fff" }}>{titulo}</h1>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {view !== "inicio" && (
            <button onClick={() => setView(view === "imprimir" || view === "imprimir-lote" || view === "nueva" || view === "editar-modelo" ? "lista" : "inicio")} style={btn("#262c38", "#e5e7eb")}>
              <ArrowLeft size={15} /> Volver
            </button>
          )}
          {view === "inicio" && (
            <button onClick={() => { setResForm({ R1: resVacia(), R2: resVacia(), R3: resVacia() }); setNuevoNombre(""); setErrorModelo(""); setView("nuevo-modelo"); }} style={btn("#2563eb")}>
              <Plus size={15} /> Nuevo modelo
            </button>
          )}
          {view === "lista" && (
            <>
              <button onClick={abrirEditarModelo} style={btn("#262c38", "#e5e7eb")}><Pencil size={14} /> Resistencias</button>
              <button onClick={() => { setForm({ tipo: "NG", defecto: DEFECTOS_NG[0], defectoCustom: "", efectos: [], fecha_creacion: hoyISO() }); setView("nueva"); }} style={btn("#2563eb")}>
                <Plus size={15} /> Nueva master
              </button>
              <button onClick={() => handleEliminarModelo(modeloActivo)} style={btn("#3b1d1d", "#f87171")}><Trash2 size={14} /> Eliminar modelo</button>
            </>
          )}
        </div>
      </div>

      {/* ── INICIO ── */}
      {view === "inicio" && (
        <div className="no-print">
          <div style={{ ...card, marginBottom: "22px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "#9ca3af", marginBottom: "8px" }}>
              <span><b style={{ color: "#fff" }}>{progreso.total}</b> folios · {modelos.length} modelos</span>
              <span>{progreso.vigentes} vigentes · {progreso.porVencer} por vencer · {progreso.vencidas} vencidas</span>
            </div>
            <div style={{ display: "flex", height: "10px", borderRadius: "999px", overflow: "hidden", background: "#1f2430" }}>
              <div style={{ width: `${progreso.pV}%`, background: "#16a34a" }} />
              <div style={{ width: `${progreso.pP}%`, background: "#d97706" }} />
              <div style={{ width: `${progreso.pX}%`, background: "#dc2626" }} />
            </div>
          </div>
          {grupos.map(([key, titulo, color]) => {
            const items = resumen.filter((r) => r.peor === key);
            if (!items.length) return null;
            return (
              <div key={key} style={{ marginBottom: "22px" }}>
                <h2 style={{ fontSize: "14px", fontWeight: 700, color, margin: "0 0 10px" }}>{titulo} <span style={{ color: "#6b7280", fontWeight: 500 }}>({items.length})</span></h2>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: "12px" }}>
                  {items.map((r) => {
                    const cfg = ESTATUS_CONFIG[r.peor];
                    const Icon = cfg.Icon;
                    return (
                      <button key={r.modelo} onClick={() => irLista(r.modelo)} style={{ textAlign: "left", background: "#161a22", border: `1px solid ${r.peor === "vigente" ? "#262c38" : cfg.border}`, borderLeft: `4px solid ${cfg.color}`, borderRadius: "10px", padding: "14px 16px", color: "#e5e7eb" }}>
                        <div style={{ fontWeight: 700, fontSize: "14px", color: "#fff", marginBottom: "6px" }}>{r.modelo}</div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: cfg.color, fontWeight: 600, marginBottom: "4px" }}><Icon size={13} /> {cfg.label}</div>
                        <div style={{ fontSize: "11px", color: "#6b7280" }}>
                          {r.total === 0 ? "Modelo nuevo — falta cargar sus masters" : `${r.total} folios — ${r.vigentes} vigentes${r.por_vencer ? `, ${r.por_vencer} por vencer` : ""}${r.vencidas ? `, ${r.vencidas} vencidas` : ""}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── NUEVO MODELO / EDITAR RESISTENCIAS ── */}
      {(view === "nuevo-modelo" || view === "editar-modelo") && (
        <div className="no-print" style={{ ...card, maxWidth: "640px" }}>
          {view === "nuevo-modelo" && (
            <div style={{ marginBottom: "16px" }}>
              <label style={lbl}>Modelo</label>
              <input value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} placeholder="Ej. ASM-E3" style={{ ...inputSt, width: "100%" }} />
            </div>
          )}
          <label style={lbl}>Resistencias del dibujo de ingeniería (valor MED · MIN/MAX = MED ±9 %, 3 decimales)</label>
          <EditorResistencias valores={resForm} setValores={setResForm} />
          {errorModelo && <div style={{ color: "#f87171", fontSize: "13px", marginTop: "12px" }}>{errorModelo}</div>}
          <div style={{ marginTop: "16px" }}>
            <button onClick={view === "nuevo-modelo" ? handleCrearModelo : handleGuardarModelo} style={btn("#2563eb")}>
              <Save size={14} /> {view === "nuevo-modelo" ? "Crear modelo" : "Guardar resistencias"}
            </button>
          </div>
        </div>
      )}

      {/* ── LISTA DE FOLIOS DEL MODELO ── */}
      {view === "lista" && (
        <div className="no-print">
          <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "14px", flexWrap: "wrap" }}>
            <select value={modeloActivo} onChange={(e) => { setModeloActivo(e.target.value); setSelectedFolios([]); }} style={inputSt}>
              {modelos.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar folio o defecto..." style={{ ...inputSt, width: "240px" }} />
            <span style={{ fontSize: "12px", color: "#6b7280" }}>
              {RES_KEYS.map((k) => { const r = rangoDe(cfgActivo && cfgActivo[k]); return r ? `${k} ${fmtR(r.min)}–${fmtR(r.max)}` : `${k} N/A`; }).join("  ·  ")}
            </span>
            <div style={{ marginLeft: "auto", display: "flex", gap: "8px" }}>
              <button disabled={!seleccionadas.length} onClick={() => setView("imprimir-lote")} style={btn(seleccionadas.length ? "#16a34a" : "#262c38", seleccionadas.length ? "#fff" : "#6b7280")}><Printer size={14} /> Imprimir ({seleccionadas.length})</button>
              <button disabled={!seleccionadas.length} onClick={handleRenovar} style={btn(seleccionadas.length ? "#b45309" : "#262c38", seleccionadas.length ? "#fff" : "#6b7280")}>Renovar a hoy</button>
            </div>
          </div>
          <div style={{ background: "#161a22", borderRadius: "10px", border: "1px solid #262c38", overflow: "hidden" }}>
            <div style={{ display: "grid", gridTemplateColumns: "34px 1.4fr 0.5fr 2.2fr 1fr 1fr", padding: "10px 16px", fontSize: "11px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", borderBottom: "1px solid #262c38" }}>
              <input type="checkbox" checked={filtradas.length > 0 && filtradas.every((r) => selectedFolios.includes(r.folio))} onChange={() => toggleAll(filtradas)} />
              <span>Folio</span><span>Tipo</span><span>Defecto / efecto</span><span>Vence</span><span>Vigencia</span>
            </div>
            {filtradas.length === 0 ? (
              <div style={{ padding: "20px", textAlign: "center", color: "#6b7280", fontSize: "13px" }}>{rows.length === 0 ? "Este modelo aún no tiene masters. Usa “Nueva master”." : "Sin resultados."}</div>
            ) : (
              filtradas.map((f) => {
                const c = ESTATUS_CONFIG[f.estatus];
                return (
                  <div key={f.folio} onClick={() => openLabel(f.folio)} style={{ display: "grid", gridTemplateColumns: "34px 1.4fr 0.5fr 2.2fr 1fr 1fr", padding: "10px 16px", fontSize: "13px", alignItems: "center", borderBottom: "1px solid #1c212b", cursor: "pointer" }}>
                    <input type="checkbox" checked={selectedFolios.includes(f.folio)} onClick={(e) => e.stopPropagation()} onChange={() => toggleSel(f.folio)} />
                    <span style={{ fontWeight: 700, color: "#fff" }}>{f.folio}</span>
                    <span style={{ fontWeight: 600, color: f.tipo === "OK" ? "#4ade80" : "#f87171" }}>{f.tipo}</span>
                    <span style={{ color: "#9ca3af" }}>{f.tipo === "OK" ? "Prueba, apariencia, componentes, bordado" : [f.defecto, ...(f.efectos || [])].join(" · ")}</span>
                    <span style={{ color: "#9ca3af" }}>{fmt(addYears(f.fecha_creacion, 1))}</span>
                    <span style={{ color: c.color, fontWeight: 600 }}>{c.label}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ── NUEVA MASTER ── */}
      {view === "nueva" && (
        <div className="no-print" style={{ ...card, maxWidth: "560px" }}>
          <div style={{ fontSize: "13px", color: "#9ca3af", marginBottom: "14px" }}>
            Folio que se asignará: <b style={{ color: "#fff" }}>{nextFolio(masters)}</b> (máximo existente + 1; no se reutilizan huecos)
          </div>
          <label style={lbl}>Tipo</label>
          <div style={{ display: "flex", gap: "8px", marginBottom: "14px" }}>
            {["OK", "NG"].map((t) => (
              <button key={t} onClick={() => setForm({ ...form, tipo: t })} style={btn(form.tipo === t ? (t === "OK" ? "#16a34a" : "#dc2626") : "#262c38", form.tipo === t ? "#fff" : "#9ca3af")}>{t}</button>
            ))}
          </div>
          {form.tipo === "NG" && (
            <>
              <label style={lbl}>Defecto (causa)</label>
              <select value={form.defecto} onChange={(e) => setForm({ ...form, defecto: e.target.value })} style={{ ...inputSt, width: "100%", marginBottom: "8px" }}>
                {DEFECTOS_NG.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <input value={form.defectoCustom} onChange={(e) => setForm({ ...form, defectoCustom: e.target.value })} placeholder="…o escribe otro defecto (tiene prioridad)" style={{ ...inputSt, width: "100%", marginBottom: "14px" }} />
              <label style={lbl}>Efecto en resistencia (opcional, varios)</label>
              <div style={{ display: "grid", gap: "6px", marginBottom: "14px" }}>
                {efectosOpc.map((e) => (
                  <label key={e} style={{ fontSize: "13px", color: "#e5e7eb", display: "flex", gap: "8px", alignItems: "center" }}>
                    <input type="checkbox" checked={form.efectos.includes(e)} onChange={() => setForm({ ...form, efectos: form.efectos.includes(e) ? form.efectos.filter((x) => x !== e) : [...form.efectos, e] })} />
                    {e}
                  </label>
                ))}
                <span style={{ fontSize: "11px", color: "#6b7280" }}>Solo se ofrecen las resistencias que tiene este modelo.</span>
              </div>
            </>
          )}
          <label style={lbl}>Fecha de creación</label>
          <input type="date" value={form.fecha_creacion} onChange={(e) => setForm({ ...form, fecha_creacion: e.target.value })} style={{ ...inputSt, marginBottom: "6px" }} />
          <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "16px" }}>Vence: {fmt(addYears(form.fecha_creacion, 1))} (siempre +1 año, no editable)</div>
          <button onClick={handleCrear} style={btn("#2563eb")}><Plus size={14} /> Crear y ver etiqueta</button>
        </div>
      )}

      {/* ── IMPRIMIR UNA ── */}
      {view === "imprimir" && selected && (
        <div>
          <div className="no-print" style={{ display: "flex", gap: "8px", marginBottom: "16px", flexWrap: "wrap" }}>
            <button onClick={() => window.print()} style={btn("#16a34a")}><Printer size={14} /> Imprimir</button>
            {!editMode && <button onClick={startEdit} style={btn("#262c38", "#e5e7eb")}><Pencil size={14} /> Editar</button>}
            <button onClick={() => setShowHistorial(!showHistorial)} style={btn("#262c38", "#e5e7eb")}><History size={14} /> Historial ({(historial[selectedFolio] || []).length})</button>
          </div>
          {editMode && editForm && (
            <div className="no-print" style={{ ...card, maxWidth: "420px", marginBottom: "16px" }}>
              <label style={lbl}>Fecha de creación</label>
              <input type="date" value={editForm.fecha_creacion} onChange={(e) => setEditForm({ ...editForm, fecha_creacion: e.target.value })} style={{ ...inputSt, width: "100%", marginBottom: "10px" }} />
              <label style={lbl}>Elaboró</label>
              <input value={editForm.producido_por} onChange={(e) => setEditForm({ ...editForm, producido_por: e.target.value })} style={{ ...inputSt, width: "100%", marginBottom: "10px" }} />
              <label style={lbl}>Aprobó</label>
              <input value={editForm.aprobado_por} onChange={(e) => setEditForm({ ...editForm, aprobado_por: e.target.value })} style={{ ...inputSt, width: "100%", marginBottom: "12px" }} />
              <div style={{ display: "flex", gap: "8px" }}>
                <button onClick={saveEdit} style={btn("#2563eb")}><Save size={14} /> Guardar</button>
                <button onClick={() => setEditMode(false)} style={btn("#262c38", "#e5e7eb")}><X size={14} /> Cancelar</button>
              </div>
            </div>
          )}
          {showHistorial && (
            <div className="no-print" style={{ ...card, maxWidth: "520px", marginBottom: "16px", fontSize: "12px", color: "#9ca3af" }}>
              {(historial[selectedFolio] || []).length === 0 ? "Sin cambios registrados." : (historial[selectedFolio] || []).map((h, i) => (
                <div key={i} style={{ padding: "4px 0" }}>{new Date(h.fecha).toLocaleString()} — <b style={{ color: "#e5e7eb" }}>{h.campo}</b>: {String(h.anterior)} → {String(h.nuevo)}</div>
              ))}
            </div>
          )}
          <Label m={selected} cfg={cfgActivo} />
        </div>
      )}

      {/* ── IMPRIMIR LOTE ── */}
      {view === "imprimir-lote" && (
        <div>
          <div className="no-print" style={{ marginBottom: "16px", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
            <button onClick={() => window.print()} style={btn("#16a34a")}><Printer size={14} /> Imprimir {seleccionadas.length} etiqueta(s)</button>
            <span style={{ fontSize: "12px", color: "#6b7280" }}>Hoja carta vertical, 4 por hoja a tamaño real (3.00" × 4.30"). Márgenes: predeterminados. Escala: 100 %. Activa “Gráficos de fondo” para colores.</span>
          </div>
          <div className="grid-etiquetas">
            {seleccionadas.map((m) => <div key={m.folio}><Label m={m} cfg={cfgActivo} /></div>)}
          </div>
        </div>
      )}
    </div>
  );
}
