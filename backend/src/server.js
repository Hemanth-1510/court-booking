require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { prisma } = require("./prismaClient");
const apiRouter = require("./routes");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => res.json({ status: "ok" }));

app.use("/api", apiRouter);

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`API server listening on ${port}`);
});

process.on("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(0);
});

