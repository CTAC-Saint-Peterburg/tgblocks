import { readFileSync, writeFileSync, renameSync } from "node:fs";
export function createChat(file) {
  const today = () => new Date().toISOString().slice(0, 10);
  let log = { day: today(), messages: [] };
  try {
    const saved = JSON.parse(readFileSync(file, "utf8"));
    if (Array.isArray(saved.messages)) log = saved;
  } catch {}
  const rates = new Map();
  function store(next) {
    writeFileSync(file + ".tmp", JSON.stringify(next));
    renameSync(file + ".tmp", file);
    log = next;
  }
  function reset() {
    if (log.day !== today()) store({ day: today(), messages: [] });
  }
  setInterval(() => {
    try {
      reset();
    } catch (e) {
      console.error(e.message);
    }
    for (const [ip, time] of rates)
      if (Date.now() - time > 1000) rates.delete(ip);
  }, 30000).unref();
  return async function (req, res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    function fail(status) {
      res.writeHead(status);
      res.end("{}");
    }
    try {
      if (req.method === "POST") {
        const chunks = [];
        let size = 0;
        for await (const buf of req) {
          size += buf.length;
          if (size > 4096) return fail(413);
          chunks.push(buf);
        }
        let data;
        try {
          data = JSON.parse(Buffer.concat(chunks).toString());
        } catch {
          return fail(400);
        }
        const clean = (v) =>
          typeof v === "string" ? v.replace(/[\x00-\x1f]/g, " ").trim() : "";
        const nick = clean(data?.nick),
          text = clean(data?.text);
        if (!nick || nick.length > 24 || !text || text.length > 400)
          return fail(400);
        const ip = req.socket.remoteAddress,
          time = Date.now();
        if (time - rates.get(ip) < 800) return fail(429);
        rates.set(ip, time);
        reset();
        store({
          day: today(),
          messages: [...log.messages.slice(-199), { nick, text, time }],
        });
      } else if (req.method !== "GET") return fail(405);
      reset();
      res.end(JSON.stringify(log));
    } catch {
      fail(500);
    }
  };
}
