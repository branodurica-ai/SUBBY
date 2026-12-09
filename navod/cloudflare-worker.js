/* SUBBY – Cloudflare Email Worker.
   Vložte celý tento kód do Cloudflare → Workers → Create → „Hello World“ → Edit code.
   V nastaveniach Workera pridajte premennú SUBBY_KEY (rovnaký tajný reťazec ako SUBBY_INBOUND_KEY vo Verceli). */
export default {
  async email(message, env) {
    if (message.rawSize > 4_400_000) { message.setReject('Správa je príliš veľká pre SUBBY (max 4 MB).'); return; }
    const raw = await new Response(message.raw).arrayBuffer();
    const r = await fetch('https://subby.eu/api/inbound', {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream', 'x-subby-key': env.SUBBY_KEY, 'x-to': message.to, 'x-from': message.from },
      body: raw
    });
    if (r.status === 401) message.setReject('SUBBY: zlý kľúč');
  }
};
