/**
 * FoodBridge - Backend Server Entry Point
 * 
 * CA2 Syllabus Concepts Demonstrated:
 * - Node.js modules & CommonJS require syntax
 * - Express server initialization & lifecycle
 * - Middleware usage: cors and express.json
 * - Environment variable configuration via dotenv
 * - REST API endpoint creation and JSON responses
 */

// 1. Load environment variables from server/.env file into process.env (skipped in test environment)
const path = require("path");
if (process.env.NODE_ENV !== "test") {
  require("dotenv").config({ path: path.join(__dirname, ".env") });
}

// 2. Import core dependencies
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const donationRoutes = require("./routes/donationRoutes");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

// 3. Initialize the Express application
const app = express();

// 4. Global Middleware Configuration
// CORS Allowlist: Permits configured frontend origins (or safe local-demo defaults) without credentials
const DEFAULT_CORS_ORIGINS = [
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173"
];

function getAllowedCorsOrigins() {
  const configured = process.env.CORS_ORIGIN;
  if (typeof configured === "string" && configured.trim()) {
    const parsed = configured
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean);
    if (parsed.length > 0) {
      return parsed;
    }
  }
  return DEFAULT_CORS_ORIGINS;
}

app.use(
  cors({
    origin(requestOrigin, callback) {
      if (!requestOrigin) {
        return callback(null, true);
      }
      const allowedOrigins = getAllowedCorsOrigins();
      return callback(null, allowedOrigins.includes(requestOrigin));
    },
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: false,
    optionsSuccessStatus: 204
  })
);

// Body Parsers: Built-in Express middleware to parse incoming request payloads
app.use(express.json()); // Parses incoming requests with application/json bodies
app.use(express.urlencoded({ extended: true })); // Parses URL-encoded form data

// 5. Basic API Routes
// Root route: General API metadata
app.get("/", (req, res) => {
  res.json({
    name: "FoodBridge API",
    version: "1.0.0",
    description: "Backend REST API for FoodBridge Surplus Rescue Platform",
    endpoints: {
      health: "/api/health",
      donations: "/api/donations",
      auth: "/api/auth",
      admin: "/api/admin",
      notifications: "/api/notifications"
    }
  });
});

// Health check endpoint: Reports real Mongoose connection state
app.get("/api/health", (req, res) => {
  const readyState = mongoose.connection ? mongoose.connection.readyState : 0;
  const isConnected = readyState === 1;
  const dbState = (mongoose.STATES && mongoose.STATES[readyState]) || "disconnected";

  if (isConnected) {
    return res.status(200).json({
      status: "ok",
      message: "FoodBridge API is running",
      database: dbState,
      timestamp: new Date().toISOString()
    });
  }

  return res.status(503).json({
    status: "degraded",
    message: "FoodBridge API is running, but database is not connected",
    database: dbState,
    timestamp: new Date().toISOString()
  });
});

// Mount resource routes
app.use("/api/donations", donationRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/notifications", notificationRoutes);

// 404 Not Found handler for unmatched routes
app.use((req, res) => {
  res.status(404).json({
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
});

// Global error handling middleware (prevents HTML stack traces on malformed JSON or server errors)
app.use((err, req, res, next) => {
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({
      message: "Invalid JSON payload in request body"
    });
  }

  const statusCode = (err && Number.isInteger(err.statusCode))
    ? err.statusCode
    : (err && Number.isInteger(err.status))
      ? err.status
      : 500;

  if (statusCode >= 500) {
    console.error("Unhandled server error:", err && err.message ? err.message : err);
    return res.status(500).json({
      message: "Internal server error. Please try again later."
    });
  }

  return res.status(statusCode).json({
    message: (err && err.message) ? err.message : "Request failed"
  });
});

// 6. Connect Database & Start HTTP Server
const PORT = process.env.PORT || 5000;

let httpServer = null;

const shutdownServer = async (signal) => {
  console.log(`Received ${signal}. Closing FoodBridge server...`);
  try {
    if (httpServer && typeof httpServer.close === "function") {
      await new Promise((resolve) => httpServer.close(() => resolve()));
    }
    if (mongoose.connection && mongoose.connection.readyState !== 0 && typeof mongoose.connection.close === "function") {
      await mongoose.connection.close(false);
    }
    process.exit(0);
  } catch (err) {
    console.error("Error during server shutdown:", err && err.message ? err.message : err);
    process.exit(1);
  }
};

const startServer = async () => {
  try {
    // Establish connection to MongoDB Atlas before accepting HTTP requests
    await connectDB();

    // Start listening only after DB connection succeeds
    httpServer = app.listen(PORT, () => {
      console.log(`FoodBridge server running on port ${PORT}`);
      console.log(`Health check available at: http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    console.error("Failed to start server due to unexpected error:", error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  process.on("SIGINT", () => shutdownServer("SIGINT"));
  process.on("SIGTERM", () => shutdownServer("SIGTERM"));
  startServer();
}

app.startServer = startServer;
app.shutdownServer = shutdownServer;
module.exports = app;
