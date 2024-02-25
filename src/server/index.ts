import { createService } from "./service.js";
import express from "express";
const service = await createService();
const host = express();
host.get("/", (_req, res) => res.redirect("/apps/appendonlyledger/"));
host.use("/apps/appendonlyledger", service.app);
