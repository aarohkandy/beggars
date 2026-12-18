// Local stand-in for Vercel: serves public/index.html and runs api/chat.js.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import * as chat from "./api/chat.js";

const port = Number(process.env.PORT ?? 3000);

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);

  if (url.pathname === "/api/chat" && chat[req.method]) {
    const gone = new AbortController();
    res.on("close", () => gone.abort());
    const hasBody = req.method !== "GET";
    const response = await chat[req.method](
      new Request(url, {
        method: req.method,
        headers: req.headers,
        body: hasBody ? Readable.toWeb(req) : undefined,
        duplex: hasBody ? "half" : undefined,
        signal: gone.signal,
      }),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    Readable.fromWeb(response.body).pipe(res);
    return;
  }

  if (url.pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(await readFile(new URL("./public/index.html", import.meta.url)));
    return;
  }

  res.writeHead(404).end("Not found");
}).listen(port, () => console.log(`http://localhost:${port}`));
