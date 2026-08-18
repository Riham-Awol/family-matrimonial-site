/* Vercel serverless entry point.
   Wraps the Express app so /api/* and /uploads/* are handled by functions.
   (WebSocket chat needs a long-running host; it degrades gracefully here.) */
const { app } = require("../server/server.js");
module.exports = app;
