import { Test, TestingModule } from '@nestjs/testing';
import { VendorController } from './vendor.controller';
import { VendorService } from './vendor.service';

describe('VendorController', () => {
  let controller: VendorController;

  const mockVendorService = {
    getOpenVendorCalls: jest.fn(),
    getVenueMapBooths: jest.fn(),
    applyForBooth: jest.fn(),
    getMyApplications: jest.fn(),
    getOrganizerApplications: jest.fn(),
    processApplication: jest.fn(),
    createBooth: jest.fn(),
    getOrganizerBooths: jest.fn(),
    collectLead: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [VendorController],
      providers: [{ provide: VendorService, useValue: mockVendorService }],
    }).compile();

    controller = module.get<VendorController>(VendorController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
