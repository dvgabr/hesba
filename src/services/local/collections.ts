/** The collections that are stored and invalidated independently. */
export const LOCAL_COLLECTIONS = [
  'categories',
  'shoppingLists',
  'items',
  'products',
  'purchases',
  'purchaseIntents',
  'savings',
  'dues',
  'zakat',
  'activityLogs',
] as const;

export type LocalCollection = (typeof LOCAL_COLLECTIONS)[number];
