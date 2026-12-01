This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## App Business
# Family Shopping & Expenses Manager

> Current product scope overrides the legacy multi-user specification below:
> this app is device-only, with no Firebase, authentication, households, push
> notifications, network integration, synchronization, RTL toggle, or "saved on
> this device" status badges/notes. Data is stored locally in AsyncStorage and
> exported manually as CSV. The UI uses one fixed English string set; product and
> category names are single free-text fields that accept Arabic or any script.

## 1. Project Overview

Build a cross-platform mobile application for managing household shopping lists, purchases, product prices, and monthly household expenses.

The application will be shared between multiple family members. Each member can create and manage shopping lists, add products, update quantities, and track purchases.

An administrator (Admin) has additional permissions to manage shopping lists, mark products as purchased, enter actual purchase prices, and monitor household expenses.

The application must follow an **Offline-First Architecture**. All operations must work without an internet connection, and changes must automatically synchronize with Firebase when connectivity is restored.

### Core Objectives

- Shared shopping lists between family members.
- Real-time notifications for administrators.
- Product catalog with search and reusable products.
- Product categorization.
- Purchase tracking and price history.
- Monthly expense analytics.
- Offline-first data management and automatic synchronization.
- Historical spending reports and charts.

---

## 2. Technology Stack

Use the following technologies:

- React Native
- TypeScript (Strict Mode)
- NativeWind (Tailwind CSS for React Native)
- Firebase Authentication
- Firebase Cloud Firestore
- Firebase Cloud Messaging (FCM)
- Firebase Cloud Functions
- React Navigation or Expo Router (choose the most suitable architecture).
- React Query / TanStack Query where appropriate.
- Zustand for local application state.
- React Hook Form + Zod for forms and validation.
- A suitable chart library compatible with React Native.
- NetInfo for network connectivity monitoring.
- AsyncStorage or MMKV for local application preferences and caching where needed.

### Firebase Requirements

Use Firebase as the primary backend.

Prefer a Firebase SDK implementation that provides reliable native Firestore offline persistence.

Evaluate `@react-native-firebase/firestore` for native offline persistence on Android and iOS.

Do not assume that the Firebase JavaScript SDK supports every native Firestore offline capability in React Native.

Document the selected Firebase integration and explain why it was chosen.

---

## 3. User Management & Permissions

### User Registration

The application should initially ask the user to enter their display name.

Use Firebase Anonymous Authentication to establish a unique user identity without requiring email or password registration.

Store the following user information:

- User ID (Firebase UID).
- Display name.
- Profile image (optional).
- Role (Admin / Member).
- Created At.
- Last Active At.
- Notification preferences.

A display name must never be used as a unique identifier.

### User Roles

#### Member

Can:

- Create shopping lists.
- Edit shopping lists.
- Delete their own lists, subject to list status.
- Add products to lists.
- Edit product quantities.
- Remove products.
- Search and select existing products.
- Create new products.
- View purchase history.
- View household spending analytics.

#### Admin

Has all Member permissions, plus:

- View all shopping lists.
- Edit any shopping list.
- Mark products as purchased.
- Enter actual purchase prices.
- Update purchase information.
- Manage product categories.
- Manage the global product catalog.
- View detailed expense analytics.
- Receive notifications about member activities.
- Manage household members.
- Configure application settings.

### Security

- Admin privileges must be verified through trusted server-side authorization.
- Never rely on a locally stored role value to authorize administrative operations.
- Use Firebase Security Rules to protect all collections.
- Support a household/workspace model so that data belongs to a shared household rather than an individual user.
- Prevent unauthorized users from accessing household data.

---

## 4. Shopping Lists Management

### Create Shopping List

Any household member can create a new shopping list.

Required fields:

- List Name.
- Created By.
- Created At.
- Optional Description.
- Optional Shopping Date.
- Status (Draft / Active / Completed / Archived).

Example:

Shopping List: Weekly Household Shopping

Created By: Ahmed

Created At: 2026-12-01

### Shopping List Items

Each list contains multiple products.

Each product must have:

- Product ID.
- Product Name.
- Quantity.
- Quantity Unit.
- Category.
- Optional Notes.
- Added By.
- Added At.
- Purchase Status.
- Actual Purchase Price (optional).
- Purchased By.
- Purchased At.

### Quantity Units

Support predefined quantity units:

- Kilogram (kg).
- Gram (g).
- Liter (L).
- Milliliter (ml).
- Piece.
- Pack.
- Bag.
- Box.
- Bottle.
- Carton.
- Dozen.
- Other.

Allow users to select "Other" and enter a custom unit.

Examples:

- Rice — 2 kg.
- Milk — 1 liter.
- Sugar — 1 bag.
- Eggs — 2 cartons.
- Tomatoes — 3 kg.
- Water — 2 bottles.

Quantity and unit must be stored separately.

### Item Purchase Workflow

The Admin can:

1. Open a shopping list.
2. View all requested products.
3. Mark an item as purchased.
4. Enter the actual purchased quantity if it differs from the requested quantity.
5. Enter the actual price.
6. Optionally enter notes or the store name.
7. Save the purchase.

Once purchased:

- Change the item's status to Purchased.
- Record purchase details.
- Add the purchase to the product's price history.
- Add the amount to household expenses.
- Update the shopping list totals.
- Trigger synchronization.
- Notify relevant household members if appropriate.

Support marking an item as partially purchased or unavailable.

Do not create a purchase record more than once when the same operation is retried during synchronization.

---

## 5. Product Catalog & Smart Search

Build a reusable global product catalog for the household.

Every product should contain:

- Product ID.
- Product Name (Arabic and English where available).
- Category ID.
- Default Unit.
- Optional Product Image.
- Created By.
- Created At.
- Last Purchased At.
- Last Known Price.
- Active / Archived Status.

### Search and Reuse

When adding a product to a shopping list:

1. Display a searchable product selector.
2. Search existing products by name.
3. Display matching results.
4. Allow selecting an existing product.
5. Allow creating a new product if no suitable result exists.

When a new product is created:

- Add it to the product catalog.
- Make it immediately available for future searches.
- Allow adding it directly to the current shopping list.

Avoid creating duplicate products with identical names unnecessarily.

Support Arabic and English search and case-insensitive matching.

### Smart Suggestions

Add optional suggestions based on:

- Frequently purchased products.
- Recently purchased products.
- Products frequently added to specific categories.
- Products from previous shopping lists.

---

## 6. Product Categories

Every shopping list item must belong to a category.

Create default categories with suitable icons and colors.

Suggested categories:

| Category | Icon |
|---|---|
| Supermarket / Groceries | Shopping Basket |
| Vegetables | Carrot |
| Fruits | Apple |
| Meat & Poultry | Beef |
| Dairy & Eggs | Milk |
| Bakery | Croissant |
| Pharmacy | Pill |
| Household Supplies | House |
| Bills & Utilities | Receipt |
| Fuel | Fuel |
| Restaurants & Food | Utensils |
| Clothing | Shirt |
| Personal Care | Sparkles |
| Other | More Horizontal |

### Category Requirements

- Display category icons throughout the application.
- Group products by category inside shopping lists.
- Allow collapsing and expanding category sections.
- Show category subtotals.
- Allow creating custom categories.
- Allow editing category names, icons, and colors.
- Allow changing the category of an existing product.

Each shopping list should visually separate its items by category.

---

## 7. Purchase History & Price Tracking

This is one of the most important application features.

Every completed purchase must create a historical record.

Do not overwrite previous purchase prices.

### Purchase History Data

Each purchase record must include:

- Purchase ID.
- Product ID.
- Product Name Snapshot.
- Quantity.
- Unit.
- Total Price.
- Unit Price (calculated when possible).
- Purchase Date.
- Purchased By.
- Shopping List ID.
- Category ID.
- Store Name (optional).

### Product Price History

When opening a product, display:

- Current / Latest Price.
- Previous Purchase Prices.
- Lowest Recorded Price.
- Highest Recorded Price.
- Average Purchase Price.
- Last Purchase Date.
- Total Amount Spent on This Product.

### Price Comparison

Provide a historical price comparison chart.

Example:

Product: Rice

| Date | Price | Quantity |
|---|---:|---:|
| Jan 10 | 80 EGP | 2 kg |
| Feb 15 | 85 EGP | 2 kg |
| Mar 12 | 90 EGP | 2 kg |
| Apr 20 | 95 EGP | 2 kg |

Support:

- Line chart for price changes over time.
- Price comparison by month.
- Lowest and highest prices.
- Average price.
- Price change percentage.
- Comparison of different stores when store information is available.

Normalize prices by unit when possible to make comparisons meaningful.

---

## 8. Household Expenses & Analytics

Build a dedicated Expenses Dashboard.

### Monthly Expenses

Display:

- Total monthly spending.
- Total number of purchases.
- Average purchase value.
- Spending compared with the previous month.
- Category-based spending.
- Daily and weekly spending trends.

### Expense Charts

Provide:

1. Monthly spending line chart.
2. Category spending pie/donut chart.
3. Monthly category comparison bar chart.
4. Top 10 most expensive products.
5. Spending trend over the last 6 or 12 months.

### Category Analytics

Example:

December 2026:

| Category | Total Spending |
|---|---:|
| Groceries | 4,500 EGP |
| Vegetables | 1,200 EGP |
| Meat | 2,000 EGP |
| Pharmacy | 350 EGP |
| Fuel | 1,000 EGP |
| Bills | 1,500 EGP |

Show:

- Most expensive category.
- Highest spending products.
- Percentage of total spending per category.
- Comparison with previous months.

### Budget Management (Additional Feature)

Allow the Admin to set:

- Overall monthly budget.
- Optional budget per category.

Display budget utilization and notify the Admin when spending approaches or exceeds the configured limit.

---

## 9. Notifications

The Admin must receive push notifications when household members perform important actions.

### Notification Events

- A member creates a new shopping list.
- A member updates an existing shopping list.
- A member adds a new product.
- A member removes a product.
- A member completes or archives a shopping list.

### Notification Content

Example:

"Ahmed created a new shopping list: Weekly Groceries."

"Ahmed added Milk (2 Liters) to Weekly Shopping."

"Ahmed updated the quantity of Rice from 1 kg to 3 kg."

### Requirements

- Use Firebase Cloud Messaging.
- Use Cloud Functions to trigger notifications.
- Support Android and iOS push notifications.
- Store notification history in Firestore.
- Add an in-app notifications screen.
- Support marking notifications as read.
- Avoid duplicate notifications caused by synchronization retries.

Notifications should be generated based on committed server-side changes, not merely local offline operations.

---

## 10. Offline-First Architecture & Synchronization

This is a critical requirement.

The application must be fully functional without internet access.

### Expected Behavior

#### Scenario A: Internet Available

When a user performs any operation:

1. Save the change locally through Firestore.
2. Update the UI immediately.
3. Synchronize the change with Firebase.
4. Notify other connected household members through Firestore real-time listeners.
5. Reflect server confirmation when synchronization completes.

#### Scenario B: No Internet

When a user performs any operation:

1. Save the operation locally.
2. Update the UI immediately.
3. Keep the operation pending.
4. Display a synchronization status indicator.
5. Do not block the user from creating or editing shopping lists.

When the internet connection returns:

1. Automatically synchronize all pending changes.
2. Upload them to Firebase.
3. Ensure changes are applied exactly once.
4. Update synchronization status.
5. Remove successfully synchronized operations from the pending queue.

### Offline Persistence

Use native Firestore offline persistence if supported by the selected React Native Firebase implementation.

Important:

- Do not build a second synchronization queue unnecessarily if Firestore already provides reliable local persistence and queued writes.
- Do not manually delete local data before receiving server confirmation.
- Maintain local data when the application is closed or restarted.
- Support offline reads and writes.
- Handle connectivity changes automatically.
- Expose pending write status in the UI.
- Provide a manual retry option for recoverable synchronization errors.

### Conflict Resolution

Multiple household members may edit the same shopping list simultaneously.

Implement a clear conflict-resolution strategy.

Requirements:

- Use server timestamps.
- Track updatedAt and updatedBy.
- Use transactions or batched writes for operations requiring atomicity.
- Avoid accidental overwrites.
- Use unique operation IDs or purchase IDs for idempotency.
- Preserve purchase history.
- Do not allow a retried purchase operation to generate duplicate expense records.

Document the selected conflict-resolution strategy and its limitations.

### Sync Status UI

Display a global synchronization indicator:

- Synced.
- Syncing.
- Offline.
- Pending Changes.
- Sync Error.

Also display the last successful synchronization time.

Important: A device being online does not necessarily mean every pending write has been committed. Track actual synchronization status.

---

## 11. Application Screens

Build the following screens.

### 1. Welcome / User Setup

- Enter display name.
- Join an existing household.
- Create a new household (Admin).
- Restore an existing anonymous account when possible.

### 2. Home Dashboard

Display:

- Active shopping lists.
- Monthly expenses.
- Recent purchases.
- Quick access to create a list.
- Recently used products.
- Household activity.
- Sync status.

### 3. Shopping Lists

- List all active lists.
- Display list name.
- Creator name.
- Created date.
- Number of products.
- Purchased / Pending items count.
- Estimated or actual total.

Actions:

- Create.
- Edit.
- Delete or archive.
- Open details.

### 4. Shopping List Details

- List name.
- Creator information.
- Products grouped by category.
- Product quantity and unit.
- Purchase status.
- Purchase price (Admin).
- Category subtotals.
- Total expenses.
- Activity history.

### 5. Add / Edit Product

- Search existing products.
- Select product.
- Enter quantity.
- Select unit.
- Select category.
- Add optional notes.
- Save.

### 6. Product Catalog

- Search products.
- Filter by category.
- Sort by name or recent purchases.
- View product details.
- View price history.
- Add a product to a shopping list.

### 7. Expenses Dashboard

- Monthly spending.
- Category breakdown.
- Spending trends.
- Top expensive products.
- Monthly comparison.
- Budget overview.

### 8. Product Details

- Product information.
- Latest price.
- Purchase history.
- Price chart.
- Average / minimum / maximum price.
- Add to shopping list.

### 9. Notifications

- List notifications.
- Read/unread status.
- Navigate to related shopping lists.

### 10. Settings

- User profile.
- Household management.
- Manage categories.
- Manage units.
- Monthly budget.
- Notification preferences.
- Currency settings.
- Sync status.
- Application theme.
- Language settings.

---

## 12. UI / UX Requirements

Create a modern, clean, user-friendly mobile interface.

### Design Guidelines

- Mobile-first design.
- Support Arabic and English.
- Full RTL support for Arabic.
- Use EGP as the default currency.
- Support light and dark modes.
- Use consistent spacing and typography.
- Use category icons and visual indicators.
- Make shopping operations fast and require minimal interactions.
- Use bottom navigation for primary sections.
- Use skeleton loading states.
- Provide empty states and helpful error messages.
- Support accessibility and readable font sizes.

Suggested bottom navigation:

1. Home.
2. Shopping Lists.
3. Products.
4. Expenses.
5. Settings.

Use NativeWind for styling.

---

## 13. Firebase Firestore Database Design

Design a scalable Firestore schema.

Suggested structure:

### households/{householdId}

- name
- createdBy
- createdAt
- currency
- settings

### households/{householdId}/members/{userId}

- displayName
- role
- joinedAt
- lastActiveAt
- notificationToken

### households/{householdId}/shoppingLists/{listId}

- name
- description
- status
- createdBy
- createdAt
- updatedAt
- updatedBy
- completedAt

### households/{householdId}/shoppingLists/{listId}/items/{itemId}

- productId
- productName
- quantity
- unit
- categoryId
- status
- notes
- createdBy
- createdAt
- updatedAt
- updatedBy
- purchaseId

### households/{householdId}/products/{productId}

- name
- normalizedName
- nameAr
- nameEn
- categoryId
- defaultUnit
- lastKnownPrice
- lastPurchasedAt
- createdBy
- createdAt
- updatedAt
- isActive

### households/{householdId}/purchases/{purchaseId}

- productId
- productNameSnapshot
- quantity
- unit
- totalPrice
- unitPrice
- categoryId
- shoppingListId
- purchasedBy
- purchasedAt
- storeName
- notes

### households/{householdId}/categories/{categoryId}

- name
- nameAr
- nameEn
- icon
- color
- createdAt
- isActive

### households/{householdId}/budgets/{budgetId}

- month
- year
- totalBudget
- categoryBudgets
- createdAt
- updatedAt

### households/{householdId}/notifications/{notificationId}

- title
- body
- type
- createdBy
- recipientId
- relatedListId
- createdAt
- readAt

### households/{householdId}/activityLogs/{activityId}

- action
- entityType
- entityId
- performedBy
- createdAt
- metadata

Design the schema carefully based on Firestore querying limitations.

Add appropriate composite indexes.

Do not store an ever-growing purchase history inside a single product document.

Keep purchases as independent records.

Consider denormalization where it improves dashboard query performance.

---

## 14. Business Logic & Data Integrity

Implement the following rules:

1. Every household has its own isolated data.
2. Every shopping list belongs to one household.
3. Every product belongs to a household.
4. Every shopping list item references a product when available.
5. Historical purchase records must remain immutable except for authorized corrections.
6. Editing a product name must not change old purchase snapshots.
7. Only Admins can finalize purchase records.
8. Every purchase must have a valid price and quantity.
9. Expense calculations must use actual purchase records, not requested shopping list quantities.
10. Avoid duplicate purchase records.
11. Archived products must remain available in historical records.
12. Deleting a shopping list must not accidentally delete historical purchases.

Support purchase corrections through an auditable update or reversal mechanism rather than silently changing financial history.

---

## 15. Additional Recommended Features

Implement the following after the core functionality.

### A. Recurring Shopping Lists

Allow creating reusable templates:

- Weekly groceries.
- Monthly household supplies.
- Pharmacy essentials.

Users can create a new shopping list from an existing template.

### B. Smart Shopping Suggestions

Suggest products based on previous purchase patterns.

For example:

"You usually buy milk every 5 days. Would you like to add it?"

### C. Shopping List Sharing & Activity

Show who added, removed, or updated each product.

Provide a chronological activity timeline.

### D. Estimated Shopping Cost

Show the estimated total price of the shopping list using the latest available product prices.

Clearly distinguish estimated cost from actual purchase cost.

### E. Store Management

Allow users to register stores and associate purchases with specific stores.

Compare product prices between stores.

### F. Receipt Attachment

Allow the Admin to attach a receipt image to a completed shopping list or purchase.

Store images in Firebase Storage and save their references in Firestore.

### G. Export Reports

Allow exporting monthly expenses to CSV or PDF.

### H. Product Price Alerts

Notify the Admin when a product price increases significantly compared with its previous purchase price.

---

## 16. Project Architecture & Code Organization

Use a feature-based architecture.

Suggested structure:

src/
  app/
  components/
    common/
    forms/
    charts/
    shopping/
  features/
    auth/
    household/
    users/
    shopping-lists/
    products/
    categories/
    purchases/
    expenses/
    notifications/
    budgets/
    sync/
  navigation/
  hooks/
  services/
    firebase/
    notifications/
    storage/
    network/
  store/
  types/
  utils/
  constants/
  theme/
  localization/

Requirements:

- Keep business logic outside UI components.
- Use reusable components.
- Use TypeScript interfaces and types.
- Use Zod schemas for validation.
- Use custom hooks for feature logic.
- Use repository/service patterns for data access.
- Separate Firebase implementation from business logic.
- Implement centralized error handling.
- Avoid unnecessary abstractions.
- Write maintainable, scalable code.

---

## 17. Testing Requirements

Implement tests for critical functionality.

### Unit Tests

- Quantity validation.
- Price calculations.
- Expense calculations.
- Monthly aggregation.
- Category aggregation.
- Unit price normalization.
- Conflict-resolution logic.

### Integration Tests

- Creating shopping lists.
- Adding and removing products.
- Completing purchases.
- Updating purchase prices.
- Firebase synchronization.
- Role-based access.

### Offline Tests

Test the following scenarios:

1. Create a list while offline.
2. Add products while offline.
3. Edit quantities while offline.
4. Close and reopen the application while offline.
5. Verify all changes are preserved.
6. Restore internet access.
7. Verify all changes synchronize.
8. Verify other users receive the changes.
9. Verify no duplicate purchases or expenses are created.
10. Test simultaneous modifications from two devices.

---

## 18. Development Phases

Do not attempt to implement the entire application in one step.

Build it incrementally.

### Phase 1: Foundation

- Project initialization.
- TypeScript configuration.
- NativeWind setup.
- Firebase setup.
- Authentication.
- Household creation and joining.
- User roles.
- Firestore security rules.
- Basic navigation.

### Phase 2: Shopping Lists

- Create lists.
- Edit lists.
- Add products.
- Edit quantities.
- Product categories.
- List details.
- Real-time updates.

### Phase 3: Product Catalog

- Product creation.
- Product search.
- Product selection.
- Product reuse.
- Smart suggestions.

### Phase 4: Purchase Management

- Admin purchase workflow.
- Mark purchased.
- Enter actual prices.
- Purchase history.
- Product price tracking.

### Phase 5: Offline-First

- Firestore persistence.
- Offline reads and writes.
- Network monitoring.
- Pending synchronization indicator.
- Synchronization error handling.
- Multi-device synchronization.
- Conflict resolution.

### Phase 6: Notifications

- FCM configuration.
- Cloud Functions.
- Admin notifications.
- In-app notifications.
- Notification history.

### Phase 7: Analytics

- Expenses dashboard.
- Monthly comparisons.
- Category breakdown.
- Product price charts.
- Budget management.

### Phase 8: Enhancements

- Recurring shopping lists.
- Store comparisons.
- Receipt attachments.
- Export reports.
- Smart suggestions.

---

## 19. Important Development Instructions

Before writing code:

1. Analyze the requirements.
2. Propose the application architecture.
3. Explain the Firebase database design.
4. Explain the offline-first synchronization strategy.
5. Identify technical limitations and potential challenges.
6. Define the complete TypeScript data models.
7. Create an implementation roadmap.
8. Identify required Firebase indexes, security rules, and Cloud Functions.

Then start implementation phase by phase.

For every phase:

- Explain what will be implemented.
- Create the required files.
- Implement production-quality code.
- Explain important architectural decisions.
- Add tests.
- Verify the implementation before moving to the next phase.

Do not generate fake implementations or placeholder functionality for critical features.

Do not claim offline synchronization works until it has been tested on real devices or a suitable integration test environment.

Prioritize data integrity, reliability, offline functionality, and maintainability over unnecessary complexity.

The final result should be a production-ready household shopping and expense management application for Android and iOS.