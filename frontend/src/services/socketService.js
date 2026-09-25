// frontend/src/services/socketService.js
import { io } from 'socket.io-client';

class SocketService {
  constructor() {
    this.socket = null;
    this.activeRoom = null;
  }

  /**
   * Connect to Socket.IO server using provided JWT token.
   */
  connect(token, serverUrl = 'http://localhost:5000') {
    if (this.socket && this.socket.connected) {
      return this.socket;
    }

    this.socket = io(serverUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000
    });

    this.socket.on('connect', () => {
      console.log('[SOCKET CLIENT] Connected successfully (ID:', this.socket.id, ')');
      if (this.activeRoom) {
        this.joinOrderRoom(this.activeRoom);
      }
    });

    this.socket.on('disconnect', (reason) => {
      console.log('[SOCKET CLIENT] Disconnected:', reason);
    });

    this.socket.on('connect_error', (err) => {
      console.error('[SOCKET CLIENT] Connection error:', err.message);
    });

    return this.socket;
  }

  /**
   * Join an order-scoped tracking room.
   */
  joinOrderRoom(orderId, onJoined, onError) {
    if (!this.socket) return;
    this.activeRoom = orderId;

    this.socket.emit('order:join', { orderId }, (err, res) => {
      if (err) {
        console.error('[SOCKET CLIENT] Failed to join order room:', err);
        if (typeof onError === 'function') onError(err);
      } else {
        console.log('[SOCKET CLIENT] Joined room:', res.room);
        if (typeof onJoined === 'function') onJoined(res);
      }
    });
  }

  /**
   * Subscribe to server-authoritative order status updates.
   */
  onOrderStatusChanged(callback) {
    if (!this.socket) return;
    this.socket.on('order:status:changed', callback);
  }

  /**
   * Subscribe to live driver location broadcasts.
   */
  onDriverLocationUpdated(callback) {
    if (!this.socket) return;
    this.socket.on('driver:location:updated', callback);
  }

  onNotificationNew(callback) {
    if (!this.socket) return;
    this.socket.on('notification:new', callback);
  }

  /**
   * Emit driver location update (Driver Role).
   */
  sendDriverLocation(orderId, latitude, longitude, heading, onAck) {
    if (!this.socket) return;
    this.socket.emit('driver:location:update', {
      orderId,
      latitude,
      longitude,
      heading
    }, (err, res) => {
      if (typeof onAck === 'function') onAck(err, res);
    });
  }

  /**
   * Disconnect socket and clean up listeners.
   */
  disconnect() {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
      this.activeRoom = null;
      console.log('[SOCKET CLIENT] Socket closed & cleaned up.');
    }
  }
}

export const socketService = new SocketService();
export default socketService;
