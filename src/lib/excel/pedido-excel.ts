import { spawn } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { read as readExcel, utils as excelUtils, type WorkBook } from "xlsx";
import { getDwgRoots } from "@/lib/cad/zwcad";
import { buildClientOpenInfo, buildClientOpenUrl, type ClientOpenInfo } from "@/lib/files/client-open";
import { normalizarNumeroPedido } from "@/lib/pedido-numero";

const EXCEL_EXTENSIONS = [".xlsx", ".xlsm", ".xls", ".xlsb"];
const CACHE_TTL_MS = 30_000;
const PERFIL_CACHE_TTL_MS = 5 * 60_000;

export interface PedidoExcelFile {
  name: string;
  path: string;
}

export interface PedidoExcelOpenResult extends PedidoExcelFile, ClientOpenInfo {
  excelUrl?: string;
  openedOnServer: boolean;
}

interface FolderCacheEntry {
  expiresAt: number;
  files: PedidoExcelFile[];
}

const folderCache = new Map<string, FolderCacheEntry>();
const perfilCache = new Map<string, { expiresAt: number; perfiles: string[] }>();

function normalizarTextoExcel(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleUpperCase("es-ES");
}

function formatearPerfilRemolque(value: unknown): string | null {
  const texto = String(value ?? "").trim().replace(/\s+/g, " ");
  if (!texto) return null;
  const tipo = texto.match(/^TIPO\s*0*(\d+)$/i);
  return tipo ? `Tipo ${tipo[1].padStart(2, "0")}` : texto;
}

/**
 * En las plantillas de remolques, la etiqueta PERFIL está en la columna B y
 * su valor (TIPO 01, TIPO 02...) en la columna C. Se busca la etiqueta para
 * soportar versiones en las que cambie el número de fila, manteniendo C como
 * columna fuente exacta.
 */
export function extraerPerfilesRemolque(workbook: WorkBook): string[] {
  const perfiles = new Set<string>();
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const range = excelUtils.decode_range(sheet["!ref"] ?? "A1:C80");
    const lastRow = Math.min(range.e.r, 199);
    for (let row = 0; row <= lastRow; row += 1) {
      const etiqueta = sheet[excelUtils.encode_cell({ r: row, c: 1 })];
      if (normalizarTextoExcel(etiqueta?.v) !== "PERFIL") continue;
      const valor = sheet[excelUtils.encode_cell({ r: row, c: 2 })];
      const perfil = formatearPerfilRemolque(valor?.v ?? valor?.w);
      if (perfil) perfiles.add(perfil);
    }
  }
  return [...perfiles].sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
}

async function perfilesDeArchivo(filePath: string): Promise<string[]> {
  const now = Date.now();
  const cached = perfilCache.get(filePath);
  if (cached && cached.expiresAt > now) return cached.perfiles;
  const data = await readFile(filePath);
  const workbook = readExcel(data, { type: "buffer", cellFormula: false, cellText: true });
  const perfiles = extraerPerfilesRemolque(workbook);
  perfilCache.set(filePath, { expiresAt: now + PERFIL_CACHE_TTL_MS, perfiles });
  return perfiles;
}

function assertPedidoSeguro(numeroPedido: string): string {
  const numero = normalizarNumeroPedido(numeroPedido);
  if (!/^[A-Z0-9_-]+$/.test(numero)) {
    throw new Error("Número de pedido no válido para abrir Excel.");
  }
  return numero;
}

function getYearFolderFromPedido(numeroPedido: string): string | null {
  const match = numeroPedido.match(/^[A-Z]{2}(\d{2})/);
  return match ? `20${match[1]}` : null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function excelSuffixOrder(fileName: string, numeroPedido: string): number {
  const exact = new RegExp(`^${escapeRegExp(numeroPedido)}\\.`, "i");
  if (exact.test(fileName)) return 0;

  const match = fileName.match(new RegExp(`^${escapeRegExp(numeroPedido)}\\s*[-_]\\s*(\\d+)`, "i"));
  return match ? Number(match[1]) : 999_999;
}

function isExcelFile(fileName: string): boolean {
  return EXCEL_EXTENSIONS.includes(path.extname(fileName).toLowerCase());
}

async function getExcelFilesInFolder(folder: string): Promise<PedidoExcelFile[]> {
  const now = Date.now();
  const cached = folderCache.get(folder);
  if (cached && cached.expiresAt > now) return cached.files;

  let entries;
  try {
    entries = await readdir(folder, { withFileTypes: true });
  } catch {
    folderCache.set(folder, { expiresAt: now + CACHE_TTL_MS, files: [] });
    return [];
  }

  const files = entries
    .filter((entry) => entry.isFile() && isExcelFile(entry.name))
    .map((entry) => ({ name: entry.name, path: path.join(folder, entry.name) }));

  folderCache.set(folder, { expiresAt: now + CACHE_TTL_MS, files });
  return files;
}

function matchesPedidoExcel(fileName: string, numeroPedido: string): boolean {
  const base = escapeRegExp(numeroPedido);
  const ext = EXCEL_EXTENSIONS.map((item) => escapeRegExp(item.slice(1))).join("|");
  const pattern = new RegExp(`^${base}(?:\\s*[-_].+)?\\.(${ext})$`, "i");

  return pattern.test(fileName);
}

async function findMatchingExcelInFolder(folder: string, numeroPedido: string): Promise<PedidoExcelFile[]> {
  const files = await getExcelFilesInFolder(folder);

  return files
    .filter((file) => matchesPedidoExcel(file.name, numeroPedido))
    .sort((a, b) => {
      const suffixA = excelSuffixOrder(a.name, numeroPedido);
      const suffixB = excelSuffixOrder(b.name, numeroPedido);
      if (suffixA !== suffixB) return suffixA - suffixB;
      return a.name.localeCompare(b.name);
    });
}

export async function findExcelFilesForPedido(numeroPedido: string): Promise<PedidoExcelFile[]> {
  const numero = assertPedidoSeguro(numeroPedido);
  const roots = getDwgRoots();
  if (roots.length === 0) {
    throw new Error("Falta configurar ZWCAD_DWG_ROOTS con la carpeta de pedidos.");
  }

  const yearFolder = getYearFolderFromPedido(numero);
  const folders = roots.flatMap((root) => (
    yearFolder ? [path.join(root, yearFolder), root] : [root]
  ));

  const seen = new Set<string>();
  const files: PedidoExcelFile[] = [];
  for (const folder of folders) {
    const matches = await findMatchingExcelInFolder(folder, numero);
    for (const match of matches) {
      const key = match.path.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        files.push(match);
      }
    }
  }

  return files;
}

export async function findPerfilesRemolqueForPedido(numeroPedido: string): Promise<string[]> {
  const files = await findExcelFilesForPedido(numeroPedido);
  const perfiles = new Set<string>();
  for (const file of files) {
    try {
      for (const perfil of await perfilesDeArchivo(file.path)) perfiles.add(perfil);
    } catch (error) {
      console.warn(`[excel/perfil] No se pudo leer ${file.name}:`, error instanceof Error ? error.message : error);
    }
  }
  return [...perfiles].sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
}

async function spawnDetached(command: string, args: string[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });

    const timer = setTimeout(() => resolve(), 250);
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.unref();
  });
}

export async function openPedidoExcel(numeroPedido: string, fileName?: string): Promise<PedidoExcelOpenResult> {
  const files = await findExcelFilesForPedido(numeroPedido);
  if (files.length === 0) {
    throw new Error("No se encontró Excel para este pedido.");
  }

  const file = fileName
    ? files.find((item) => item.name === fileName)
    : files[0];

  if (!file) {
    throw new Error("El Excel seleccionado ya no está disponible.");
  }

  const clientInfo = buildClientOpenInfo(file.path, getDwgRoots());

  if (process.platform === "win32") {
    await spawnDetached("explorer.exe", [file.path]);
    return {
      ...file,
      ...clientInfo,
      excelUrl: buildClientOpenUrl("excel", clientInfo.clientPath, clientInfo.fileUrl),
      openedOnServer: true,
    };
  }

  const excelUrl = buildClientOpenUrl("excel", clientInfo.clientPath, clientInfo.fileUrl);
  if (!clientInfo.clientPath) {
    throw new Error(
      "El servidor Linux encontró el Excel, pero falta configurar ZWCAD_CLIENT_ROOTS para convertir su ruta a Windows.",
    );
  }

  return {
    ...file,
    ...clientInfo,
    excelUrl,
    openedOnServer: false,
  };
}
