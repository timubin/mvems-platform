import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';

interface SocketUser {
  userId: string;
  email: string;
  role: string;
}

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()) || '*',
    credentials: true,
  },
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);

  constructor(private jwtService: JwtService) {}

  handleConnection(client: Socket) {
    const token =
      (client.handshake.auth?.token as string | undefined) ||
      client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

    if (token) {
      try {
        const payload = this.jwtService.verify<{
          sub: string;
          email: string;
          role: string;
        }>(token, {
          secret: process.env.JWT_SECRET,
        });
        const user: SocketUser = {
          userId: payload.sub,
          email: payload.email,
          role: payload.role,
        };
        (client.data as { user?: SocketUser }).user = user;
        void client.join(`user:${user.userId}`);
      } catch {
        this.logger.debug(`Unverified WS token for socket ${client.id}`);
      }
    }
  }

  handleDisconnect(client: Socket) {
    const rooms = Array.from(client.rooms).filter((r) =>
      r.startsWith('event:'),
    );
    for (const room of rooms) {
      const eventId = room.replace('event:', '');
      this.emitRoomPresence(eventId, Math.max(0, this.getRoomSize(room) - 1));
    }
  }

  private getRoomSize(room: string): number {
    return this.server?.sockets?.adapter?.rooms?.get(room)?.size || 0;
  }

  private emitRoomPresence(eventId: string, count?: number) {
    const room = `event:${eventId}`;
    const viewers = count ?? this.getRoomSize(room);
    this.server?.to(room).emit('presence:update', { eventId, viewers });
  }

  @SubscribeMessage('join:event_room')
  async handleJoinEventRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { eventId: string },
  ) {
    if (!payload?.eventId) return { joined: false };
    const room = `event:${payload.eventId}`;
    await client.join(room);
    this.emitRoomPresence(payload.eventId);
    return { joined: true, eventId: payload.eventId };
  }

  @SubscribeMessage('leave:event_room')
  async handleLeaveEventRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { eventId: string },
  ) {
    if (!payload?.eventId) return { left: false };
    const room = `event:${payload.eventId}`;
    await client.leave(room);
    this.emitRoomPresence(payload.eventId);
    return { left: true, eventId: payload.eventId };
  }

  emitSeatLocked(eventId: string, seatId: string, lockedByUserId?: string) {
    this.server?.to(`event:${eventId}`).emit('seat:locked', {
      eventId,
      seatId,
      status: 'LOCKED',
      lockedByUserId,
    });
  }

  emitSeatReleased(eventId: string, seatId: string) {
    this.server?.to(`event:${eventId}`).emit('seat:released', {
      eventId,
      seatId,
      status: 'AVAILABLE',
    });
  }

  emitSeatBooked(eventId: string, seatId: string) {
    this.server?.to(`event:${eventId}`).emit('seat:booked', {
      eventId,
      seatId,
      status: 'BOOKED',
    });
  }

  emitTicketCountUpdate(eventId: string, tierId: string, remaining: number) {
    this.server?.to(`event:${eventId}`).emit('ticket:count_update', {
      eventId,
      tierId,
      remaining,
    });
  }

  emitCheckInUpdate(
    eventId: string,
    data: {
      ticketId: string;
      ticketCode: string;
      attendeeName: string;
      tierName: string;
      checkedInAt: string;
      checkedInCount: number;
      totalIssued: number;
    },
  ) {
    this.server?.to(`event:${eventId}`).emit('checkin:update', {
      eventId,
      ...data,
    });
  }

  emitOrderStatus(userId: string, orderId: string, status: string) {
    this.server?.to(`user:${userId}`).emit('order:status', {
      orderId,
      status,
    });
  }

  emitDashboardUpdate(eventId: string) {
    this.server?.to(`event:${eventId}`).emit('dashboard:update', {
      eventId,
      timestamp: new Date().toISOString(),
    });
  }
}
