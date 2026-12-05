import { useState } from "react";
import PilotoMasters from "./sections/Arnes.jsx";
import EnsambleFinal from "./sections/Ensamble.jsx";
import Bordadoras from "./sections/Bordadoras.jsx";

// Menú de secciones. Cada sección es una app independiente (folios, tabla e historial propios).
// Todas quedan montadas y solo se oculta la inactiva → al cambiar de pestaña NO se pierde el estado.
const SECCIONES = [
  { id: "arnes", label: "Arnés", Comp: PilotoMasters },
  { id: "ensamble", label: "Ensamble Final", Comp: EnsambleFinal },
  { id: "bordadoras", label: "Bordadoras", Comp: Bordadoras },
];

export default function App() {
  const [activa, setActiva] = useState("arnes");
  return (
    <div className="app-root" style={{ background: "#0f1115", minHeight: "100vh" }}>
      <style>{`@media print { .menu-secciones { display: none !important; } .app-root { background: #fff !important; min-height: 0 !important; } }`}</style>
      <div className="menu-secciones" style={{ display: "flex", gap: "6px", padding: "12px 24px 0", borderBottom: "1px solid #262c38", fontFamily: "'Inter', -apple-system, sans-serif" }}>
        {SECCIONES.map((s) => {
          const on = s.id === activa;
          const off = !s.Comp;
          return (
            <button
              key={s.id}
              disabled={off}
              onClick={() => setActiva(s.id)}
              style={{
                padding: "9px 16px",
                border: "none",
                borderBottom: on ? "2px solid #3b82f6" : "2px solid transparent",
                background: "transparent",
                color: off ? "#4b5563" : on ? "#fff" : "#9ca3af",
                fontWeight: on ? 700 : 500,
                fontSize: "14px",
                cursor: off ? "not-allowed" : "pointer",
              }}
            >
              {s.label}{off ? " (próximamente)" : ""}
            </button>
          );
        })}
      </div>
      {SECCIONES.filter((s) => s.Comp).map(({ id, Comp }) => (
        <div key={id} style={{ display: id === activa ? "block" : "none" }}>
          <Comp />
        </div>
      ))}
    </div>
  );
}
