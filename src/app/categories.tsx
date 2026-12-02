import { Redirect } from 'expo-router';

/** Keeps old category links working now that categories live under Settings. */
export default function LegacyCategoriesRedirect() {
  return <Redirect href="/(tabs)/settings/categories" />;
}
