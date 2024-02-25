import { createService } from "./service.js";
import express from "express";
const service = await createService();
const host = express();
host.get("/", (_req, res) => res.redirect("/apps/appendonlyledger/"));
host.use("/apps/appendonlyledger", service.app);
const server = host.listen(Number(process.env.PORT ?? 4026), "0.0.0.0", () =>
  console.log("appendonlyledger listening"),
);
process.once("SIGTERM", () => {
  server.close();
  void service.dispose();
});
