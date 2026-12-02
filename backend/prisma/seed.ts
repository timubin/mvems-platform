import { PrismaClient, Role, EventStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding MVEMS database...');

  const saltRounds = 12;

  const seedUsers = [
    {
      email: 'admin@mvems.com',
      password: process.env.SEED_ADMIN_PASSWORD || 'Admin@123',
      fullName: 'System Administrator',
      role: Role.SUPER_ADMIN,
      isVerified: true,
      businessName: 'MVEMS Platform Ops',
    },
    {
      email: 'organizer@mvems.com',
      password: process.env.SEED_ORGANIZER_PASSWORD || 'Organizer@123',
      fullName: 'Tariq Rahman',
      role: Role.ORGANIZER,
      isVerified: true,
      businessName: 'MVEMS Platinum Events',
    },
    {
      email: 'vendor@mvems.com',
      password: process.env.SEED_VENDOR_PASSWORD || 'Vendor@123',
      fullName: 'Nadia Karim',
      role: Role.VENDOR,
      isVerified: true,
      businessName: 'NXT Innovations',
    },
    {
      email: 'staff@mvems.com',
      password: process.env.SEED_STAFF_PASSWORD || 'Staff@123',
      fullName: 'Arif Hasan',
      role: Role.STAFF,
      isVerified: true,
    },
    {
      email: 'attendee@mvems.com',
      password: process.env.SEED_ATTENDEE_PASSWORD || 'Attendee@123',
      fullName: 'Sadia Islam',
      role: Role.ATTENDEE,
      isVerified: true,
    },
  ];

  const createdUsers: Record<string, { id: string; email: string }> = {};

  for (const u of seedUsers) {
    const existing = await prisma.user.findUnique({ where: { email: u.email } });
    if (!existing) {
      const passwordHash = await bcrypt.hash(u.password, saltRounds);
      const user = await prisma.user.create({
        data: {
          email: u.email,
          passwordHash,
          fullName: u.fullName,
          role: u.role,
          isVerified: u.isVerified,
          isActive: true,
          businessName: u.businessName,
        },
      });
      createdUsers[u.email] = { id: user.id, email: user.email };
      console.log(`Created ${u.role}: ${u.email}`);
    } else {
      createdUsers[u.email] = { id: existing.id, email: existing.email };
      console.log(`User already exists: ${u.email}`);
    }
  }

  const organizerId = createdUsers['organizer@mvems.com'].id;
  const staffId = createdUsers['staff@mvems.com'].id;

  const eventsCount = await prisma.event.count();
  if (eventsCount === 0) {
    const event1 = await prisma.event.create({
      data: {
        organizerId,
        title: 'Global Tech Summit 2026',
        slug: 'global-tech-summit-2026',
        description:
          'The largest gathering of tech innovators in the world. Join us for 3 days of intensive learning, networking, and product showcases.',
        category: 'Technology',
        coverImage:
          'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200&q=80',
        status: EventStatus.PUBLISHED,
        startDatetime: new Date('2027-03-15T10:00:00Z'),
        endDatetime: new Date('2027-03-17T18:00:00Z'),
        venueName: 'Silicon Valley Convention Center',
        capacity: 5000,
        tickets: {
          create: [
            {
              name: 'General Admission',
              price: 299,
              type: 'PAID',
              capacity: 4000,
              saleStart: new Date(),
              saleEnd: new Date('2027-03-15T00:00:00Z'),
            },
            {
              name: 'VIP Experience',
              price: 899,
              type: 'PAID',
              capacity: 500,
              saleStart: new Date(),
              saleEnd: new Date('2027-03-15T00:00:00Z'),
            },
            {
              name: 'Student Pass',
              price: 99,
              type: 'PAID',
              capacity: 500,
              saleStart: new Date(),
              saleEnd: new Date('2027-03-15T00:00:00Z'),
            },
            {
              name: 'Community Free Pass',
              price: 0,
              type: 'FREE',
              capacity: 200,
              saleStart: new Date(),
              saleEnd: new Date('2027-03-15T00:00:00Z'),
            },
          ],
        },
        coupons: {
          create: [
            {
              code: 'EARLY20',
              discountType: 'PERCENTAGE',
              discountValue: 20,
              maxUses: 100,
              perUserLimit: 2,
              minOrderAmount: 50,
              validFrom: new Date(),
              validUntil: new Date('2027-03-15T00:00:00Z'),
            },
          ],
        },
        sessions: {
          create: [
            {
              title: 'Opening Keynote: Future of Web3',
              startTime: new Date('2027-03-15T10:00:00Z'),
              endTime: new Date('2027-03-15T11:00:00Z'),
              locationRoom: 'Main Hall',
            },
            {
              title: 'Advanced NestJS Patterns',
              startTime: new Date('2027-03-15T13:00:00Z'),
              endTime: new Date('2027-03-15T14:30:00Z'),
              locationRoom: 'Room 204',
            },
          ],
        },
        speakers: {
          create: [
            {
              name: 'Sarah Drasner',
              title: 'VP of Engineering',
              avatarUrl:
                'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&q=80',
            },
            {
              name: 'Addy Osmani',
              title: 'Engineering Manager at Google',
              avatarUrl:
                'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&q=80',
            },
          ],
        },
        booths: {
          create: [
            {
              name: 'Premium Corner Booth (A1)',
              description: '20x20 corner booth near Main Hall entrance',
              rentalFee: 2500,
            },
            {
              name: 'Standard Inline Booth (B4)',
              description: '10x10 standard exhibition booth',
              rentalFee: 1200,
            },
          ],
        },
      },
    });

    await prisma.eventStaff.create({
      data: {
        eventId: event1.id,
        userId: staffId,
        permissions: { canCheckIn: true, canOverride: true },
      },
    });

    const event1Tiers = await prisma.ticketTier.findMany({
      where: { eventId: event1.id },
    });
    const vipTier = event1Tiers.find((t) => t.name.includes('VIP'));
    const gaTier = event1Tiers.find((t) => t.name.includes('General'));
    const seatRows = ['A', 'B', 'C', 'D'];
    const seatsToCreate = [];
    for (let r = 0; r < seatRows.length; r++) {
      for (let c = 1; c <= 8; c++) {
        seatsToCreate.push({
          eventId: event1.id,
          tierId: r === 0 ? vipTier?.id : gaTier?.id,
          section: r === 0 ? 'VIP' : 'Main',
          row: seatRows[r],
          number: `${seatRows[r]}-${c}`,
          isAccessible: c === 1,
          xCoordinate: c * 48,
          yCoordinate: (r + 1) * 48,
        });
      }
    }
    await prisma.seat.createMany({ data: seatsToCreate });

    await prisma.event.create({
      data: {
        organizerId,
        title: 'AI & Future Expo',
        slug: 'ai-future-expo',
        description:
          'Explore the next frontier of Artificial Intelligence. Live demos of generative AI, robotics, and neural networks.',
        category: 'AI',
        coverImage:
          'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=1200&q=80',
        status: EventStatus.PUBLISHED,
        startDatetime: new Date('2027-05-20T09:00:00Z'),
        endDatetime: new Date('2027-05-22T17:00:00Z'),
        venueName: 'Tokyo International Forum',
        capacity: 3000,
        tickets: {
          create: [
            {
              name: 'Standard Pass',
              price: 150,
              type: 'PAID',
              capacity: 2500,
              saleStart: new Date(),
              saleEnd: new Date('2027-05-20T00:00:00Z'),
            },
            {
              name: 'Workshop Bundle',
              price: 450,
              type: 'PAID',
              capacity: 500,
              saleStart: new Date(),
              saleEnd: new Date('2027-05-20T00:00:00Z'),
            },
          ],
        },
      },
    });

    await prisma.event.create({
      data: {
        organizerId,
        title: 'Dhaka Startup & Creator Summit',
        slug: 'dhaka-startup-creator-summit',
        description:
          'Pending admin approval event showcasing real approval workflow.',
        category: 'Business',
        coverImage:
          'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?w=1200&q=80',
        status: EventStatus.PENDING_REVIEW,
        startDatetime: new Date('2026-12-20T09:00:00Z'),
        endDatetime: new Date('2026-12-20T18:00:00Z'),
        venueName: 'Dhaka Innovation Hub',
        capacity: 1200,
      },
    });

    console.log('Seeded events, tickets, booths, sessions, speakers, and staff assignment.');
  }

  console.log('Seeding completed.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
