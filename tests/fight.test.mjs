import test from 'node:test';
import assert from 'node:assert/strict';
import {runFight,introPayload,introHTML} from '../src/fight.mjs';
const ID='quedaco-teatro';
const actors=[{id:'a',name:'Ana',img:'a.png',prototypeToken:{texture:{src:'token-a.webp'}}},{id:'b',name:'Beto',img:'b.png'}];
const event=(extra={})=>({id:'ev',status:'open',sides:['Ana','Beto'],lineup:[[{name:'Ana',role:'Combatente'}],[{name:'Beto',role:'Classe não definida'}]],duel:{participants:['a','b'],sceneId:'',combatId:''},...extra});
function world(){
  const log=[],combat={id:'c',round:0,async update(data){log.push(['intro',data[`flags.${ID}.intro`].fighters.map(f=>f.name)]);},async startCombat(){this.round=1;log.push(['turnos']);}};
  const game={user:{isGM:true},actors,scenes:[],combats:[combat]};
  const arena={async prepareDuelArena(){log.push(['montar']);return {sceneId:'s',combatId:'c'};},async openArena(id){log.push(['mapa',id]);}};
  return {log,combat,game,arena,sleep:async()=>{}};
}
test('a luta monta o Anel, fecha apostas, apresenta, troca o mapa e só então começa os turnos',async()=>{
  const w=world();await runFight(event(),{...w,onLive:async()=>w.log.push(['ao vivo'])});
  assert.deepEqual(w.log,[['montar'],['ao vivo'],['intro',['Ana','Beto']],['mapa','s'],['turnos']]);
});
test('um Anel já montado é aproveitado; jogador e luta em andamento são recusados',async()=>{
  const w=world(),flags={[ID]:{arena:{eventId:'ev'}}};w.game.scenes=[{id:'s',tokens:[{flags},{flags}]}];
  const ready=event();Object.assign(ready.duel,{sceneId:'s',combatId:'c'});
  await runFight(ready,w);assert.ok(!w.log.some(([step])=>step==='montar'));
  await assert.rejects(runFight(event({status:'live'}),w),/já começou/);
  w.game.user.isGM=false;await assert.rejects(runFight(event(),w),/Somente a Mestra/);
});
test('a apresentação usa a imagem do token, com a da ficha como reserva, e escapa os nomes',()=>{
  const {fighters}=introPayload(event(),actors);
  assert.deepEqual(fighters,[{name:'Ana',img:'token-a.webp',role:'Combatente'},{name:'Beto',img:'b.png',role:''}]);
  const html=introHTML({fighters:[{name:'<script>',img:'x.webm',role:''},fighters[1]]});
  assert.ok(html.includes('&lt;script&gt;')&&html.includes('<video')&&html.includes('FIGHT!'));
});
test('no Foundry 14 a cena nasce com o mapa no primeiro nível e uma cena antiga sem imagem é consertada ao abrir',async()=>{
  const {prepareDuelArena,openArena,DUEL_MAP}=await import('../src/arena.mjs');
  let created;const stop=Error('parar aqui');
  await assert.rejects(prepareDuelArena(event(),{game:{release:{generation:14},user:{isGM:true},actors,scenes:[]},SceneClass:{async create(source){created=source;throw stop;}}}),stop);
  assert.equal(created.levels[0].background.src,DUEL_MAP.src);assert.equal(created.tokenVision,false);
  const calls=[],scene={id:'s',active:false,flags:{[ID]:{arena:{mapId:DUEL_MAP.id}}},levels:[{id:'n1',background:{src:null}}],
    async updateEmbeddedDocuments(type,rows){calls.push([type,rows]);},async update(data){calls.push(data);},async activate(){calls.push('ativar');},async view(){calls.push('ver');}};
  const game={release:{generation:14},user:{isGM:true},scenes:[scene]};
  await openArena('s',{game});
  assert.deepEqual(calls,[['Level',[{_id:'n1','background.src':DUEL_MAP.src}]],{tokenVision:false},'ativar']);
  calls.length=0;scene.active=true;scene.levels[0].background.src='meu-mapa.webp';
  await openArena('s',{game});assert.deepEqual(calls,['ver']);
});
