#!/usr/bin/env node
// Diagnóstico de internet/Wi-Fi. Só usa módulos nativos do Node (18+).
// Uso: node scripts/teste-internet.cjs [ip-do-roteador]
// Rode no computador da rede afetada, de preferência primeiro no Wi-Fi e depois no cabo.
const { execFile } = require('child_process');
const dns = require('dns').promises;
const fs = require('fs');
const path = require('path');
const os = require('os');

const GATEWAY = process.argv[2] || '192.168.0.1';
const win = process.platform === 'win32';
const linhas = [];
const log = (s = '') => { console.log(s); linhas.push(s); };

function ping(host, n = 10) {
  const args = win ? ['-n', String(n), host] : ['-c', String(n), '-W', '2', host];
  return new Promise((resolve) => {
    execFile('ping', args, { timeout: 60000 }, (err, stdout) => {
      const out = String(stdout || '');
      if (!out && err) return resolve({ ok: false, erro: err.code === 'ENOENT' ? 'comando ping não encontrado' : err.message });
      const perda = out.match(/(\d+(?:[.,]\d+)?)%\s*(?:de\s+)?(?:packet\s+)?(?:loss|perda)/i);
      let media = null;
      const u = out.match(/=\s*[\d.,]+\/([\d.,]+)\/[\d.,]+/);
      const w = out.match(/(?:Average|M[eé]dia)\s*=\s*(\d+)\s*ms/i);
      if (u) media = parseFloat(u[1].replace(',', '.'));
      else if (w) media = parseFloat(w[1]);
      const p = perda ? parseFloat(perda[1].replace(',', '.')) : 100;
      resolve({ ok: p < 100, perda: p, media });
    });
  });
}

async function http(url, bytes = false) {
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    let tam = 0;
    if (bytes) { tam = (await r.arrayBuffer()).byteLength; } else { await r.arrayBuffer(); }
    const ms = Date.now() - t0;
    return { ok: r.ok, status: r.status, ms, tam };
  } catch (e) {
    return { ok: false, erro: e.cause?.code || e.name || e.message, ms: Date.now() - t0 };
  } finally { clearTimeout(timer); }
}

const fmt = (r) => !r.ok ? `FALHOU${r.erro ? ' (' + r.erro + ')' : ''}`
  : `ok${r.media != null ? ', ' + r.media.toFixed(0) + ' ms' : ''}, perda ${r.perda}%`;

(async () => {
  log(`=== Teste de internet — ${new Date().toLocaleString('pt-BR')} ===`);
  log(`Computador: ${os.hostname()} (${process.platform})`);
  log();

  log(`1) Roteador (${GATEWAY})`);
  const gw = await ping(GATEWAY);
  log(`   ${fmt(gw)}`);

  log('2) Internet por IP (sem DNS)');
  const ip1 = await ping('1.1.1.1');
  const ip2 = await ping('8.8.8.8');
  log(`   1.1.1.1  ${fmt(ip1)}`);
  log(`   8.8.8.8  ${fmt(ip2)}`);

  log('3) DNS');
  const nomes = ['google.com', 'claro.com.br'];
  let dnsOk = 0;
  for (const n of nomes) {
    const t0 = Date.now();
    try { await dns.lookup(n); dnsOk++; log(`   ${n}  ok, ${Date.now() - t0} ms`); }
    catch (e) { log(`   ${n}  FALHOU (${e.code})`); }
  }

  log('4) Navegação (HTTPS)');
  const web = await http('https://www.google.com/generate_204');
  log(`   google.com  ${web.ok || web.status === 204 ? 'ok, ' + web.ms + ' ms' : 'FALHOU' + (web.erro ? ' (' + web.erro + ')' : '')}`);
  const webOk = web.ok || web.status === 204;

  let mbps = null;
  if (webOk) {
    log('5) Velocidade de download (10 MB)');
    const d = await http('https://speed.cloudflare.com/__down?bytes=10000000', true);
    if (d.ok && d.tam) { mbps = (d.tam * 8) / 1e6 / (d.ms / 1000); log(`   ${mbps.toFixed(1)} Mbps`); }
    else log(`   FALHOU${d.erro ? ' (' + d.erro + ')' : ''}`);
  }

  log();
  log('=== Diagnóstico ===');
  const internetIp = ip1.ok || ip2.ok;
  let d;
  if (gw.erro && /ping n/.test(gw.erro)) d = 'O comando ping não existe neste computador, então o teste não é conclusivo. Rode no seu computador pessoal (Windows, Mac ou Linux com ping).';
  else if (!gw.ok && !internetIp) d = 'Sem comunicação nem com o roteador. Problema no Wi-Fi/cabo até o roteador, ou o roteador está desligado/travado. Reinicie o modem e teste por cabo.';
  else if (gw.ok && !internetIp) d = 'O roteador responde, mas não há saída para a internet. A queda é no sinal da Claro (cabo coaxial ou rede da operadora). Veja as luzes do modem e abra chamado (10621).';
  else if (internetIp && dnsOk === 0) d = 'Há internet por IP, mas o DNS falha. Troque o DNS do roteador/computador para 1.1.1.1 e 8.8.8.8.';
  else if (internetIp && !webOk) d = 'Ping funciona, mas a navegação HTTPS não. Verifique firewall, VPN, proxy ou data/hora do computador.';
  else if ((gw.perda ?? 0) >= 10 || (gw.media ?? 0) > 50) d = 'A internet funciona, mas o Wi-Fi até o roteador está ruim (perda/latência alta no roteador). O problema é o sinal Wi-Fi: aproxime-se, mude o canal ou use a banda 5 GHz/cabo.';
  else if ((ip1.perda ?? 0) >= 5 || (ip2.perda ?? 0) >= 5) d = 'O Wi-Fi está bom, mas há perda de pacotes além do roteador. Instabilidade na linha da Claro; registre o protocolo de reclamação.';
  else if (mbps != null && mbps < 20) d = `Conectado, mas a velocidade está baixa (${mbps.toFixed(1)} Mbps). Compare com o plano contratado, no cabo e no Wi-Fi.`;
  else d = 'Tudo certo agora: roteador, internet, DNS e navegação funcionam.';
  log(d);

  try {
    const dir = path.join(__dirname, '..', 'saida');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'teste-internet.log'), linhas.join('\n') + '\n\n');
    log(`\n(Resultado salvo em saida/teste-internet.log)`);
  } catch {}
})();
