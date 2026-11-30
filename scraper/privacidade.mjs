// Verificação de privacidade dos arquivos públicos do site (o que o cliente baixa).
// data.json: só os campos permitidos, nos formatos esperados, e nenhum texto interno (US$, margem, custo, cotação).
// Todos os arquivos de site/: nenhum nome interno (lojas de origem, nome da fonte), vindos de PROIBIDOS
// (lista separada por vírgula, guardada como segredo no GitHub e lida de lojas.json na VPS; nunca versionada).
//   node scraper/privacidade.mjs [pasta do site]      -> sai com erro se achar algo
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CAMPOS = { n: "string", i: "foto", p: "preço", r: "ref", a: "data", h: "posição", e: "data de entrada" };
const OBRIGATORIOS = ["n", "i", "p", "r", "a"];
const INTERNO = /US\$|\busd\b|\bmargem\b|\bcusto\b|\bcota[cç][aã]o\b|\bacrescimo\b/i;

const sem = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const listaProibidos = (txt = process.env.PROIBIDOS || "") =>
  [...new Set(String(txt).split(",").map((x) => x.trim()).filter((x) => x.length >= 4))];
// palavra inteira, sem diferenciar maiúsculas e acentos
const achaNome = (texto, nomes) => {
  const t = sem(texto);
  return nomes.filter((n) => new RegExp(`(^|[^a-z0-9])${sem(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(t));
};

// devolve a lista de problemas do data.json (vazia = ok); não inclui valores internos na mensagem
export function verificarDados(txt, proibidos = []) {
  const erros = [];
  let d;
  try { d = JSON.parse(txt); } catch { return ["data.json não é um JSON válido"]; }
  const extras = Object.keys(d).filter((k) => !["atualizadoEm", "produtos"].includes(k));
  if (extras.length) erros.push(`data.json tem campos fora do permitido no topo: ${extras.join(", ")}`);
  if (!Array.isArray(d.produtos)) return [...erros, "data.json sem a lista de produtos"];
  const ruins = {};
  const conta = (motivo, i) => { (ruins[motivo] ||= []).push(i); };
  d.produtos.forEach((p, i) => {
    for (const k of Object.keys(p)) if (!(k in CAMPOS)) conta(`campo "${k}" fora do permitido`, i);
    for (const k of OBRIGATORIOS) if (!(k in p)) conta(`sem o campo "${k}"`, i);
    if (typeof p.n !== "string" || !p.n.trim()) conta("nome vazio", i);
    if (!(p.i === null || (typeof p.i === "string" && /^https:\/\//.test(p.i)))) conta("foto em formato inesperado", i);
    if (!(Number.isInteger(p.p) && p.p > 0)) conta("preço zerado, vazio ou não inteiro", i);
    if (!(typeof p.r === "string" && /^\d-[\w.-]+(,\d-[\w.-]+)*$/.test(p.r))) conta("referência em formato inesperado", i);
    if (!(typeof p.a === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.a))) conta("data em formato inesperado", i);
    if ("h" in p && !(Number.isInteger(p.h) && p.h > 0)) conta("posição em formato inesperado", i);
    if ("e" in p && !(typeof p.e === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.e))) conta("data de entrada em formato inesperado", i);
    if (typeof p.n === "string" && INTERNO.test(p.n)) conta("texto interno no nome (US$, margem, custo ou cotação)", i);
  });
  for (const [m, l] of Object.entries(ruins)) erros.push(`${l.length} item(ns) com ${m} (ex.: posição ${l.slice(0, 3).join(", ")})`);
  if (INTERNO.test(txt.replace(/"i":"[^"]*"/g, ""))) erros.push("data.json contém texto interno (US$, margem, custo ou cotação)");
  const nomes = achaNome(txt.replace(/"i":"[^"]*"/g, ""), proibidos);
  if (nomes.length) erros.push(`data.json contém ${nomes.length} nome(s) interno(s) (loja de origem ou fonte)`);
  return erros;
}

// todos os arquivos de texto do site: nenhum nome interno
export function verificarSite(pasta, proibidos = listaProibidos()) {
  const erros = [];
  for (const f of readdirSync(pasta)) {
    if (!/\.(html|json|js|css|txt|xml|webmanifest)$/i.test(f)) continue;
    const txt = readFileSync(join(pasta, f), "utf8");
    if (f === "data.json") erros.push(...verificarDados(txt, proibidos));
    else {
      const nomes = achaNome(txt, proibidos);
      if (nomes.length) erros.push(`${f} contém ${nomes.length} nome(s) interno(s) (loja de origem ou fonte)`);
    }
  }
  return erros;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const pasta = process.argv[2] || "site";
  const proibidos = listaProibidos();
  if (!proibidos.length) console.log("::warning::PROIBIDOS não definido: conferi só o formato e os textos internos, não os nomes das lojas.");
  const erros = verificarSite(pasta, proibidos);
  if (erros.length) {
    for (const e of erros) console.log(`::error::${e}`);
    console.log(`PRIVACIDADE FALHOU (${erros.length} problema(s))`);
    process.exitCode = 1;
  } else console.log(`privacidade ok (${proibidos.length} nomes internos conferidos)`);
}
