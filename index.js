import "dotenv/config";
import createApp from "./config/express.config.js";
import connectDB from "./config/database.config.js";

const PORT = process.env.PORT || 3000;

const startServer = async () => {
  console.log("> Starting server...");

  await connectDB();

  const app = createApp();

  app.listen(PORT, () => {
    console.log(`> Server running on port ${PORT}`);
  });
};

startServer();
