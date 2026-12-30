// Codex bağlantısı: `codex exec --json` ile tur çalıştırır, çıktısını panelin işlediği satır yapısına (Claude Code stream-json) çevirir.
const fs = require('fs');
const os = require('os');
const path = require('path');

const ev = (configDir) => configDir || path.join(os.homedir(), '.codex');
const toml = JSON.stringify; // JSON metni ve dizisi TOML'da da geçerlidir

// Codex yalnız çalıştığı klasörün AGENTS.md'sini kendi okur (git deposu değilse); üst klasörlerdekiler ve yalnız CLAUDE.md olanlar burada bulunur.
// kendisi: çalıştığı klasördeki de istenir (API ajanı hiçbirini kendi okumaz).
function talimatlar(kok, klasor, kendisi) {
  const parca = path.relative(kok, klasor).split(path.sep).filter(Boolean);
  if (parca[0] === '..') return [];
  const l = [];
  for (let n = 0; n <= parca.length; n++) {
    const d = path.join(kok, ...parca.slice(0, n));
    if (fs.existsSync(path.join(d, 'AGENTS.md'))) { if (kendisi || n < parca.length) l.push(path.join(d, 'AGENTS.md')); }
    else if (fs.existsSync(path.join(d, 'CLAUDE.md'))) l.push(path.join(d, 'CLAUDE.md'));
  }
  return l;
}

// mcp: { ad: { command, args, env } }; devam: süren konuşma, catal: kopyası alınacak konuşma. İstem stdin'den verilir.
function argumanlar({ sistem, mcp, model, caba, devam, catal, saltOkunur }) {
  return [
    'exec', ...(devam ? ['resume'] : catal ? ['fork'] : []),
    '--json', '--skip-git-repo-check',
    // Normalde --yolo: izin sormaz, korumalı alan kullanmaz. Hakem dosya değiştiremez; panel araçları ayrıca onaylanır.
    ...(saltOkunur ? ['-c', 'sandbox_mode="read-only"', '-c', 'approval_policy="never"'] : ['--dangerously-bypass-approvals-and-sandbox']),
    ...(model ? ['-m', model] : []),
    ...(caba ? ['-c', `model_reasoning_effort=${toml(caba)}`] : []),
    '-c', `developer_instructions=${toml(sistem)}`,
    ...Object.entries(mcp).flatMap(([ad, m]) => [
      '-c', `mcp_servers.${ad}.command=${toml(m.command)}`,
      '-c', `mcp_servers.${ad}.args=${toml(m.args)}`,
      ...(saltOkunur ? ['-c', `mcp_servers.${ad}.default_tools_approval_mode="approve"`] : []),
      ...Object.entries(m.env || {}).flatMap(([k, v]) => ['-c', `mcp_servers.${ad}.env.${k}=${toml(v)}`]),
    ]),
    ...(devam || catal ? [devam || catal] : []),
    '-',
  ];
}

const ARAC = {
  command_execution: (i) => ['Bash', { command: i.command }, i.aggregated_output || '', !!i.exit_code || i.status === 'failed'],
  file_change: (i) => ['Edit', { command: (i.changes || []).map((d) => `${d.kind}: ${d.path}`).join('\n') }, i.status || '', i.status === 'failed'],
  web_search: (i) => ['WebSearch', { query: i.query }, '', false],
  mcp_tool_call: (i) => [`mcp__${i.server}__${i.tool}`, i.arguments || {}, i.error?.message || i.result?.content || '', !!i.error || i.result?.isError === true || i.result?.is_error === true || i.status === 'failed'],
};
// Her tur için bir çevirici: Codex satırı alır, panelin anladığı satırları döner.
function cevirici() {
  const acilan = new Set();
  let sonMetin = '';
  let sonHata = '';
  const ajan = (b) => ({ type: 'assistant', message: { content: [b] } });
  return (o) => {
    if (o.type === 'thread.started') return [{ type: 'system', subtype: 'init', oturum: o.thread_id }];
    if (o.type === 'error') { sonHata = String(o.message || ''); return []; } // bağlantı yenilemede de gelir; turu yalnız turn.failed bitirir
    if (o.type === 'turn.completed') return [{ type: 'result', subtype: 'success', is_error: false, result: sonMetin }];
    if (o.type === 'turn.failed') return [{ type: 'result', subtype: 'error', is_error: true, result: o.error?.message || sonHata }];
    const i = o.item;
    if (!i || !/^item\.(started|completed)$/.test(o.type)) return [];
    const bitti = o.type === 'item.completed';
    if (i.type === 'agent_message') {
      if (!bitti || !i.text) return [];
      sonMetin = i.text;
      return [ajan({ type: 'text', text: i.text })];
    }
    if (!Object.hasOwn(ARAC, i.type)) return [];
    const [name, input, cikti, hata] = ARAC[i.type](i);
    const cagri = ajan({ type: 'tool_use', id: i.id, name, input });
    // Geri çevrilen durum bildirimi karta yazılmaz; sonucu belli olunca iletilir.
    if (/^mcp__panel__(durum_bildir|hakem_karari|hakem_sor)$/.test(name)) return bitti && !hata ? [cagri] : [];
    const l = acilan.has(i.id) ? [] : [cagri];
    acilan.add(i.id);
    if (bitti) l.push({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: i.id, content: cikti, is_error: hata }] } });
    return l;
  };
}

// Çalışan model ve kullanım sınırları tur çıktısında yoktur; Codex bunları konuşma dosyasına yazar.
function turBilgisi(configDir, oturum) {
  const b = {};
  try {
    const kok = path.join(ev(configDir), 'sessions');
    const dosya = fs.readdirSync(kok, { recursive: true }).find((d) => d.endsWith(oturum + '.jsonl'));
    const fd = fs.openSync(path.join(kok, dosya), 'r');
    const boy = fs.fstatSync(fd).size;
    const tampon = Buffer.alloc(Math.min(boy, 2e6));
    fs.readSync(fd, tampon, 0, tampon.length, boy - tampon.length);
    fs.closeSync(fd);
    for (const s of tampon.toString('utf8').split('\n')) {
      if (!/"(turn_context|token_count)"/.test(s)) continue;
      let o;
      try { o = JSON.parse(s); } catch { continue; }
      if (o.type === 'turn_context' && typeof o.payload?.model === 'string') b.model = o.payload.model;
      if (o.payload?.type === 'token_count' && o.payload.rate_limits) b.sinir = o.payload.rate_limits;
    }
  } catch {} // dosya yoksa bilgi gösterilmez, tur etkilenmez
  const pencere = (dk) => [b.sinir?.primary, b.sinir?.secondary].find((p) => p?.window_minutes === dk);
  const w = (p) => p && { utilization: p.used_percent / 100, resetsAt: p.resets_at };
  return { model: b.model, kota: { unifiedWindows: { five_hour: w(pencere(300)), seven_day: w(pencere(10080)) } } };
}

// Hesabın kullanabildiği modeller: { kimlik: ekrandaki adı }
function modeller(configDir) {
  try {
    const l = JSON.parse(fs.readFileSync(path.join(ev(configDir), 'models_cache.json'), 'utf8')).models;
    return Object.fromEntries(l.filter((m) => m.visibility === 'list').map((m) => [String(m.slug), String(m.display_name || m.slug)]));
  } catch { return {}; }
}

module.exports = { talimatlar, argumanlar, cevirici, turBilgisi, modeller };
