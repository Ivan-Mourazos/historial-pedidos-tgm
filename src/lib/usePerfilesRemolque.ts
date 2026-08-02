"use client";

import { useEffect, useMemo, useState } from "react";
import { normalizarNumeroPedido } from "./pedido-numero";

const cache = new Map<string, string[]>();

export function usePerfilesRemolque(numerosPedido: string[], enabled = true) {
  const clave = useMemo(
    () => [...new Set(numerosPedido.map(normalizarNumeroPedido).filter(Boolean))].sort().join("|"),
    [numerosPedido],
  );
  const [recibidos, setRecibidos] = useState<Record<string, string[]>>({});
  const numeros = useMemo(() => clave ? clave.split("|") : [], [clave]);
  const perfiles = useMemo(() => Object.fromEntries(numeros.flatMap((numero) => {
    const valores = cache.get(numero) ?? recibidos[numero];
    return valores === undefined ? [] : [[numero, valores]];
  })), [numeros, recibidos]);
  const cargando = enabled && numeros.some((numero) => perfiles[numero] === undefined);

  useEffect(() => {
    if (!enabled || numeros.length === 0) return;
    const pendientes = numeros.filter((numero) => !cache.has(numero));
    if (pendientes.length === 0) return;

    const controller = new AbortController();
    void fetch("/api/excel/perfiles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ numerosPedido: pendientes }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({})) as {
          perfiles?: Record<string, string[]>;
          error?: string;
        };
        if (!response.ok) throw new Error(payload.error ?? "No se pudieron leer los perfiles.");
        const nuevos = payload.perfiles ?? {};
        for (const [numero, valores] of Object.entries(nuevos)) cache.set(numero, valores);
        setRecibidos((actuales) => ({ ...actuales, ...nuevos }));
      })
      .catch((error) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          console.warn("No se pudieron cargar los perfiles de remolque:", error);
          const vacios = Object.fromEntries(pendientes.map((numero) => [numero, []]));
          for (const numero of pendientes) cache.set(numero, []);
          setRecibidos((actuales) => ({ ...actuales, ...vacios }));
        }
      });
    return () => controller.abort();
  }, [enabled, numeros]);

  return { perfiles, cargando };
}

export function textoPerfilRemolque(
  perfiles: Record<string, string[]>,
  numeroPedido: string,
  cargando: boolean,
): string {
  const numero = normalizarNumeroPedido(numeroPedido);
  const valores = perfiles[numero];
  if (valores === undefined) return cargando ? "Leyendo…" : "—";
  return valores.length > 0 ? valores.join(" / ") : "—";
}
