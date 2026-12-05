// Funções compartilhadas pelo catálogo (index.html) e pela página de produto (produto.html):
// marca, nome limpo, gênero, tipo, concentração e tamanho a partir do nome do produto.
const BRANDS=["Victoria's Secret","Bath & Body Works","Al Wataniah","Maison Alhambra","Carolina Herrera","Paco Rabanne","Calvin Klein","Britney Spears","Tommy Hilfiger","French Avenue","Dar El Ward","Jean Paul Gaultier","Christian Dior","Giorgio Armani","Antonio Banderas","Marina de Bourbon","Jacques Bogart","Dolce & Gabbana","Al Haramain","Jimmy Choo","Ferrari","Lancôme","Lattafa","Armaf","Rasasi","Afnan","Karma","Azzaro","Xerjoff","Bidaya","Orientica","Bharara","Animale","MontBlanc","Kenzo","Moschino","Rayhaan","Asdaaf","Zimaya","Swiss Arabian","Fragrance World","Paris Corner","Ard Al Zaafaran","Gulf Orchid","Ahmed Al Maghribi","Arabian Oud","Maison Asrar","Al Rehab","Bait Al Bakhoor",
  // marcas com mais de uma palavra (sem isso, a marca sai cortada na primeira palavra)
  "Issey Miyake","Elizabeth Arden","Elizabeth Taylor","Floral Street","Women'Secret","Women Secret","Yves Saint Laurent","Hugo Boss","Narciso Rodriguez","Thierry Mugler","Nina Ricci","Marc Jacobs","Karl Lagerfeld","Juicy Couture","Tom Ford","Abercrombie & Fitch","Ralph Lauren","Elie Saab","Salvador Dali","Salvatore Ferragamo","Michael Kors","Ariana Grande","Sabrina Carpenter","Cristiano Ronaldo","David Beckham","Jennifer Lopez","Donna Karan","Kate Spade","Zadig & Voltaire","Zadig Voltaire","Pepe Jeans","Philipp Plein","Ted Lapidus","Mandarina Duck","Jesus Del Pozo","Victorio & Lucchino","Roberto Capucci","Nazareno Gabrielli","Pascal Morabito","Jeanne Arthes","Chris Adams","Georges Mezotti","Franck Olivier","Pierre Bernard","Elodie Roy","Mont Anne","Instituto Español","Victorinox Swiss Army","Beverly Hills Polo Club","Parfums de Marly","Maison Francis Kurkdjian","Maison Micallef","Maison Awad","Maison de Milan","Acqua di Parma","Stéphane Humbert Lucas","Juliette Has a Gun","Boadicea The Victorious","Laboratorio Olfattivo","Tiziana Terenzi","Zirconia Prive","Stella Dustin","Smart Collection","Mini Brand Collection","Dear Body","Miss Rôse","New Brand","Aurora Scents","Novah Scents","Linn Young","Dorall Collection","Jean Rish","Galaxy Concept","Reyane Tradition","Elysees Fashion","Fragance World","Paris Bleu","Colour Me","Style & Scents","Thoq Al Hawamer","Atyab Al Marshoud","Al Absar","Assala Prime","Emper Le Chameau","Aromas Artesanales","Matin Martin","Tree Hut","Aqua Di Sorrento"];
// grafias diferentes da mesma marca
const MARCA_IGUAL={"Women Secret":"Women'Secret","Zadig Voltaire":"Zadig & Voltaire","Carolina Hererra":"Carolina Herrera"};
// nome do produto para o cartão: sem marca, concentração, gênero e (fora dos kits) o tamanho, que já aparecem nas etiquetas;
// os hífens que separavam essas partes no nome original somem ("Kit Phantom - - - + 20ML" vira "Kit Phantom · 100ML + 20ML")
function limparNome(n,marca,kit){
  let s=" "+(marca?n.replace(new RegExp(marca.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"i")," "):n)+" ";
  s=s.replace(/\b(?:Eau de Parfum|Eau de Toilette|Extrait de Parfum|Eau de Cologne|Edp|Edt|Parfum)\b/gi," ").replace(/\b(?:Masculino|Feminino|Unissex|Unisex)\b/gi," ");
  if(!kit&&!/\d\s*x\s*\d/i.test(s))s=s.replace(/\s\d+(?:[.,]\d+)?\s*ML\b/i," ");
  s=s.replace(/\s+/g," ").replace(/^ (Kit|Conjunto|Combo)( Mini)? (?:de )?(?:Perfumes?|Perf\.?)(?= )(?! e )/i,"$1$2").replace(/^ (?:Perfumes?|Perf\.?) /i,"");
  const partes=s.replace(/(^|\s)-+(?=\s|$)/g,"|").split("|").map(x=>x.trim().replace(/^[+·]\s*$/,"")).filter(Boolean);
  const r=partes.reduce((a,x)=>a?a+(x[0]==="+"?" ":" · ")+x:x,"").replace(/\s+/g," ").replace(/^[\s+·]+|[\s+·]+$/g,"");
  return r||n;
}

// tipo do produto pelo nome (kit primeiro: kits podem incluir hair mist ou creme)
function tipoDe(n){
  if(/\bkit\b|\bset\b|\bcollection\b.*\d+\s*(pcs|pe[çc]as|unid)|\d+\s*ml\s*\+|\+\s*\d+\s*ml/i.test(n))return "Kits";
  if(/hair\s*(mist|perfume)|capilar|cabelo/i.test(n))return "Hair mist";
  if(/body\s*(splash|mist)|\bsplash\b|fragrance\s*mist|col[oô]nia/i.test(n))return "Body splash";
  if(/lo[çc][ãa]o|\bcreme\b|hidratante|lotion|\bcream\b|butter/i.test(n))return "Cremes e loções";
  return "Perfumes";
}

// foto ampliada: versão original (sem o sufixo _200x200)
function fotoGrande(u){return String(u||"").replace(/_\d+x\d+(\.\w+)$/,"$1")}

// nome do produto -> {brand, gender, tipo, name, conc, ml}
function dadosProduto(n){
  // marca: ignora o tipo no começo do nome ("Kit Perfume", "Combo", "Body Splash"...), que não é marca
  const base=n.replace(/^(?:(?:kit|combo|conjunto|coffret|estojo|perfumes?|perf\.?|body\s+(?:splash|mist)|hair\s+mist|col[oô]nia|[oó]leo|concentrado|creme|corporal|hidratante|lo[çc][ãa]o|masculino|feminino|unissex|unisex|rel[oó]gio|smartwatch)\s+(?:de\s+)?)+/i,"");
  const bl=base.toLowerCase(),nl=n.toLowerCase();
  const achada=BRANDS.find(b=>bl.startsWith(b.toLowerCase()))||BRANDS.find(b=>nl.startsWith(b.toLowerCase()))||BRANDS.find(b=>nl.includes(" "+b.toLowerCase()+" "));
  const brand0=achada||(base.split(" ")[0]==="Coffret"?"":base.split(" ")[0])||n.split(" ")[0];
  const brand=MARCA_IGUAL[brand0]||brand0;
  const gender=/Masculino/i.test(n)?"Masculino":/Feminino/i.test(n)?"Feminino":/Victoria's Secret/i.test(n)&&!/Unissex/i.test(n)?"Feminino":"Unissex";
  const tipo=tipoDe(n);
  const name=limparNome(n,brand0,tipo==="Kits");
  const conc=(n.match(/Eau de Parfum|Eau de Toilette|Extrait de Parfum/i)||[""])[0];
  const ml=(n.match(/(\d+)\s*ML/i)||[,""])[1];
  return {brand,gender,tipo,name,conc,ml};
}
