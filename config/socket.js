// ======================================================
// Socket.IO server for real-time emergency alerts
// ======================================================

const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

const { isOriginAllowed } = require("./cors");

let io = null;

// ======================================================
// Initialize Socket.IO
// ======================================================

const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          return callback(null, true);
        }

        return callback(
          new Error("CORS: Origin is not allowed")
        );
      },
      methods: ["GET", "POST"],
    },
  });

  // ====================================================
  // Handshake authentication
  // The client sends { auth: { token } } when connecting.
  // ====================================================

  io.use((socket, next) => {
    try {
      if (!process.env.JWT_SECRET) {
        return next(
          new Error("Authentication configuration error")
        );
      }

      const authToken =
        socket.handshake.auth &&
        socket.handshake.auth.token;

      const headerToken = (
        socket.handshake.headers.authorization || ""
      ).replace(/^Bearer\s+/i, "");

      const token = authToken || headerToken;

      if (!token) {
        return next(
          new Error("Authentication token is required")
        );
      }

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET
      );

      if (!decoded || !decoded.id || !decoded.role) {
        return next(new Error("Invalid token payload"));
      }

      socket.user = {
        id: String(decoded.id),
        role: decoded.role,
      };

      return next();
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        return next(new Error("Token has expired"));
      }

      return next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    // One private room per user, so notifications can be
    // addressed to a specific account.
    socket.join(`user:${socket.user.id}`);

    console.log(
      `Socket connected: user ${socket.user.id} (${socket.user.role})`
    );

    socket.emit("connected", {
      userId: socket.user.id,
      role: socket.user.role,
    });

    socket.on("disconnect", (reason) => {
      console.log(
        `Socket disconnected: user ${socket.user.id} (${reason})`
      );
    });
  });

  return io;
};

// ======================================================
// Helpers
// ======================================================

const getIO = () => io;

const emitToUser = (userId, event, payload) => {
  if (!io || !userId) {
    return false;
  }

  io.to(`user:${String(userId)}`).emit(event, payload);

  return true;
};

module.exports = {
  initSocket,
  getIO,
  emitToUser,
};
