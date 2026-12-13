/**
 * FoodBridge - Authentication Middleware
 *
 * CA2 Syllabus Concepts Demonstrated:
 * - Custom Express middleware pattern (req, res, next)
 * - JSON Web Token (JWT) verification and payload decoding
 * - HTTP Authorization header Bearer token parsing
 * - Standardized 401 Unauthorized handling for unauthenticated requests
 * - Request object decoration (attaching decoded user ID and role to req.user)
 * - Safe error handling avoiding token or secret leakage in logs
 */

const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const VALID_ROLES = ["donor", "ngo", "admin"];

/**
 * Extracts and validates the expected user payload from a decoded JWT.
 * Rejects malformed or non-ObjectId IDs so downstream User.findById calls never throw CastError.
 *
 * @param {*} decoded
 * @returns {{ id: string, role: string } | null}
 */
function extractVerifiedUserPayload(decoded) {
  if (
    !decoded ||
    typeof decoded !== "object" ||
    Array.isArray(decoded) ||
    typeof decoded.id !== "string"
  ) {
    return null;
  }

  const trimmedId = decoded.id.trim();
  if (!trimmedId || !mongoose.isObjectIdOrHexString(trimmedId) || !VALID_ROLES.includes(decoded.role)) {
    return null;
  }

  return {
    id: trimmedId,
    role: decoded.role
  };
}

/**
 * Middleware to authenticate incoming requests via JWT Bearer tokens.
 * Verifies the token signature and expiration against JWT_SECRET,
 * and attaches verified user credentials (id, role) to req.user.
 */
const protect = (req, res, next) => {
  const authHeader = req.headers.authorization;

  // 1. Verify Authorization header existence and Bearer scheme prefix
  if (!authHeader || typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Access denied. No valid token provided"
    });
  }

  // 2. Extract token string following 'Bearer ' prefix
  const token = authHeader.split(" ")[1];

  if (!token || !token.trim()) {
    return res.status(401).json({
      message: "Access denied. Token missing"
    });
  }

  // 3. Verify that JWT_SECRET is configured in environment
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    console.error("JWT_SECRET is missing from server environment");
    return res.status(500).json({
      message: "Authentication service misconfigured. Please contact administrator."
    });
  }

  // 4. Verify token validity and expiration
  try {
    const decoded = jwt.verify(token, jwtSecret);

    // Verify expected payload attributes, valid Mongo ObjectId string, and allowed role
    const userPayload = extractVerifiedUserPayload(decoded);
    if (!userPayload) {
      return res.status(401).json({
        message: "Authentication failed. Invalid token payload"
      });
    }

    // Attach verified user data to request object for downstream controllers
    req.user = userPayload;

    next();
  } catch (error) {
    // Distinguish token expiration from general token invalidity while returning 401
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        message: "Authentication failed. Token has expired"
      });
    }

    // Handles malformed, tampered, or invalid signature tokens
    return res.status(401).json({
      message: "Authentication failed. Invalid token"
    });
  }
};

/**
 * Middleware factory enforcing Role-Based Access Control (RBAC).
 * Must be placed after `protect` middleware so `req.user` is populated.
 *
 * @param {...string} allowedRoles - Permitted roles (e.g. 'admin', 'donor', 'ngo')
 */
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || typeof req.user.role !== "string" || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: "Access forbidden. Insufficient permissions"
      });
    }
    next();
  };
};

/**
 * Optional authentication middleware for public GET routes that enrich responses
 * only when a valid JWT Bearer token is supplied. Never rejects missing/invalid tokens.
 */
const optionalProtect = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    req.user = null;
    return next();
  }

  const token = authHeader.split(" ")[1];
  const jwtSecret = process.env.JWT_SECRET;
  if (!token || !token.trim() || !jwtSecret) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token.trim(), jwtSecret);
    req.user = extractVerifiedUserPayload(decoded);
  } catch (error) {
    req.user = null;
  }

  return next();
};

module.exports = {
  protect,
  optionalProtect,
  authorizeRoles
};
