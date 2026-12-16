import { createServer } from "vite";
import { start } from "./start";

const vite = await createServer({ server: { middlewareMode: true }, appType: "spa" });
start((app) => void app.use(vite.middlewares));
