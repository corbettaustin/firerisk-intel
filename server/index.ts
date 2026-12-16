import { servePages } from "./app";
import { root, start } from "./start";

start(servePages(root));
