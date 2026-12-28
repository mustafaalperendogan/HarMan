#!/usr/bin/env node
// Testlerde Claude Code yerine çalışır; model çağırmaz.
const a = process.argv.slice(2);
const yaz = (o) => console.log(JSON.stringify(o));
if (a[0] === 'auth') yaz({ loggedIn: true });
else if (a[0] === 'agents') yaz([]);
else if (a.includes('/usage')) yaz({ result: 'Current session: 12% used · resets 10pm (UTC)\nCurrent week (all models): 34% used · resets Jan 5, 3am (UTC)' });
else {
  let istem = '';
  process.stdin.on('data', (d) => (istem += d)).on('end', async () => {
    if (a.includes('--system-prompt')) return yaz({ result: 'Kuyucu Halil\nMeraklı Sabri' });
    if (istem.includes('YAVAS')) await new Promise((r) => setTimeout(r, 1000));
    yaz({ type: 'system', subtype: 'init', model: 'claude-sahte' });
    const bildir = { adimlar: [{ ad: 'Bak', bitti: true }], durum: istem.includes('SOR') ? 'onay_bekliyor' : 'bitti', ozet: istem.includes('SOR') ? 'Yazayım mı?' : 'Tamam', secenekler: [] };
    yaz({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't1', name: 'mcp__panel__durum_bildir', input: bildir }] } });
    yaz({ type: 'assistant', message: { content: [{ type: 'text', text: 'Yapıldı.' }] } });
    yaz({ type: 'result', subtype: 'success', is_error: false, result: 'Yapıldı.', num_turns: 1, usage: {} });
  });
}
