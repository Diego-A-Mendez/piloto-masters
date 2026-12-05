import { useState, useMemo } from "react";
import { Printer, Plus, ArrowLeft, AlertTriangle, CheckCircle2, Clock, Pencil, Save, History, X, Trash2 } from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// BORDADORAS — Muestras master (sin resistencias)
// Namespace propio: folios EMB-###, tabla propia, historial propio.
// Independiente de Arnés (HRN-###) y de Ensamble Final (ASM-###).
// ─────────────────────────────────────────────────────────────────────────────

const FORMATO = "FORM-02 Rev. 0";
const PREFIJO = "EMB-";
const PRODUCIDO_DEFAULT = "Operador A";
const APROBADO_DEFAULT = "Aprobador A";

// Contador de folios: arranca desde max(folio existente, FOLIO_MINIMO) + 1.
// Útil cuando el sistema convive con un registro previo que ya usó folios.
const FOLIO_MINIMO = 0;

// Características de una master OK (fijas, según la etiqueta física)
const CARACT_OK = ["Patrón de bordado", "Corte", "Posición de cintas", "Cantidad de cintas"];

// Defectos NG que aparecen en las etiquetas (cada NG lleva uno solo). Se puede escribir otro.
const DEFECTOS_NG = ["Corte", "Cantidad de cintas"];

// ── Datos de ejemplo ──
const F = (() => { const d = new Date(); d.setDate(d.getDate() - 60); return d.toISOString().slice(0, 10); })();
const mk = (n, modelo, tipo, defecto) => ({
  folio: `${PREFIJO}${n}`,
  modelo,
  tipo,
  defecto,
  fecha_creacion: F,
  producido_por: PRODUCIDO_DEFAULT,
  aprobado_por: APROBADO_DEFAULT,
});

const MODELOS_SEED = ["EMB-B1", "EMB-B2"];

const SEED = [
  mk(1, "EMB-B1", "OK", null),
  mk(2, "EMB-B1", "NG", "Corte"),
  mk(3, "EMB-B1", "NG", "Cantidad de cintas"),
  mk(4, "EMB-B2", "OK", null),
  mk(5, "EMB-B2", "NG", "Corte"),
  mk(6, "EMB-B2", "NG", "Cantidad de cintas"),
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
  const max = Math.max(FOLIO_MINIMO, ...nums);
  return `${PREFIJO}${String(max + 1).padStart(3, "0")}`;
}

// ── Etiqueta física: 3.00" ancho × 4.00" alto (tamaño real) ─
const BOX = { border: "1px solid #000", textAlign: "center", fontSize: "9pt", padding: "1px 0", background: "#fff" };

function Label({ m }) {
  const crea = new Date(m.fecha_creacion + "T00:00:00");
  const vence = addYears(m.fecha_creacion, 1);
  const esOK = m.tipo === "OK";
  return (
    <div
      className="etiqueta-bord"
      style={{
        width: "3in",
        height: "4in",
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
        <div style={{ background: "#d0cece", border: "1px solid #000", textAlign: "center", fontSize: "9pt", padding: "1px 0" }}>
          MUESTRA MASTER
        </div>
        <div style={{ textAlign: "center", fontSize: "12pt", marginTop: "6px" }}>Modelo: {m.modelo}</div>
        <div style={{ textAlign: "center", fontSize: "12pt" }}>{m.folio}</div>
      </div>

      <div
        style={{
          background: esOK ? "#a9d18e" : "#ff0000",
          border: "1px solid #000",
          textAlign: "center",
          fontSize: "9pt",
          padding: "2px 0",
          marginTop: "0.18in",
          color: "#000",
        }}
      >
        RESULTADOS &nbsp;({m.tipo})
      </div>

      <div style={{ fontSize: "9pt", marginTop: "0.2in", minHeight: "1.05in" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, marginBottom: "3px" }}>
          <span>Caracteristicas a validar</span>
          <span style={{ width: "0.7in", textAlign: "center" }}>Condicion</span>
        </div>
        {esOK
          ? CARACT_OK.map((c) => (
              <div key={c} style={{ display: "flex", justifyContent: "space-between", lineHeight: 1.45 }}>
                <span>{c}</span>
                <span style={{ width: "0.7in", textAlign: "center" }}>OK</span>
              </div>
            ))
          : (
              <div style={{ display: "flex", justifyContent: "space-between", lineHeight: 1.45 }}>
                <span>{m.defecto}</span>
                <span style={{ width: "0.7in", textAlign: "center" }}>NG</span>
              </div>
            )}
      </div>

      <div style={{ flex: 1 }} />

      <div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: "0.15in", fontSize: "8pt", textAlign: "center", marginBottom: "2px" }}>
          <span>CREATION DATE</span>
          <span>EXPIRATION DATE</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: "0.15in" }}>
          <div style={BOX}>{fmt(crea)}</div>
          <div style={BOX}>{fmt(vence)}</div>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: "9pt", marginTop: "0.18in" }}>
        <div style={{ lineHeight: 1.5 }}>
          <div>PRODUCED BY: &nbsp;{m.producido_por}</div>
          <div>APPROVED BY: &nbsp;{m.aprobado_por || "—"}</div>
        </div>
        <span style={{ fontSize: "6pt" }}>{FORMATO}</span>
      </div>
    </div>
  );
}

// ── Estilos compartidos (mismo look oscuro que Arnés / Ensamble) ─────────────
const inputSt = { padding: "9px 10px", borderRadius: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", fontSize: "13px", fontFamily: "inherit" };
const btn = (bg, color = "#fff", extra = {}) => ({ display: "inline-flex", alignItems: "center", gap: "6px", padding: "9px 14px", borderRadius: "8px", border: "none", background: bg, color, fontWeight: 600, fontSize: "13px", ...extra });
const card = { background: "#161a22", border: "1px solid #262c38", borderRadius: "10px", padding: "16px" };
const lbl = { display: "block", fontSize: "11px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "5px" };

// ─────────────────────────────────────────────────────────────────────────────
export default function Bordadoras() {
  const [masters, setMasters] = useState(SEED);
  const [modelosExtra, setModelosExtra] = useState(MODELOS_SEED); // modelos dados de alta (aunque no tengan folios)
  const [historial, setHistorial] = useState({}); // folio -> [{campo, anterior, nuevo, fecha}]
  const [view, setView] = useState("inicio"); // inicio | lista | imprimir | imprimir-lote | nueva | nuevo-modelo
  const [modeloActivo, setModeloActivo] = useState(MODELOS_SEED[0]);
  const [selectedFolio, setSelectedFolio] = useState(null);
  const [selectedFolios, setSelectedFolios] = useState([]);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [showHistorial, setShowHistorial] = useState(false);
  const [filtro, setFiltro] = useState("");

  const hoyISO = () => new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ tipo: "NG", defecto: DEFECTOS_NG[0], defectoCustom: "", fecha_creacion: hoyISO() });
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [errorModelo, setErrorModelo] = useState("");

  const modelos = useMemo(() => [...new Set([...masters.map((m) => m.modelo), ...modelosExtra])].sort(), [masters, modelosExtra]);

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
    const folio = nextFolio(masters); // máximo del namespace + 1, nunca se reusa un hueco
    setMasters((p) => [
      ...p,
      { folio, modelo: modeloActivo, tipo: form.tipo, defecto, fecha_creacion: form.fecha_creacion, producido_por: PRODUCIDO_DEFAULT, aprobado_por: APROBADO_DEFAULT },
    ]);
    openLabel(folio);
  }

  function handleCrearModelo() {
    const nombre = nuevoNombre.trim().toUpperCase();
    if (!nombre) return setErrorModelo("Captura el nombre del modelo.");
    if (modelos.includes(nombre)) return setErrorModelo("Ese modelo ya existe en Bordadoras.");
    setModelosExtra((p) => [...p, nombre]);
    setNuevoNombre("");
    setErrorModelo("");
    irLista(nombre);
  }

  function handleEliminarModelo(modelo) {
    const fs = masters.filter((m) => m.modelo === modelo);
    const msg = fs.length === 0 ? `¿Eliminar el modelo "${modelo}"?` : `¿Eliminar el modelo "${modelo}"? Borrará permanentemente sus ${fs.length} folio(s): ${fs.map((f) => f.folio).join(", ")}. No se puede deshacer.`;
    if (!window.confirm(msg)) return;
    setMasters((p) => p.filter((m) => m.modelo !== modelo));
    setModelosExtra((p) => p.filter((m) => m !== modelo));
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

  const filtradas = rows.filter((r) => !filtro.trim() || `${r.folio} ${r.defecto || ""}`.toUpperCase().includes(filtro.trim().toUpperCase()));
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
        .grid-etiquetas-bord { display: grid; grid-template-columns: repeat(auto-fill, 3in); gap: 0.15in; justify-content: start; }
        @media print {
          .no-print { display: none !important; }
          html, body { background: #fff !important; }
          .app-shell { background: #fff !important; padding: 0 !important; min-height: 0 !important; }
          /* Hoja carta: 2 columnas x 2 filas de etiquetas a tamaño real 3.00" x 4.00" */
          .grid-etiquetas-bord { grid-template-columns: repeat(2, 3in) !important; gap: 0.15in !important; }
          .grid-etiquetas-bord > div, .etiqueta-bord { break-inside: avoid; page-break-inside: avoid; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; color-adjust: exact !important; }
        }
      `}</style>

      {/* Encabezado */}
      <div className="no-print" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px", gap: "12px", flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: "11px", color: "#6b7280", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>Piloto · Bordadoras</div>
          <h1 style={{ fontSize: "22px", fontWeight: 800, margin: "2px 0 0", color: "#fff" }}>{titulo}</h1>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {view !== "inicio" && (
            <button onClick={() => setView(["imprimir", "imprimir-lote", "nueva"].includes(view) ? "lista" : "inicio")} style={btn("#262c38", "#e5e7eb")}>
              <ArrowLeft size={15} /> Volver
            </button>
          )}
          {view === "inicio" && (
            <button onClick={() => { setNuevoNombre(""); setErrorModelo(""); setView("nuevo-modelo"); }} style={btn("#2563eb")}>
              <Plus size={15} /> Nuevo modelo
            </button>
          )}
          {view === "lista" && (
            <>
              <button onClick={() => { setForm({ tipo: "NG", defecto: DEFECTOS_NG[0], defectoCustom: "", fecha_creacion: hoyISO() }); setView("nueva"); }} style={btn("#2563eb")}>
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
          {grupos.map(([key, tituloG, color]) => {
            const items = resumen.filter((r) => r.peor === key);
            if (!items.length) return null;
            return (
              <div key={key} style={{ marginBottom: "22px" }}>
                <h2 style={{ fontSize: "14px", fontWeight: 700, color, margin: "0 0 10px" }}>{tituloG} <span style={{ color: "#6b7280", fontWeight: 500 }}>({items.length})</span></h2>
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

      {/* ── NUEVO MODELO ── */}
      {view === "nuevo-modelo" && (
        <div className="no-print" style={{ ...card, maxWidth: "480px" }}>
          <label style={lbl}>Modelo</label>
          <input value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} placeholder="Ej. EMB-B3" style={{ ...inputSt, width: "100%" }} />
          {errorModelo && <div style={{ color: "#f87171", fontSize: "13px", marginTop: "10px" }}>{errorModelo}</div>}
          <div style={{ marginTop: "16px" }}>
            <button onClick={handleCrearModelo} style={btn("#2563eb")}><Save size={14} /> Crear modelo</button>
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
            <div style={{ marginLeft: "auto", display: "flex", gap: "8px" }}>
              <button disabled={!seleccionadas.length} onClick={() => setView("imprimir-lote")} style={btn(seleccionadas.length ? "#16a34a" : "#262c38", seleccionadas.length ? "#fff" : "#6b7280")}><Printer size={14} /> Imprimir ({seleccionadas.length})</button>
              <button disabled={!seleccionadas.length} onClick={handleRenovar} style={btn(seleccionadas.length ? "#b45309" : "#262c38", seleccionadas.length ? "#fff" : "#6b7280")}>Renovar a hoy</button>
            </div>
          </div>
          <div style={{ background: "#161a22", borderRadius: "10px", border: "1px solid #262c38", overflow: "hidden" }}>
            <div style={{ display: "grid", gridTemplateColumns: "34px 1.4fr 0.5fr 2fr 1fr 1fr", padding: "10px 16px", fontSize: "11px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", borderBottom: "1px solid #262c38" }}>
              <input type="checkbox" checked={filtradas.length > 0 && filtradas.every((r) => selectedFolios.includes(r.folio))} onChange={() => toggleAll(filtradas)} />
              <span>Folio</span><span>Tipo</span><span>Defecto</span><span>Vence</span><span>Vigencia</span>
            </div>
            {filtradas.length === 0 ? (
              <div style={{ padding: "20px", textAlign: "center", color: "#6b7280", fontSize: "13px" }}>{rows.length === 0 ? "Este modelo aún no tiene masters. Usa “Nueva master”." : "Sin resultados."}</div>
            ) : (
              filtradas.map((f) => {
                const c = ESTATUS_CONFIG[f.estatus];
                return (
                  <div key={f.folio} onClick={() => openLabel(f.folio)} style={{ display: "grid", gridTemplateColumns: "34px 1.4fr 0.5fr 2fr 1fr 1fr", padding: "10px 16px", fontSize: "13px", alignItems: "center", borderBottom: "1px solid #1c212b", cursor: "pointer" }}>
                    <input type="checkbox" checked={selectedFolios.includes(f.folio)} onClick={(e) => e.stopPropagation()} onChange={() => toggleSel(f.folio)} />
                    <span style={{ fontWeight: 700, color: "#fff" }}>{f.folio}</span>
                    <span style={{ fontWeight: 600, color: f.tipo === "OK" ? "#4ade80" : "#f87171" }}>{f.tipo}</span>
                    <span style={{ color: "#9ca3af" }}>{f.tipo === "OK" ? "Bordado, corte, posición y cantidad de cintas" : f.defecto}</span>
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
        <div className="no-print" style={{ ...card, maxWidth: "520px" }}>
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
              <label style={lbl}>Defecto</label>
              <select value={form.defecto} onChange={(e) => setForm({ ...form, defecto: e.target.value })} style={{ ...inputSt, width: "100%", marginBottom: "8px" }}>
                {DEFECTOS_NG.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <input value={form.defectoCustom} onChange={(e) => setForm({ ...form, defectoCustom: e.target.value })} placeholder="…o escribe otro defecto (tiene prioridad)" style={{ ...inputSt, width: "100%", marginBottom: "14px" }} />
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
              <label style={lbl}>Produced by</label>
              <input value={editForm.producido_por} onChange={(e) => setEditForm({ ...editForm, producido_por: e.target.value })} style={{ ...inputSt, width: "100%", marginBottom: "10px" }} />
              <label style={lbl}>Approved by</label>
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
          <Label m={selected} />
        </div>
      )}

      {/* ── IMPRIMIR LOTE ── */}
      {view === "imprimir-lote" && (
        <div>
          <div className="no-print" style={{ marginBottom: "16px", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
            <button onClick={() => window.print()} style={btn("#16a34a")}><Printer size={14} /> Imprimir {seleccionadas.length} etiqueta(s)</button>
            <span style={{ fontSize: "12px", color: "#6b7280" }}>Hoja carta vertical, 4 por hoja a tamaño real (3.00" × 4.00"). Escala: 100 %. Activa “Gráficos de fondo” para colores.</span>
          </div>
          <div className="grid-etiquetas-bord">
            {seleccionadas.map((m) => <div key={m.folio}><Label m={m} /></div>)}
          </div>
        </div>
      )}
    </div>
  );
}
