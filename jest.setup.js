// Jest environment setup for pure domain/logic tests. Device-only repositories
// are exercised with an in-memory AsyncStorage mock in their own suites.

// Home-screen widgets need the native widget runtime. Tests that mount the
// dashboard only care about the snapshot payload, so the widget factory is a
// pair of no-ops here.
jest.mock('@/widgets/HesbaWidget', () => ({
  __esModule: true,
  default: { updateSnapshot: jest.fn(), reload: jest.fn() },
}));
