"use client";

import { useEffect, useState } from "react";
import { AbrirExcelButton } from "@/components/AbrirExcelButton";
import { AbrirZwcadButton } from "@/components/AbrirZwcadButton";
import {
  Banner,
  Button,
  PageTitle,
  inputClass,
  modalOverlayClass,
  modalPanelClass,
} from "@/components/ui";
import { dbService } from "@/lib/db/db-service";
import { formatFecha, formatNombreEmpresa, resumenMedidas } from "@/lib/display";
import type { Cliente, PedidoConRelaciones } from "@/lib/types";

interface ClienteConPedidos extends Cliente {
  pedidos: PedidoConRelaciones[];
  expandido: boolean;
}

const tagClass = {
  REMOLQUES: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
  PUERTAS:   "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
};

function lineasIndicaciones(value: string | null | undefined): string[] {
  return (value ?? "")
    .split(/\r?\n/)
    .map((linea) => linea.trim())
    .filter(Boolean);
}

export default function ClientesPage() {
  const [clientes, setClientes] = useState<ClienteConPedidos[]>([]);
  const [pedidos, setPedidos] = useState<PedidoConRelaciones[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [verComentario, setVerComentario] = useState<PedidoConRelaciones | null>(null);
  const [editandoIndicaciones, setEditandoIndicaciones] = useState<ClienteConPedidos | null>(null);
  const [textoIndicaciones, setTextoIndicaciones] = useState("");
  const [guardandoIndicaciones, setGuardandoIndicaciones] = useState(false);

  useEffect(() => {
    if (!verComentario) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVerComentario(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [verComentario]);

  useEffect(() => {
    Promise.all([dbService.getClientes(), dbService.getPedidos()])
      .then(([cl, pe]) => {
        setPedidos(pe);
        setClientes(
          cl.map((c) => ({
            ...c,
            pedidos: pe
              .filter((p) => p.cliente_id === c.id)
              .sort((a, b) => a.numero_pedido.localeCompare(b.numero_pedido)),
            expandido: false,
          })).sort((a, b) => a.nombre.localeCompare(b.nombre)),
        );
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Error"))
      .finally(() => setCargando(false));
  }, []);

  const clientesFiltrados = clientes.filter((c) => {
    const query = busqueda.toLowerCase().trim();
    return c.nombre.toLowerCase().includes(query)
      || (c.codigo_cliente ?? "").toLowerCase().includes(query)
      || (c.indicaciones ?? "").toLowerCase().includes(query);
  });

  function toggle(id: string) {
    setClientes((prev) =>
      prev.map((c) => (c.id === id ? { ...c, expandido: !c.expandido } : c)),
    );
  }

  function abrirIndicaciones(cliente: ClienteConPedidos) {
    setEditandoIndicaciones(cliente);
    setTextoIndicaciones(cliente.indicaciones ?? "");
  }

  async function guardarIndicaciones() {
    if (!editandoIndicaciones || guardandoIndicaciones) return;
    setGuardandoIndicaciones(true);
    setError(null);
    try {
      const actualizado = await dbService.updateClienteIndicaciones(
        editandoIndicaciones.id,
        lineasIndicaciones(textoIndicaciones).join("\n"),
      );
      setClientes((prev) => prev.map((cliente) => (
        cliente.id === actualizado.id
          ? { ...cliente, indicaciones: actualizado.indicaciones }
          : cliente
      )));
      setEditandoIndicaciones(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron guardar las indicaciones.");
    } finally {
      setGuardandoIndicaciones(false);
    }
  }

  return (
    <div>
      <PageTitle
        title="Clientes"
        subtitle={`${clientesFiltrados.length} clientes · ${pedidos.length} pedidos en total`}
      />

      {error && <div className="mb-4"><Banner tone="warning">{error}</Banner></div>}

      <div className="mb-4">
        <input
          className={`${inputClass} max-w-xs`}
          placeholder="Buscar por código, nombre o indicación…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      {cargando ? (
        <p className="text-sm text-app-muted">Cargando…</p>
      ) : (
        <div className="grid gap-1.5">
          {clientesFiltrados.map((c) => (
            <div
              key={c.id}
              className="overflow-hidden rounded-[18px] border border-white/10 bg-surface/80 shadow-sm ring-1 ring-black/5 backdrop-blur-xl dark:bg-slate-950/50 dark:ring-white/10"
              style={{ boxShadow: "var(--shadow-sm)" }}
            >
              {/* Cabecera */}
              <div className="flex items-stretch">
                <button
                  className="flex min-w-0 flex-1 items-center justify-between px-3 py-2.5 text-left transition-colors hover:bg-surface-2/70"
                  onClick={() => toggle(c.id)}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="truncate font-medium text-app-text">{formatNombreEmpresa(c.nombre)}</span>
                    {c.codigo_cliente && <span className="shrink-0 font-mono text-xs font-semibold text-brand">{c.codigo_cliente}</span>}
                    {c.indicaciones && (
                      <span className="shrink-0 rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                        {lineasIndicaciones(c.indicaciones).length}{" "}
                        {lineasIndicaciones(c.indicaciones).length === 1 ? "indicación" : "indicaciones"}
                      </span>
                    )}
                    {!c.activo && (
                      <span className="rounded-full border border-[var(--border-strong)] px-2 py-0.5 text-xs text-app-muted">
                        Inactivo
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3 pl-3">
                    <span className="text-sm text-app-muted">
                      {c.pedidos.length}{" "}
                      {c.pedidos.length === 1 ? "pedido" : "pedidos"}
                    </span>
                    <span
                      className={`text-xs text-app-muted transition-transform duration-200 ${
                        c.expandido ? "rotate-180" : ""
                      }`}
                    >
                      ▼
                    </span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => abrirIndicaciones(c)}
                  className="m-1.5 ml-0 inline-flex h-8 shrink-0 items-center rounded-[10px] border border-sky-400/20 bg-sky-400/10 px-2.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-400/20 dark:text-sky-300"
                  title={`Editar indicaciones habituales de ${formatNombreEmpresa(c.nombre)}`}
                >
                  Indicaciones
                </button>
              </div>

              {c.indicaciones && (
                <div className="border-t border-sky-400/15 bg-sky-400/5 px-3 py-2 text-sm text-app-text">
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                    Indicaciones habituales
                  </p>
                  <ul className="list-disc space-y-0.5 pl-5">
                    {lineasIndicaciones(c.indicaciones).map((indicacion, index) => (
                      <li key={`${index}-${indicacion}`} className="leading-5">{indicacion}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Pedidos expandidos */}
              {c.expandido && c.pedidos.length > 0 && (
                <div className="overflow-x-auto border-t border-[var(--border)]">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-surface-2/55">
                        {["Nº PEDIDO", "FAMILIA", "MEDIDAS", "FECHA", "ARCHIVOS"].map((h) => (
                          <th
                            key={h}
                            className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-app-muted"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {c.pedidos.map((p, i) => {
                        const tag = tagClass[(p.familia?.nombre as keyof typeof tagClass)] ?? tagClass.REMOLQUES;
                        const esRemolque = p.familia?.nombre === "REMOLQUES";
                        return (
                          <tr
                            key={p.id}
                            className={`transition-colors hover:bg-surface-2/70 ${
                              i < c.pedidos.length - 1 ? "border-b border-[var(--border)]" : ""
                            }`}
                          >
                            <td className="px-3 py-2 font-mono font-semibold text-app-text">
                              {p.numero_pedido}
                            </td>
                            <td className="px-3 py-2">
                              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tag}`}>
                                {p.familia?.nombre ?? "—"}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-app-text">
                              {resumenMedidas(p, p.familia?.nombre ?? "")}
                            </td>
                            <td className="px-3 py-2 text-app-muted">{formatFecha(p.fecha)}</td>
                            <td className="w-[132px] px-3 py-2">
                              <div className="flex h-8 items-center gap-1.5">
                                {esRemolque && (
                                  <AbrirExcelButton
                                    numeroPedido={p.numero_pedido}
                                    familiaNombre={p.familia?.nombre ?? ""}
                                    compact
                                  />
                                )}
                                <AbrirZwcadButton
                                  numeroPedido={p.numero_pedido}
                                  compact
                                />
                                {p.observaciones && (
                                  <button
                                    onClick={() => setVerComentario(p)}
                                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-surface-2/70 text-xs font-semibold text-app-muted shadow-sm ring-1 ring-black/5 transition-colors hover:bg-[var(--border)] hover:text-app-text dark:ring-white/10"
                                    title="Ver comentario"
                                    aria-label={`Ver comentario de ${p.numero_pedido}`}
                                  >
                                    <span aria-hidden="true">💬</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {c.expandido && c.pedidos.length === 0 && (
                <p className="border-t border-[var(--border)] px-3 py-2.5 text-sm text-app-muted">
                  Sin pedidos registrados.
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal ver comentario */}
      {verComentario && (
        <div
          className={`${modalOverlayClass} flex items-center justify-center`}
          onClick={() => setVerComentario(null)}
        >
          <div
            aria-labelledby="cliente-comentario-title"
            aria-modal="true"
            className={`${modalPanelClass} max-w-[460px] p-4`}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 id="cliente-comentario-title" className="text-[15px] font-semibold tracking-tight text-app-text">Comentario</h2>
                <p className="mt-0.5 font-mono text-xs text-app-muted">
                  {verComentario.numero_pedido}
                </p>
              </div>
              <button
                type="button"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-app-muted transition-colors hover:bg-[var(--border)] hover:text-app-text"
                onClick={() => setVerComentario(null)}
                aria-label="Cerrar"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <p className="max-h-[55vh] overflow-y-auto whitespace-pre-wrap break-words rounded-[12px] border border-[var(--border)] bg-surface-2/45 p-3 text-sm leading-6 text-app-text">
              {verComentario.observaciones}
            </p>
          </div>
        </div>
      )}

      {editandoIndicaciones && (
        <div
          className={`${modalOverlayClass} flex items-center justify-center`}
          onClick={() => !guardandoIndicaciones && setEditandoIndicaciones(null)}
        >
          <div
            aria-labelledby="cliente-indicaciones-title"
            aria-modal="true"
            className={`${modalPanelClass} max-w-[540px] p-4`}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <h2 id="cliente-indicaciones-title" className="text-[15px] font-semibold tracking-tight text-app-text">
              Indicaciones habituales
            </h2>
            <p className="mt-1 text-xs leading-5 text-app-muted">
              {formatNombreEmpresa(editandoIndicaciones.nombre)} · Son una guía general; comprueba siempre los datos concretos de cada pedido.
            </p>
            <p className="mt-2 text-xs font-medium text-sky-700 dark:text-sky-300">
              Escribe una indicación por línea.
            </p>
            <textarea
              autoFocus
              className={`${inputClass} mt-3 min-h-32 resize-y`}
              value={textoIndicaciones}
              onChange={(event) => setTextoIndicaciones(event.target.value)}
              placeholder={"Radio 10\nOllaos repartidos\nMandar goma suelta"}
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" disabled={guardandoIndicaciones} onClick={() => setEditandoIndicaciones(null)}>
                Cancelar
              </Button>
              <Button disabled={guardandoIndicaciones} onClick={() => void guardarIndicaciones()}>
                {guardandoIndicaciones ? "Guardando…" : "Guardar"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
