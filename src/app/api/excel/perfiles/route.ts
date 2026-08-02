import { NextResponse } from "next/server";
import { findPerfilesRemolqueForPedido } from "@/lib/excel/pedido-excel";
import { normalizarNumeroPedido } from "@/lib/pedido-numero";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PEDIDOS = 100;
const CONCURRENCIA = 4;

export async function POST(req: Request) {
  let body: { numerosPedido?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  if (!Array.isArray(body.numerosPedido)) {
    return NextResponse.json({ error: "Falta la lista de pedidos." }, { status: 400 });
  }
  const numeros = [...new Set(body.numerosPedido
    .filter((value): value is string => typeof value === "string")
    .map(normalizarNumeroPedido)
    .filter(Boolean))].slice(0, MAX_PEDIDOS);
  const perfiles: Record<string, string[]> = {};
  let siguiente = 0;

  async function worker() {
    while (siguiente < numeros.length) {
      const numero = numeros[siguiente];
      siguiente += 1;
      try {
        perfiles[numero] = await findPerfilesRemolqueForPedido(numero);
      } catch (error) {
        console.warn(`[api/excel/perfiles] ${numero}:`, error instanceof Error ? error.message : error);
        perfiles[numero] = [];
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCIA, numeros.length) }, worker));
  return NextResponse.json({ perfiles });
}
