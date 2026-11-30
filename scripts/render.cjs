#!/usr/bin/env node
/* Renderiza uma cena em JSON sem abrir o navegador na tela.
   Uso: node scripts/render.cjs cenas/minha-cena.json [--out saida] [--pass color|clay|depth] [--res 720|1080]
   Gera, na pasta de saída: o vídeo MP4, o PNG do primeiro quadro e uma folha de contato para conferência. */
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url'), { spawnSync } = require('child_process');

const args = process.argv.slice(2), opt = {}, files = [];
for (let i = 0; i < args.length; i++) args[i].startsWith('--') ? (opt[args[i].slice(2)] = args[++i]) : files.push(args[i]);
if (files.length !== 1) { console.error('Uso: node scripts/render.cjs <cena.json> [--out saida] [--pass color|clay|depth] [--res 720|1080]'); process.exit(2); }

const root = path.join(__dirname, '..'), outDir = path.resolve(opt.out || path.join(root, 'saida'));
const name = path.basename(files[0]).replace(/\.json$/i, '');
let scene;
try { scene = JSON.parse(fs.readFileSync(files[0], 'utf8')); } catch (e) { console.error(`Não consegui ler ${files[0]}: ${e.message}`); process.exit(2); }
if (opt.pass) scene.pass = opt.pass;
if (opt.res) scene.res = +opt.res;

let chromium;
try { ({ chromium } = require('playwright')); }
catch { console.error('Falta o Playwright. Instale com: npm i -D playwright && npx playwright install chromium'); process.exit(2); }

(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  // as bibliotecas vêm de node_modules quando existem (ambientes sem acesso ao CDN); senão, do CDN
  await page.route('https://cdn.jsdelivr.net/npm/**', route => {
    const rel = new URL(route.request().url()).pathname.replace('/npm/', '').replace(/^([^@/]+)@[^/]+/, '$1');
    const local = path.join(root, 'node_modules', rel);
    return fs.existsSync(local) ? route.fulfill({ body: fs.readFileSync(local), contentType: 'text/javascript' }) : route.continue();
  });
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ body: '', contentType: 'text/css' }));
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  try { await page.waitForFunction(() => window.blocosCamera, null, { timeout: 30000 }); }
  catch { throw new Error('A ferramenta não carregou. Rode "npm install" para ter as bibliotecas locais. ' + problems.join(' | ')); }

  const info = await page.evaluate(s => window.blocosCamera.load(s), scene);
  if (info.keys < 2) throw new Error('A cena precisa de pelo menos 2 keyframes em "keys" para gerar o vídeo.');
  const hits = await page.evaluate(() => window.blocosCamera.check());
  fs.mkdirSync(outDir, { recursive: true });

  const png = await page.evaluate(() => window.blocosCamera.frame(0));
  const pngPath = path.join(outDir, `${name}_primeiro-quadro.png`);
  fs.writeFileSync(pngPath, Buffer.from(png.split(',')[1], 'base64'));

  const video = await page.evaluate(() => window.blocosCamera.video());
  if (!video) throw new Error('A exportação do vídeo falhou. ' + problems.join(' | '));
  const ext = path.extname(video.name), videoPath = path.join(outDir, name + ext);
  fs.writeFileSync(videoPath, Buffer.from(video.base64, 'base64'));
  await browser.close();

  // folha de contato: 8 quadros em 2 linhas, para conferir o movimento de relance
  const sheet = path.join(outDir, `${name}_quadros.jpg`);
  const ff = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', videoPath, '-vf', `fps=8/${info.duration},scale=-2:360,tile=4x2`, '-frames:v', '1', '-q:v', '3', sheet]);

  console.log(`Cena: ${info.objects} objetos, ${info.keys} keyframes, ${info.duration} s, ${info.aspect} (${info.size.join(' x ')})`);
  console.log(`Vídeo:           ${videoPath}`);
  console.log(`Primeiro quadro: ${pngPath}`);
  if (ff.status === 0) console.log(`Folha de contato: ${sheet}`);
  if (ext !== '.mp4') console.log('Aviso: este navegador não tem codificador H.264, então o vídeo saiu em WebM.');
  if (hits.length) {
    const by = {};
    for (const h of hits) (by[h.hit] ??= []).push(h.t);
    console.log('Atenção: a câmera atravessa objetos. Ajuste os keyframes:');
    for (const [k, ts] of Object.entries(by)) console.log(`  - ${k}: de ${ts[0].toFixed(2)} s a ${ts.at(-1).toFixed(2)} s`);
    process.exitCode = 3;
  }
})().catch(e => { console.error('Erro: ' + e.message); process.exit(1); });
