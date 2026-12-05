import { useState, useMemo } from "react";
import { Printer, Plus, ArrowLeft, AlertTriangle, CheckCircle2, Clock, Pencil, Save, History, X, Trash2, Bell } from "lucide-react";

const FORMATO = "FORM-02 Rev. 0";
// Placeholder mientras no hay login real — cuando exista autenticación, esto viene de la sesión
// de quien aprueba, no de una constante fija.
const QUALITY_USER_PILOT = "Aprobador A";

const FAMILIAS_LOOKUP = {
  "HX-100": "Familia A",
  "HX-110": "Familia A",
  "HX-120": "Familia B",
  "HX-130": "Familia B",
  "HX-140": "Familia C",
  "HX-150": "Familia C",
  "HX-160": "Familia C",
  "HX-170": "Familia D",
  "HX-180": "Familia A",
  "HX-190": "Familia B",
};

// Datos de ejemplo. Las fechas son relativas a hoy para que el demo
// siempre muestre folios vigentes, por vencer y vencidos.
const _iso = (diasAtras) => {
  const d = new Date();
  d.setDate(d.getDate() - diasAtras);
  return d.toISOString().slice(0, 10);
};
const _MODELOS_DEMO = [
  // [modelo, días desde la creación]
  ["HX-100", 20],
  ["HX-110", 120],
  ["HX-120", 340],   // vence en ~25 días → "por vencer"
  ["HX-130", 365 + 30], // vencido
  ["HX-140", 200],
  ["HX-150", 90],
  ["HX-160", 400],   // vencido
  ["HX-170", 355],   // por vencer
  ["HX-180/190", 60], // arnés compartido
];
const _NG_DEMO = ["Terminal zafada", "Terminal invertida", "Sin clip", "Cable de longitud corta"];
const SEED = (() => {
  const out = [];
  let n = 1;
  for (const [modelo, dias] of _MODELOS_DEMO) {
    const base = { modelo, fecha_creacion: _iso(dias), producido_por: "Operador A", aprobado_por: "Aprobador A" };
    // Demo del flujo de Calidad: HX-100 llega pendiente de aprobación; un folio de HX-150 fue rechazado.
    // El resto no trae el campo y se asume aprobado.
    const pend = modelo === "HX-100" ? { estado: "pendiente" } : {};
    out.push({ folio: `HRN-${String(n++).padStart(3, "0")}`, tipo: "OK", defecto: null, ...base, ...pend });
    for (const d of _NG_DEMO) {
      const rech = modelo === "HX-150" && d === "Sin clip" ? { estado: "rechazado", motivo_rechazo: "Etiqueta ilegible, reimprimir" } : {};
      out.push({ folio: `HRN-${String(n++).padStart(3, "0")}`, tipo: "NG", defecto: d, ...base, ...pend, ...rech });
    }
  }
  return out;
})();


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
  const hoy = new Date();
  const diffDias = Math.floor((vence - hoy) / (1000 * 60 * 60 * 24));
  if (diffDias < 0) return "vencida";
  if (diffDias <= 30) return "por_vencer";
  return "vigente";
}

const ESTATUS_CONFIG = {
  vigente: { label: "Vigente", color: "#16a34a", bg: "#f0fdf4", border: "#bbf7d0", Icon: CheckCircle2 },
  por_vencer: { label: "Por vencer", color: "#b45309", bg: "#fffbeb", border: "#fde68a", Icon: Clock },
  vencida: { label: "Vencida", color: "#dc2626", bg: "#fef2f2", border: "#fecaca", Icon: AlertTriangle },
  sin_masters: { label: "Sin masters aún", color: "#6b7280", bg: "#1f2430", border: "#2d3340", Icon: Plus },
};

// Estado de aprobación de calidad — independiente de la vigencia (fecha). Registros ya
// existentes en el Listado no traen este campo, se asumen "aprobado" (ya se produjeron
// y firmaron en piso antes de este sistema). Solo lo nuevo/renovado nace "pendiente".
const ESTADO_APROBACION_CONFIG = {
  pendiente: { label: "Pendiente de aprobación", color: "#b45309", bg: "#fffbeb", border: "#fde68a" },
  aprobado: { label: "Aprobado por calidad", color: "#16a34a", bg: "#f0fdf4", border: "#bbf7d0" },
  rechazado: { label: "Rechazada por calidad", color: "#dc2626", bg: "#fef2f2", border: "#fecaca" },
};
function getEstadoAprobacion(m) {
  return m.estado || "aprobado";
}

function nextFolio(masters) {
  const nums = masters.map((m) => parseInt(m.folio.replace("HRN-", ""), 10)).filter((n) => !isNaN(n));
  const max = nums.length ? Math.max(...nums) : 0;
  return `HRN-${String(max + 1).padStart(3, "0")}`;
}

// Regla del proyecto: si el modelo trae "/" es notación de arnés compartido; si no, es individual.
function esCompartido(modelo) {
  return modelo.includes("/");
}

// La familia se busca contra el catálogo FAMILIAS_LOOKUP (modelos individuales conocidos).
// Para notación compacta compartida (ej. "HX-180/190") no hay match exacto, así que se
// revisa por fragmento: si algún fragmento entre "/" es substring de una clave conocida,
// se toma esa familia. Best-effort — puede no resolver notaciones nuevas o poco comunes.
function familiaDeModelo(modelo) {
  if (FAMILIAS_LOOKUP[modelo]) return FAMILIAS_LOOKUP[modelo];
  const fragmentos = modelo.split("/").map((f) => f.trim()).filter(Boolean);
  const familiasEncontradas = new Set();
  for (const key of Object.keys(FAMILIAS_LOOKUP)) {
    if (fragmentos.some((frag) => key.includes(frag))) {
      familiasEncontradas.add(FAMILIAS_LOOKUP[key]);
    }
  }
  if (familiasEncontradas.size === 1) return [...familiasEncontradas][0];
  if (familiasEncontradas.size > 1) return "Múltiples familias — revisar";
  return null;
}

// Etiqueta fiel al formato oficial FORM-02: tipografía negra, barra gris de encabezado,
// barra de resultado verde/roja sólida, bordes negros gruesos.
function Label({ m }) {
  const vence = addYears(m.fecha_creacion, 1);
  const crea = new Date(m.fecha_creacion + "T00:00:00");
  const resultColor = m.tipo === "OK" ? "#4CAF50" : "#E53935";
  return (
    <div
      style={{
        width: "300px",
        border: "4px solid #000",
        fontFamily: "Arial, 'Helvetica Neue', sans-serif",
        background: "#fff",
        color: "#000",
      }}
    >
      <div style={{ background: "#c9c9c9", textAlign: "center", padding: "8px 0", borderBottom: "3px solid #000" }}>
        <span style={{ fontWeight: 700, fontSize: "15px", color: "#000" }}>MUESTRA MASTER</span>
      </div>
      <div style={{ padding: "12px 16px 6px", textAlign: "center" }}>
        <div style={{ fontSize: "17px", fontWeight: 400, color: "#000" }}>Modelo: {m.modelo}</div>
        <div style={{ fontSize: "26px", fontWeight: 700, marginTop: "4px", color: "#000" }}>{m.folio}</div>
      </div>
      <div
        style={{
          background: resultColor,
          textAlign: "center",
          padding: "7px 0",
          fontWeight: 700,
          fontSize: "15px",
          color: "#000",
          borderTop: "3px solid #000",
          borderBottom: "3px solid #000",
        }}
      >
        RESULTADOS &nbsp;({m.tipo})
      </div>
      <div style={{ padding: "10px 16px 4px", fontSize: "13px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, color: "#000" }}>
          <span>Caracteristicas a validar</span>
          <span>Condicion</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0" }}>
          <span>{m.tipo === "OK" ? "Apariencia" : m.defecto}</span>
          <span>{m.tipo}</span>
        </div>
      </div>
      <div style={{ height: "36px" }} />
      <div style={{ padding: "0 16px", display: "flex", justifyContent: "space-between", fontSize: "12px", fontWeight: 700, color: "#000" }}>
        <span>CREATION DATE</span>
        <span>EXPIRATION DATE</span>
      </div>
      <div style={{ padding: "3px 16px 10px", display: "flex", justifyContent: "space-between", gap: "8px" }}>
        <div style={{ flex: 1, border: "1.5px solid #000", textAlign: "center", fontSize: "13px", padding: "4px 0" }}>{fmt(crea)}</div>
        <div style={{ flex: 1, border: "1.5px solid #000", textAlign: "center", fontSize: "13px", padding: "4px 0" }}>{fmt(vence)}</div>
      </div>
      <div style={{ padding: "6px 16px 2px", fontSize: "13px", color: "#000" }}>
        <div>PRODUCED BY: &nbsp;{m.producido_por}</div>
        {(() => {
          const estadoApr = getEstadoAprobacion(m);
          if (estadoApr === "aprobado" && m.fecha_aprobacion) {
            const d = new Date(m.fecha_aprobacion);
            const fechaCorta = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" }).replace(/ /g, "-");
            const horaCorta = d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
            return (
              <>
                <div>APPROVED BY: &nbsp;{m.aprobado_por || "—"}</div>
                <div style={{ fontSize: "10px", color: "#16a34a", fontWeight: 700, marginTop: "2px" }}>
                  ✓ Firma electrónica — {fechaCorta} {horaCorta}
                </div>
              </>
            );
          }
          if (estadoApr === "pendiente") {
            return (
              <div style={{ fontSize: "12px", color: "#b45309", fontWeight: 700, marginTop: "2px" }}>
                PENDIENTE DE APROBACIÓN
              </div>
            );
          }
          if (estadoApr === "rechazado") {
            return (
              <div style={{ fontSize: "11px", color: "#dc2626", fontWeight: 700, marginTop: "2px" }}>
                RECHAZADA{m.motivo_rechazo ? ` — ${m.motivo_rechazo}` : ""}
              </div>
            );
          }
          return <div>APPROVED BY: &nbsp;{m.aprobado_por || "—"}</div>;
        })()}
      </div>
      <div style={{ textAlign: "right", fontSize: "11px", padding: "4px 16px 10px", color: "#000" }}>{FORMATO}</div>
    </div>
  );
}


const DEFECTOS_COMUNES = [
  "Terminal zafada",
  "Terminal invertida",
  "Sin clip",
  "Sin cincho",
  "Sin clamp",
  "Cable de longitud corta",
];

function TablaFolios({ folios, filtro, setFiltro, renderAccion }) {
  const filtrados = folios.filter(
    (f) => !filtro.trim() || `${f.folio} ${f.modelo}`.toUpperCase().includes(filtro.trim().toUpperCase())
  );
  const cols = renderAccion
    ? "1.2fr 1.5fr 0.6fr 1.5fr 1fr 1fr 1.2fr 0.8fr"
    : "1.2fr 1.5fr 0.6fr 1.5fr 1fr 1fr 1.2fr";
  return (
    <div>
      <input
        value={filtro}
        onChange={(e) => setFiltro(e.target.value)}
        placeholder="Buscar por folio o modelo..."
        style={{ width: "100%", maxWidth: "320px", padding: "10px", borderRadius: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", marginBottom: "14px", fontSize: "13px" }}
      />
      <div style={{ background: "#161a22", borderRadius: "10px", border: "1px solid #262c38", overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: cols, padding: "10px 16px", fontSize: "11px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", borderBottom: "1px solid #262c38" }}>
          <span>Folio</span><span>Modelo</span><span>Tipo</span><span>Defecto</span><span>Vence</span><span>Vigencia</span><span>Aprobación</span>
          {renderAccion && <span></span>}
        </div>
        {filtrados.length === 0 ? (
          <div style={{ padding: "20px", textAlign: "center", color: "#6b7280", fontSize: "13px" }}>Sin resultados para "{filtro}".</div>
        ) : (
          filtrados.map((f) => {
            const cfgVig = ESTATUS_CONFIG[f.estatus];
            const cfgApr = ESTADO_APROBACION_CONFIG[f.estadoAprobacion];
            return (
              <div key={f.folio} style={{ display: "grid", gridTemplateColumns: cols, padding: "10px 16px", fontSize: "13px", alignItems: "center", borderBottom: "1px solid #1c212b" }}>
                <span style={{ fontWeight: 700, color: "#fff" }}>{f.folio}</span>
                <span style={{ color: "#9ca3af" }}>{f.modelo}</span>
                <span style={{ fontWeight: 600, color: f.tipo === "OK" ? "#4ade80" : "#f87171" }}>{f.tipo}</span>
                <span style={{ color: "#9ca3af" }}>{f.defecto || "Apariencia"}</span>
                <span style={{ color: "#9ca3af" }}>{fmt(addYears(f.fecha_creacion, 1))}</span>
                <span style={{ color: cfgVig.color, fontWeight: 600 }}>{cfgVig.label}</span>
                <span style={{ color: cfgApr.color, fontWeight: 600 }}>{cfgApr.label}</span>
                {renderAccion && renderAccion(f)}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function SeccionGrupo({ titulo, colorTitulo, items, onSelect, vacioMsg }) {
  if (!items || items.length === 0) {
    return vacioMsg ? (
      <div style={{ fontSize: "13px", color: "#6b7280", padding: "20px 0" }}>{vacioMsg}</div>
    ) : null;
  }
  return (
    <div style={{ marginBottom: "24px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
        <h2 style={{ fontSize: "14px", fontWeight: 700, color: colorTitulo, margin: 0 }}>{titulo}</h2>
        <span style={{ fontSize: "12px", color: "#6b7280", background: "#1f2430", padding: "1px 8px", borderRadius: "999px" }}>{items.length}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "12px" }}>
        {items.map((r) => {
          const cfg = ESTATUS_CONFIG[r.peor];
          const Icon = cfg.Icon;
          return (
            <button
              key={r.modelo}
              onClick={() => onSelect(r.modelo)}
              style={{
                textAlign: "left",
                background: "#161a22",
                border: `1px solid ${r.peor === "vigente" ? "#262c38" : cfg.border}`,
                borderLeft: `4px solid ${cfg.color}`,
                borderRadius: "10px",
                padding: "14px 16px",
                color: "#e5e7eb",
                cursor: "pointer",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: "14px", color: "#fff", marginBottom: "6px" }}>{r.modelo}</div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: cfg.color, fontWeight: 600, marginBottom: "4px" }}>
                <Icon size={13} /> {cfg.label}
              </div>
              <div style={{ fontSize: "11px", color: "#6b7280" }}>
                {r.total === 0
                  ? "Modelo nuevo — falta cargar sus masters"
                  : `${r.total} folios — ${r.vigentes} vigentes${r.por_vencer > 0 ? `, ${r.por_vencer} por vencer` : ""}${r.vencidas > 0 ? `, ${r.vencidas} vencidas` : ""}`}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function PilotoMasters() {
  const [masters, setMasters] = useState(SEED);
  const [historial, setHistorial] = useState({}); // folio -> [{campo, anterior, nuevo, fecha}]
  const [view, setView] = useState("inicio"); // inicio | lista | imprimir | imprimir-lote | nueva
  const [selectedFolio, setSelectedFolio] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [showHistorial, setShowHistorial] = useState(false);
  const [form, setForm] = useState({ tipo: "NG", defecto: DEFECTOS_COMUNES[0], defectoCustom: "", fecha_creacion: new Date().toISOString().slice(0, 10) });
  const [selectedFolios, setSelectedFolios] = useState([]);

  function toggleSelect(folio) {
    setSelectedFolios((prev) => (prev.includes(folio) ? prev.filter((f) => f !== folio) : [...prev, folio]));
  }

  function toggleSelectAll(list) {
    const allFolios = list.map((r) => r.folio);
    const allSelected = allFolios.every((f) => selectedFolios.includes(f));
    setSelectedFolios(allSelected ? selectedFolios.filter((f) => !allFolios.includes(f)) : [...new Set([...selectedFolios, ...allFolios])]);
  }

  const [modelosNuevos, setModelosNuevos] = useState([]); // modelos dados de alta sin folios todavía
  const [seccionInicio, setSeccionInicio] = useState("estatus"); // estatus | familia | compartidos | individuales
  const [modo, setModo] = useState("ingenieria"); // ingenieria | calidad — simula el rol; con login real esto vendría de la sesión
  const [calidadTab, setCalidadTab] = useState("cola"); // cola | todos
  const [calidadFiltro, setCalidadFiltro] = useState("");
  const [calidadFolioActivo, setCalidadFolioActivo] = useState(null);
  const [nuevoModeloInput, setNuevoModeloInput] = useState("");

  const modelos = useMemo(
    () => [...new Set([...masters.map((m) => m.modelo), ...modelosNuevos])].sort(),
    [masters, modelosNuevos]
  );

  const resumenModelos = useMemo(() => {
    const orden = { vencida: 3, por_vencer: 2, vigente: 1 };
    return modelos.map((modelo) => {
      const folios = masters.filter((m) => m.modelo === modelo).map((m) => ({ ...m, estatus: getEstatus(m.fecha_creacion) }));
      if (folios.length === 0) {
        return { modelo, total: 0, vencidas: 0, por_vencer: 0, vigentes: 0, peor: "sin_masters" };
      }
      const peor = folios.reduce((acc, f) => (orden[f.estatus] > orden[acc] ? f.estatus : acc), "vigente");
      return {
        modelo,
        total: folios.length,
        vencidas: folios.filter((f) => f.estatus === "vencida").length,
        por_vencer: folios.filter((f) => f.estatus === "por_vencer").length,
        vigentes: folios.filter((f) => f.estatus === "vigente").length,
        peor,
      };
    });
  }, [masters, modelos]);

  const progreso = useMemo(() => {
    const total = masters.length;
    const conEstatus = masters.map((m) => getEstatus(m.fecha_creacion));
    const vigentes = conEstatus.filter((e) => e === "vigente").length;
    const porVencer = conEstatus.filter((e) => e === "por_vencer").length;
    const vencidas = conEstatus.filter((e) => e === "vencida").length;
    const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
    return { total, vigentes, porVencer, vencidas, pctVigente: pct(vigentes), pctPorVencer: pct(porVencer), pctVencida: pct(vencidas) };
  }, [masters]);

  const gruposFamilia = useMemo(() => {
    const grupos = {};
    resumenModelos.forEach((r) => {
      const familia = familiaDeModelo(r.modelo) || "Sin familia asignada";
      if (!grupos[familia]) grupos[familia] = [];
      grupos[familia].push(r);
    });
    return grupos;
  }, [resumenModelos]);

  const gruposTipo = useMemo(() => {
    const compartidos = resumenModelos.filter((r) => esCompartido(r.modelo));
    const individuales = resumenModelos.filter((r) => !esCompartido(r.modelo));
    return { compartidos, individuales };
  }, [resumenModelos]);

  // Vista de Calidad: todos los folios del sistema, sin filtrar por modelo activo —
  // ellos necesitan ver el listado completo para hacer match contra su propio control.
  const todosFolios = useMemo(
    () => masters.map((m) => ({ ...m, estatus: getEstatus(m.fecha_creacion), estadoAprobacion: getEstadoAprobacion(m) })),
    [masters]
  );

  const colaAprobacion = useMemo(() => todosFolios.filter((f) => f.estadoAprobacion === "pendiente"), [todosFolios]);

  const todosFoliosOrdenados = useMemo(
    () => [...todosFolios].sort((a, b) => parseInt(a.folio.replace("HRN-", ""), 10) - parseInt(b.folio.replace("HRN-", ""), 10)),
    [todosFolios]
  );

  const [todosFiltro, setTodosFiltro] = useState("");

  function abrirFolioDesdeListadoGlobal(f) {
    setModeloActivo(f.modelo);
    setSelectedFolio(f.folio);
    setView("imprimir");
    setEditMode(false);
    setShowHistorial(false);
  }

  const folioEnRevision = todosFolios.find((f) => f.folio === calidadFolioActivo);

  const [notiLeidas, setNotiLeidas] = useState([]); // ids de notificaciones ya vistas por ingeniería
  const [notiAbierta, setNotiAbierta] = useState(false);

  const notificaciones = useMemo(() => {
    return todosFolios
      .filter((f) => (f.estado === "aprobado" && f.fecha_aprobacion) || (f.estado === "rechazado" && f.fecha_rechazo))
      .map((f) => {
        const fechaResolucion = f.estado === "aprobado" ? f.fecha_aprobacion : f.fecha_rechazo;
        return { ...f, fechaResolucion, id: `${f.folio}|${fechaResolucion}` };
      })
      .sort((a, b) => new Date(b.fechaResolucion) - new Date(a.fechaResolucion));
  }, [todosFolios]);

  const notiNoLeidas = notificaciones.filter((n) => !notiLeidas.includes(n.id));

  function marcarNotiLeidas() {
    setNotiLeidas((prev) => [...new Set([...prev, ...notificaciones.map((n) => n.id)])]);
  }

  function handleAprobar(folio) {
    setMasters((prev) =>
      prev.map((m) =>
        m.folio === folio
          ? { ...m, estado: "aprobado", motivo_rechazo: null, aprobado_por: QUALITY_USER_PILOT, fecha_aprobacion: new Date().toISOString() }
          : m
      )
    );
    setHistorial((prev) => ({
      ...prev,
      [folio]: [...(prev[folio] || []), { campo: "estado", anterior: "pendiente", nuevo: "aprobado por calidad", fecha: new Date().toISOString() }],
    }));
    setCalidadFolioActivo(null);
  }

  function handleRechazar(folio) {
    const motivo = window.prompt("Motivo del rechazo (obligatorio):");
    if (!motivo || !motivo.trim()) return;
    setMasters((prev) => prev.map((m) => (m.folio === folio ? { ...m, estado: "rechazado", motivo_rechazo: motivo.trim(), fecha_rechazo: new Date().toISOString() } : m)));
    setHistorial((prev) => ({
      ...prev,
      [folio]: [...(prev[folio] || []), { campo: "estado", anterior: "pendiente", nuevo: `rechazado: ${motivo.trim()}`, fecha: new Date().toISOString() }],
    }));
    setCalidadFolioActivo(null);
  }

  function handleCrearModelo() {
    const nombre = nuevoModeloInput.trim().toUpperCase();
    if (!nombre) return;
    if (modelos.includes(nombre)) {
      alert("Ese modelo ya existe en el sistema.");
      return;
    }
    setModelosNuevos((prev) => [...prev, nombre]);
    setModeloActivo(nombre);
    setNuevoModeloInput("");
    setSelectedFolios([]);
    setView("lista");
  }

  function handleEliminarModelo(modelo) {
    const folios = masters.filter((m) => m.modelo === modelo);
    const mensaje =
      folios.length === 0
        ? `¿Eliminar el modelo "${modelo}"? Todavía no tiene masters cargadas.`
        : `¿Eliminar el modelo "${modelo}"? Esto borrará permanentemente sus ${folios.length} folio(s): ${folios.map((f) => f.folio).join(", ")}. Esta acción no se puede deshacer.`;
    if (!window.confirm(mensaje)) return;
    setMasters((prev) => prev.filter((m) => m.modelo !== modelo));
    setModelosNuevos((prev) => prev.filter((m) => m !== modelo));
    setView("inicio");
  }
  const [modeloActivo, setModeloActivo] = useState(modelos[0]);

  const rows = useMemo(
    () =>
      masters
        .filter((m) => m.modelo === modeloActivo)
        .map((m) => ({ ...m, estatus: getEstatus(m.fecha_creacion) })),
    [masters, modeloActivo]
  );

  const selected = rows.find((r) => r.folio === selectedFolio);

  function openLabel(folio) {
    setSelectedFolio(folio);
    setView("imprimir");
    setEditMode(false);
    setShowHistorial(false);
  }

  function openBatchPrint() {
    setView("imprimir-lote");
  }

  function handleRenovarSeleccionadas() {
    const hoy = new Date().toISOString().slice(0, 10);
    // Elegible para renovar/reenviar si cambia la fecha O si estaba rechazada (necesita
    // volver a la cola de calidad aunque la fecha ya sea de hoy) — antes esto se bloqueaba
    // por error cuando una rechazada ya tenía fecha de hoy.
    const seleccionadas = rows.filter((r) => selectedFolios.includes(r.folio));
    if (seleccionadas.length === 0) return;
    const aRenovar = seleccionadas.filter((r) => r.fecha_creacion !== hoy || getEstadoAprobacion(r) === "rechazado");
    if (aRenovar.length === 0) {
      alert("Las seleccionadas ya están vigentes y aprobadas — nada que renovar o reenviar.");
      return;
    }
    const nuevoVencimiento = fmt(addYears(hoy, 1));
    const mensaje = `¿Renovar/reenviar a aprobación ${aRenovar.length} master(s)? Nuevo vencimiento: ${nuevoVencimiento}. Se generarán etiquetas nuevas para reimprimir y volver a firmar con calidad.\n\n${aRenovar.map((r) => r.folio).join(", ")}`;
    if (!window.confirm(mensaje)) return;

    setMasters((prev) =>
      prev.map((m) => (aRenovar.some((r) => r.folio === m.folio) ? { ...m, fecha_creacion: hoy, estado: "pendiente", motivo_rechazo: null } : m))
    );
    setHistorial((prev) => {
      const next = { ...prev };
      aRenovar.forEach((r) => {
        const cambios = [];
        if (r.fecha_creacion !== hoy) {
          cambios.push({ campo: "fecha_creacion", anterior: r.fecha_creacion, nuevo: hoy, fecha: new Date().toISOString() });
        }
        if (getEstadoAprobacion(r) !== "pendiente") {
          cambios.push({ campo: "estado", anterior: getEstadoAprobacion(r), nuevo: "reenviada a aprobación", fecha: new Date().toISOString() });
        }
        next[r.folio] = [...(next[r.folio] || []), ...cambios];
      });
      return next;
    });
    setView("imprimir-lote");
  }

  function startEdit() {
    setEditForm({
      fecha_creacion: selected.fecha_creacion,
      producido_por: selected.producido_por,
      aprobado_por: selected.aprobado_por,
    });
    setEditMode(true);
  }

  function saveEdit() {
    const cambios = [];
    ["fecha_creacion", "producido_por", "aprobado_por"].forEach((campo) => {
      if (editForm[campo] !== selected[campo]) {
        cambios.push({ campo, anterior: selected[campo], nuevo: editForm[campo], fecha: new Date().toISOString() });
      }
    });
    if (cambios.length) {
      setMasters((prev) => prev.map((m) => (m.folio === selectedFolio ? { ...m, ...editForm } : m)));
      setHistorial((prev) => ({ ...prev, [selectedFolio]: [...(prev[selectedFolio] || []), ...cambios] }));
    }
    setEditMode(false);
  }

  function handleCreate() {
    const folio = nextFolio(masters);
    const defecto = form.tipo === "OK" ? null : form.defectoCustom.trim() || form.defecto;
    const nuevo = {
      folio,
      modelo: modeloActivo,
      tipo: form.tipo,
      defecto,
      fecha_creacion: form.fecha_creacion,
      producido_por: "Operador A",
      aprobado_por: "Aprobador A",
      estado: "pendiente",
      motivo_rechazo: null,
    };
    setMasters((prev) => [...prev, nuevo]);
    openLabel(folio);
  }

  const folioHistorial = historial[selectedFolio] || [];

  return (
    <div className="app-shell" style={{ fontFamily: "'Inter', -apple-system, sans-serif", background: "#0f1115", minHeight: "600px", color: "#e5e7eb", padding: "24px" }}>
      <style>{`
        * { box-sizing: border-box; }
        button { font-family: inherit; cursor: pointer; }
        input, select { font-family: inherit; }
        @media print {
          .no-print { display: none !important; }
          body { background: #fff; }
          .app-shell { background: #fff !important; }
          .label-print-wrap { zoom: 0.58; }
          .label-grid-print { gap: 10px !important; }
          .label-grid-print > div { zoom: 0.58; }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
          }
        }
      `}</style>

      <div className="no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px", position: "relative" }}>
        <div>
          {modo === "ingenieria" && (
            <button
              onClick={() => { setNotiAbierta((v) => !v); if (!notiAbierta) marcarNotiLeidas(); }}
              style={{ position: "relative", background: "#161a22", border: "1px solid #262c38", borderRadius: "8px", padding: "8px 10px", color: "#e5e7eb", display: "flex", alignItems: "center", gap: "6px" }}
            >
              <Bell size={16} />
              {notiNoLeidas.length > 0 && (
                <span style={{ position: "absolute", top: "-4px", right: "-4px", background: "#dc2626", color: "#fff", fontSize: "10px", fontWeight: 700, borderRadius: "999px", padding: "1px 5px", lineHeight: "1.2" }}>
                  {notiNoLeidas.length}
                </span>
              )}
            </button>
          )}
          {notiAbierta && modo === "ingenieria" && (
            <div style={{ position: "absolute", top: "44px", left: 0, width: "340px", maxHeight: "360px", overflowY: "auto", background: "#161a22", border: "1px solid #262c38", borderRadius: "10px", boxShadow: "0 8px 24px rgba(0,0,0,0.4)", zIndex: 10 }}>
              <div style={{ padding: "12px 14px", borderBottom: "1px solid #262c38", fontSize: "12px", fontWeight: 700, color: "#9ca3af" }}>
                Resoluciones de calidad
              </div>
              {notificaciones.length === 0 ? (
                <div style={{ padding: "18px 14px", fontSize: "12px", color: "#6b7280" }}>Sin movimientos todavía.</div>
              ) : (
                notificaciones.slice(0, 20).map((n) => {
                  const esAprobado = n.estado === "aprobado";
                  const d = new Date(n.fechaResolucion);
                  return (
                    <button
                      key={n.id}
                      onClick={() => { setNotiAbierta(false); abrirFolioDesdeListadoGlobal(n); }}
                      style={{ display: "block", width: "100%", textAlign: "left", padding: "10px 14px", borderBottom: "1px solid #1c212b", background: "transparent", border: "none" }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontWeight: 700, color: "#fff", fontSize: "13px" }}>{n.folio}</span>
                        <span style={{ fontSize: "11px", fontWeight: 700, color: esAprobado ? "#16a34a" : "#dc2626" }}>
                          {esAprobado ? "Aprobada" : "Rechazada"}
                        </span>
                      </div>
                      <div style={{ fontSize: "11px", color: "#6b7280", marginTop: "2px" }}>{n.modelo}</div>
                      {!esAprobado && n.motivo_rechazo && (
                        <div style={{ fontSize: "11px", color: "#f87171", marginTop: "2px" }}>Motivo: {n.motivo_rechazo}</div>
                      )}
                      <div style={{ fontSize: "10px", color: "#4b5563", marginTop: "3px" }}>
                        {d.toLocaleDateString("es-MX")} {d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: "4px", background: "#161a22", padding: "4px", borderRadius: "8px", border: "1px solid #262c38" }}>
          <span style={{ fontSize: "10px", color: "#6b7280", alignSelf: "center", padding: "0 8px" }}>Vista (simula rol — pendiente login real):</span>
          {["ingenieria", "calidad"].map((m) => (
            <button
              key={m}
              onClick={() => { setModo(m); setView("inicio"); setCalidadFolioActivo(null); setNotiAbierta(false); }}
              style={{
                padding: "6px 14px", borderRadius: "6px", fontSize: "12px", fontWeight: 700, border: "none",
                background: modo === m ? "#2563eb" : "transparent",
                color: modo === m ? "#fff" : "#9ca3af",
              }}
            >
              {m === "ingenieria" ? "Ingeniería" : "Calidad"}
            </button>
          ))}
        </div>
      </div>

      {modo === "calidad" ? (
        <div>
          <div style={{ marginBottom: "20px" }}>
            <div style={{ fontSize: "11px", color: "#6b7280", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>Panel · Calidad</div>
            <h1 style={{ fontSize: "22px", fontWeight: 800, margin: "2px 0 0", color: "#fff" }}>
              {calidadFolioActivo ? folioEnRevision?.folio : "Aprobación de masters"}
            </h1>
          </div>

          {!calidadFolioActivo && (
            <>
              <div style={{ display: "flex", gap: "6px", marginBottom: "16px" }}>
                {[
                  { key: "cola", label: `Cola de aprobación (${colaAprobacion.length})` },
                  { key: "todos", label: "Todos los folios" },
                  { key: "historial", label: `Historial de resoluciones (${notificaciones.length})` },
                ].map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setCalidadTab(t.key)}
                    style={{
                      padding: "8px 14px", borderRadius: "6px", fontSize: "13px", fontWeight: 600,
                      border: calidadTab === t.key ? "1px solid #2563eb" : "1px solid #2d3340",
                      background: calidadTab === t.key ? "#1e3a8a33" : "#161a22",
                      color: calidadTab === t.key ? "#93c5fd" : "#9ca3af",
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {calidadTab === "cola" && (
                <div style={{ background: "#161a22", borderRadius: "10px", border: "1px solid #262c38", overflow: "hidden" }}>
                  {colaAprobacion.length === 0 ? (
                    <div style={{ padding: "24px", textAlign: "center", color: "#6b7280", fontSize: "13px" }}>No hay masters pendientes de aprobación.</div>
                  ) : (
                    <>
                      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1.5fr 0.6fr 1.5fr 1fr 0.8fr", padding: "10px 16px", fontSize: "11px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", borderBottom: "1px solid #262c38" }}>
                        <span>Folio</span><span>Modelo</span><span>Tipo</span><span>Defecto</span><span>Fecha</span><span></span>
                      </div>
                      {colaAprobacion.map((f) => (
                        <div key={f.folio} style={{ display: "grid", gridTemplateColumns: "1.2fr 1.5fr 0.6fr 1.5fr 1fr 0.8fr", padding: "12px 16px", fontSize: "13px", alignItems: "center", borderBottom: "1px solid #1c212b" }}>
                          <span style={{ fontWeight: 700, color: "#fff" }}>{f.folio}</span>
                          <span style={{ color: "#9ca3af" }}>{f.modelo}</span>
                          <span style={{ fontWeight: 600, color: f.tipo === "OK" ? "#4ade80" : "#f87171" }}>{f.tipo}</span>
                          <span style={{ color: "#9ca3af" }}>{f.defecto || "Apariencia"}</span>
                          <span style={{ color: "#9ca3af" }}>{fmt(new Date(f.fecha_creacion + "T00:00:00"))}</span>
                          <button
                            onClick={() => setCalidadFolioActivo(f.folio)}
                            style={{ background: "#2563eb", border: "none", color: "#fff", padding: "6px 12px", borderRadius: "6px", fontSize: "12px", fontWeight: 700, justifySelf: "start" }}
                          >
                            Revisar
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}

              {calidadTab === "todos" && (
                <TablaFolios folios={todosFoliosOrdenados} filtro={calidadFiltro} setFiltro={setCalidadFiltro} />
              )}

              {calidadTab === "historial" && (
                <div style={{ background: "#161a22", borderRadius: "10px", border: "1px solid #262c38", overflow: "hidden" }}>
                  {notificaciones.length === 0 ? (
                    <div style={{ padding: "24px", textAlign: "center", color: "#6b7280", fontSize: "13px" }}>
                      Todavía no han resuelto ninguna master — aquí quedará el registro de cada aprobación o rechazo, como evidencia.
                    </div>
                  ) : (
                    <>
                      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1.5fr 0.9fr 1.6fr 1.3fr", padding: "10px 16px", fontSize: "11px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", borderBottom: "1px solid #262c38" }}>
                        <span>Folio</span><span>Modelo</span><span>Resolución</span><span>Motivo (si aplica)</span><span>Fecha y hora</span>
                      </div>
                      {notificaciones.map((n) => {
                        const esAprobado = n.estado === "aprobado";
                        const d = new Date(n.fechaResolucion);
                        return (
                          <button
                            key={n.id}
                            onClick={() => setCalidadFolioActivo(n.folio)}
                            style={{ display: "grid", gridTemplateColumns: "1.2fr 1.5fr 0.9fr 1.6fr 1.3fr", padding: "10px 16px", fontSize: "13px", alignItems: "center", borderBottom: "1px solid #1c212b", width: "100%", textAlign: "left", background: "transparent", border: "none" }}
                          >
                            <span style={{ fontWeight: 700, color: "#fff" }}>{n.folio}</span>
                            <span style={{ color: "#9ca3af" }}>{n.modelo}</span>
                            <span style={{ fontWeight: 700, color: esAprobado ? "#16a34a" : "#dc2626" }}>{esAprobado ? "Aprobada" : "Rechazada"}</span>
                            <span style={{ color: "#9ca3af" }}>{!esAprobado && n.motivo_rechazo ? n.motivo_rechazo : "—"}</span>
                            <span style={{ color: "#6b7280", fontSize: "12px" }}>
                              {d.toLocaleDateString("es-MX")} {d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </button>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </>
          )}

          {calidadFolioActivo && folioEnRevision && (
            <div>
              <button
                onClick={() => setCalidadFolioActivo(null)}
                className="no-print"
                style={{ marginBottom: "16px", display: "flex", alignItems: "center", gap: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", padding: "8px 14px", borderRadius: "6px", fontSize: "13px", fontWeight: 600 }}
              >
                <ArrowLeft size={15} /> Volver a la cola
              </button>
              <div style={{ background: "#fff", padding: "24px", borderRadius: "6px", display: "inline-block" }}>
                <Label m={folioEnRevision} />
              </div>
              {getEstadoAprobacion(folioEnRevision) === "pendiente" ? (
                <div className="no-print" style={{ marginTop: "18px", display: "flex", gap: "10px" }}>
                  <button
                    onClick={() => handleAprobar(folioEnRevision.folio)}
                    style={{ display: "flex", alignItems: "center", gap: "8px", background: "#16a34a", border: "none", color: "#fff", padding: "12px 20px", borderRadius: "8px", fontSize: "14px", fontWeight: 700 }}
                  >
                    <CheckCircle2 size={16} /> Aprobar
                  </button>
                  <button
                    onClick={() => handleRechazar(folioEnRevision.folio)}
                    style={{ display: "flex", alignItems: "center", gap: "8px", background: "transparent", border: "1px solid #7f1d1d", color: "#f87171", padding: "12px 20px", borderRadius: "8px", fontSize: "14px", fontWeight: 700 }}
                  >
                    <X size={16} /> Rechazar
                  </button>
                </div>
              ) : (
                <div className="no-print" style={{ marginTop: "18px", fontSize: "13px", color: "#9ca3af" }}>
                  Esta master ya fue {getEstadoAprobacion(folioEnRevision) === "aprobado" ? "aprobada" : "rechazada"} — solo se muestra como consulta del historial.
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
      <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
        <div>
          <div style={{ fontSize: "11px", color: "#6b7280", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>Piloto · Área de Arnés</div>
          {view === "inicio" ? (
            <h1 style={{ fontSize: "22px", fontWeight: 800, margin: "2px 0 0", color: "#fff" }}>Modelos</h1>
          ) : view === "nuevo-modelo" ? (
            <h1 style={{ fontSize: "22px", fontWeight: 800, margin: "2px 0 0", color: "#fff" }}>Nuevo modelo</h1>
          ) : view === "lista" ? (
            <select
              value={modeloActivo}
              onChange={(e) => { setModeloActivo(e.target.value); setSelectedFolios([]); }}
              style={{
                fontSize: "22px", fontWeight: 800, margin: "2px 0 0", color: "#fff",
                background: "transparent", border: "none", cursor: "pointer", padding: 0,
              }}
            >
              {modelos.map((m) => (
                <option key={m} value={m} style={{ background: "#161a22", color: "#fff" }}>{m}</option>
              ))}
            </select>
          ) : (
            <h1 style={{ fontSize: "22px", fontWeight: 800, margin: "2px 0 0", color: "#fff" }}>{modeloActivo}</h1>
          )}
        </div>
        {view !== "inicio" && (
          <div className="no-print" style={{ display: "flex", gap: "8px" }}>
            {view === "lista" && (
              <button
                onClick={() => handleEliminarModelo(modeloActivo)}
                style={{ display: "flex", alignItems: "center", gap: "6px", background: "transparent", border: "1px solid #7f1d1d", color: "#f87171", padding: "8px 14px", borderRadius: "6px", fontSize: "13px", fontWeight: 600 }}
              >
                <Trash2 size={15} /> Eliminar modelo
              </button>
            )}
            <button
              onClick={() => setView(view === "lista" || view === "nuevo-modelo" ? "inicio" : "lista")}
              style={{ display: "flex", alignItems: "center", gap: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", padding: "8px 14px", borderRadius: "6px", fontSize: "13px", fontWeight: 600 }}
            >
              <ArrowLeft size={15} /> Volver
            </button>
          </div>
        )}
      </div>

      {view === "inicio" && (
        <>
          <div style={{ background: "#161a22", border: "1px solid #262c38", borderRadius: "10px", padding: "16px 18px", marginBottom: "18px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "10px" }}>
              <span style={{ fontWeight: 700, fontSize: "14px", color: "#fff" }}>Progreso de control</span>
              <span style={{ fontSize: "12px", color: "#6b7280" }}>{progreso.total} folios totales</span>
            </div>
            <div style={{ display: "flex", height: "10px", borderRadius: "999px", overflow: "hidden", marginBottom: "10px", background: "#0f1115" }}>
              {progreso.pctVigente > 0 && <div style={{ width: `${progreso.pctVigente}%`, background: "#16a34a" }} />}
              {progreso.pctPorVencer > 0 && <div style={{ width: `${progreso.pctPorVencer}%`, background: "#b45309" }} />}
              {progreso.pctVencida > 0 && <div style={{ width: `${progreso.pctVencida}%`, background: "#dc2626" }} />}
            </div>
            <div style={{ display: "flex", gap: "18px", flexWrap: "wrap", fontSize: "12px" }}>
              <span style={{ color: "#16a34a", fontWeight: 600 }}>● Vigentes: {progreso.vigentes} ({progreso.pctVigente}%)</span>
              <span style={{ color: "#b45309", fontWeight: 600 }}>● Por vencer: {progreso.porVencer} ({progreso.pctPorVencer}%)</span>
              <span style={{ color: "#dc2626", fontWeight: 600 }}>● Vencidas: {progreso.vencidas} ({progreso.pctVencida}%)</span>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", gap: "6px" }}>
              {[
                { key: "estatus", label: "Por estatus" },
                { key: "familia", label: "Por familia" },
                { key: "compartidos", label: "Compartidos" },
                { key: "individuales", label: "Individuales" },
                { key: "todos", label: "Todos los folios" },
              ].map((s) => (
                <button
                  key={s.key}
                  onClick={() => setSeccionInicio(s.key)}
                  style={{
                    padding: "8px 14px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: 600,
                    border: seccionInicio === s.key ? "1px solid #2563eb" : "1px solid #2d3340",
                    background: seccionInicio === s.key ? "#1e3a8a33" : "#161a22",
                    color: seccionInicio === s.key ? "#93c5fd" : "#9ca3af",
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setView("nuevo-modelo")}
              style={{ display: "flex", alignItems: "center", gap: "8px", background: "#2563eb", border: "none", color: "#fff", padding: "10px 16px", borderRadius: "8px", fontSize: "13px", fontWeight: 700 }}
            >
              <Plus size={15} /> Nuevo modelo
            </button>
          </div>

          {seccionInicio === "estatus" &&
            [
              { key: "vencida", titulo: "Vencidas" },
              { key: "por_vencer", titulo: "Por vencer" },
              { key: "vigente", titulo: "Vigentes" },
              { key: "sin_masters", titulo: "Nuevos sin masters" },
            ].map(({ key, titulo }) => {
              const grupo = resumenModelos.filter((r) => r.peor === key);
              if (grupo.length === 0) return null;
              return (
                <SeccionGrupo
                  key={key}
                  titulo={titulo}
                  colorTitulo={ESTATUS_CONFIG[key].color}
                  items={grupo}
                  onSelect={(modelo) => { setModeloActivo(modelo); setSelectedFolios([]); setView("lista"); }}
                />
              );
            })}

          {seccionInicio === "familia" &&
            Object.entries(gruposFamilia)
              .sort(([a], [b]) => (a === "Sin familia asignada" ? 1 : b === "Sin familia asignada" ? -1 : a.localeCompare(b)))
              .map(([familia, items]) => (
                <SeccionGrupo
                  key={familia}
                  titulo={`Familia ${familia}`}
                  colorTitulo={familia === "Sin familia asignada" ? "#6b7280" : "#93c5fd"}
                  items={items}
                  onSelect={(modelo) => { setModeloActivo(modelo); setSelectedFolios([]); setView("lista"); }}
                />
              ))}

          {seccionInicio === "compartidos" && (
            <SeccionGrupo
              titulo="Arneses compartidos (notación con /)"
              colorTitulo="#93c5fd"
              items={gruposTipo.compartidos}
              onSelect={(modelo) => { setModeloActivo(modelo); setSelectedFolios([]); setView("lista"); }}
              vacioMsg="No hay modelos compartidos registrados."
            />
          )}

          {seccionInicio === "individuales" && (
            <SeccionGrupo
              titulo="Arneses individuales"
              colorTitulo="#93c5fd"
              items={gruposTipo.individuales}
              onSelect={(modelo) => { setModeloActivo(modelo); setSelectedFolios([]); setView("lista"); }}
              vacioMsg="No hay modelos individuales registrados."
            />
          )}

          {seccionInicio === "todos" && (
            <>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "12px" }}>
                Los {todosFoliosOrdenados.length} folios del sistema, ordenados por número — para verificar que no hay saltos ni faltantes.
              </div>
              <TablaFolios
                folios={todosFoliosOrdenados}
                filtro={todosFiltro}
                setFiltro={setTodosFiltro}
                renderAccion={(f) => (
                  <button
                    onClick={() => abrirFolioDesdeListadoGlobal(f)}
                    style={{ background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", padding: "6px 10px", borderRadius: "6px", fontSize: "12px", display: "flex", alignItems: "center", gap: "4px", justifySelf: "start" }}
                  >
                    <Printer size={13} /> Ver
                  </button>
                )}
              />
            </>
          )}
        </>
      )}

      {view === "nuevo-modelo" && (
        <div style={{ background: "#161a22", borderRadius: "10px", border: "1px solid #262c38", padding: "20px", maxWidth: "440px" }}>
          <div style={{ fontSize: "13px", color: "#9ca3af", marginBottom: "14px" }}>
            Da de alta el nombre del modelo nuevo. Después podrás cargar sus masters (OK y cada NG) una por una, igual que con cualquier otro modelo — cada una tomará el siguiente folio consecutivo disponible.
          </div>
          <label style={{ fontSize: "12px", fontWeight: 600, color: "#9ca3af", display: "block", marginBottom: "6px" }}>Nombre del modelo</label>
          <input
            value={nuevoModeloInput}
            onChange={(e) => setNuevoModeloInput(e.target.value)}
            placeholder="Ej. HX-200"
            style={{ width: "100%", padding: "10px", borderRadius: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", marginBottom: "18px", fontSize: "13px" }}
          />
          <button
            onClick={handleCrearModelo}
            style={{ width: "100%", background: "#2563eb", border: "none", color: "#fff", padding: "12px", borderRadius: "8px", fontSize: "14px", fontWeight: 700 }}
          >
            Dar de alta modelo
          </button>
        </div>
      )}

      {view === "lista" && (
        <>
          <div style={{ display: "flex", gap: "10px", marginBottom: "16px" }}>
            {["vigente", "por_vencer", "vencida"].map((k) => {
              const count = rows.filter((r) => r.estatus === k).length;
              const cfg = ESTATUS_CONFIG[k];
              return (
                <div key={k} style={{ background: cfg.bg, border: `1px solid ${cfg.border}`, borderRadius: "8px", padding: "10px 14px", flex: 1 }}>
                  <div style={{ fontSize: "20px", fontWeight: 800, color: cfg.color }}>{count}</div>
                  <div style={{ fontSize: "11px", color: cfg.color, fontWeight: 600 }}>{cfg.label}</div>
                </div>
              );
            })}
          </div>

          <div style={{ background: "#161a22", borderRadius: "10px", border: "1px solid #262c38", overflow: "hidden" }}>
            <div style={{ display: "grid", gridTemplateColumns: "0.3fr 1.2fr 0.6fr 1.5fr 1fr 1fr 1fr 0.8fr", padding: "10px 16px", fontSize: "11px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em", borderBottom: "1px solid #262c38", alignItems: "center" }}>
              <input
                type="checkbox"
                checked={rows.length > 0 && rows.every((r) => selectedFolios.includes(r.folio))}
                onChange={() => toggleSelectAll(rows)}
                style={{ width: "15px", height: "15px", cursor: "pointer" }}
              />
              <span>Folio</span><span>Tipo</span><span>Defecto</span><span>Creación</span><span>Vence</span><span>Estatus</span><span></span>
            </div>
            {rows.map((r) => {
              const cfg = ESTATUS_CONFIG[r.estatus];
              const Icon = cfg.Icon;
              const vence = addYears(r.fecha_creacion, 1);
              return (
                <div key={r.folio} style={{ display: "grid", gridTemplateColumns: "0.3fr 1.2fr 0.6fr 1.5fr 1fr 1fr 1fr 0.8fr", padding: "12px 16px", fontSize: "13px", alignItems: "center", borderBottom: "1px solid #1c212b" }}>
                  <input
                    type="checkbox"
                    checked={selectedFolios.includes(r.folio)}
                    onChange={() => toggleSelect(r.folio)}
                    style={{ width: "15px", height: "15px", cursor: "pointer" }}
                  />
                  <span style={{ fontWeight: 700, color: "#fff", display: "flex", alignItems: "center", gap: "6px" }}>
                    {r.folio}
                    {getEstadoAprobacion(r) !== "aprobado" && (
                      <span
                        title={r.motivo_rechazo || ""}
                        style={{
                          fontSize: "10px", fontWeight: 700, padding: "1px 6px", borderRadius: "999px",
                          color: ESTADO_APROBACION_CONFIG[getEstadoAprobacion(r)].color,
                          background: ESTADO_APROBACION_CONFIG[getEstadoAprobacion(r)].bg,
                        }}
                      >
                        {getEstadoAprobacion(r) === "pendiente" ? "Pendiente" : "Rechazada"}
                      </span>
                    )}
                  </span>
                  <span style={{ fontWeight: 600, color: r.tipo === "OK" ? "#4ade80" : "#f87171" }}>{r.tipo}</span>
                  <span style={{ color: "#9ca3af" }}>{r.defecto || "Apariencia"}</span>
                  <span style={{ color: "#9ca3af" }}>{fmt(new Date(r.fecha_creacion + "T00:00:00"))}</span>
                  <span style={{ color: "#9ca3af" }}>{fmt(vence)}</span>
                  <span style={{ display: "flex", alignItems: "center", gap: "5px", color: cfg.color, fontWeight: 600 }}>
                    <Icon size={13} /> {cfg.label}
                  </span>
                  <button
                    onClick={() => openLabel(r.folio)}
                    style={{ background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", padding: "6px 10px", borderRadius: "6px", fontSize: "12px", display: "flex", alignItems: "center", gap: "4px", justifySelf: "start" }}
                  >
                    <Printer size={13} /> Ver
                  </button>
                </div>
              );
            })}
          </div>

          <div style={{ marginTop: "16px", display: "flex", gap: "10px" }}>
            <button
              onClick={() => setView("nueva")}
              style={{ display: "flex", alignItems: "center", gap: "8px", background: "#2563eb", border: "none", color: "#fff", padding: "12px 18px", borderRadius: "8px", fontSize: "14px", fontWeight: 700 }}
            >
              <Plus size={16} /> Crear master faltante
            </button>
            <button
              onClick={openBatchPrint}
              disabled={selectedFolios.length === 0}
              style={{
                display: "flex", alignItems: "center", gap: "8px",
                background: selectedFolios.length === 0 ? "#1f2430" : "#16a34a",
                border: "none", color: selectedFolios.length === 0 ? "#6b7280" : "#fff",
                padding: "12px 18px", borderRadius: "8px", fontSize: "14px", fontWeight: 700,
                cursor: selectedFolios.length === 0 ? "not-allowed" : "pointer",
              }}
            >
              <Printer size={16} /> Imprimir seleccionadas ({selectedFolios.length})
            </button>
            <button
              onClick={handleRenovarSeleccionadas}
              disabled={selectedFolios.length === 0}
              style={{
                display: "flex", alignItems: "center", gap: "8px",
                background: selectedFolios.length === 0 ? "#1f2430" : "#b45309",
                border: "none", color: selectedFolios.length === 0 ? "#6b7280" : "#fff",
                padding: "12px 18px", borderRadius: "8px", fontSize: "14px", fontWeight: 700,
                cursor: selectedFolios.length === 0 ? "not-allowed" : "pointer",
              }}
            >
              <Clock size={16} /> Renovar seleccionadas ({selectedFolios.length})
            </button>
          </div>
        </>
      )}

      {view === "imprimir" && selected && (
        <div>
          <div className="no-print" style={{ marginBottom: "14px", display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "13px", color: "#9ca3af" }}>{ESTATUS_CONFIG[selected.estatus].label}</span>
            {!editMode ? (
              <button
                onClick={startEdit}
                style={{ display: "flex", alignItems: "center", gap: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", padding: "7px 12px", borderRadius: "6px", fontSize: "12px", fontWeight: 600 }}
              >
                <Pencil size={13} /> Editar fecha / firmas
              </button>
            ) : (
              <>
                <button
                  onClick={saveEdit}
                  style={{ display: "flex", alignItems: "center", gap: "6px", background: "#2563eb", border: "none", color: "#fff", padding: "7px 12px", borderRadius: "6px", fontSize: "12px", fontWeight: 700 }}
                >
                  <Save size={13} /> Guardar cambios
                </button>
                <button
                  onClick={() => setEditMode(false)}
                  style={{ display: "flex", alignItems: "center", gap: "6px", background: "transparent", border: "1px solid #2d3340", color: "#9ca3af", padding: "7px 12px", borderRadius: "6px", fontSize: "12px" }}
                >
                  <X size={13} /> Cancelar
                </button>
              </>
            )}
            {folioHistorial.length > 0 && (
              <button
                onClick={() => setShowHistorial((s) => !s)}
                style={{ display: "flex", alignItems: "center", gap: "6px", background: "transparent", border: "1px solid #2d3340", color: "#9ca3af", padding: "7px 12px", borderRadius: "6px", fontSize: "12px" }}
              >
                <History size={13} /> Respaldo ({folioHistorial.length})
              </button>
            )}
          </div>

          {editMode && (
            <div className="no-print" style={{ background: "#161a22", border: "1px solid #262c38", borderRadius: "10px", padding: "16px", marginBottom: "16px", maxWidth: "320px" }}>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "#9ca3af", display: "block", marginBottom: "5px" }}>Fecha de creación</label>
              <input
                type="date"
                value={editForm.fecha_creacion}
                onChange={(e) => setEditForm((f) => ({ ...f, fecha_creacion: e.target.value }))}
                style={{ width: "100%", padding: "8px", borderRadius: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", marginBottom: "10px", fontSize: "13px" }}
              />
              <div style={{ fontSize: "11px", color: "#6b7280", marginBottom: "10px" }}>
                Vencimiento se recalcula automáticamente: {fmt(addYears(editForm.fecha_creacion, 1))}
              </div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "#9ca3af", display: "block", marginBottom: "5px" }}>Produced by</label>
              <input
                value={editForm.producido_por}
                onChange={(e) => setEditForm((f) => ({ ...f, producido_por: e.target.value }))}
                style={{ width: "100%", padding: "8px", borderRadius: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", marginBottom: "10px", fontSize: "13px" }}
              />
              <label style={{ fontSize: "12px", fontWeight: 600, color: "#9ca3af", display: "block", marginBottom: "5px" }}>Approved by</label>
              <input
                value={editForm.aprobado_por}
                onChange={(e) => setEditForm((f) => ({ ...f, aprobado_por: e.target.value }))}
                style={{ width: "100%", padding: "8px", borderRadius: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", fontSize: "13px" }}
              />
            </div>
          )}

          {showHistorial && (
            <div className="no-print" style={{ background: "#161a22", border: "1px solid #262c38", borderRadius: "10px", padding: "14px", marginBottom: "16px", maxWidth: "420px" }}>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#9ca3af", marginBottom: "8px" }}>Historial de cambios — {selectedFolio}</div>
              {folioHistorial.slice().reverse().map((h, i) => (
                <div key={i} style={{ fontSize: "12px", padding: "6px 0", borderTop: i > 0 ? "1px solid #1c212b" : "none" }}>
                  <span style={{ color: "#6b7280" }}>{new Date(h.fecha).toLocaleString("es-MX")}</span>{" — "}
                  <span style={{ color: "#e5e7eb" }}>{h.campo}</span>: <span style={{ color: "#f87171" }}>{h.anterior || "—"}</span> → <span style={{ color: "#4ade80" }}>{h.nuevo || "—"}</span>
                </div>
              ))}
            </div>
          )}

          <div className="label-print-wrap" style={{ background: "#fff", padding: "24px", borderRadius: "6px", display: "inline-block" }}>
            <Label m={editMode ? { ...selected, ...editForm } : selected} />
          </div>
          <div className="no-print" style={{ marginTop: "16px" }}>
            <button
              onClick={() => window.print()}
              style={{ display: "flex", alignItems: "center", gap: "8px", background: "#2563eb", border: "none", color: "#fff", padding: "12px 18px", borderRadius: "8px", fontSize: "14px", fontWeight: 700 }}
            >
              <Printer size={16} /> Imprimir etiqueta
            </button>
          </div>
        </div>
      )}

      {view === "imprimir-lote" && (
        <div>
          <div className="no-print" style={{ marginBottom: "16px", display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "13px", color: "#9ca3af" }}>{selectedFolios.length} etiquetas seleccionadas — se imprimen varias por hoja</span>
            <button
              onClick={() => window.print()}
              style={{ display: "flex", alignItems: "center", gap: "8px", background: "#2563eb", border: "none", color: "#fff", padding: "10px 16px", borderRadius: "8px", fontSize: "13px", fontWeight: 700 }}
            >
              <Printer size={15} /> Imprimir hoja
            </button>
          </div>

          <div
            className="label-grid-print"
            style={{
              background: "#fff",
              padding: "20px",
              borderRadius: "6px",
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: "16px",
              justifyItems: "center",
            }}
          >
            {rows
              .filter((r) => selectedFolios.includes(r.folio))
              .map((r) => (
                <Label key={r.folio} m={r} />
              ))}
          </div>
        </div>
      )}

      {view === "nueva" && (
        <div style={{ background: "#161a22", borderRadius: "10px", border: "1px solid #262c38", padding: "20px", maxWidth: "440px" }}>
          <div style={{ fontSize: "13px", color: "#6b7280", marginBottom: "14px" }}>
            Siguiente folio asignado: <span style={{ color: "#fff", fontWeight: 700 }}>{nextFolio(masters)}</span>
          </div>

          <label style={{ fontSize: "12px", fontWeight: 600, color: "#9ca3af", display: "block", marginBottom: "6px" }}>Tipo</label>
          <div style={{ display: "flex", gap: "8px", marginBottom: "16px" }}>
            {["OK", "NG"].map((t) => (
              <button
                key={t}
                onClick={() => setForm((f) => ({ ...f, tipo: t }))}
                style={{
                  flex: 1,
                  padding: "10px",
                  borderRadius: "6px",
                  fontWeight: 700,
                  fontSize: "13px",
                  border: form.tipo === t ? "2px solid #2563eb" : "1px solid #2d3340",
                  background: form.tipo === t ? "#1e3a8a33" : "#1f2430",
                  color: "#e5e7eb",
                }}
              >
                {t}
              </button>
            ))}
          </div>

          {form.tipo === "NG" && (
            <>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "#9ca3af", display: "block", marginBottom: "6px" }}>Defecto</label>
              <select
                value={form.defecto}
                onChange={(e) => setForm((f) => ({ ...f, defecto: e.target.value }))}
                style={{ width: "100%", padding: "10px", borderRadius: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", marginBottom: "10px", fontSize: "13px" }}
              >
                {DEFECTOS_COMUNES.map((d) => <option key={d} value={d}>{d}</option>)}
                <option value="__otro__">Otro (especificar)</option>
              </select>
              {form.defecto === "__otro__" && (
                <input
                  placeholder="Describe el defecto"
                  value={form.defectoCustom}
                  onChange={(e) => setForm((f) => ({ ...f, defectoCustom: e.target.value }))}
                  style={{ width: "100%", padding: "10px", borderRadius: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", marginBottom: "10px", fontSize: "13px" }}
                />
              )}
            </>
          )}

          <label style={{ fontSize: "12px", fontWeight: 600, color: "#9ca3af", display: "block", marginBottom: "6px" }}>Fecha de creación</label>
          <input
            type="date"
            value={form.fecha_creacion}
            onChange={(e) => setForm((f) => ({ ...f, fecha_creacion: e.target.value }))}
            style={{ width: "100%", padding: "10px", borderRadius: "6px", background: "#1f2430", border: "1px solid #2d3340", color: "#e5e7eb", marginBottom: "18px", fontSize: "13px" }}
          />

          <button
            onClick={handleCreate}
            style={{ width: "100%", background: "#2563eb", border: "none", color: "#fff", padding: "12px", borderRadius: "8px", fontSize: "14px", fontWeight: 700 }}
          >
            Generar folio y etiqueta
          </button>
        </div>
      )}
      </>
      )}
    </div>
  );
}
