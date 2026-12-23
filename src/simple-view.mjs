// Interface enxuta: só "Participar" (inscrever e lutar pelo prêmio) e "Apostar".
// As demais seções continuam em view.mjs e os dados gravados não são alterados.
import {escape as e, money} from './model.mjs';
import {duelistSelectors, playerBetForms} from './circuit-view.mjs';

const DUEL='Duelo do Anel';
const STATE={open:'Apostas abertas',closed:'Apostas encerradas',live:'Em andamento',settled:'Encerrada',void:'Anulada'};
const BET={pending:'Aguardando resultado',won:'Ganhou',lost:'Perdeu',refunded:'Devolvida'};
const done=ev=>ev.status==='settled'||ev.status==='void';
const btn=(action,label,attrs='')=>`<button type="button" data-qt-action="${action}" ${attrs}>${label}</button>`;
const face=img=>`<img src="${e(img||'icons/svg/mystery-man.svg')}" alt="">`;
const memberForm=(action,actorId,label)=>`<form data-qt-form="member"><input type="hidden" name="action" value="${action}"><input type="hidden" name="actorId" value="${e(actorId)}"><button type="submit" class="qt-primary">${label}</button></form>`;

function fighters(s,ev,side){
  const rows=ev.lineup?.[side]??s.teams?.find(t=>t.id===ev.teamIds?.[side])?.members??[];
  return rows.filter(m=>m.actorId);
}

function fightCard(s,ev,manage,controls=''){
  const sides=ev.sides.map((name,side)=>`<section><div class="qt-lineup">${fighters(s,ev,side).map(m=>`<span class="qt-lineup-person">${face(m.img)}</span>`).join('')}</div><h3>${e(name)}</h3><small>paga ${money(ev.odds[side])}× a quem apostar</small></section>`).join('<b class="qt-vs">VS</b>');
  let result='';
  if(ev.status==='void')result='<div class="qt-result">Luta anulada. As apostas voltam para quem apostou.</div>';
  else if(ev.status==='settled')result=`<div class="qt-result"><strong>Vencedor: ${e(ev.sides[ev.winner])}</strong><p>Prêmio: ${e(ev.reward||'a anunciar')}</p>${manage?`<small>Entregue o prêmio na ficha do vencedor.</small><div class="qt-actions">${fighters(s,ev,ev.winner).map(m=>btn('open-actor',`Abrir ficha de ${e(m.name)}`,`data-actor-id="${e(m.actorId)}"`)).join('')}</div>`:''}</div>`;
  return `<article class="qt-event-tile"><span class="qt-badge qt-state-${ev.status}">${STATE[ev.status]}</span> <small>${e(ev.name)}</small><div class="qt-matchup">${sides}</div>${done(ev)?result:`<p class="qt-reward">Prêmio do vencedor: <b>${e(ev.reward||'a anunciar')}</b></p>`}${controls}</article>`;
}

function fightControls(ev){
  const id=`data-id="${e(ev.id)}"`;
  const winners=ev.sides.map((name,side)=>btn('settle',`Venceu: ${e(name)}`,`${id} data-winner="${side}" class="qt-primary"`)).join('');
  const sceneId=ev.duel?.sceneId??ev.battle?.sceneId;
  const map=(ev.duel&&ev.status!=='live'?btn('prepare-duel',sceneId?'Remontar o Anel':'Montar o Anel (mapa e iniciativa)',id):'')+(sceneId?btn('open-arena','Abrir mapa',id):'');
  const fight=!ev.duel?'':ev.status==='live'?(ev.duel.combatId?btn('replay-intro','Repetir apresentação',id):''):btn('fight','FIGHT! · Começar a luta',`${id} class="qt-primary qt-fight-button"`);
  return `<div class="qt-actions">${fight}${ev.status==='open'?btn('lock','Encerrar apostas',id):''}${map}</div><div class="qt-actions">${winners}${btn('settle','Anular luta',`${id} data-winner="void"`)}</div>`;
}

function newFight(s,actors){
  if(!s.entries.some(r=>r.category==='game'&&r.name===DUEL&&r.revealed))return `<article class="qt-card"><p>O ${DUEL} está desativado.</p>${btn('toggle-game','Reativar o duelo','data-id="duelo" class="qt-primary"')}</article>`;
  const selectors=duelistSelectors(s,actors).replaceAll('<select ','<select required ').replaceAll('Automático · NPC da equipe','Escolha quem luta').replaceAll('Duelista ','Lutador ');
  return `<form data-qt-form="circuit-events" class="qt-builder"><h3>Abrir uma luta</h3><input type="hidden" name="game" value="${DUEL}"><input type="hidden" name="mode" value="table"><input type="hidden" name="count" value="1">${selectors}<label>Prêmio do vencedor (pilas ou itens)<input name="reward" maxlength="200" placeholder="60 pilas"></label><div class="qt-actions"><button type="submit" class="qt-primary">Abrir luta para apostas</button><button type="submit" name="start" value="fight" class="qt-primary qt-fight-button">FIGHT! · Lutar agora</button></div></form>`;
}

function joinTab(s,{manage,preview,registered,actors}){
  const members=s.memberships??[];
  const active=s.events.filter(ev=>!done(ev)),finished=s.events.filter(done).reverse();
  const cards=(rows,controls)=>rows.map(ev=>fightCard(s,ev,manage,controls?controls(ev):'')).join('');
  const history=finished.length?`<details class="qt-drawer qt-finished" ${manage?'open':''}><summary>Lutas encerradas · ${finished.length}</summary>${cards(finished)}</details>`:'';
  if(manage){
    const entrants=members.map(m=>{const actor=actors.find(a=>a.id===m.actorId);return `<div class="qt-team-person">${face(actor?.img||m.img)}<div><b>${e(actor?.name||m.name)}</b><small>${e(actor?.className||m.role||'')}</small></div>${btn('remove-person','Remover',`data-id="${e(m.actorId)}" class="qt-danger"`)}</div>`;}).join('');
    return `<h2>Participar</h2><article class="qt-card"><h3>Inscritos para lutar · ${members.length}</h3>${entrants||'<p>Ninguém se inscreveu ainda. Mostre o Teatro aos jogadores e peça que se inscrevam.</p>'}</article>${newFight(s,actors)}${cards(active,fightControls)}${history}`;
  }
  const mine=actors.filter(a=>a.type==='character').map(actor=>{
    const member=members.find(m=>m.actorId===actor.id);
    return `<article class="qt-card qt-member-card"><div class="qt-member-head">${face(actor.img)}<div><b>${e(actor.name)}</b><small>${money(actor.cash)} pilas</small></div></div>${member?'<p><span class="qt-badge qt-state-open">Inscrito</span> O mestre escolhe quem entra na próxima luta.</p>':memberForm('register',actor.id,'Quero lutar · inscrição 10 pilas')}</article>`;
  }).join('');
  const fights=registered||preview?`<h3>Lutas</h3>${cards(active)||'<p class="qt-empty">Nenhuma luta aberta no momento.</p>'}${history}`:'<p class="qt-help">Inscreva um personagem para ver as lutas e apostar. A inscrição é paga uma única vez.</p>';
  return `<h2>Participar</h2>${preview?'<p class="qt-help">Aqui cada jogador vê o próprio personagem e o botão de inscrição.</p>':`${btn('refresh-member','Atualizar personagens e saldo')}<div class="qt-member-grid">${mine||'<p>Nenhum personagem próprio disponível nesta conta.</p>'}</div>`}${fights}`;
}

function betsTab(s,{manage,preview,registered,actors}){
  const bets=(manage?s.bets:s.playerBets??s.bets)??[];
  const eventName=id=>s.events.find(ev=>ev.id===id);
  if(manage){
    const open=s.events.filter(ev=>!done(ev));
    const rows=bets.filter(b=>open.some(ev=>ev.id===b.eventId));
    const table=list=>`<div class="qt-table"><table><thead><tr><th>Apostador</th><th>Luta / palpite</th><th>Aposta</th><th>Estado</th><th>Retorno</th></tr></thead><tbody>${list.map(b=>{const ev=eventName(b.eventId);return `<tr><td>${e(b.bettor)}</td><td>${e(ev?.name)} / ${e(ev?.sides[b.side])}</td><td>${money(b.stake)}</td><td>${BET[b.status]}</td><td>${money(b.payout)}</td></tr>`;}).join('')}</tbody></table></div>`;
    const past=bets.filter(b=>!rows.includes(b));
    return `<h2>Apostar</h2><p>Os jogadores apostam na própria janela. Ao declarar o vencedor na aba Participar, as apostas são acertadas e cada jogador resgata o que ganhou.</p>${rows.length?table(rows):'<p class="qt-empty">Nenhuma aposta em aberto.</p>'}${past.length?`<details class="qt-drawer"><summary>Apostas já acertadas · ${past.length}</summary>${table([...past].reverse())}</details>`:''}`;
  }
  const own=actors.filter(a=>s.memberships?.some(m=>m.actorId===a.id)||bets.some(b=>b.actorId===a.id));
  if(!own.length)return `<h2>Apostar</h2><p class="qt-empty">${preview?'Aqui cada jogador aposta nas lutas abertas e resgata os ganhos.':'Inscreva um personagem na aba Participar para apostar.'}</p>`;
  const tickets=own.map(a=>`<article class="qt-card"><h3>${e(a.name)}</h3>${bets.filter(b=>b.actorId===a.id).map(b=>`<p><span class="qt-badge">${BET[b.status]}</span> ${e(eventName(b.eventId)?.name??'Luta')} · apostou ${money(b.stake)} pilas · retorno ${money(b.payout)}${b.claimed?' · resgatado':''}</p>`).join('')||'<p>Nenhuma aposta ainda.</p>'}${memberForm('claim',a.id,'Resgatar ganhos em dinheiro')}</article>`).join('');
  const others=(s.memberships??[]).filter(m=>m.bettor&&m.player!==false);
  return `<h2>Apostar</h2>${registered?playerBetForms(s,actors).replaceAll('<details class="qt-drawer">','<details class="qt-drawer" open>'):''}<h3>Minhas apostas</h3>${tickets}${others.length?`<details class="qt-drawer"><summary>Saldo de quem está apostando</summary>${others.map(m=>`<p>${e(m.name)} · ${money(m.cash??0)} pilas</p>`).join('')}</details>`:''}`;
}

export function simpleView({state:s,gm=false,preview=false,tab='join',notice='',published=null,actors=[]}){
  const manage=gm&&!preview;
  const current=tab==='bets'||tab==='my-bets'?'bets':'join';
  const registered=actors.some(a=>(s?.memberships??[]).some(m=>m.actorId===a.id));
  const context={manage,preview,registered,actors};
  const body=!s?'<section class="qt-empty"><h2>As cortinas estão fechadas</h2><p>Aguarde o mestre apresentar o Teatro dos Condenados.</p></section>':current==='bets'?betsTab(s,context):joinTab(s,context);
  const toolbar=gm?`<div class="qt-toolbar">${btn('preview',preview?'Voltar ao mestre':'Ver como jogador')}${manage?btn('publish','Mostrar para os jogadores','class="qt-primary"')+btn('withdraw','Fechar apresentação'):''}<small>${published?'Visível para os jogadores':'Jogadores ainda não veem'}${manage&&published&&published.sourceRevision!==s?.revision?' · há mudanças não mostradas':''}</small></div>`:'';
  const nav=s?`<nav class="qt-tabs" aria-label="Seções do Teatro">${[['join','Participar'],['bets','Apostar']].map(([id,label])=>btn('tab',label,`data-id="${id}" aria-pressed="${current===id}"`)).join('')}</nav>`:'';
  return `<div class="qt-shell"><header class="qt-top"><div><small class="qt-brand-kicker">QUEDAÇO</small><strong>TEATRO DOS CONDENADOS</strong><small>COLISEU DE KRAVOKIA · DESERTO DE MIRMIR</small></div><span>${manage?'MESTRE':preview?'PRÉVIA DOS JOGADORES':'JOGADOR'}</span></header>${toolbar}${nav}<main>${body}<p class="qt-notice" role="status">${e(notice)}</p></main></div>`;
}
