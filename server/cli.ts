import "dotenv/config";
import path from "path";
import { startServer } from "./index";

const port = Number(process.env.PORT || 4319);
const staticDir =
  process.env.SERVE_STATIC === "true"
    ? path.resolve(process.cwd(), "dist")
    : undefined;

startServer({ port, staticDir })
  .then(({ port: boundPort }) => {
    console.log(`[write-more] API server listening on http://127.0.0.1:${boundPort}`);
  })
  .catch((err) => {
    console.error("[write-more] Failed to start server:", err);
    process.exit(1);
  });
