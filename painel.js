// Painel QuemPode: app separado, só para o responsável. O banco confere se a conta é de administrador em cada pedido.
const C = window.CONFIG, LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const $ = s => document.querySelector(s), tela = $('#tela');
// tabela de preços: a mesma de app/app.js. GRATIS = true enquanto durar o lançamento.
const PRECOS = { diaria: { 1: [5, 10], 2: [7.5, 15], 3: [10, 20] }, emprego: { 1: [10, 20], 2: [15, 30], 3: [20, 40] } }, PRECO_RAPIDO = 1, GRATIS = true;
const custo = v => v.forma === 'rapido' ? PRECO_RAPIDO : PRECOS[v.forma][v.semanas][v.urgente ? 1 : 0];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plural = (n, a, b) => `${n} ${n == 1 ? a : b}`;
const dinheiro = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fone = t => String(t).replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
const hora = q => new Date(q).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const dia = d => new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
let sb, relogio, dados, aba = 'aprovar';
const dizer = t => { const m = $('#msg'); m.textContent = t; m.hidden = false; clearTimeout(relogio); relogio = setTimeout(() => { m.hidden = true; }, 6000); };
const certo = r => { if (r.error) throw r.error; return r.data; };
const rpc = async (nome, args) => certo(await sb.rpc(nome, args));
function traduzir(e) {
  const t = e?.message || '';
  if (/invalid login credentials/i.test(t)) return 'E-mail ou senha errados.';
  if (/rate limit|too many/i.test(t)) return 'Muitas tentativas. Espere um minuto e tente de novo.';
  if (/fetch|network|load failed/i.test(t)) return 'Sem conexão com a internet. Tente de novo.';
  return e?.code === 'P0001' ? t : 'Não deu certo agora. Tente de novo em alguns instantes.';
}
// motivos prontos de recusa: um toque escreve no campo, e dá para completar
const MOTIVOS = [
  ['Tipo errado', 'O tipo de anúncio não combina com a descrição. Contratação por mês é em Emprego; trabalho por dia é em Diária; um conserto ou ajuda é em Serviço rápido.'],
  ['Área errada', 'A área ou o serviço escolhido não combina com a descrição.'],
  ['Valor errado', 'O valor não combina com o que foi pedido. Confira e corrija.'],
  ['Falta explicar', 'Explique melhor o que precisa ser feito.'],
  ['Tem contato', 'Tire telefone, e-mail, rede social ou endereço completo do texto.'],
  ['Contra as regras', 'O anúncio não segue as regras de uso do QuemPode.']];
function perguntar(titulo, texto, botao, motivo) {
  const d = $('#dlg'); $('#dlg-t').textContent = titulo; $('#dlg-p').textContent = texto; $('#dlg-ok').textContent = botao;
  $('#dlg-l').hidden = $('#dlg-m').hidden = !motivo; $('#dlg-m').innerHTML = MOTIVOS.map(([n], i) => `<button type="button" class="claro" data-acao="motivo" data-id="${i}">${n}</button>`).join(''); $('#dlg-c').value = ''; $('#dlg-c').required = !!motivo; d.returnValue = ''; d.showModal();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'ok' ? { texto: $('#dlg-c').value.trim() } : null), { once: true }));
}

function telaEntrar(erro = '') {
  $('#topo').hidden = $('#abas').hidden = true; aba = 'aprovar'; document.title = 'Painel QuemPode'; navigator.clearAppBadge?.().catch(() => { });
  tela.innerHTML = `<form id="f-entrar" class="entrar"><h1>Entrar no painel</h1><p class="fraco">Use o e-mail e a senha da sua conta de administrador do QuemPode.</p>
    <label>E-mail<input id="email" type="email" autocomplete="username" required maxlength="120"></label><label>Senha<input id="senha" type="password" autocomplete="current-password" required maxlength="72"></label>
    <label class="marcar"><input type="checkbox" id="mostrar">Mostrar senha</label><p class="erro" role="alert" ${erro ? '' : 'hidden'}>${esc(erro)}</p><button>Entrar</button>
    <p class="fraco">Esqueceu ou ainda não criou a senha? <a href="${esc(C.app)}?p=entrar" target="_blank" rel="noopener">Crie uma nova no QuemPode</a> e volte aqui.</p></form>`;
}
const cartao = (v, extra, botoes) => {
  const valor = v.valor ? dinheiro(v.valor) + ' ' + ({ hora: 'por hora', dia: 'por dia', servico: 'pelo serviço', mes: 'por mês' })[v.cobranca] : 'Valor a combinar';
  const junto = [v.almoco && 'com almoço', v.transporte && 'com transporte'].filter(Boolean).join(', ');
  return `<article class="cartao"><h3>${esc(v.titulo)}</h3><p>${{ rapido: 'Serviço rápido', diaria: 'Diária', emprego: 'Emprego' }[v.forma]}. ${esc(v.tipo)}${v.servico ? ': ' + esc(v.servico) : ''}. <b>${valor}</b>${junto ? ', ' + junto : ''}</p>
    <p>${esc(v.lugar)}. ${v.inicio ? `Começa ${dia(v.inicio)}. ` : v.forma === 'diaria' ? 'Data a combinar. ' : ''}${v.horario ? 'Horário: ' + esc(v.horario) + '. ' : ''}${v.dias ? plural(v.dias, 'dia', 'dias') + '. ' : ''}${plural(v.pessoas, 'vaga', 'vagas')}.</p><p>Anunciante: ${esc(v.quem)}</p>
    <p class="fraco">${v.forma === 'rapido' ? '3 dias' : plural(v.semanas, 'semana', 'semanas')}${v.urgente ? ', urgente' : ''}: ${dinheiro(custo(v))}${GRATIS ? ' (grátis no lançamento)' : ''}</p>
    ${v.detalhes ? `<p class="texto">${esc(v.detalhes)}</p>` : ''}<p class="fraco">Cadastro: ${esc(v.dono_nome)}, ${esc(fone(v.whatsapp))}</p>${extra}
    <div class="acoes">${botoes}<button class="claro perigo" data-acao="bloquear" data-id="${esc(v.dono)}" data-nome="${esc(v.dono_nome)}">Bloquear pessoa</button></div></article>`;
};
const secao = (titulo, itens, vazio) => itens.length || vazio ? `<section><h2>${titulo}${itens.length ? ` <span class="quantos">${itens.length}</span>` : ''}</h2>${itens.length ? `<div class="grade">${itens.join('')}</div>` : `<p class="fraco">${vazio}</p>`}</section>` : '';
async function abrir() {
  let d;
  try { d = await rpc('admin_painel'); }
  catch (e) {
    if (/permissão/.test(e?.message)) { await sb.auth.signOut(); return telaEntrar('Esta conta não é de administrador.'); }
    if (/jwt|not authenticated|permission denied/i.test(e?.message)) return telaEntrar();
    throw e;
  }
  dados = d; desenhar();
}
const contaRapidos = a => { const n = a.servicos.filter(s => s.rapido).length; return n ? `⚡ ${n} de ${a.servicos.length} em Serviço rápido` : '⚡ A área não aparece em Serviço rápido'; };
const ABAS = { aprovar: 'Aprovar', denuncias: 'Denúncias', servicos: 'Serviços', numeros: 'Números' };
function desenhar() {
  const d = dados;
  const n = d.numeros, soma = f => n.aprovados.reduce((s, x) => s + f(x), 0), valor = soma(x => x.n * custo(x)), aprovados = soma(x => x.n);
  const dado = (numero, nome, detalhe) => `<div class="dado"><b>${numero}</b><span>${nome}</span>${detalhe ? `<small>${detalhe}</small>` : ''}</div>`;
  const pendentes = d.analise.length + d.denuncias.length + d.conversas.length;
  document.title = (pendentes ? `(${pendentes}) ` : '') + 'Painel QuemPode'; (pendentes ? navigator.setAppBadge?.(pendentes) : navigator.clearAppBadge?.())?.catch(() => { });
  $('#topo').hidden = false;
  const quantos = { aprovar: d.analise.length, denuncias: d.denuncias.length + d.conversas.length };
  $('#abas').hidden = false;
  $('#abas').innerHTML = Object.entries(ABAS).map(([k, t]) => `<button type="button" data-acao="aba" data-id="${k}" ${k === aba ? 'aria-current="page"' : ''}>${t}${quantos[k] ? ` <span class="quantos">${quantos[k]}</span>` : ''}</button>`).join('');
  tela.innerHTML = {
  aprovar: () => secao('Esperando você aprovar', d.analise.map(v => cartao(v, '', `<button data-acao="aprovar" data-id="${esc(v.id)}">Aprovar</button><button class="claro" data-acao="recusar" data-id="${esc(v.id)}">Recusar</button>`)), 'Nenhum anúncio esperando.'),
  denuncias: () => secao('Anúncios denunciados', d.denuncias.map(v => cartao(v, `<p class="erro texto">Denúncia: ${esc(v.texto)}</p>`, `<button data-acao="recusar" data-id="${esc(v.id)}">Tirar do ar</button><button class="claro" data-acao="resolver" data-id="${esc(v.denuncia)}">Está tudo certo</button>`)), 'Nenhum anúncio denunciado.')
    + secao('Conversas denunciadas', d.conversas.map(c => `<article class="cartao"><h3>${esc(c.titulo)}</h3><p class="erro texto">${esc(c.quem_nome)} denunciou ${esc(c.acusado_nome)}: ${esc(c.texto)}</p><details><summary>Ler a conversa (${plural(c.copia.length, 'mensagem', 'mensagens')})</summary>${c.copia.map(m => `<p class="texto"><b>${esc(m.nome)}</b>, ${hora(m.quando)}<br>${esc(m.texto)}</p>`).join('')}</details><div class="acoes"><button data-acao="resolver-conversa" data-id="${esc(c.id)}">Está tudo certo</button><button class="claro perigo" data-acao="bloquear" data-id="${esc(c.acusado)}" data-nome="${esc(c.acusado_nome)}">Bloquear pessoa</button></div></article>`), 'Nenhuma conversa denunciada.')
    + secao('Pessoas bloqueadas', d.bloqueados.map(p => `<article class="cartao"><h3>${esc(p.nome)}</h3><div class="acoes"><button class="claro" data-acao="desbloquear" data-id="${esc(p.id)}">Desbloquear</button></div></article>`), 'Ninguém bloqueado.'),
  servicos: () => `<section><h2>Adicionar serviço</h2><form id="f-servico" class="cartao"><label>Área<select id="s-area">${d.areas.map(a => `<option value="${esc(a.area)}">${esc(a.area)}</option>`).join('')}<option value="">Criar uma área nova</option></select></label>
      <label id="s-nova-l" hidden>Nome da área nova<input id="s-nova" minlength="2" maxlength="30" placeholder="Ex.: Festas e eventos"></label><label>Nome do serviço<input id="s-nome" required minlength="2" maxlength="40" autocomplete="off" placeholder="Ex.: Montador de móveis"></label><div class="acoes"><button>Adicionar</button></div></form></section>
    <section><h2>Áreas e serviços do app</h2><p class="fraco">É o que aparece para quem anuncia e para quem procura trabalho. A opção "Outro" já existe em todas as áreas.</p>
      <p class="fraco">Toque em <b>⚡ Rápido</b> para escolher o que aparece em Serviço rápido. Azul aparece, branco não aparece. Em Diária e Emprego, continua tudo.</p>
      <div class="grade">${d.areas.map(a => `<article class="cartao"><h3>${esc(a.area)}</h3><p class="fraco">${plural(a.servicos.length, 'serviço', 'serviços')}, ${plural(a.no_ar, 'anúncio no ar', 'anúncios no ar')}</p><div class="rapidos"><span>${contaRapidos(a)}</span><button class="claro" data-acao="area-rapida" data-id="${esc(a.area)}">${a.servicos.some(s => s.rapido) ? 'Desligar todos' : 'Ligar todos'}</button></div><ul class="servicos">${a.servicos.map(s => `<li><span>${esc(s.nome)}${s.no_ar ? ` <small>${s.no_ar} no ar</small>` : ''}</span><button class="claro raio" data-acao="rapido" data-id="${esc(s.nome)}" data-area="${esc(a.area)}" aria-pressed="${!!s.rapido}" aria-label="${esc(s.nome)} em Serviço rápido">⚡ Rápido</button><button class="claro" data-acao="tirar-servico" data-id="${esc(s.nome)}" data-area="${esc(a.area)}" aria-label="Tirar ${esc(s.nome)}">Tirar</button></li>`).join('')}</ul></article>`).join('')}</div></section>`,
  numeros: () => `<section><h2>Números</h2><div class="dados">
      ${dado(n.pessoas, n.pessoas === 1 ? 'pessoa cadastrada' : 'pessoas cadastradas', `${n.hoje} hoje, ${n.semana} nos últimos 7 dias`)}
      ${dado(n.instalacoes, n.instalacoes === 1 ? 'celular com o app' : 'celulares com o app', `${n.instalacoes_semana} nos últimos 7 dias`)}
      ${GRATIS ? dado(dinheiro(0), 'recebido', `Lançamento grátis. Pela tabela, seriam ${dinheiro(valor)} em ${plural(aprovados, 'anúncio aprovado', 'anúncios aprovados')}.`) : dado(dinheiro(valor), 'em anúncios aprovados', 'Soma pela tabela de preços. Não confere se o pagamento caiu.')}
      ${dado(n.no_ar, n.no_ar === 1 ? 'anúncio no ar' : 'anúncios no ar')}
      ${dado(n.candidaturas, n.candidaturas === 1 ? 'candidatura' : 'candidaturas', plural(n.conversas, 'conversa começada', 'conversas começadas'))}
      ${dado(n.avisos, n.avisos === 1 ? 'pessoa com avisos ligados' : 'pessoas com avisos ligados')}</div>
      <p class="fraco">Dos cadastros: ${n.trabalhar} para trabalhar, ${n.contratar} para contratar e ${n.ambos} para os dois.${n.incompletos ? ` Mais ${plural(n.incompletos, 'pessoa criou conta', 'pessoas criaram conta')} sem terminar o cadastro.` : ''}</p></section>`,
  }[aba]();
}
const acoes = {
  aba(k) { aba = k; desenhar(); scrollTo(0, 0); $('#abas [aria-current]').focus({ preventScroll: true }); },
  async rapido(nome, b) { // muda só este cartão, para a tela não pular
    const a = dados.areas.find(x => x.area === b.dataset.area), s = a.servicos.find(x => x.nome === nome), ligar = !s.rapido;
    await rpc('admin_servico_rapido', { qual_area: a.area, qual_nome: nome, ligar }); s.rapido = ligar; pintarRapidos(b.closest('article'), a);
  },
  async 'area-rapida'(area, b) {
    const a = dados.areas.find(x => x.area === area), ligar = !a.servicos.some(s => s.rapido);
    await rpc('admin_servico_rapido', { qual_area: area, qual_nome: null, ligar }); a.servicos.forEach(s => { s.rapido = ligar; }); pintarRapidos(b.closest('article'), a);
  },
  async 'tirar-servico'(nome, b) {
    const area = b.dataset.area, ultimo = dados.areas.find(a => a.area === area)?.servicos.length === 1;
    if (!await perguntar(`Tirar "${nome}"?`, (ultimo ? `É o último serviço de ${area}: a área também some do app. ` : 'Quem for anunciar não vê mais essa opção. ') + 'Os anúncios já feitos continuam iguais.', 'Tirar')) return;
    await rpc('admin_servico', { qual_area: area, qual_nome: nome, tirar: true }); await abrir(); dizer('Serviço tirado da lista.');
  },
  atualizar: async () => { await abrir(); dizer('Atualizado.'); },
  async sair() { await sb.auth.signOut({ scope: 'local' }); telaEntrar(); },
  async aprovar(id) { await rpc('admin_decidir', { qual: id, aprovar: true }); sb.functions?.invoke('avisar-vaga', { body: { vaga: id } }).catch(() => { }); await abrir(); dizer('Anúncio no ar.'); },
  async recusar(id) {
    const r = await perguntar('Por que recusar?', 'A pessoa recebe o motivo no app e pode corrigir. Toque em um motivo pronto ou escreva o seu.', 'Recusar e avisar', true); if (!r) return;
    await rpc('admin_decidir', { qual: id, aprovar: false, texto: r.texto });
    let n = 0; try { n = (await sb.functions.invoke('avisar-vaga', { body: { recusa: id } })).data?.enviados || 0; } catch (e) { console.warn(e); }
    await abrir(); dizer(n ? 'Anúncio recusado. A pessoa recebeu o aviso no celular.' : 'Anúncio recusado. O aviso não chegou no celular, mas a pessoa vê o motivo em "Meus" quando abrir o app.');
  },
  motivo(i) { const c = $('#dlg-c'), t = MOTIVOS[i][1]; if (!c.value.includes(t)) c.value = (c.value.trim() + ' ' + t).trim().slice(0, 300); },

  async resolver(id) { await rpc('admin_denuncia_resolvida', { qual: id }); await abrir(); dizer('Denúncia resolvida.'); },
  async 'resolver-conversa'(id) { await rpc('admin_conversa_resolvida', { qual: id }); await abrir(); dizer('Denúncia resolvida.'); },
  async bloquear(id, b) { if (!await perguntar(`Bloquear ${b.dataset.nome}?`, 'Os anúncios somem do app e a pessoa não consegue mais usar a conta.', 'Bloquear')) return; await rpc('admin_bloquear', { pessoa: id, bloquear: true }); await abrir(); dizer('Pessoa bloqueada.'); },
  async desbloquear(id) { await rpc('admin_bloquear', { pessoa: id, bloquear: false }); await abrir(); dizer('Pessoa desbloqueada.'); },
};
function pintarRapidos(c, a) {
  c.querySelector('.rapidos span').textContent = contaRapidos(a); c.querySelector('[data-acao=area-rapida]').textContent = a.servicos.some(s => s.rapido) ? 'Desligar todos' : 'Ligar todos';
  c.querySelectorAll('.raio').forEach(b => b.setAttribute('aria-pressed', a.servicos.find(s => s.nome === b.dataset.id).rapido));
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-acao]'); if (!b || b.disabled) return;
  b.disabled = true; try { await acoes[b.dataset.acao](b.dataset.id, b); } catch (x) { console.warn(x); dizer(traduzir(x)); } finally { b.disabled = false; }
});
document.addEventListener('input', e => { if (e.target.id === 'mostrar') $('#senha').type = e.target.checked ? 'text' : 'password'; });
document.addEventListener('change', e => { if (e.target.id !== 's-area') return; const nova = !e.target.value; $('#s-nova-l').hidden = !nova; $('#s-nova').required = nova; if (nova) $('#s-nova').focus(); });
document.addEventListener('submit', async e => {
  if (e.target.id !== 'f-servico') return;
  e.preventDefault(); const b = e.target.querySelector('button'); if (b.disabled) return; b.disabled = true;
  const area = $('#s-area').value || $('#s-nova').value.trim(), nome = $('#s-nome').value.trim();
  try {
    await rpc('admin_servico', { qual_area: area, qual_nome: nome }); await abrir(); dizer(`"${nome}" já aparece em ${area}.`);
    const o = [...$('#s-area').options].find(x => x.value.toLowerCase() === area.toLowerCase()); if (o) o.selected = true; $('#s-nome').focus({ preventScroll: true });
  } catch (x) { console.warn(x); dizer(traduzir(x)); } finally { b.disabled = false; }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'f-entrar') return;
  e.preventDefault(); const b = e.target.querySelector('button'), erro = e.target.querySelector('.erro'); if (b.disabled) return; b.disabled = true; erro.hidden = true;
  try { certo(await sb.auth.signInWithPassword({ email: $('#email').value.trim().toLowerCase(), password: $('#senha').value })); await abrir(); }
  catch (x) { console.warn(x); erro.textContent = traduzir(x); erro.hidden = false; } finally { b.disabled = false; }
});
// atualiza sozinho a cada minuto, sem atrapalhar quem está lendo ou respondendo
const tentar = async () => { if (document.visibilityState !== 'visible' || $('#topo').hidden || $('#dlg').open || document.activeElement?.closest("#f-servico") || $("#s-nome")?.value || $('#s-nova')?.value || tela.querySelector('details[open]')) return; try { await abrir(); } catch (e) { console.warn(e); } };
setInterval(tentar, 60000); document.addEventListener('visibilitychange', tentar);

try {
  sb = LOCAL ? (await import('../testes/nuvem-falsa.js')).sb : window.supabase.createClient(C.url, C.chave);
  if ((await sb.auth.getSession()).data.session) await abrir(); else telaEntrar();
} catch (e) { console.warn(e); tela.innerHTML = `<p>${esc(traduzir(e))}</p><a class="botao" href="./">Tentar de novo</a>`; }
if (!LOCAL && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
