# Operação do catálogo

Guia curto para publicar, testar, voltar atrás e responder aos alertas.
Site oficial: https://rb-atacado.github.io/ · Teste: https://rb-atacado.github.io/teste/

## Como funciona

- **Preços:** a VPS coleta toda noite (00h17 até no máximo 06h45) e atualiza a cotação a cada 3 h. Antes de publicar, ela **valida** os dados novos. Se passarem, envia o `site/data.json` para a `main`.
- **Código** (páginas, coletor, servidor): muda só por **branch + pull request**. A `main` é protegida: não aceita push direto nem push forçado, e só aceita PR com o CI aprovado. A única exceção é a VPS, que pode enviar os arquivos de dados.
- **CI** (Actions → CI): roda em todo PR e em todo push. São 4 verificações: testes, privacidade do site, commits da VPS só com dados e vazamento de segredos.
- **Publicação** (Actions → Atualizar catálogo): só roda depois que o CI aprova o commit da `main`. O site atualiza uns 3 min depois do envio.

## Como publicar uma mudança de código

1. Criar uma branch, fazer a mudança e abrir um PR para a `main`.
2. Esperar as 4 verificações ficarem verdes no PR.
3. Testar no endereço de teste (próxima seção).
4. Clicar em **Merge pull request**. O site é publicado sozinho em uns 3 min.
5. Se estiver tudo bem, marcar a versão como estável: `git tag -a estavel-AAAA-MM-DD -m "o que mudou"` e depois `git push origin estavel-AAAA-MM-DD`.

Evite fazer o merge entre 00h17 e 07h, enquanto a coleta roda.

## Como testar antes de ir ao ar

1. Abrir https://github.com/RB-Atacado/teste/actions/workflows/homologar.yml
2. Clicar em **Run workflow**, digitar o nome da branch (vazio = `main`) e clicar em **Run workflow**.
3. Em uns 2 min, abrir https://rb-atacado.github.io/teste/
   - A etiqueta vermelha "TESTE" no canto mostra qual branch está sendo exibida.
   - Os dados são de exemplo.
   - A busca ao vivo, a ficha, a conferência de preço e o link de revenda ficam desligados.
   - Pedidos enviados pelo teste chegam no WhatsApp de sempre.

Teste local do código: `npm test`. O teste do layout no celular é `npm run testar:celular`.

## Como voltar atrás

**Páginas do site com problema** (layout, botão quebrado):
1. Abrir **Actions → Atualizar catálogo → Run workflow**.
2. No campo **versao**, digitar a última tag boa (por exemplo `estavel-2026-11-30`) e clicar em **Run workflow**.
3. Em uns 2 min, o site volta para as páginas dessa versão, com os preços atuais.

Essa volta é temporária: o próximo envio à `main` publica a `main` de novo. Para manter, desfaça a mudança com um PR. O botão **Revert** no PR que causou o problema faz isso.

**Preços errados no site:** no terminal da VPS, dentro de `~/catalogo-perfumes`:
```
./voltar.sh lista               # dias guardados (últimos 14), com o número de itens
./voltar.sh dados 2026-11-28    # publica os preços desse dia e SEGURA a publicação
./voltar.sh liberar             # quando o problema estiver resolvido: volta a publicar normalmente
```
Enquanto a publicação estiver segurada, a coleta continua rodando, mas não troca os preços do site. O resumo diário mostra "segurado".

## O que fazer em cada alerta do WhatsApp

| Alerta | O que significa | O que fazer |
|---|---|---|
| 📊 **Resumo da coleta** ✅ | Coleta da noite ok. | Nada. |
| 📊 **Resumo da coleta** ⚠️ | Algo deu errado. A linha "Site" diz o quê. | Ler as linhas abaixo deste quadro. Na dúvida, ver `~/catalogo-perfumes/coleta.log` na VPS. |
| **publicação bloqueada** ("BLOQUEADA pela validação") | Os dados novos pareceram errados: menos de 90% dos itens, preço zerado, mais de 5% dos itens variando mais de 40%, cotação fora de R$ 4–8 ou algo interno no arquivo público. O site ficou com os preços anteriores. | Ver o motivo na mensagem. Se for um erro da fonte, esperar a próxima coleta. Se a mudança for real e esperada (ex.: loja nova), publicar uma vez forçado. Na VPS, em `~/catalogo-perfumes`, rodar: `docker compose run --rm -T -e PUBLICAR_FORCADO=1 coletor node scraper/publicar.mjs && git -C repo add site/data.json && git -C repo commit -m "Publicação forçada" && git -C repo push`. |
| **CI falhou** / **CHECAGEM DE PRIVACIDADE falhou** | Um commit da `main` não passou nas verificações, e o site **não** foi publicado com ele. Privacidade significa que algo interno (loja, US$, margem, custo) ia aparecer no site. | Abrir o link da mensagem e ver qual verificação falhou. Corrigir por PR. Se foi um envio da VPS, olhar `coleta.log`. Não forçar a publicação. |
| **publicação falhou** / "não chegaram ao site" | O GitHub não publicou o site, ou os preços enviados pela VPS não chegaram em 90 min. | Abrir **Actions → Atualizar catálogo** e clicar em **Re-run jobs**. Se continuar, usar **Run workflow** (versao vazio). |
| **site FORA DO AR** | O site não respondeu em 2 verificações seguidas (de hora em hora). | Ver https://www.githubstatus.com (problema do GitHub Pages costuma voltar sozinho). Chega outro aviso, "✅ O site voltou ao ar", quando normalizar. |
| **Os preços novos não foram enviados ao site** | O envio da VPS ao GitHub falhou. | A próxima execução tenta de novo sozinha. Se repetir, ver `coleta.log`. |
| **WARP não respondeu** / **coletor travado** / **coleta atrasada** | Problema de rede ou coletor na VPS. | A VPS tenta de novo de hora em hora. Se o aviso repetir no dia seguinte, ver `coleta.log`. |
| **Fonte respondeu 403/429** (bloqueio) | A fonte de preços pediu para ir mais devagar. A coleta parou e os dados foram guardados. | Nada: as próximas noites usam uma pausa maior sozinhas. Não usar proxy nem trocar de IP. |

## Segurança

- Nunca versionar senhas, chaves ou dados abertos. Os dados ficam cifrados (`*.enc`), e as chaves ficam só na VPS e nos segredos do GitHub.
- O GitHub bloqueia push com chave conhecida (push protection), e o CI roda o gitleaks em todo push.
- O site público nunca mostra loja de origem, US$, margem ou custo. A verificação de privacidade confere isso no CI e antes de cada publicação.
- Os nomes que a verificação procura ficam no segredo `PROIBIDOS` do GitHub (Settings → Secrets → Actions), nunca no código.

## Onde fica cada coisa (VPS)

- `~/catalogo-perfumes/coletar.sh`: coleta, cotação, validação, envio, resumo diário e cópia diária dos preços.
- `~/catalogo-perfumes/voltar.sh`: volta dos preços.
- `~/catalogo-perfumes/dados/historico/`: data.json dos últimos 14 dias.
- Logs: `coleta.log`, `vigia.log` (verificação de hora em hora) e `monitor.log`.
- Agendamentos (`crontab -l`): coleta às 00h17, cotação a cada 3 h e vigia de hora em hora (minuto 05).
