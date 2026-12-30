#!/usr/bin/env node
// Testlerde Codex yerine çalışır; model çağırmaz.
const fs = require('fs');
const path = require('path');
const a = process.argv.slice(2);
const yaz = (o) => console.log(JSON.stringify(o));
if (a[0] === 'login') console.log('Logged in using ChatGPT');
else {
  let istem = '';
  process.stdin.on('data', (d) => (istem += d)).on('end', () => {
    const ev = process.env.CODEX_HOME;
    fs.appendFileSync(path.join(ev, 'cagrilar.jsonl'), JSON.stringify({ a, istem }) + '\n');
    const devam = a[1] === 'resume';
    const oturum = devam ? a.at(-2) : a[1] === 'fork' ? 'codex-kopya' : 'codex-oturum';
    yaz({ type: 'thread.started', thread_id: oturum });
    yaz({ type: 'turn.started' });
    if (istem.includes('BOZUK')) {
      yaz({ type: 'turn.failed', error: { message: 'Model desteklenmiyor' } });
      process.exit(1);
    }
    // Hakem: ilk bakışta ciddi hata bulur, sonraki turda geçirir; notta İNATÇI varsa hep hata bulur.
    if (a.some((x) => x.includes('PANEL_HAKEM'))) {
      const inatci = path.join(ev, 'inatci');
      const ilk = istem.startsWith('Aşağıdaki işi denetle') || istem.includes('İşin BÜTÜNÜNÜ denetle');
      const kime = /bulguda kime alanına[^:]*: .*?, ([^,(]+) \(/.exec(istem)?.[1]; // ikinci parçanın ajanı
      if (ilk) fs.rmSync(inatci, { force: true });
      if (istem.includes('İNATÇI')) fs.writeFileSync(inatci, '');
      if (istem.includes('KARARSIZ')) return yaz({ type: 'turn.completed', usage: {} });
      const hata = ilk || fs.existsSync(inatci);
      if (ilk && istem.includes('VERİSOR')) {
        yaz({ type: 'item.completed', item: { id: 's1', type: 'mcp_tool_call', server: 'panel', tool: 'hakem_sor', arguments: { sorular: ['Kaynak satırı ver'], kime }, result: { content: [], isError: false }, status: 'completed' } });
        return yaz({ type: 'turn.completed', usage: {} });
      }
      setTimeout(() => {
        yaz({ type: 'item.completed', item: { id: 'k1', type: 'mcp_tool_call', server: 'panel', tool: 'hakem_karari', arguments: { puan: hata ? 9 : 9.5, ozet: 'Baktım', bulgular: hata ? [{ kime, onem: 'ciddi', sorun: 'Toplam yanlış', kanit: '2+2=5 yazıyor', oneri: '4 yaz' }] : [] }, result: { content: [], isError: false }, status: 'completed' } });
        yaz({ type: 'turn.completed', usage: {} });
      }, istem.includes('BEKLET') ? 2500 : 0);
      return;
    }
    const komut = { id: 'item_1', type: 'command_execution', command: 'ls', aggregated_output: '', exit_code: null, status: 'in_progress' };
    yaz({ type: 'item.started', item: komut });
    yaz({ type: 'item.completed', item: { ...komut, aggregated_output: 'a.txt', exit_code: 0, status: 'completed' } });
    const bildir = (id, durum, hata) => ({ type: 'item.completed', item: { id, type: 'mcp_tool_call', server: 'panel', tool: 'durum_bildir', arguments: { adimlar: [{ ad: 'Bak', bitti: durum === 'bitti' }], durum, ozet: hata ? 'Geri çevrilen' : 'Yazayım mı?', secenekler: [] }, result: { content: [], isError: hata }, status: 'completed' } });
    yaz(bildir('item_2', devam ? 'bitti' : 'onay_bekliyor', false));
    yaz(bildir('item_3', 'bitti', true));
    yaz({ type: 'item.completed', item: { id: 'item_4', type: 'agent_message', text: 'Yapıldı.' } });
    fs.mkdirSync(path.join(ev, 'sessions/2026'), { recursive: true });
    fs.writeFileSync(path.join(ev, `sessions/2026/rollout-${oturum}.jsonl`), [
      { type: 'turn_context', payload: { model: 'gpt-sahte' } },
      { type: 'event_msg', payload: { type: 'token_count', rate_limits: { primary: { used_percent: 7, window_minutes: 300, resets_at: 4e9 }, secondary: { used_percent: 21, window_minutes: 10080, resets_at: 4e9 } } } },
    ].map((o) => JSON.stringify(o)).join('\n') + '\n');
    yaz({ type: 'turn.completed', usage: {} });
  });
}
