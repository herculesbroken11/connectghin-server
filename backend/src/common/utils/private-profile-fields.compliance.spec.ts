import { ConversationsService } from '../../conversations/conversations.service';
import { DiscoveryService } from '../../discovery/discovery.service';
import { MatchesService } from '../../matches/matches.service';
import { ProfilesService } from '../../profiles/profiles.service';

const PRIVATE_KEYS = ['addressLine1', 'postalCode', 'locationLat', 'locationLng'];

function profile(userId: string): Record<string, unknown> {
  return {
    id: `p-${userId}`,
    userId,
    displayName: 'Test Golfer',
    addressLine1: '1 Test Street',
    city: 'San Francisco',
    state: 'CA',
    postalCode: '94102',
    locationLat: 37.7749295,
    locationLng: -122.4194155,
    handicap: -4.3,
  };
}

function member(id: string): Record<string, unknown> {
  return { id, username: id, profile: profile(id), profilePhotos: [{ imageUrl: 'https://cdn.example.com/a.jpg' }] };
}

/** Prisma stub: listed calls return their value, everything else returns nothing. */
function prismaStub(calls: Record<string, Record<string, unknown>>): never {
  return new Proxy(
    {},
    {
      get: (_t, model: string) =>
        new Proxy(
          {},
          {
            get: (_m, method: string) => {
              const value = calls[model]?.[method];
              if (typeof value === 'function') return value;
              const empty = method === 'aggregate' ? { _avg: {}, _count: {} } : method.startsWith('find') && method !== 'findMany' ? null : [];
              return async () => value ?? empty;
            },
          },
        ),
    },
  ) as never;
}

function expectNoPrivateKeys(result: unknown): void {
  const json = JSON.stringify(result);
  expect(json).toContain('San Francisco');
  for (const key of PRIVATE_KEYS) {
    expect(json).not.toContain(`"${key}"`);
  }
}

describe('private profile fields', () => {
  const discover = async (query: Record<string, unknown>) => {
    const findMany = jest.fn().mockResolvedValue([{ ...profile('other'), user: { profilePhotos: [] } }]);
    const service = new DiscoveryService(
      prismaStub({ profile: { findMany, findUnique: { locationLat: 37.8, locationLng: -122.4 } } }),
    );
    const result = (await service.candidates('me', query as never)) as Record<string, unknown>[];
    return { result, where: findMany.mock.calls[0][0].where };
  };

  it('are not in Discover, which still returns the distance', async () => {
    const { result } = await discover({});
    expectNoPrivateKeys(result);
    expect(result[0].distanceMiles).toEqual(expect.any(Number));
  });

  it('are not in public profiles', async () => {
    const service = new ProfilesService(
      prismaStub({ profile: { findUnique: { ...profile('other'), user: { profilePhotos: [] } } } }),
    );
    expectNoPrivateKeys(await service.getPublicProfile('other', 'me'));
  });

  it('are not in matches', async () => {
    const service = new MatchesService(
      prismaStub({
        match: { findMany: [{ id: 'm', userOneId: 'me', userTwoId: 'other', userOne: member('me'), userTwo: member('other') }] },
      }),
    );
    expectNoPrivateKeys(await service.list('me'));
  });

  it('are not in conversations', async () => {
    const service = new ConversationsService(
      prismaStub({
        conversationParticipant: {
          findMany: [{ userId: 'me', conversation: { id: 'c', messages: [], participants: [{ user: member('me') }, { user: member('other') }] } }],
        },
      }),
      {} as never,
      {} as never,
    );
    expectNoPrivateKeys(await service.list('me'));
  });

  it('are still returned to the owner', async () => {
    const service = new ProfilesService(
      prismaStub({ profile: { findUnique: { ...profile('me'), user: { profilePhotos: [] } } } }),
    );
    expect(await service.getOwnProfile('me')).toMatchObject({
      addressLine1: '1 Test Street',
      postalCode: '94102',
      locationLat: 37.7749295,
      locationLng: -122.4194155,
    });
  });

  it('Discover treats handicapMin=0 as no minimum', async () => {
    expect((await discover({ handicapMin: 0 })).where.handicap).toBeUndefined();
    expect((await discover({ handicapMin: 0, handicapMax: 10 })).where.handicap).toEqual({ gte: undefined, lte: 10 });
    expect((await discover({ handicapMin: 5 })).where.handicap).toEqual({ gte: 5, lte: undefined });
  });
});
