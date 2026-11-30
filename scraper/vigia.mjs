// Vigia de hora em hora (cron da VPS). Avisa por WhatsApp (número já configurado em alerta.mjs) quando:
//  1. o site sai do ar (2 verificações seguidas falhando) e quando volta;
//  2. a publicação falha: workflow "Atualizar catálogo" com erro, ou o site ficou para trás do data.json da main;
//  3. o CI da main falha, com destaque para a checagem de privacidade (nesse caso o site NÃO publica o commit).
// Cada problema avisa uma vez (guarda o que já avisou em VIGIA_ESTADO). Só lê: não muda nada no site nem no GitHub.
//   node scraper/vigia.mjs
import { fileURLToPath } from "node:url";
import { lerJson, gravarJson, caminho } from "./comum.mjs";
import { alertar } from "./alerta.mjs";

const SITE = (process.env.VIGIA_SITE || "https://rb-atacado.github.io/").replace(/\/?$/, "/");
const REPO = process.env.VIGIA_REPO || "RB-Atacado/RB-Atacado.github.io";
const API = (process.env.VIGIA_API || "https://api.github.com").replace(/\/$/, "");
const RAW = (process.env.VIGIA_RAW || `https://raw.githubusercontent.com/${REPO}/main`).replace(/\/$/, "");
const ESTADO = process.env.VIGIA_ESTADO || caminho("vigia-estado.json");
const ATRASO_MIN = Number(process.env.VIGIA_ATRASO_MIN || 90); // site atrás da main há mais que isso: publicação falhou

const pegar = async (url, json = true) => {
  const r = await fetch(url, { headers: { "user-agent": "catalogo-vigia", accept: json ? "application/json" : "*/*" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return json ? r.json() : r.text();
};

export async function vigiar({ log = console.log, avisar = alertar } = {}) {
  const e = lerJson(ESTADO, {});
  e.vistos ||= [];
  const avisos = [];

  // 1. site no ar: página e data.json com itens
  let site = null;
  try {
    const html = await pegar(`${SITE}?vigia=${Date.now()}`, false);
    if (!/<html/i.test(html)) throw new Error("página sem HTML");
    site = await pegar(`${SITE}data.json?vigia=${Date.now()}`);
    if (!Array.isArray(site.produtos) || !site.produtos.length) throw new Error("data.json sem itens");
    if (e.foraDoAr >= 2) avisos.push("✅ O site voltou ao ar.");
    e.foraDoAr = 0;
    log(`site no ar: ${site.produtos.length} itens, atualizado em ${site.atualizadoEm}`);
  } catch (err) {
    e.foraDoAr = (e.foraDoAr || 0) + 1;
    log(`site com problema (${e.foraDoAr}ª vez seguida): ${err.message}`);
    if (e.foraDoAr === 2) avisos.push(`O site está FORA DO AR ou com erro (${err.message}) há 2 verificações seguidas: ${SITE}\nVeja docs/OPERACAO.md (alerta "site fora do ar").`);
  }

  // 2 e 3. workflows da main que terminaram com erro (cada execução avisa uma vez)
  let emAndamento = false;
  try {
    const { workflow_runs: runs = [] } = await pegar(`${API}/repos/${REPO}/actions/runs?branch=main&per_page=20`);
    emAndamento = runs.some((r) => r.status !== "completed");
    const primeiraVez = !e.iniciado;
    for (const r of runs) {
      if (r.status !== "completed" || e.vistos.includes(r.id)) continue;
      e.vistos.push(r.id);
      if (primeiraVez || !["failure", "timed_out", "startup_failure"].includes(r.conclusion)) continue;
      if (r.name === "CI") {
        let falhos = [];
        try { falhos = ((await pegar(`${API}/repos/${REPO}/actions/runs/${r.id}/jobs`)).jobs || []).filter((j) => j.conclusion === "failure").map((j) => j.name); } catch {}
        const priv = falhos.some((n) => /privacidade/i.test(n));
        avisos.push(`${priv ? "A CHECAGEM DE PRIVACIDADE falhou" : "O CI falhou"} no commit ${r.head_sha.slice(0, 7)} da main${falhos.length ? ` (${falhos.join(", ")})` : ""}. O site NÃO foi publicado com esse commit e segue com a versão anterior.\n${r.html_url}\nVeja docs/OPERACAO.md (alerta "CI falhou").`);
      } else if (r.name === "Atualizar catálogo") {
        avisos.push(`A PUBLICAÇÃO do site falhou (commit ${r.head_sha.slice(0, 7)}). O site segue com a versão anterior.\n${r.html_url}\nVeja docs/OPERACAO.md (alerta "publicação falhou").`);
      }
    }
    e.vistos = e.vistos.slice(-200);
    e.iniciado = true;
  } catch (err) { log(`não consegui ler os workflows do GitHub: ${err.message}`); }

  // 2. site atrás da main: dados enviados pela VPS que não chegaram ao site
  try {
    if (site && !emAndamento) {
      const main = await pegar(`${RAW}/site/data.json?vigia=${Date.now()}`);
      const atraso = (Date.parse(main.atualizadoEm) - Date.parse(site.atualizadoEm)) / 60000;
      if (atraso > ATRASO_MIN) {
        // se o motivo já foi avisado (CI ou publicação com erro), não avisa o atraso de novo
        if (e.atrasoAvisado !== main.atualizadoEm && avisos.length) e.atrasoAvisado = main.atualizadoEm;
        if (e.atrasoAvisado !== main.atualizadoEm) {
          avisos.push(`Os preços enviados pela VPS (${main.atualizadoEm.slice(0, 16).replace("T", " ")} UTC) não chegaram ao site, que está com os de ${site.atualizadoEm.slice(0, 16).replace("T", " ")} UTC.\nVeja docs/OPERACAO.md (alerta "publicação falhou").`);
          e.atrasoAvisado = main.atualizadoEm;
        }
      } else e.atrasoAvisado = null;
      log(`site x main: ${Math.round(atraso)} min de diferença`);
    }
  } catch (err) { log(`não consegui comparar com a main: ${err.message}`); }

  for (const a of avisos) { log(`aviso: ${a.split("\n")[0]}`); await avisar(a); }
  gravarJson(ESTADO, e);
  return avisos;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  vigiar().catch((err) => { console.error("ERRO:", err.message); process.exitCode = 1; });
}
