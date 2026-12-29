const tls = require("node:tls");
const s = tls.connect(
  {
    host: "127.0.0.1",
    servername: "lotus.localhost",
    port: 8443,
    ca: require("node:fs").readFileSync(".local/cert.pem"),
  },
  () => s.end(),
);
s.on("error", () => process.exit(1));
