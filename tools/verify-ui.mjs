import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=await import('../../quedaco-campanhas/node_modules/playwright/index.mjs');
const root=resolve(import.meta.dirname,'..');
const server=createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(pathname==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/styles/teatro.css"><style>body{margin:0;background:#171518}#preview{max-width:1120px;margin:auto}</style></head><body><section id="preview" class="quedaco-teatro"></section><script type="module" src="/tools/preview-world.mjs"></script></body></html>');return;}
    const file=resolve(root,'.'+decodeURIComponent(pathname).replace(/^\/modules\/quedaco-teatro\//,'/'));if(!file.startsWith(root+sep))throw Error('outside');
    res.setHeader('Content-Type',({'.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.jfif':'image/jpeg'})[extname(file)]||'application/octet-stream');res.end(await readFile(file));
  }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
  const page=await browser.newPage({viewport:{width:1180,height:950}}),errors=[];page.setDefaultTimeout(5000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.waitForSelector('[data-qt-action="publish"]');
  const tab=id=>page.click(`[data-qt-action="tab"][data-id="${id}"]`);
  assert.deepEqual(await page.locator('nav button').allInnerTexts(),['Participar','Apostar']);
  await page.evaluate(async()=>{
    game.actors=['a','b'].map(id=>({id,name:`Lutador ${id}`,type:'character',items:[],hasPlayerOwner:false,testUserPermission:()=>false}));
    game.actors.get=id=>game.actors.find(a=>a.id===id);
    await previewApp.render();
  });
  await page.click('[data-qt-action="publish"]');
  await page.selectOption('[name="duelSide0ActorId"]','a');await page.selectOption('[name="duelSide1ActorId"]','b');
  await page.fill('[name="reward"]','Uma relíquia');await page.click('[data-qt-form="circuit-events"] button');
  await page.waitForSelector('.qt-matchup');
  await mkdir(resolve(root,'output'),{recursive:true});await page.screenshot({path:resolve(root,'output/mestre.png'),fullPage:true});
  await page.click('[data-qt-action="lock"]');await page.click('[data-qt-action="settle"][data-winner="0"]');
  await page.waitForSelector('.qt-finished .qt-result');
  await tab('bets');assert.match(await page.locator('main').innerText(),/Nenhuma aposta em aberto/);await tab('join');
  await page.click('[data-qt-action="preview"]');assert.equal(await page.locator('[data-qt-action="publish"]').count(),0);
  await page.click('[data-qt-action="preview"]');
  // Hold the GM app and make a separate player app reading only publication documents.
  await page.evaluate(async()=>{globalThis.gmApp=previewApp;game.user={isGM:false};const {createStore}=await import('/src/store.mjs');const {createTheatreApp}=await import('/src/app.mjs');const App=createTheatreApp(createStore(game));previewApp=new App();await previewApp.render();});
  assert.equal(await page.locator('[data-qt-action="publish"]').count(),0);
  assert.deepEqual(await page.locator('nav button').allInnerTexts(),['Participar','Apostar']);
  await page.screenshot({path:resolve(root,'output/jogadores.png'),fullPage:true});
  await page.setViewportSize({width:390,height:850});await page.screenshot({path:resolve(root,'output/jogadores-mobile.png'),fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  // An incoming server document update opens the actual singleton registered by main.mjs.
  await page.evaluate(async()=>{
    await previewApp.close();
    const publication=game.journal.find(d=>d.flags['quedaco-teatro']?.role==='publication');
    const record=structuredClone(publication.flags);
    record['quedaco-teatro'].publication.token='incoming-update';
    await publication.update({flags:record});
  });
  await page.waitForSelector('nav.qt-tabs');
  assert.doesNotMatch(await page.locator('#preview').innerText(),/SEGREDO|Inscritos para lutar/);
  // Test automatic publication close through the same method used by Foundry hooks.
  await page.evaluate(async()=>{
    const publication=game.journal.find(d=>d.flags['quedaco-teatro']?.role==='publication');
    await publication.update({flags:{'quedaco-teatro':{role:'publication',publication:{active:false,token:'incoming-close'}}}});
  });
  await page.waitForFunction(()=>document.querySelector('#preview').innerText==='');
  assert.equal(await page.locator('#preview').innerText(),'');
  assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>previewErrors),[]);
  await page.evaluate(async()=>{const {CIRCUIT_NPCS}=await import('/src/roster.mjs');document.body.innerHTML='<div id="tokens" style="display:grid;grid-template-columns:repeat(8,1fr);gap:8px;color:white;font:13px sans-serif">'+CIRCUIT_NPCS.map((r,i)=>`<figure style="margin:0;text-align:center"><img width="120" height="120" src="/${r.model.portrait}"><figcaption>${i+1}. ${r.model.name}</figcaption></figure>`).join('')+'</div>';});
  await page.setViewportSize({width:1200,height:1000});await page.locator('#tokens img').last().waitFor();await page.evaluate(()=>Promise.all(Array.from(document.images).map(img=>img.decode())));await page.screenshot({path:resolve(root,'output/tokens.png'),fullPage:true});
  console.log('UI OK: abrir luta, vencedor, publicação, prévia, jogador, retirada e mobile.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
