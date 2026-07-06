import { writeFile } from "node:fs/promises";

const port = process.env.LUMI_CDP_PORT ?? "9223";
const output = process.argv[2];
const width = Number(process.argv[3] || 0);
const height = Number(process.argv[4] || 0);
if (!output) throw new Error("Output PNG path required");

const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((response) => response.json());
const target = targets.find((item) => item.type === "page" && (item.title === "Lumi Player" || item.url.includes("localhost:1420")));
if (!target?.webSocketDebuggerUrl) throw new Error("Lumi Player WebView target not found");

const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

let sequence = 0;
const pending = new Map();
socket.addEventListener("message", ({ data }) => {
  const message = JSON.parse(data);
  const request = pending.get(message.id);
  if (!request) return;
  pending.delete(message.id);
  message.error ? request.reject(new Error(JSON.stringify(message.error))) : request.resolve(message.result);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++sequence;
  pending.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params }));
});

await send("Page.bringToFront");
if (width > 0 && height > 0) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
}
const result = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, fromSurface: true });
await writeFile(output, Buffer.from(result.data, "base64"));
if (width > 0 && height > 0) await send("Emulation.clearDeviceMetricsOverride");
socket.close();
console.log(output);
