// Gera site/data.json público a partir de scraper/bruto.json.
// Só sai: atualizadoEm e, por produto, { n: nome, i: foto, p: preço final em R$, r: referência, a: data do preço,
// h: posição no "em alta" do dia (só nos que estão em alta), e: data de entrada no catálogo (só nos últimos 14 dias) }.
// Antes de gravar, valida o arquivo novo contra o publicado (validarPublicacao). Se não passar, NÃO grava (o site
// segue com o anterior), avisa por WhatsApp (1 vez por dia para o mesmo problema) e sai com código 3.
// Mudança grande e esperada (ex.: loja nova, reforma do catálogo): PUBLICAR_FORCADO=1 publica mesmo assim.
import { join } from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AQUI, caminho, lerJson, gravarJson, parametrosPreco, produtoPublico, normalizar, dias, hoje, lerLojas, DIAS_RECENTE, arquivoAoVivo, comAoVivo } from "./comum.mjs";
const lerLojasOuVazio = () => { try { return lerLojas(); } catch { return []; } };
import { verificarDados } from "./privacidade.mjs";
import { alertar } from "./alerta.mjs";

export const LIMITES = {
  minItens: Number(process.env.VALIDA_MIN_ITENS || 0.9),        // novo precisa ter pelo menos 90% dos itens do anterior
  variacao: Number(process.env.VALIDA_VARIACAO || 0.4),         // item "com variação absurda": mais de 40%...
  maxVariados: Number(process.env.VALIDA_MAX_VARIADOS || 0.05), // ...em mais de 5% dos itens comparados bloqueia
  cotacaoMin: Number(process.env.VALIDA_COTACAO_MIN || 4),
  cotacaoMax: Number(process.env.VALIDA_COTACAO_MAX || 8),
};

// nomes internos que nunca podem ir ao arquivo público: lojas de origem (nome e slug) e a fonte
export function nomesInternos() {
  const n = [];
  try { for (const l of lerLojas()) n.push(l.nome, l.slug); } catch {}
  if (process.env.FONTE_NOME) n.push(process.env.FONTE_NOME);
  try { if (process.env.FONTE_URL) n.push(new URL(process.env.FONTE_URL).hostname.replace(/^www\./, "")); } catch {}
  return [...new Set(n.filter((x) => x && String(x).length >= 4))];
}

// devolve a lista de problemas (vazia = pode publicar). As mensagens não trazem nomes de loja, US$ nem custo.
export function validarPublicacao(novo, anterior, { cotacao, proibidos = [], limites = LIMITES } = {}) {
  const erros = [];
  if (!(cotacao >= limites.cotacaoMin && cotacao <= limites.cotacaoMax)) erros.push(`cotação fora da faixa (R$ ${limites.cotacaoMin} a R$ ${limites.cotacaoMax})`);
  erros.push(...verificarDados(JSON.stringify(novo), proibidos));
  const ant = anterior?.produtos || [];
  if (ant.length >= 20) {
    const n = novo.produtos.length;
    if (n < ant.length * limites.minItens) erros.push(`itens caíram de ${ant.length} para ${n} (mínimo: ${Math.round(limites.minItens * 100)}% do anterior)`);
    // variação de preço: compara pelo nome; desconta a variação geral (cotação) usando a mediana das razões
    const antPorNome = new Map();
    for (const p of ant) if (!antPorNome.has(p.n) && p.p > 0) antPorNome.set(p.n, p.p);
    const razoes = [];
    for (const p of novo.produtos) { const a = antPorNome.get(p.n); if (a && p.p > 0) razoes.push(p.p / a); }
    if (razoes.length >= 20) {
      const ord = [...razoes].sort((a, b) => a - b), med = ord[Math.floor(ord.length / 2)];
      const variados = razoes.filter((r) => Math.abs(r / med - 1) > limites.variacao).length;
      if (variados > razoes.length * limites.maxVariados) {
        erros.push(`${variados} de ${razoes.length} itens com preço variando mais de ${Math.round(limites.variacao * 100)}% (limite: ${Math.round(limites.maxVariados * 100)}% dos itens)`);
      }
    }
  }
  return erros;
}

export async function publicar({ saida = process.env.SAIDA || join(AQUI, "..", "site", "data.json"), log = console.log } = {}) {
  // site "segurado" (voltar.sh dados ...): não publica até liberar (voltar.sh liberar)
  const segurar = process.env.SEGURAR_SITE || "/dados/segurar_site";
  if (existsSync(segurar)) {
    log(`Publicação segurada (${segurar} existe): o site continua com a versão restaurada. Para liberar: voltar.sh liberar`);
    return { ok: true, segurado: true, erros: [], itens: 0 };
  }
  const bruto = lerJson(caminho("bruto.json"));
  const preco = parametrosPreco();
  const cotacao = preco.cotacaoFixa || bruto.cotacao;
  if (!cotacao) throw new Error("sem cotação (nem lida, nem COTACAO_FIXA)");
  // "em alta" vale por até 2 dias (se a coleta falhar um dia, a vitrine não some)
  const alta = bruto.alta && dias(bruto.alta.dia, hoje()) <= 2 ? bruto.alta.itens : [];
  const porId = new Map(alta.map((x, i) => [String(x.id), i + 1]));
  const porNome = new Map(alta.map((x, i) => [x.n, i + 1]));
  // última varredura de cada loja: anúncio não visto nela saiu do ar e passa a vez para a próxima loja da ordem
  const ctx = { varredura: lerJson(caminho("estado.json"), {}).varredura || {}, lojas: lerLojasOuVazio(), dia: hoje() };
  // preço conferido ao vivo (item posto no orçamento) vale sobre o da coleta do mesmo dia ou anterior
  const vivo = lerJson(arquivoAoVivo(), {});
  const produtos = bruto.produtos.map((p) => {
    const pub = produtoPublico(comAoVivo(p, vivo), cotacao, preco, ctx);
    if (!pub) return null;
    const h = porId.get(String(p.id)) || porNome.get(normalizar(p.n));
    if (h) pub.h = h;
    // e: data em que entrou no catálogo, só nos recentes (vitrine "Novidades" usa 7 dias)
    if (p.e && dias(p.e, hoje()) <= 14) pub.e = p.e;
    return pub;
  }).filter(Boolean);
  const novo = { atualizadoEm: new Date().toISOString(), produtos };

  let anterior = null;
  try { if (existsSync(saida)) anterior = JSON.parse(readFileSync(saida, "utf8")); } catch {}
  const erros = validarPublicacao(novo, anterior, { cotacao, proibidos: nomesInternos() });
  if (erros.length && process.env.PUBLICAR_FORCADO !== "1") {
    for (const e of erros) log(`::warning::Publicação bloqueada pela validação: ${e}`);
    log(`Publicação bloqueada: o site continua com o data.json anterior (${anterior?.produtos?.length ?? 0} itens).`);
    await avisarUmaVez(`A publicação de preços foi BLOQUEADA pela validação e o site continua com os dados anteriores.\nMotivo: ${erros.join("; ")}.\nVeja docs/OPERACAO.md (alerta "publicação bloqueada").`, log);
    return { ok: false, erros, itens: produtos.length };
  }
  if (erros.length) log(`::warning::PUBLICAR_FORCADO=1: publicando apesar de: ${erros.join("; ")}`);
  gravarJson(saida, novo);
  log(`Publicado: ${produtos.length} itens em ${saida} (${produtos.filter((p) => p.h).length} em alta)`);
  // o resumo diário (coletar.sh) lê esta linha
  log(`Itens com mais de ${DIAS_RECENTE} dias: ${produtos.filter((p) => dias(p.a, hoje()) > DIAS_RECENTE).length}`);
  return { ok: true, erros: [], itens: produtos.length };
}

// mesmo problema avisa no máximo 1 vez por dia (a cotação republica a cada 3 h)
async function avisarUmaVez(texto, log) {
  const arq = caminho("aviso-validacao.json");
  const ult = lerJson(arq, {});
  const chave = texto.replace(/\d+/g, "#");
  if (ult.dia === hoje() && ult.chave === chave) { log("(aviso da validação já enviado hoje)"); return; }
  // só marca como avisado se o WhatsApp aceitou (se falhou, tenta de novo na próxima publicação)
  if (await alertar(texto)) gravarJson(arq, { dia: hoje(), chave });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  publicar().then((r) => { if (!r.ok) process.exitCode = 3; }).catch((e) => { console.error("ERRO:", e.message); process.exitCode = 1; });
}
