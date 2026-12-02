import { Redirect } from 'expo-router';

/** Keeps old links to the former top-level list tab working. */
export default function LegacyListsRedirect() {
  return <Redirect href="/(tabs)/list" />;
}
