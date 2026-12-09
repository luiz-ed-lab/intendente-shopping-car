// Confere a rota /api/publicacoes (a parte das publicações no painel) sem tocar no GitHub de verdade.
// Rodar: node testes/publicacoes.mjs
import fs from 'fs';
const src = fs.readFileSync(new URL('../api/[...path].js', import.meta.url), 'utf8');
const trecho = src.slice(src.indexOf('const CATEGORIAS_PUB'), src.indexOf('// ---------------- AVALIAÇÕES DO GOOGLE'));
if (!/'Eventos', 'Anúncio'/.test(trecho.slice(0, 200))) { console.log('FALHOU: as categorias Eventos e Anúncio não estão na API'); process.exitCode = 1; } else console.log('ok: as categorias Eventos e Anúncio estão na API');
const criar = new Function('return (async()=>{' + trecho + '; return rotaPublicacoes;})()');
const assert = (c, m) => { if (!c) { console.log('FALHOU:', m); process.exitCode = 1; } else console.log('ok:', m); };
Object.assign(process.env, { GITHUB_TOKEN: 'x', VERCEL_GIT_COMMIT_REF: 'site-novo', VERCEL_GIT_REPO_OWNER: 'luiz-ed-lab', VERCEL_GIT_REPO_SLUG: 'intendente-shopping-car' });
const res = () => { const r = { code: 200 }; r.status = c => (r.code = c, r); r.json = b => (r.body = b, r); return r; };

// um repositório de mentira: os arquivos do último commit e os blobs criados
const repo = { head: 'c0', arquivos: {}, blobs: {}, commits: [], recusarRef: 0 };
let n = 0;
const resp = (status, corpo) => ({ ok: status < 300, status, json: async () => corpo });
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url), cam = u.pathname.replace('/repos/luiz-ed-lab/intendente-shopping-car/', ''), m = o.method || 'GET';
  const corpo = o.body ? JSON.parse(o.body) : null;
  if (m === 'GET' && cam === 'contents/publicacoes.json') {
    const c = repo.arquivos['publicacoes.json'];
    return c ? resp(200, { content: c, sha: 'arq' }) : resp(404, {});
  }
  if (m === 'GET' && cam === 'git/ref/heads/site-novo') return resp(200, { object: { sha: repo.head } });
  if (m === 'GET' && cam.startsWith('git/commits/')) return resp(200, { tree: { sha: 'arvore-' + cam.split('/').pop() } });
  if (m === 'POST' && cam === 'git/blobs') { const sha = 'b' + (++n); repo.blobs[sha] = corpo.content; return resp(201, { sha }); }
  if (m === 'POST' && cam === 'git/trees') { repo.arvore = corpo; return resp(201, { sha: 't' + (++n) }); }
  if (m === 'POST' && cam === 'git/commits') { repo.commit = corpo; return resp(201, { sha: 'c' + (++n) }); }
  if (m === 'PATCH' && cam === 'git/refs/heads/site-novo') {
    if (repo.recusarRef > 0) { repo.recusarRef--; return resp(422, { message: 'Update is not a fast forward' }); }
    // o commit entra: a árvore nova vale para os próximos pedidos
    for (const e of repo.arvore.tree) { if (e.sha === null) delete repo.arquivos[e.path]; else repo.arquivos[e.path] = repo.blobs[e.sha]; }
    repo.head = corpo.sha; repo.commits.push(repo.commit.message); return resp(200, {});
  }
  return resp(500, { erro: 'pedido inesperado ' + m + ' ' + cam });
};
const lista = () => JSON.parse(Buffer.from(repo.arquivos['publicacoes.json'], 'base64').toString('utf8'));
const f = await criar();
const post = async b => { const r = res(); await f({ method: 'POST', body: b }, r); return r; };

let r = res(); await f({ method: 'GET' }, r);
assert(r.body.ok && Array.isArray(r.body.publicacoes) && !r.body.publicacoes.length, 'GET sem o arquivo devolve a lista vazia');

r = await post({ acao: 'salvar', pub: { titulo: 'Mutirão de vistoria na Intendente', categoria: 'Ações no polo', data: '2026-10-10', resumo: ' Resumo ', texto: 'Linha 1\r\n\r\nLinha 2' } });
assert(r.code === 200 && r.body.ok, 'cria a primeira publicação');
assert(r.body.publicacao.id === '2026-10-10-mutirao-de-vistoria-na-intendente', 'o id vem da data e do título, sem acento');
assert(!('resumo' in r.body.publicacao) && r.body.publicacao.texto === 'Linha 1\n\nLinha 2', 'limpa o \\r do texto e não guarda resumo');
assert(repo.arvore.tree.length === 1 && repo.arvore.tree[0].path === 'publicacoes.json' && repo.arvore.base_tree === 'arvore-c0', 'um commit só, com a lista, em cima do commit atual');
assert(repo.commits.pop() === 'Publicações: nova "Mutirão de vistoria na Intendente"', 'mensagem do commit');

// as fotos de teste começam como um WebP e um JPG de verdade: a API confere os primeiros bytes (01/11/2026)
const WEBP = t => Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP', 'latin1'), Buffer.from(t)]), JPG = t => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(t)]);
const foto = 'data:image/webp;base64,' + WEBP('foto-de-teste').toString('base64');
r = await post({ acao: 'salvar', pub: { titulo: 'Conquista nova', categoria: 'Conquistas', data: '2026-10-12', destaque: true }, foto });
const nova = r.body.publicacao;
assert(/^fotos-publicacoes\/2026-10-12-conquista-nova-[a-z0-9]+\.webp$/.test(nova.foto), 'a foto vai para fotos-publicacoes/ com o id no nome');
assert(repo.arvore.tree.length === 2 && Buffer.from(repo.arquivos[nova.foto], 'base64').toString().endsWith('foto-de-teste'), 'a foto e a lista no mesmo commit');
assert(lista()[0].id === nova.id, 'a mais nova vem primeiro');

r = await post({ acao: 'salvar', pub: { titulo: 'Conquista nova', categoria: 'Conquistas', data: '2026-10-12' } });
assert(r.body.publicacao.id === '2026-10-12-conquista-nova-2', 'título repetido ganha outro id');

// editar: troca a foto (a velha sai do site), passa o destaque e deixa de ser exemplo
repo.arquivos['publicacoes.json'] = Buffer.from(JSON.stringify(lista().map(x => x.id === '2026-10-10-mutirao-de-vistoria-na-intendente' ? { ...x, exemplo: true } : x))).toString('base64');
const foto2 = 'data:image/jpeg;base64,' + JPG('outra').toString('base64');
r = await post({ acao: 'salvar', pub: { id: '2026-10-10-mutirao-de-vistoria-na-intendente', titulo: 'Mutirão editado', categoria: 'Ações no polo', data: '2026-10-10', destaque: true }, foto: foto2 });
let l = lista(), ed = l.find(x => x.id === '2026-10-10-mutirao-de-vistoria-na-intendente');
assert(ed && ed.titulo === 'Mutirão editado' && !('exemplo' in ed), 'edita mantendo o id e deixa de ser exemplo');
assert(ed.destaque && l.filter(x => x.destaque).length === 1, 'um destaque só');
assert(/\.jpg$/.test(ed.foto), 'foto jpg vira .jpg');
r = await post({ acao: 'salvar', pub: { id: nova.id, titulo: 'Conquista nova', categoria: 'Conquistas', data: '2026-10-12' }, foto: foto2 });
assert(repo.arvore.tree.some(e => e.path === nova.foto && e.sha === null) && !(nova.foto in repo.arquivos), 'foto trocada: a velha sai do site');
const comFoto = lista().find(x => x.id === nova.id).foto;
r = await post({ acao: 'salvar', pub: { id: nova.id, titulo: 'Conquista nova', categoria: 'Conquistas', data: '2026-10-12' }, tirarFoto: true });
assert(lista().find(x => x.id === nova.id).foto === null && !(comFoto in repo.arquivos), 'tirar a foto apaga o arquivo');

// excluir apaga a publicação e a foto dela
const fotoEd = ed.foto;
r = await post({ acao: 'excluir', id: ed.id });
assert(r.body.ok && !lista().some(x => x.id === ed.id) && !(fotoEd in repo.arquivos), 'exclui a publicação e a foto');
assert(repo.commits.pop() === 'Publicações: excluída "Mutirão editado"', 'mensagem da exclusão');

// outro commit entrou no meio: refaz em cima dele
repo.recusarRef = 1;
r = await post({ acao: 'salvar', pub: { titulo: 'Comunicado da diretoria', categoria: 'Comunicados', data: '2026-09-01' } });
assert(r.body.ok && lista().some(x => x.titulo === 'Comunicado da diretoria'), 'refaz quando o ramo mudou no meio');
assert(lista().map(x => x.data).join() === [...lista().map(x => x.data)].sort().reverse().join(), 'a lista fica da mais nova para a mais antiga');

r = await post({ acao: 'salvar', pub: { titulo: '  ' } }); assert(r.code === 400, 'sem título não grava');
r = await post({ acao: 'salvar', pub: { titulo: 'X' }, foto: 'data:text/html;base64,PGI+' }); assert(r.code === 400, 'recusa arquivo que não é foto');
r = await post({ acao: 'salvar', pub: { titulo: 'X' }, foto: 'data:image/webp;base64,' + Buffer.from('<html><script>').toString('base64') }); assert(r.code === 400, 'recusa arquivo que diz ser foto e não é (os primeiros bytes não batem)');
r = await post({ acao: 'salvar', pub: { id: 'nao-existe', titulo: 'X' } }); assert(r.code === 404, 'editar uma que não existe');
r = await post({ acao: 'apagar-tudo' }); assert(r.code === 400, 'ação desconhecida');
r = await post({ acao: 'salvar', pub: { titulo: 'Categoria estranha', categoria: '<script>' } });
assert(r.body.publicacao.categoria === 'Ações no polo', 'categoria fora da lista vira a primeira');

// várias fotos (21/10/2026): a primeira é a capa; as que saem somem do site e as que ficam continuam
const fa = 'data:image/webp;base64,' + WEBP('foto-a').toString('base64'), fb = 'data:image/webp;base64,' + WEBP('foto-b').toString('base64');
r = await post({ acao: 'salvar', pub: { titulo: 'Galeria', categoria: 'Ações no polo', data: '2026-10-20' }, fotos: [{ nova: fa }, { nova: fb }] });
let gal = r.body.publicacao;
assert(gal.fotos.length === 2 && gal.foto === gal.fotos[0] && /-1\.webp$/.test(gal.fotos[0]) && /-2\.webp$/.test(gal.fotos[1]), 'várias fotos, a primeira é a capa');
assert(Buffer.from(repo.arquivos[gal.fotos[1]], 'base64').toString().endsWith('foto-b'), 'as fotos novas no mesmo commit');
const [g1, g2] = gal.fotos;
r = await post({ acao: 'salvar', pub: { id: gal.id, titulo: 'Galeria', categoria: 'Ações no polo', data: '2026-10-20' }, fotos: [{ caminho: g2 }, { nova: fa }] });
gal = r.body.publicacao;
assert(gal.fotos[0] === g2 && gal.foto === g2 && gal.fotos.length === 2, 'troca a capa e acrescenta outra');
assert(!(g1 in repo.arquivos) && (g2 in repo.arquivos), 'a foto tirada sai do site e a que ficou continua');
r = await post({ acao: 'salvar', pub: { id: gal.id, titulo: 'Galeria', categoria: 'Ações no polo', data: '2026-10-20' }, fotos: [] });
assert(r.body.publicacao.foto === null && !r.body.publicacao.fotos.length && !gal.fotos.some(f => f in repo.arquivos), 'sem fotos: todas saem');
r = await post({ acao: 'salvar', pub: { titulo: 'X' }, fotos: [{ nova: 'data:text/html;base64,PGI+' }] }); assert(r.code === 400, 'recusa arquivo que não é foto na lista');
r = await post({ acao: 'excluir', id: gal.id }); assert(r.body.ok, 'exclui a galeria');

// 23/11/2026: cada foto sobe sozinha antes (vira um blob) e a gravação junta tudo num commit, sem diminuir a foto para caber num envio
const fc = 'data:image/jpeg;base64,' + JPG('foto-original-grande').toString('base64');
const commitsAntes = repo.commits.length;
r = await post({ acao: 'foto', foto: fc });
assert(r.body.ok && /^b\d+$/.test(r.body.blob) && r.body.ext === 'jpg', 'a foto sozinha vira um blob e volta a marca dele');
assert(repo.commits.length === commitsAntes, 'guardar a foto não cria commit');
r = await post({ acao: 'foto', foto: 'data:text/html;base64,PGI+' }); assert(r.code === 400, 'a foto sozinha também passa pela conferência');
// o GitHub devolve um sha de 40 letras; o de mentira, não. A marca do blob de teste entra como se fosse um sha de verdade
const sha = 'a'.repeat(40); repo.blobs[sha] = Buffer.from(JPG('foto-original-grande')).toString('base64');
r = await post({ acao: 'salvar', pub: { titulo: 'Com foto grande', categoria: 'Eventos', data: '2026-11-23' }, fotos: [{ blob: sha, ext: 'jpg' }, { nova: fa }] });
const gr = r.body.publicacao;
assert(r.body.ok && gr.fotos.length === 2 && /-1\.jpg$/.test(gr.fotos[0]) && /-2\.webp$/.test(gr.fotos[1]), 'a gravação aceita a foto que subiu antes junto com uma nova');
assert(repo.arvore.tree.some(e => e.path === gr.fotos[0] && e.sha === sha) && Buffer.from(repo.arquivos[gr.fotos[0]], 'base64').toString().endsWith('foto-original-grande'), 'a foto entra pela marca, sem subir de novo');
r = await post({ acao: 'salvar', pub: { titulo: 'X' }, fotos: [{ blob: '../segredo', ext: 'jpg' }] }); assert(r.code === 400, 'recusa marca de blob que não é um sha');
r = await post({ acao: 'salvar', pub: { titulo: 'X' }, fotos: [{ blob: sha, ext: 'html' }] }); assert(r.code === 400, 'recusa extensão estranha');
r = await post({ acao: 'excluir', id: gr.id }); assert(r.body.ok, 'exclui a de foto grande');

// 23/11/2026 e 01/12/2026: o vídeo (pedidos do Luiz: "uma opção de vídeo no mural" e "junto com fotos e não separado, podendo ser organizado
// junto com ele"): sobe aos pedaços (cada um vira um blob), a gravação manda as fotos e os vídeos na ordem ("midia"), e o robô
// .github/videos.py converte depois; trocar, tirar ou excluir apagam o MP4 e a capa do vídeo pronto
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42', 'latin1'), Buffer.from('resto-do-video')]);
const commitsV = repo.commits.length;
r = await post({ acao: 'parte', n: 0, parte: MP4.toString('base64') });
assert(r.body.ok && /^b\d+$/.test(r.body.blob) && repo.commits.length === commitsV, 'o primeiro pedaço de um MP4 vira um blob, sem commit');
r = await post({ acao: 'parte', n: 0, parte: Buffer.from('<html><script>alert(1)</script></html>').toString('base64') });
assert(r.code === 400, 'o primeiro pedaço precisa ser de um vídeo de verdade (MP4, MOV ou WebM)');
r = await post({ acao: 'parte', n: 3, parte: Buffer.from('meio do arquivo').toString('base64') });
assert(r.body.ok, 'os pedaços do meio são só bytes');
r = await post({ acao: 'parte', n: 1, parte: 'não é base64!' }); assert(r.code === 400, 'recusa pedaço que não é base64');
r = await post({ acao: 'parte', n: 1, parte: 'A'.repeat(4e6 + 4) }); assert(r.code === 400, 'recusa pedaço maior que o envio aceita');
const pA = 'c'.repeat(40), pB = 'd'.repeat(40), pubV = { titulo: 'Evento em vídeo', categoria: 'Eventos', data: '2026-11-23' };
r = await post({ acao: 'salvar', pub: pubV, midia: [{ nova: fa }, { video: { partes: [pA, pB], tamanho: 5600000, nome: 'IMG_0001.MOV' } }, { nova: fb }] });
const pv = r.body.publicacao, fotoV1 = pv.midia && pv.midia[0].foto, fotoV2 = pv.midia && pv.midia[2].foto;
assert(r.body.ok && pv.midia.length === 3 && fotoV1 && fotoV2 && /^2026-11-23-evento-em-video-v[a-z0-9]+$/.test(pv.midia[1].video.id) &&
  pv.midia[1].video.partes.join() === [pA, pB].join() && pv.midia[1].video.tamanho === 5600000 && pv.midia[1].video.nome === 'IMG_0001.MOV',
  'fotos e vídeo juntos, na ordem pedida: o vídeo entra esperando o robô, com os pedaços em ordem');
assert(pv.fotos.join() === [fotoV1, fotoV2].join() && pv.foto === fotoV1, 'as fotos continuam em "fotos", na ordem (o robô dos rostos lê dali)');
assert(repo.arvore.tree.filter(e => e.path !== 'publicacoes.json').length === 2, 'os pedaços do vídeo não entram no site: só as fotos e a lista');
r = await post({ acao: 'salvar', pub: { titulo: 'X' }, midia: [{ video: { partes: ['../../segredo'] } }] }); assert(r.code === 400, 'recusa pedaço que não é um sha');
r = await post({ acao: 'salvar', pub: { titulo: 'X' }, midia: [{ video: { partes: Array(81).fill(pA) } }] }); assert(r.code === 400, 'recusa vídeo com pedaços demais (mais de 200 MB)');
r = await post({ acao: 'salvar', pub: { titulo: 'X' }, midia: [{ video: { partes: [] } }] }); assert(r.code === 400, 'recusa vídeo sem pedaços');
r = await post({ acao: 'salvar', pub: { titulo: 'X' }, midia: [{ video: { id: '../../x' } }] }); assert(r.code === 400, 'recusa marca de vídeo estranha');
r = await post({ acao: 'salvar', pub: { titulo: 'X' }, midia: [1, 2, 3, 4].map(() => ({ video: { partes: [pA] } })) }); assert(r.code === 400, 'até 3 vídeos por publicação');
// o robô terminou: o MP4 e a capa no site, e o vídeo pronto no lugar dele na lista
const comVideoPronto = (vid, w, h) => {
  const src = `fotos-publicacoes/${vid}.mp4`, poster = `fotos-publicacoes/${vid}.jpg`;
  repo.arquivos['publicacoes.json'] = Buffer.from(JSON.stringify(lista().map(x => x.id !== pv.id ? x : { ...x, midia: x.midia.map(m => m.video && m.video.id === vid ? { video: { id: vid, src, poster, w, h, dur: 12.5 } } : m) }), null, 2) + '\n').toString('base64');
  repo.arquivos[src] = 'mp4'; repo.arquivos[poster] = 'jpg';
  return [src, poster];
};
const vid1 = pv.midia[1].video.id, [vsrc, vposter] = comVideoPronto(vid1, 1080, 1920);
r = await post({ acao: 'salvar', pub: { ...pubV, id: pv.id }, midia: [{ video: { id: vid1 } }, { caminho: fotoV1 }] });
let pv2 = r.body.publicacao;
assert(pv2.midia.length === 2 && pv2.midia[0].video.src === vsrc && pv2.midia[1].foto === fotoV1 && pv2.fotos.join() === fotoV1 && pv2.foto === fotoV1,
  'reordenar: o vídeo pronto vira a capa e a foto que ficou vem depois');
assert(!(fotoV2 in repo.arquivos) && (vsrc in repo.arquivos) && (vposter in repo.arquivos), 'a foto tirada sai do site; o vídeo pronto e a capa dele continuam');
r = await post({ acao: 'salvar', pub: { ...pubV, id: pv.id }, midia: [{ caminho: fotoV1 }] });
assert(!r.body.publicacao.midia && !(vsrc in repo.arquivos) && !(vposter in repo.arquivos) && r.body.publicacao.fotos.join() === fotoV1,
  'tirar o vídeo: o MP4 e a capa saem do site, e a publicação volta a ter só as fotos');
// o painel de antes mandava as fotos e o vídeo separados: ainda grava, com o vídeo no fim, e sem dizer nada do vídeo ele fica
r = await post({ acao: 'salvar', pub: { ...pubV, id: pv.id }, fotos: [{ caminho: fotoV1 }], video: { partes: [pB], tamanho: 10, nome: 'novo.mp4' } });
assert(r.body.publicacao.midia.length === 2 && r.body.publicacao.midia[0].foto === fotoV1 && r.body.publicacao.midia[1].video.partes, 'o painel de antes (fotos e vídeo separados) ainda grava: o vídeo vai para o fim');
const vid2 = r.body.publicacao.midia[1].video.id, [vsrc2, vposter2] = comVideoPronto(vid2, 1920, 1080);
r = await post({ acao: 'salvar', pub: { ...pubV, id: pv.id }, fotos: [{ caminho: fotoV1 }] });
assert(r.body.publicacao.midia.some(m => m.video && m.video.id === vid2 && m.video.src === vsrc2) && (vsrc2 in repo.arquivos), 'o painel de antes, sem dizer nada do vídeo: ele fica');
r = await post({ acao: 'excluir', id: pv.id });
assert(r.body.ok && !(vsrc2 in repo.arquivos) && !(vposter2 in repo.arquivos) && !(fotoV1 in repo.arquivos), 'excluir a publicação apaga as fotos, os vídeos e as capas');

// 09/12/2026: o recorte escolhido à mão no editor (pedido do Luiz: "uma opção de ajuste do recorte na edição"): cada foto pode levar o
// ponto [x, y] que fica no meio do quadro, e a publicação guarda em "recortes", pelo caminho da foto
const pubR = { titulo: 'Com recorte', categoria: 'Eventos', data: '2026-12-09' };
r = await post({ acao: 'salvar', pub: pubR, midia: [{ nova: fa, recorte: [0.5, 0.234567] }, { nova: fb }, { nova: fa, recorte: [2, -1] }] });
const rc = r.body.publicacao;
assert(r.body.ok && rc.fotos.length === 3 && JSON.stringify(rc.recortes) === JSON.stringify({ [rc.fotos[0]]: [0.5, 0.235] }),
  'guarda o recorte da foto nova pelo caminho dela, arredondado; recorte fora de 0 a 1 não vale', rc.recortes);
assert(lista().find(x => x.id === rc.id).recortes, 'o recorte vai para o publicacoes.json');
r = await post({ acao: 'salvar', pub: { ...pubR, id: rc.id }, midia: [{ caminho: rc.fotos[1], recorte: [0.5, 0.8] }, { caminho: rc.fotos[0], recorte: [0.5, 0.235] }] });
assert(JSON.stringify(r.body.publicacao.recortes) === JSON.stringify({ [rc.fotos[1]]: [0.5, 0.8], [rc.fotos[0]]: [0.5, 0.235] }) && !(rc.fotos[2] in repo.arquivos),
  'as fotos que ficam levam o recorte delas, e a foto tirada sai do site', r.body.publicacao.recortes);
r = await post({ acao: 'salvar', pub: { ...pubR, id: rc.id }, midia: [{ caminho: rc.fotos[0] }, { caminho: rc.fotos[1], recorte: 'meio' }] });
assert(r.body.ok && !('recortes' in r.body.publicacao), 'de volta ao automático (sem recorte), a publicação fica sem "recortes"');
await post({ acao: 'salvar', pub: { ...pubR, id: rc.id }, midia: [{ caminho: rc.fotos[0], recorte: [0.5, 0.3] }, { caminho: rc.fotos[1] }] });
r = await post({ acao: 'salvar', pub: { ...pubR, id: rc.id, titulo: 'Com recorte editado' } });
assert(JSON.stringify(r.body.publicacao.recortes) === JSON.stringify({ [rc.fotos[0]]: [0.5, 0.3] }), 'gravando sem a lista das fotos (o formato de antes), o recorte das fotos que ficaram continua');
r = await post({ acao: 'excluir', id: rc.id }); assert(r.body.ok && !rc.fotos.some(c => c in repo.arquivos), 'exclui a do recorte, com as fotos');

// o enquadramento pelos rostos (fotos.js): a foto anda até onde cabem mais rostos inteiros
{
  const js = fs.readFileSync(new URL('../fotos.js', import.meta.url), 'utf8');
  const ini = js.indexOf('  function pelosRostos'), fim = js.indexOf('  async function enquadrar');
  const pelosRostos = new Function(js.slice(ini, fim) + '; return pelosRostos;')();
  const pos = (R, w, h) => { const m = pelosRostos(R, w, h); return m && m.split(' ').map(parseFloat); };
  // foto em pé numa moldura deitada: o palestrante em cima (nota alta) e um falso rosto grande embaixo (nota baixa)
  let p = pos({ w: 1080, h: 1350, rostos: [[0.033, 0.86, 0.152, 0.14, 0.69], [0.4465, 0.19, 0.0733, 0.0836, 0.92]] }, 1600, 1000);
  assert(p[0] === 50 && p[1] < 12, 'fica com o rosto de nota alta, um pouco acima do meio', p);
  // dois rostos que cabem juntos: os dois entram
  p = pos({ w: 1080, h: 1350, rostos: [[0.3181, 0.5493, 0.1278, 0.1587, 0.81], [0.6417, 0.2497, 0.0378, 0.0411, 0.91]] }, 1600, 1000);
  const s = p[1] / 100 * (1 - 0.5);
  assert(s <= 0.2497 + 1e-6 && s + 0.5 >= 0.5493 + 0.1587 - 1e-6, 'os dois rostos cabem inteiros na moldura', p);
  // foto deitada numa moldura quadrada: anda na largura até o rosto
  p = pos({ w: 1600, h: 900, rostos: [[0.8, 0.3, 0.08, 0.14, 0.95]] }, 500, 500);
  assert(p[1] === 50 && p[0] > 85, 'anda para o lado do rosto', p);
  assert(pelosRostos({ w: 1080, h: 1350, rostos: [] }, 1600, 1000) === null && pelosRostos({ w: 1080, h: 1350, rostos: [[0.4, 0.4, 0.1, 0.1, 0.5]] }, 1600, 1000) === null, 'sem rosto confiável, fica o recorte de antes');
  // a cabeça inteira (09/12/2026, a opção C): dois rostos que cabem com folga, um em cima e outro embaixo. Pelo rosto só, o quadro
  // começava rente à testa de cima e cortava o cabelo; agora ele sobe até a cabeça caber
  p = pos({ w: 1080, h: 1350, rostos: [[0.3, 0.25, 0.08, 0.08, 0.95], [0.6, 0.55, 0.08, 0.08, 0.95]] }, 1600, 1000);
  const topo = p[1] / 100 * 0.5;
  assert(topo <= 0.25 - 0.6 * 0.08 + 1e-6 && topo + 0.5 >= 0.55 + 1.25 * 0.08 - 1e-6, 'as duas cabeças entram inteiras, com o cabelo e o queixo', p);
  // o recorte escolhido à mão: o ponto fica no meio de qualquer quadro, até onde a foto deixa
  const ir = js.indexOf('  function peloRecorte'), fr = js.indexOf('  const recorteOk');
  const peloRecorte = new Function(js.slice(ir, fr) + '; return peloRecorte;')();
  assert(peloRecorte([0.5, 0.35], 0.8, 16, 10) === '50% 20.0%', 'foto em pé no quadro do computador: o ponto escolhido fica no meio');
  assert(peloRecorte([0.5, 0.35], 0.8, 4, 3) === '50% 12.5%', 'o mesmo ponto no meio do quadro do celular, que mostra mais da foto');
  assert(peloRecorte([0.5, 0.1], 0.8, 16, 10) === '50% 0.0%' && peloRecorte([0.5, 0.97], 0.8, 16, 10) === '50% 100.0%', 'perto da ponta, o quadro para na beira da foto');
  assert(peloRecorte([0.8, 0.5], 16 / 9, 1, 1) === '100.0% 50%' && peloRecorte([0.3, 0.2], 16 / 10, 16, 10) === '50% 50%', 'foto deitada anda na largura; a do mesmo formato do quadro fica inteira');
}
delete process.env.GITHUB_TOKEN;
r = res(); await f({ method: 'GET' }, r); assert(r.code === 500 && /GITHUB_TOKEN/.test(r.body.erro), 'sem GITHUB_TOKEN avisa em vez de gravar');
