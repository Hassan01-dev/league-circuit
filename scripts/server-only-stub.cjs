// lets scripts import server modules outside Next: "server-only" -> no-op
const Module = require("module");
const orig = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === "server-only") return __filename;
  return orig.call(this, req, ...rest);
};
