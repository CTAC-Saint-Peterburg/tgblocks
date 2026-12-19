export function report(peers, send, mode, won) {
  for (const [ws, p] of peers)
    if (p.mode === mode && !p.admin && !p.bot && !p.watch)
      send(ws, { type: "roundResult", mode, win: !!won(p) });
}
