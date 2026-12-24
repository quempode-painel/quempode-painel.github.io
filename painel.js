// Painel Trampo Certo: app separado, só para o responsável. O banco confere se a conta é de administrador em cada pedido.
const C = window.CONFIG, LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const $ = s => document.querySelector(s), tela = $('#tela');
// tabela de preços: a mesma de app/app.js. A cobrança liga e desliga na aba Números.
const PRECOS = { diaria: { 1: [5, 10], 2: [7.5, 15], 3: [10, 20] }, emprego: { 1: [10, 20], 2: [15, 30], 3: [20, 40] } }, PRECO_RAPIDO = 2.5, RAPIDO = false; // RAPIDO: serviço rápido desligado por enquanto

const PLANOS = { pro: 'Profissional' };
const custo = v => v.forma === 'rapido' ? PRECO_RAPIDO : PRECOS[v.forma][v.semanas][v.urgente ? 1 : 0];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plural = (n, a, b) => `${n} ${n == 1 ? a : b}`;
const dinheiro = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fone = t => String(t).replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
const hora = q => new Date(q).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const dia = d => new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
let sb, relogio, dados, aba = 'aprovar', tipoVisto = RAPIDO ? 'rapido' : 'diaria';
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
  ['Contra as regras', 'O anúncio não segue as regras de uso do Trampo Certo.']];
function perguntar(titulo, texto, botao, motivo) {
  const d = $('#dlg'); $('#dlg-t').textContent = titulo; $('#dlg-p').textContent = texto; $('#dlg-ok').textContent = botao;
  $('#dlg-l').hidden = $('#dlg-m').hidden = !motivo; $('#dlg-m').innerHTML = MOTIVOS.map(([n], i) => `<button type="button" class="claro" data-acao="motivo" data-id="${i}">${n}</button>`).join(''); $('#dlg-c').value = ''; $('#dlg-c').required = !!motivo; d.returnValue = ''; d.showModal();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'ok' ? { texto: $('#dlg-c').value.trim() } : null), { once: true }));
}

function telaEntrar(erro = '') {
  $('#topo').hidden = $('#abas').hidden = true; aba = 'aprovar'; document.title = 'Painel Trampo Certo'; navigator.clearAppBadge?.().catch(() => { });
  tela.innerHTML = `<form id="f-entrar" class="entrar"><h1>Entrar no painel</h1><p class="fraco">Use o e-mail e a senha da sua conta de administrador do Trampo Certo.</p>
    <label>E-mail<input id="email" type="email" autocomplete="username" required maxlength="120"></label><label>Senha<input id="senha" type="password" autocomplete="current-password" required maxlength="72"></label>
    <label class="marcar"><input type="checkbox" id="mostrar">Mostrar senha</label><p class="erro" role="alert" ${erro ? '' : 'hidden'}>${esc(erro)}</p><button>Entrar</button>
    <p class="fraco">Esqueceu ou ainda não criou a senha? <a href="${esc(C.app)}?p=entrar" target="_blank" rel="noopener">Crie uma nova no Trampo Certo</a> e volte aqui.</p></form>`;
}
const cartao = (v, extra, botoes) => {
  const valor = v.valor ? dinheiro(v.valor) + ' ' + ({ hora: 'por hora', dia: 'por dia', servico: 'pelo serviço', mes: 'por mês' })[v.cobranca] : 'Valor a combinar';
  const junto = [v.almoco && 'com almoço', v.transporte && 'com transporte'].filter(Boolean).join(', ');
  return `<article class="cartao"><h3>${esc(v.titulo)}</h3><p>${{ rapido: 'Serviço rápido', diaria: 'Diária', emprego: 'Emprego' }[v.forma]}. ${esc(v.tipo)}${v.servico ? ': ' + esc(v.servico) : ''}. <b>${valor}</b>${junto ? ', ' + junto : ''}</p>
    <p>${esc(v.lugar)}. ${v.inicio ? `Começa ${dia(v.inicio)}. ` : v.forma === 'diaria' ? 'Data a combinar. ' : ''}${v.horario ? 'Horário: ' + esc(v.horario) + '. ' : ''}${v.dias ? plural(v.dias, 'dia', 'dias') + '. ' : ''}${plural(v.pessoas, 'vaga', 'vagas')}.</p><p>Anunciante: ${esc(v.quem)}</p>
    <p class="fraco">${v.forma === 'rapido' ? '3 dias' : plural(v.semanas, 'semana', 'semanas')}${v.urgente ? ', urgente' : ''}: ${dinheiro(custo(v))}${dados.cobranca.ligada ? '' : ' (grátis no lançamento)'}</p>
    ${v.detalhes ? `<p class="texto">${esc(v.detalhes)}</p>` : ''}<p class="fraco">Cadastro: ${esc(v.dono_nome)}, ${esc(fone(v.whatsapp))}</p>${extra}
    <div class="acoes">${botoes}<button class="claro perigo" data-acao="bloquear" data-id="${esc(v.dono)}" data-nome="${esc(v.dono_nome)}">Bloquear pessoa</button></div></article>`;
};
const empresa = (e, botoes, extra = '') => { const d = e.dados, igual = (a, b) => a ? a === b ? ' (igual ao da Receita)' : `. Na Receita: ${esc(/^\d+$/.test(a) ? fone(a) : a)}` : ' (a Receita não tem)';
  const l = e.plano || {};
  return `<article class="cartao">${e.logo ? `<img class="logo" src="${esc(e.logo)}" alt="Logo de ${esc(e.nome)}">` : '<p class="fraco">Sem logo (é opcional)</p>'}<h3>${esc(e.nome)}</h3><p class="${l.ativo ? 'bom' : 'fraco'}">${l.ativo ? `Plano ${PLANOS[l.plano]}${l.gratis ? ' (grátis)' : ''} até ${new Date(l.ate).toLocaleDateString('pt-BR')}: com selo de verificada` : l.plano ? 'Plano vencido: sem selo' : 'Sem plano: sem selo'}</p>${l.pedido && !l.avisou ? `<p class="fraco">Escolheu o plano ${PLANOS[l.pedido]} (${dinheiro(l.falta)}), mas ainda não pagou.</p>` : ''}<p>${esc(d.razao)}${d.mei ? ' (MEI)' : ''}</p><p>CNPJ ${esc(e.cnpj.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5'))}, ${esc(d.situacao.toLowerCase())}. ${esc(d.atividade)}</p><p>${esc(d.endereco)}. ${esc(d.cidade)}</p>
    <p>Telefone: ${esc(fone(e.telefone))}${igual(d.telefone, e.telefone)}</p><p>E-mail: ${esc(e.email)}${igual(d.email, e.email)}</p><p class="fraco">Cadastro feito por ${esc(e.dono_nome)}, ${esc(fone(e.whatsapp))}, ${esc(e.conta)}</p>${extra}<div class="acoes">${botoes}</div></article>`; };
// prometemos resposta em até 72 horas
const prazo = e => { const ate = new Date(e.mudou_em).getTime() + 72 * 36e5; return `<p class="${ate < Date.now() ? 'erro' : 'bom'}">Enviado em ${hora(e.mudou_em)}. ${ate < Date.now() ? 'O prazo de 72 horas passou' : 'Responda até'} ${ate < Date.now() ? 'em ' : ''}${hora(ate)}.</p>`; };
const secao = (titulo, itens, vazio) => itens.length || vazio ? `<section><h2>${titulo}${itens.length ? ` <span class="quantos">${itens.length}</span>` : ''}</h2>${itens.length ? `<div class="grade">${itens.join('')}</div>` : `<p class="fraco">${vazio}</p>`}</section>` : '';
async function abrir() {
  let d;
  try { d = await rpc('admin_painel'); }
  catch (e) {
    if (/permissão/.test(e?.message)) { await sb.auth.signOut(); return telaEntrar('Esta conta não é de administrador.'); }
    if (/jwt|not authenticated|permission denied/i.test(e?.message)) return telaEntrar();
    throw e;
  }
  dados = d; await conferirAviso(); desenhar();
}
// ===== avisos no celular do responsável. A chave é a pública, a mesma do app =====
const CHAVE_AVISOS = 'BOGhJotEj4rXUt2d5AkAdmjHw6ANk5j2OBl52G5H2ZurT586SE69L6Krinv4O5wccl9cgx7BWVRYwgfUNhDF9L0';
const podeAvisar = () => LOCAL || 'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator;
const b64 = s => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let avisoLigado = false, confereAviso = true, erroAviso = '', audio;
async function inscricao() {
  if (LOCAL) { const e = localStorage.getItem('aviso-painel-teste'); return e && { endpoint: e, keys: { p256dh: 'chave-de-teste-123', auth: 'segredo-teste' } }; }
  try { return (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.toJSON() || null; } catch { return null; }
}
// cria a inscrição deste celular. O serviço do celular às vezes falha na primeira vez: tenta até 4 vezes
async function inscrever(doZero) {
  const { pushManager: pm } = await navigator.serviceWorker.ready;
  if (doZero) await (await pm.getSubscription())?.unsubscribe().catch(() => { }); // a antiga pode ter vencido
  for (let n = 1; ; n++) {
    try { return (await pm.getSubscription() || await pm.subscribe({ userVisibleOnly: true, applicationServerKey: b64(CHAVE_AVISOS) })).toJSON(); }
    catch (e) {
      console.warn(e); if (n === 4) throw Object.assign(new Error(`O celular não conseguiu ativar os avisos agora. Confira a internet e tente de novo. (${e.name})`), { code: 'P0001' });
      await new Promise(r => setTimeout(r, n * 1000));
    }
  }
}
// o celular já tinha deixado avisar, mas a inscrição sumiu (saiu da conta, limpou os dados): liga de novo sozinho
async function religarAviso() {
  try { await rpc('admin_aviso', { p: await inscrever(), ligar: true }); avisoLigado = true; erroAviso = ''; } catch (e) { console.warn(e); erroAviso = traduzir(e); }
  document.querySelectorAll('.convite').forEach(c => { c.outerHTML = caixaAvisos(); });
}
async function conferirAviso() { // ao abrir e ao voltar para o painel: garante que este celular continua na lista
  if (!confereAviso) return; confereAviso = false;
  const pode = podeAvisar() && (LOCAL || Notification.permission === 'granted'), s = pode && await inscricao(); avisoLigado = !!s;
  if (s) await rpc('admin_aviso', { p: s, ligar: true }).catch(e => { console.warn(e); avisoLigado = false; });
  else if (pode && !LOCAL && !localStorage.getItem('avisos-desligou')) religarAviso();
}
document.addEventListener('pointerdown', () => { try { audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume(); } catch { } });
function tocar() {
  if (audio?.state !== 'running') return;
  [[659.25, 0], [880, .11], [1318.5, .22]].forEach(([nota, quando]) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + quando;
    o.frequency.value = nota; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .7); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .75);
  });
}
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.chegou) { tocar(); tentar(); } });
async function desligarAviso() {
  const s = await inscricao(); if (!s) return;
  await rpc('admin_aviso', { p: { endpoint: s.endpoint }, ligar: false });
  if (LOCAL) localStorage.removeItem('aviso-painel-teste'); else await (await (await navigator.serviceWorker.getRegistration()).pushManager.getSubscription())?.unsubscribe().catch(() => { });
  avisoLigado = false;
}
// quadro dos avisos: ligado, desligado ou bloqueado no celular (com o passo a passo). O motivo do erro fica na tela
const bloqueado = () => !LOCAL && podeAvisar() && Notification.permission === 'denied';
const quadro = (titulo, dentro) => `<section class="cartao convite"><h2>${titulo}</h2>${dentro}</section>`;
const caixaAvisos = () => avisoLigado ? quadro('Avisos ativados', '<p class="bom">Você recebe notificação de anúncio novo, pagamento e empresa para conferir.</p><p>Deseja desativar?</p><div class="acoes"><button class="claro" data-acao="desligar-aviso">Desativar avisos</button></div>')
  : !podeAvisar() ? quadro('Avisos desligados neste celular', `<p class="fraco">${/iphone|ipad/i.test(navigator.userAgent) ? 'No iPhone, instale o painel na tela de início e abra por lá.' : 'Este navegador não recebe avisos. Tente pelo Chrome.'}</p>`)
  : bloqueado() ? quadro('As notificações estão bloqueadas', `<p>O celular não deixa o Painel avisar você. Para liberar:</p>${matchMedia('(display-mode: standalone)').matches
    ? '<ol><li>Na tela do celular, segure o dedo no ícone do Painel.</li><li>Toque em "Informações do app" (ou no "i").</li><li>Toque em "Notificações" e ligue.</li><li>Volte aqui e toque no botão abaixo.</li></ol>'
    : '<ol><li>Toque no desenho ao lado do endereço, em cima da tela.</li><li>Toque em "Permissões" e depois em "Notificações".</li><li>Escolha "Permitir".</li><li>Volte aqui e toque no botão abaixo.</li></ol>'}<div class="acoes"><button data-acao="ligar-aviso">Já liberei, ativar avisos</button></div>`)
  : quadro('Avisos desligados neste celular', `<p>Você não vai receber notificação de anúncio novo, pagamento nem empresa para conferir.</p>${erroAviso ? `<p class="erro">${esc(erroAviso)}</p>` : ''}<div class="acoes"><button data-acao="ligar-aviso">Ativar avisos</button></div>`);
const CHAVES = { aleatoria: 'Chave aleatória', celular: 'Celular', email: 'E-mail', documento: 'CPF ou CNPJ' };
const tipoDaChave = c => /@/.test(c) ? 'email' : /^\+/.test(c) ? 'celular' : /^\d+$/.test(c) ? 'documento' : 'aleatoria';
const limparChave = (t, c) => t === 'celular' ? '+55' + c.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '') : t === 'documento' ? c.replace(/\D/g, '') : c.trim().toLowerCase();
const avisar = async body => { try { return (await sb.functions.invoke('avisar-vaga', { body })).data?.enviados || 0; } catch (e) { console.warn(e); return 0; } };
const TIPOS = { ...(RAPIDO && { rapido: ['Rápido', 'Serviço rápido'] }), diaria: ['Diária', 'Diária'], emprego: ['Emprego', 'Emprego (carteira assinada)'] };
const contaTipo = a => { const n = a.servicos.filter(s => s[tipoVisto]).length; return n ? `${n} de ${a.servicos.length} aparecem` : 'A área toda está escondida'; };
const ABAS = { aprovar: 'Aprovar', denuncias: 'Denúncias', servicos: 'Serviços', numeros: 'Números' };
function desenhar() {
  const d = dados;
  const n = d.numeros, soma = f => n.aprovados.reduce((s, x) => s + f(x), 0), valor = soma(x => x.n * custo(x)), aprovados = soma(x => x.n);
  const dado = (numero, nome, detalhe) => `<div class="dado"><b>${numero}</b><span>${nome}</span>${detalhe ? `<small>${detalhe}</small>` : ''}</div>`;
  const conferir = d.pagamentos.filter(v => v.avisou), esperando = d.pagamentos.filter(v => !v.avisou);
  const novas = d.empresas.filter(e => e.estado === 'analise'), certas = d.empresas.filter(e => e.estado === 'conferida');
  const planos = d.empresas.filter(e => e.plano?.avisou);
  const pendentes = planos.length + novas.length + d.analise.length + conferir.length + d.denuncias.length + d.conversas.length;
  document.title = (pendentes ? `(${pendentes}) ` : '') + 'Painel Trampo Certo'; (pendentes ? navigator.setAppBadge?.(pendentes) : navigator.clearAppBadge?.())?.catch(() => { });
  $('#topo').hidden = false;
  const quantos = { aprovar: planos.length + d.analise.length + conferir.length + novas.length, denuncias: d.denuncias.length + d.conversas.length };
  $('#abas').hidden = false;
  $('#abas').innerHTML = Object.entries(ABAS).map(([k, t]) => `<button type="button" data-acao="aba" data-id="${k}" ${k === aba ? 'aria-current="page"' : ''}>${t}${quantos[k] ? ` <span class="quantos">${quantos[k]}</span>` : ''}</button>`).join('');
  tela.innerHTML = {
  aprovar: () => caixaAvisos() + secao('Conferir pagamento', conferir.map(v => cartao(v, `<p class="bom">Disse que pagou ${dinheiro(v.falta)} em ${hora(v.avisou)}. Código no Pix: ${esc(v.codigo)}</p>`, `<button data-acao="recebido" data-id="${esc(v.id)}">Recebi, colocar no ar</button><button class="claro" data-acao="nao-caiu" data-id="${esc(v.id)}">Não caiu</button>`)))
    + secao('Conferir pagamento de plano', planos.map(e => empresa(e, `<button data-acao="plano-recebido" data-id="${esc(e.pessoa)}">Recebi, ativar plano</button><button class="claro" data-acao="plano-nao" data-id="${esc(e.pessoa)}">Não caiu</button>`, `<p class="bom">Disse que pagou ${dinheiro(e.plano.falta)} pelo plano ${PLANOS[e.plano.pedido]} em ${hora(e.plano.avisou)}. Código no Pix: ${esc(e.plano.codigo)}</p>`)))
    + secao('Esperando você aprovar', d.analise.map(v => cartao(v, '', `<button data-acao="aprovar" data-id="${esc(v.id)}">Aprovar</button><button class="claro" data-acao="recusar" data-id="${esc(v.id)}">Recusar</button>`)), 'Nenhum anúncio esperando.')
    + secao('Empresas para conferir', novas.map(e => empresa(e, `<button data-acao="empresa-ok" data-id="${esc(e.pessoa)}">Aceitar empresa</button><button class="claro" data-acao="empresa-nao" data-id="${esc(e.pessoa)}">Recusar</button>`, prazo(e))))
    + secao('Aceitos, esperando o Pix', esperando.map(v => cartao(v, `<p class="fraco">Falta pagar ${dinheiro(v.falta)}. Código no Pix: ${esc(v.codigo)}</p>`, `<button data-acao="recebido" data-id="${esc(v.id)}">Recebi, colocar no ar</button>`))),
  denuncias: () => secao('Anúncios denunciados', d.denuncias.map(v => cartao(v, `<p class="erro texto">Denúncia: ${esc(v.texto)}</p>`, `<button data-acao="recusar" data-id="${esc(v.id)}">Tirar do ar</button><button class="claro" data-acao="resolver" data-id="${esc(v.denuncia)}">Está tudo certo</button>`)), 'Nenhum anúncio denunciado.')
    + secao('Conversas denunciadas', d.conversas.map(c => `<article class="cartao"><h3>${esc(c.titulo)}</h3><p class="erro texto">${esc(c.quem_nome)} denunciou ${esc(c.acusado_nome)}: ${esc(c.texto)}</p><details><summary>Ler a conversa (${plural(c.copia.length, 'mensagem', 'mensagens')})</summary>${c.copia.map(m => `<p class="texto"><b>${esc(m.nome)}</b>, ${hora(m.quando)}<br>${esc(m.texto)}</p>`).join('')}</details><div class="acoes"><button data-acao="resolver-conversa" data-id="${esc(c.id)}">Está tudo certo</button><button class="claro perigo" data-acao="bloquear" data-id="${esc(c.acusado)}" data-nome="${esc(c.acusado_nome)}">Bloquear pessoa</button></div></article>`), 'Nenhuma conversa denunciada.')
    + secao('Pessoas bloqueadas', d.bloqueados.map(p => `<article class="cartao"><h3>${esc(p.nome)}</h3><div class="acoes"><button class="claro" data-acao="desbloquear" data-id="${esc(p.id)}">Desbloquear</button></div></article>`), 'Ninguém bloqueado.'),
  servicos: () => `<section><h2>Adicionar serviço</h2><p class="fraco">O serviço novo entra em Diária e em Emprego. Depois, esconda onde não quiser.</p><form id="f-servico" class="cartao"><label>Área<select id="s-area">${d.areas.map(a => `<option value="${esc(a.area)}">${esc(a.area)}</option>`).join('')}<option value="">Criar uma área nova</option></select></label>
      <label id="s-nova-l" hidden>Nome da área nova<input id="s-nova" minlength="2" maxlength="30" placeholder="Ex.: Festas e eventos"></label><label>Nome do serviço<input id="s-nome" required minlength="2" maxlength="40" autocomplete="off" placeholder="Ex.: Montador de móveis"></label><div class="acoes"><button>Adicionar</button></div></form></section>
    <section><h2>O que aparece em cada tipo</h2>
      <div class="tipos" role="group" aria-label="Tipo de anúncio">${Object.entries(TIPOS).map(([k, t]) => `<button type="button" data-acao="tipo" data-id="${k}" aria-pressed="${k === tipoVisto}">${t[0]}</button>`).join('')}</div>
      <p class="fraco">Escolha o que aparece em <b>${TIPOS[tipoVisto][1]}</b>. Toque no botão para mostrar ou esconder. ${tipoVisto === 'rapido' ? 'Aqui não existe a opção "Outro".' : 'A opção "Outro" aparece enquanto a área tiver algum serviço à mostra.'}</p>
      <div class="grade">${d.areas.map(a => `<article class="cartao"><h3>${esc(a.area)}</h3><div class="conta"><span>${contaTipo(a)}</span><button class="claro" data-acao="area-tipo" data-id="${esc(a.area)}">${a.servicos.some(s => s[tipoVisto]) ? 'Esconder todos' : 'Mostrar todos'}</button></div><ul class="servicos">${a.servicos.map(s => `<li><span>${esc(s.nome)}${s.no_ar ? ` <small>${s.no_ar} no ar</small>` : ''}</span><button class="claro chave" data-acao="servico-tipo" data-id="${esc(s.nome)}" data-area="${esc(a.area)}" aria-pressed="${!!s[tipoVisto]}" aria-label="Mostrar ${esc(s.nome)} em ${TIPOS[tipoVisto][1]}">${s[tipoVisto] ? 'Aparece' : 'Escondido'}</button><button class="claro excluir" data-acao="tirar-servico" data-id="${esc(s.nome)}" data-area="${esc(a.area)}" aria-label="Excluir ${esc(s.nome)}">Excluir</button></li>`).join('')}</ul></article>`).join('')}</div></section>`,
  numeros: () => `<section><h2>Números</h2><div class="dados">
      ${dado(n.pessoas, n.pessoas === 1 ? 'pessoa cadastrada' : 'pessoas cadastradas', `${n.hoje} hoje, ${n.semana} nos últimos 7 dias`)}
      ${dado(n.instalacoes, n.instalacoes === 1 ? 'celular com o app' : 'celulares com o app', `${n.instalacoes_semana} nos últimos 7 dias`)}
      ${dado(dinheiro(n.recebido), 'recebido', d.cobranca.ligada ? `${plural(n.pagos, 'pagamento confirmado', 'pagamentos confirmados')} por você` : `Lançamento grátis. Pela tabela, seriam ${dinheiro(valor)} em ${plural(aprovados, 'anúncio aprovado', 'anúncios aprovados')}.`)}
      ${dado(n.no_ar, n.no_ar === 1 ? 'anúncio no ar' : 'anúncios no ar')}
      ${dado(n.candidaturas, n.candidaturas === 1 ? 'candidatura' : 'candidaturas', plural(n.conversas, 'conversa começada', 'conversas começadas'))}
      ${dado(n.avisos, n.avisos === 1 ? 'pessoa com avisos ligados' : 'pessoas com avisos ligados')}</div>
      <p class="fraco">Dos cadastros: ${n.trabalhar} para trabalhar, ${n.contratar} para contratar e ${n.ambos} para os dois.${n.incompletos ? ` Mais ${plural(n.incompletos, 'pessoa criou conta', 'pessoas criaram conta')} sem terminar o cadastro.` : ''}</p></section>
    ${caixaAvisos()}
    <section><h2>Cobrança dos anúncios</h2><form id="f-cobranca" class="cartao"><p class="${d.cobranca.ligada ? 'bom' : 'fraco'}">${d.cobranca.ligada ? 'Ligada: o anúncio aceito só vai ao ar depois que você confirmar o Pix.' : 'Desligada: anunciar é grátis, e o anúncio aceito vai direto ao ar.'}</p>
      <label>Tipo da chave Pix<select id="k-tipo">${Object.entries(CHAVES).map(([k, t]) => `<option value="${k}" ${k === tipoDaChave(d.cobranca.chave) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Chave Pix<input id="k-chave" required maxlength="77" autocomplete="off" value="${esc(d.cobranca.chave)}"></label><label>Nome de quem recebe, igual ao do banco<input id="k-nome" required minlength="3" maxlength="25" autocomplete="off" value="${esc(d.cobranca.nome)}"></label>
      <p class="fraco">A chave e o nome aparecem para quem for pagar. A chave aleatória não mostra seu CPF nem seu telefone.</p>
      <div class="acoes"><button>${d.cobranca.ligada ? 'Salvar' : 'Começar a cobrar'}</button>${d.cobranca.ligada ? '<button type="button" class="claro" data-acao="parar-cobranca">Parar de cobrar</button>' : ''}</div></form></section>`
    + secao('Empresas conferidas', certas.map(e => empresa(e, `<button class="claro" data-acao="empresa-nao" data-id="${esc(e.pessoa)}">Cancelar aprovação</button>`))),
  }[aba]();
}
const acoes = {
  aba(k) { aba = k; desenhar(); scrollTo(0, 0); $('#abas [aria-current]').focus({ preventScroll: true }); },
  tipo(k) { const y = scrollY; tipoVisto = k; desenhar(); scrollTo(0, y); $('.tipos [aria-pressed=true]').focus({ preventScroll: true }); },
  async 'servico-tipo'(nome, b) { // muda só este cartão, para a tela não pular
    const a = dados.areas.find(x => x.area === b.dataset.area), s = a.servicos.find(x => x.nome === nome), t = tipoVisto, ligar = !s[t];
    await rpc('admin_servico_tipo', { qual_area: a.area, qual_nome: nome, qual_tipo: t, ligar }); s[t] = ligar; pintarTipo(b.closest('article'), a);
  },
  async 'area-tipo'(area, b) {
    const a = dados.areas.find(x => x.area === area), t = tipoVisto, ligar = !a.servicos.some(s => s[t]);
    await rpc('admin_servico_tipo', { qual_area: area, qual_nome: null, qual_tipo: t, ligar }); a.servicos.forEach(s => { s[t] = ligar; }); pintarTipo(b.closest('article'), a);
  },
  async 'tirar-servico'(nome, b) {
    const area = b.dataset.area, ultimo = dados.areas.find(a => a.area === area)?.servicos.length === 1;
    if (!await perguntar(`Excluir "${nome}"?`, (ultimo ? `É o último serviço de ${area}: a área também some do app. ` : 'Some dos três tipos: Rápido, Diária e Emprego. ') + 'Os anúncios já feitos continuam iguais.', 'Excluir')) return;
    await rpc('admin_servico', { qual_area: area, qual_nome: nome, tirar: true }); await abrir(); dizer('Serviço excluído da lista.');
  },
  atualizar: async () => { await abrir(); dizer('Atualizado.'); },
  async sair() { await desligarAviso().catch(e => console.warn(e)); confereAviso = true; await sb.auth.signOut({ scope: 'local' }); telaEntrar(); },
  async aprovar(id) {
    await rpc('admin_decidir', { qual: id, aprovar: true }); const n = await avisar({ decisao: id }); await abrir();
    const falta = dados.pagamentos.some(v => v.id === id); if (!falta) avisar({ vaga: id });
    dizer((falta ? 'Anúncio aceito. Ele vai ao ar depois do pagamento.' : 'Anúncio no ar.') + (n ? ' A pessoa recebeu o aviso no celular.' : ' O aviso não chegou no celular, mas a pessoa vê em "Meus".'));
  },
  async recebido(id) {
    const v = dados.pagamentos.find(x => x.id === id); if (!await perguntar(`Recebeu ${dinheiro(v.falta)}?`, `Confira no extrato do seu banco antes. Código no Pix: ${v.codigo}. O anúncio vai ao ar agora.`, 'Sim, recebi')) return;
    await rpc('admin_pagamento', { qual: id, recebido: true }); await avisar({ decisao: id }); avisar({ vaga: id }); await abrir(); dizer('Pagamento confirmado. Anúncio no ar.');
  },
  async 'nao-caiu'(id) {
    if (!await perguntar('O Pix não caiu?', 'A pessoa recebe de novo o pedido de pagamento, e o anúncio continua fora do ar.', 'Pedir de novo')) return;
    await rpc('admin_pagamento', { qual: id, recebido: false }); await avisar({ decisao: id }); await abrir(); dizer('Pedimos o pagamento de novo.');
  },
  async 'plano-recebido'(id) {
    const e = dados.empresas.find(x => x.pessoa === id), l = e.plano; if (!await perguntar(`Recebeu ${dinheiro(l.falta)}?`, `Confira no extrato do seu banco antes. Código no Pix: ${l.codigo}. O plano ${PLANOS[l.pedido]} de ${e.nome} vale 30 dias a partir de agora.`, 'Sim, recebi')) return;
    await rpc('admin_plano', { qual: id, recebido: true }); await abrir(); dizer('Pagamento confirmado. Plano ativado.');
  },
  async 'plano-nao'(id) {
    if (!await perguntar('O Pix não caiu?', 'A empresa vê de novo o pedido de pagamento quando abrir o app.', 'Pedir de novo')) return;
    await rpc('admin_plano', { qual: id, recebido: false }); await abrir(); dizer('Pedimos o pagamento de novo.');
  },
  async 'empresa-ok'(id) {
    if (!await perguntar('Aceitar a empresa?', 'O CNPJ existe, mas qualquer pessoa pode digitar o CNPJ de outra. Na dúvida, ligue para o telefone da Receita antes. Confira também se a logo é mesmo dela. A logo aparece nos anúncios; o selo de verificada, só com plano mensal.', 'Aceitar')) return;
    await rpc('admin_empresa', { qual: id, aceitar: true }); await abrir(); dizer('Empresa aceita. A pessoa vê a resposta no sino.');
  },
  async 'empresa-nao'(id) {
    if (!await perguntar('Recusar o cadastro da empresa?', 'A logo e o selo não aparecem nos anúncios. A pessoa vê que não foi aprovado e pode corrigir.', 'Recusar')) return;
    await rpc('admin_empresa', { qual: id, aceitar: false }); await abrir(); dizer('Cadastro da empresa recusado.');
  },
  async 'ligar-aviso'(_, b) {
    b.textContent = 'Ativando...'; erroAviso = '';
    try {
      if (LOCAL) localStorage.setItem('aviso-painel-teste', 'https://teste.local/painel-' + crypto.randomUUID());
      else {
        const r = await Notification.requestPermission();
        if (r !== 'granted') { erroAviso = 'Falta permitir: quando o celular perguntar, toque em "Permitir".'; return dizer(r === 'denied' ? 'As notificações estão bloqueadas. Siga os passos do quadro.' : erroAviso); }
        await inscrever(true);
      }
      await rpc('admin_aviso', { p: await inscricao(), ligar: true }); avisoLigado = true; localStorage.removeItem('avisos-desligou'); dizer('Pronto! Avisos ativados neste celular.');
    } catch (e) { console.warn(e); erroAviso = traduzir(e); dizer(erroAviso); } finally { desenhar(); }
  },
  async 'desligar-aviso'() { await desligarAviso(); localStorage.setItem('avisos-desligou', '1'); desenhar(); dizer('Avisos desligados neste celular.'); },
  async 'parar-cobranca'() {
    if (!await perguntar('Parar de cobrar?', 'Anunciar volta a ser grátis.' + (dados.pagamentos.length ? ` ${plural(dados.pagamentos.length, 'anúncio que esperava', 'anúncios que esperavam')} pagamento vai para o ar agora.` : ''), 'Parar de cobrar')) return;
    await rpc('admin_cobranca', { ligar: false, chave_pix: '', recebedor: '' }); await abrir(); dizer('Cobrança desligada.');
  },
  async recusar(id) {
    const r = await perguntar('Por que recusar?', 'A pessoa recebe o motivo no app e pode corrigir. Toque em um motivo pronto ou escreva o seu.', 'Recusar e avisar', true); if (!r) return;
    await rpc('admin_decidir', { qual: id, aprovar: false, texto: r.texto });
    const n = await avisar({ decisao: id });
    await abrir(); dizer(n ? 'Anúncio recusado. A pessoa recebeu o aviso no celular.' : 'Anúncio recusado. O aviso não chegou no celular, mas a pessoa vê o motivo em "Meus" quando abrir o app.');
  },
  motivo(i) { const c = $('#dlg-c'), t = MOTIVOS[i][1]; if (!c.value.includes(t)) c.value = (c.value.trim() + ' ' + t).trim().slice(0, 300); },

  async resolver(id) { await rpc('admin_denuncia_resolvida', { qual: id }); await abrir(); dizer('Denúncia resolvida.'); },
  async 'resolver-conversa'(id) { await rpc('admin_conversa_resolvida', { qual: id }); await abrir(); dizer('Denúncia resolvida.'); },
  async bloquear(id, b) { if (!await perguntar(`Bloquear ${b.dataset.nome}?`, 'Os anúncios somem do app e a pessoa não consegue mais usar a conta.', 'Bloquear')) return; await rpc('admin_bloquear', { pessoa: id, bloquear: true }); await abrir(); dizer('Pessoa bloqueada.'); },
  async desbloquear(id) { await rpc('admin_bloquear', { pessoa: id, bloquear: false }); await abrir(); dizer('Pessoa desbloqueada.'); },
};
function pintarTipo(c, a) {
  c.querySelector('.conta span').textContent = contaTipo(a); c.querySelector('[data-acao=area-tipo]').textContent = a.servicos.some(s => s[tipoVisto]) ? 'Esconder todos' : 'Mostrar todos';
  c.querySelectorAll('.chave').forEach(b => { const x = !!a.servicos.find(s => s.nome === b.dataset.id)[tipoVisto]; b.setAttribute('aria-pressed', x); b.textContent = x ? 'Aparece' : 'Escondido'; });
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
  if (e.target.id !== 'f-cobranca') return;
  e.preventDefault(); const chave = limparChave($('#k-tipo').value, $('#k-chave').value), nome = $('#k-nome').value.trim(), nova = !dados.cobranca.ligada;
  if (!await perguntar(nova ? 'Começar a cobrar?' : 'Salvar a chave Pix?', `Os pagamentos vão para ${nome}, chave ${chave}. Confira com calma: se estiver errada, o dinheiro vai para outra pessoa.`, nova ? 'Começar a cobrar' : 'Salvar')) return;
  try { await rpc('admin_cobranca', { ligar: true, chave_pix: chave, recebedor: nome }); await abrir(); dizer(nova ? 'Cobrança ligada. Os próximos anúncios aceitos pedem o Pix.' : 'Chave Pix salva.'); } catch (x) { console.warn(x); dizer(traduzir(x)); }
});
document.addEventListener('input', e => { const f = e.target.closest('#f-cobranca'); if (f) f.dataset.mexeu = 1; });
document.addEventListener('submit', async e => {
  if (e.target.id !== 'f-entrar') return;
  e.preventDefault(); const b = e.target.querySelector('button'), erro = e.target.querySelector('.erro'); if (b.disabled) return; b.disabled = true; erro.hidden = true;
  try { certo(await sb.auth.signInWithPassword({ email: $('#email').value.trim().toLowerCase(), password: $('#senha').value })); await abrir(); }
  catch (x) { console.warn(x); erro.textContent = traduzir(x); erro.hidden = false; } finally { b.disabled = false; }
});
// atualiza sozinho a cada minuto, sem atrapalhar quem está lendo ou respondendo
const tentar = async () => { if (document.visibilityState !== 'visible' || $('#topo').hidden || $('#dlg').open || $('#f-cobranca')?.dataset.mexeu || document.activeElement?.closest("#f-servico") || $("#s-nome")?.value || $('#s-nova')?.value || tela.querySelector('details[open]')) return; try { await abrir(); } catch (e) { console.warn(e); } };
setInterval(tentar, 60000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') confereAviso = true; tentar(); });

try {
  sb = LOCAL ? (await import('../testes/nuvem-falsa.js')).sb : window.supabase.createClient(C.url, C.chave);
  if ((await sb.auth.getSession()).data.session) await abrir(); else telaEntrar();
} catch (e) { console.warn(e); tela.innerHTML = `<p>${esc(traduzir(e))}</p><a class="botao" href="./">Tentar de novo</a>`; }
if (!LOCAL && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
