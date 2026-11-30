/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");

const stats = fs.statSync("D:/prompt-platform/image.png");
console.log("image.png size:", stats.size);
const buffer = Buffer.alloc(30);
const fd = fs.openSync("D:/prompt-platform/image.png", "r");
fs.readSync(fd, buffer, 0, 30, 0);
fs.closeSync(fd);
console.log("Header hex:", buffer.toString("hex"));
// Check if PNG: 89504e470d0a1a0a
if (buffer.toString("hex").startsWith("89504e470d0a1a0a")) {
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  console.log(`PNG dimensions: ${width}x${height}`);
}
