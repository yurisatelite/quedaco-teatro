// Apresentação "FIGHT!" e início do combate. O aviso viaja numa flag do Combate:
// só a Mestra grava, e todos os clientes conectados recebem pelo hook updateCombat.
import {ID, uid, escape as e} from './model.mjs';
import {prepareDuelArena, openArena} from './arena.mjs';

export const INTRO_MS=4800;
/** Quando os dois painéis já cobrem a tela: a troca de mapa acontece escondida. */
export const COVER_MS=900;
const FADE_MS=350;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const rows=value=>Array.from(value??[]);
const byId=(list,id)=>list?.get?.(id)??rows(list).find(row=>row.id===id);

export function introPayload(event,actors){
  return {key:uid(),fighters:[0,1].map(side=>{
    const id=event.duel?.participants?.[side],actor=byId(actors,id),line=event.lineup?.[side]?.[0];
    return {
      name:actor?.name??line?.name??event.sides[side],
      img:actor?.prototypeToken?.texture?.src||actor?.img||line?.img||'icons/svg/mystery-man.svg',
      role:line?.role&&line.role!=='Classe não definida'?line.role:''
    };
  })};
}

function preparedFight(event,game){
  const scene=byId(game.scenes,event.duel.sceneId),combat=byId(game.combats,event.duel.combatId);
  const tokens=rows(scene?.tokens).filter(token=>token.flags?.[ID]?.arena?.eventId===event.id);
  return scene&&combat&&!combat.round&&tokens.length===2?{sceneId:scene.id,combatId:combat.id}:null;
}

/** Monta o Anel se preciso, apresenta os lutadores a todos e começa a rodada 1. */
export async function runFight(event,{game=globalThis.game,state,onLive,arena={prepareDuelArena,openArena},sleep=wait}={}){
  if(!game.user?.isGM)throw Error('Somente a Mestra pode começar a luta.');
  if(!event?.duel)throw Error('Esta prova não é um Duelo do Anel.');
  if(!['open','closed'].includes(event.status))throw Error('Esta luta já começou ou terminou.');
  const setup=preparedFight(event,game)??await arena.prepareDuelArena(event,{game,state});
  await onLive?.(setup);
  const combat=byId(game.combats,setup.combatId);
  if(!combat)throw Error('O combate desta luta não foi encontrado.');
  const started=Date.now();
  await combat.update({[`flags.${ID}.intro`]:introPayload(event,game.actors)});
  await sleep(COVER_MS);
  await arena.openArena(setup.sceneId,{game});
  await sleep(Math.max(0,INTRO_MS-(Date.now()-started)));
  if(game.paused)game.togglePause(false,{broadcast:true});
  await combat.startCombat();
  return setup;
}

/** Mostra de novo a apresentação, sem mexer nos turnos. */
export async function replayIntro(event,{game=globalThis.game}={}){
  if(!game.user?.isGM)throw Error('Somente a Mestra pode repetir a apresentação.');
  const combat=byId(game.combats,event?.duel?.combatId);
  if(!combat)throw Error('O combate desta luta não existe mais.');
  await combat.update({[`flags.${ID}.intro`]:introPayload(event,game.actors)});
}

export function introHTML({fighters}){
  const media=src=>/\.(webm|mp4|m4v)(\?|$)/i.test(src)?`<video src="${e(src)}" autoplay loop muted playsinline></video>`:`<img src="${e(src)}" alt="">`;
  const side=(fighter,name)=>`<section class="tf-side tf-${name}"><div class="tf-token">${media(fighter.img)}</div><div class="tf-name"><b>${e(fighter.name)}</b>${fighter.role?`<small>${e(fighter.role)}</small>`:''}</div></section>`;
  return `${side(fighters[0],'left')}${side(fighters[1],'right')}<div class="tf-flash"></div><strong class="tf-word">FIGHT!</strong>`;
}

let finish=null;
/** Toca a apresentação neste cliente. Clique ou Esc pula só na própria tela. */
export function playIntro(payload,{doc=globalThis.document,duration=INTRO_MS}={}){
  if(!Array.isArray(payload?.fighters)||payload.fighters.length!==2)return Promise.resolve();
  finish?.();
  return new Promise(resolve=>{
    const root=doc.createElement('div');
    root.className='teatro-fight';root.setAttribute('role','img');
    root.setAttribute('aria-label',`Luta: ${payload.fighters.map(f=>f.name).join(' contra ')}`);
    root.innerHTML=introHTML(payload);
    let timer;
    const end=()=>{
      if(finish!==end)return;
      finish=null;clearTimeout(timer);doc.removeEventListener('keydown',onKey,true);
      root.classList.add('is-leaving');setTimeout(()=>root.remove(),FADE_MS);resolve();
    };
    const onKey=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();end();}};
    finish=end;
    root.addEventListener('click',end);doc.addEventListener('keydown',onKey,true);
    doc.body.append(root);timer=setTimeout(end,duration);
  });
}
