import { Test, TestingModule } from '@nestjs/testing';
import { EventController } from './event.controller';
import { EventService } from './event.service';

describe('EventController', () => {
  let controller: EventController;

  const mockEventService = {
    createEvent: jest.fn(),
    getOrganizerEvents: jest.fn(),
    getPendingApprovalEvents: jest.fn(),
    getAllPublicEvents: jest.fn(),
    getEventBySlug: jest.fn(),
    updateEvent: jest.fn(),
    submitForReview: jest.fn(),
    approveEvent: jest.fn(),
    rejectEvent: jest.fn(),
    deleteEvent: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [EventController],
      providers: [{ provide: EventService, useValue: mockEventService }],
    }).compile();

    controller = module.get<EventController>(EventController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
