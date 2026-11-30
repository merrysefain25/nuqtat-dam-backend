require("dotenv").config();

const http = require("http");

const express = require("express");
const helmet = require("helmet");
const cors = require("cors");

const bloodUnitRoutes = require("./routes/bloodUnit");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/user.routes");
const donorRoutes = require("./routes/donor.routes");
const bloodRequestRoutes = require("./routes/bloodRequest.routes");
const dashboardRoutes = require("./routes/dashboard.routes");
const publicRoutes = require("./routes/public.routes");

const connectDB = require("./config/db");
const { isOriginAllowed } = require("./config/cors");
const { initSocket } = require("./config/socket");

const notificationRoutes = require("./routes/notification.routes");
const notFound = require("./middlewares/notFound");
const errorHandler = require("./middlewares/errorHandler");

const app = express();

// Behind a hosting proxy (Render, Railway, Fly...) so rate limiting sees the real client IP.
app.set("trust proxy", 1);

// ======================================================
// Environment Validation
// ======================================================

if (!process.env.MONGO_URL) {
  console.error("ERROR: MONGO_URL is not defined");
  process.exit(1);
}

if (!process.env.JWT_SECRET) {
  console.error("ERROR: JWT_SECRET is not defined");
  process.exit(1);
}

if (process.env.JWT_SECRET.length < 32) {
  console.error(
    "ERROR: JWT_SECRET must be at least 32 characters long"
  );
  process.exit(1);
}

// ======================================================
// Database
// ======================================================

connectDB();

// ======================================================
// Security Middleware
// ======================================================

app.use(helmet());

// ======================================================
// CORS
// ======================================================

app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }

      return callback(
        new Error("CORS: Origin is not allowed")
      );
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// ======================================================
// Body Parser
// ======================================================

app.use(
  express.json({
    limit: "10kb",
  })
);

// ======================================================
// Health Check
// ======================================================

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Smart Blood Bank API is running",
  });
});

// ======================================================
// Routes
// ======================================================

app.use("/auth", authRoutes);
app.use("/users", userRoutes);
app.use("/donors", donorRoutes);
app.use("/blood-units", bloodUnitRoutes);
app.use("/blood-requests", bloodRequestRoutes);
app.use("/dashboard", dashboardRoutes);
app.use("/notifications", notificationRoutes);
app.use("/public", publicRoutes);

// ======================================================
// 404
// ======================================================

app.use(notFound);

// ======================================================
// Global Error Handler
// ======================================================

app.use(errorHandler);

// ======================================================
// HTTP Server + Socket.IO
// ======================================================

const server = http.createServer(app);

initSocket(server);

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(
    `Socket.IO ready for real-time emergency alerts`
  );
});
