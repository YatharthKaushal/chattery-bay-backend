import express from "express";
import cors from "cors";
import indexRoutes from "../index.route.js";

const createApp = () => {
  const app = express();

  // Middleware
  app.use(cors({ origin: "*" }));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Request logging
  app.use((req, res, next) => {
    console.log(
      `[${new Date().toLocaleDateString()}] ${req.method} ${req.url}`
    );
    next();
  });

  console.log("> Middleware configured");

  // Routes
  app.use("/api", indexRoutes);
  console.log("> Routes initialized");

  return app;
};

export default createApp;
