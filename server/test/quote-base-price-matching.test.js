import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { externalConn, adminConn } from '../src/db/index.js';
import { createApp } from '../src/app.js';
import { ExternalUser } from '../src/external/models/ExternalUser.js';
import { ExternalSession } from '../src/external/models/ExternalSession.js';
import { signExternalAccessToken } from '../src/external/utils/tokens.js';
import { CustomerEvent, EventRequirement } from '../src/customer/models/index.js';
import { Opportunity } from '../src/external/models/Opportunity.js';
import { VendorOrganization } from '../src/external/models/VendorOrganization.js';
import { VendorService } from '../src/external/models/VendorService.js';
import { OperatingLocation } from '../src/external/models/OperatingLocation.js';
import { ServiceCoverage } from '../src/external/models/ServiceCoverage.js';
import { TravelPolicy } from '../src/external/models/TravelPolicy.js';
import { VendorCapability } from '../src/external/models/VendorCapability.js';
import { VendorFinancialProfile } from '../src/external/models/VendorFinancialProfile.js';
import { PortfolioItem } from '../src/external/models/PortfolioItem.js';
import { createVendorOpportunityForSelection } from '../src/customer/services/decision.service.js';

let mongo, app, customer, vendorUser, vendor, fixedService, perPersonService, event;
const key = () => crypto.randomUUID();
const auth = (person) => ({ Authorization: `Bearer ${person.token}` });

before(async () => {
  mongo = await MongoMemoryServer.create();
  await Promise.all([
    externalConn.openUri(mongo.getUri('quote_base_price')),
    adminConn.openUri(mongo.getUri('quote_base_price_admin')),
  ]);
  app = createApp();
  await Promise.all([...Object.values(externalConn.models), ...Object.values(adminConn.models)].map((m) => m.init()));

  async function person(accountType, extra = {}) {
    const user = await ExternalUser.create({
      fullName: `${accountType} User`,
      email: `${key()}@example.test`,
      accountType,
      ...extra,
    });
    const session = await ExternalSession.create({
      user: user._id,
      refreshTokenHash: key(),
      expiresAt: new Date(Date.now() + 3600000),
    });
    return { user, token: signExternalAccessToken(user, session._id) };
  }

  customer = await person('CUSTOMER');
  vendorUser = await person('VENDOR');

  vendor = await VendorOrganization.create({
    owner: vendorUser.user._id,
    businessName: 'Base Price Studio',
    category: 'Photography',
    location: 'Kolkata',
    isProfileCompleted: true,
    status: 'ACTIVE',
    activationState: 'ACTIVE',
    verification: { verified: true },
    activationReview: { status: 'APPROVED', reviewedAt: new Date() },
  });
  await ExternalUser.updateOne({ _id: vendorUser.user._id }, { $set: { vendorOrganization: vendor._id } });

  fixedService = await VendorService.create({
    vendor: vendor._id,
    name: 'Candid Wedding Photography',
    category: 'Photography',
    status: 'ACTIVE',
    pricing: { pricingType: 'FIXED', basePrice: 48000, unit: 'event' },
    deliverables: ['Candid photos'],
  });
  perPersonService = await VendorService.create({
    vendor: vendor._id,
    name: 'Royal Buffet Catering',
    category: 'Catering',
    status: 'ACTIVE',
    pricing: { pricingType: 'PER_PERSON', basePrice: 850, unit: 'guest' },
    deliverables: ['Dinner buffet'],
  });

  await OperatingLocation.create({
    vendor: vendor._id,
    label: 'Main Studio',
    city: 'Kolkata',
    locality: 'Salt Lake',
    operatingStatus: 'ACTIVE',
    coordinates: { lat: 22.5867, lng: 88.4171 },
    geoPoint: { type: 'Point', coordinates: [88.4171, 22.5867] },
  });
  for (const svc of [fixedService, perPersonService]) {
    await VendorCapability.create({ vendor: vendor._id, vendorService: svc._id, teamSize: 2, simultaneousEventLimit: 1 });
    await ServiceCoverage.create({
      vendor: vendor._id,
      vendorService: svc._id,
      coverageType: 'RADIUS',
      city: 'Kolkata',
      localities: ['Salt Lake', 'New Town'],
      radiusKm: 30,
    });
  }
  await VendorFinancialProfile.create({ vendor: vendor._id, pan: { verificationStatus: 'VERIFIED' }, bankAccount: { verificationStatus: 'VERIFIED' } });
  await PortfolioItem.create({ vendor: vendor._id, mediaType: 'IMAGE', url: 'https://example.test/portfolio.jpg' });
  await TravelPolicy.create({
    vendor: vendor._id,
    freeRadiusKm: 5,
    perKmRate: 50,
  });

  event = await CustomerEvent.create({
    customer: customer.user._id,
    title: 'Test Reception',
    eventType: 'wedding',
    status: 'planning',
    eventDate: '2028-11-20',
    city: 'Kolkata',
    guestCount: 200,
    location: { locality: 'New Town', city: 'Kolkata' },
  });
}, { timeout: 120000 });

after(async () => {
  await Promise.all([externalConn.close(), adminConn.close()]);
  await mongo?.stop();
});

test('createVendorOpportunityForSelection stores service basePrice separately from travelCost', async () => {
  const requirement = await EventRequirement.create({
    event: event._id,
    category: 'photography',
    status: 'pending',
  });
  const option = {
    vendorId: String(vendor._id),
    packageName: fixedService.name,
    category: 'photography',
    price: 48000,
    basePrice: 48000,
    pricingType: 'FIXED',
    costBreakdown: { base: 48000, travel: 2000, additional: 0 },
    vendorLocation: 'Salt Lake, Kolkata',
    isDemo: false,
  };

  const opp = await createVendorOpportunityForSelection({
    customerId: customer.user._id,
    event,
    requirement,
    option,
    optionId: `vs_${fixedService._id}`,
  });

  assert.equal(opp.basePrice, 48000);
  assert.equal(opp.travelCost, 2000);
});

test('GET /api/vendor/opportunities returns basePrice matching VendorService (FIXED and PER_PERSON), not travelCost', async () => {
  // Legacy opportunity without stored basePrice on Opportunity document
  await Opportunity.create({
    vendor: vendor._id,
    customer: customer.user._id,
    vendorService: perPersonService._id,
    customerEvent: event._id,
    serviceName: perPersonService.name,
    eventDate: '2028-11-20',
    guestCount: 200,
    travelCost: 1500,
    status: 'NEW',
  });

  const res = await request(app)
    .get('/api/vendor/opportunities')
    .set(auth(vendorUser))
    .expect(200);

  assert.equal(res.body.ok, true);
  const fixedOpp = res.body.opportunities.find((o) => String(o.vendorService) === String(fixedService._id));
  const perPersonOpp = res.body.opportunities.find((o) => String(o.vendorService) === String(perPersonService._id));

  assert.ok(fixedOpp);
  assert.equal(fixedOpp.basePrice, 48000);
  assert.equal(fixedOpp.travelCost, 2000);

  assert.ok(perPersonOpp);
  assert.equal(perPersonOpp.basePrice, 850 * 200);
  assert.equal(perPersonOpp.travelCost, 1500);
});
