import { Redirect } from 'expo-router';

/** Keeps old links to the former top-level products tab working. */
export default function LegacyProductsRedirect() {
  return <Redirect href="/(tabs)/product" />;
}
