require("dotenv").config();

const app = require("./src/app");
const connectDb = require("./src/db/db");

const REQUIRED_ENV_VARS = ["MONGO_URI", "JWT_SECRET", "GOOGLE_GENAI_API_KEY"];
const missingEnv = REQUIRED_ENV_VARS.filter((name) => !process.env[name]);

if (missingEnv.length > 0) {
  console.error(
    `Missing required environment variables: ${missingEnv.join(", ")}`
  );
  process.exit(1);
}

const PORT = process.env.PORT || 3000;

async function startServer() {
  await connectDb();

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server started on Port: ${PORT}`);
  });
}

startServer();
