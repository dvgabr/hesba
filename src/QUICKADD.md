# Task: Enhance Quick Add with Advanced Natural Language Input Support

## 1. Objective

Improve the existing Quick Add feature in the Family Shopping & Expenses Manager application.

The goal is to make adding shopping items faster and more flexible by supporting different natural-language input patterns, especially Egyptian Arabic expressions.

Instead of forcing users to fill in multiple fields manually, they should be able to type or dictate a natural sentence, and the application should automatically extract the relevant product information.

**Important:** Enhance the existing implementation. Do not replace the current architecture or introduce an entirely separate shopping-item creation flow.

First, inspect the existing Quick Add implementation, data models, hooks, services, validation, and Firestore structure. Understand how products, shopping items, units, and categories are currently managed.

Preserve existing functionality and compatibility.

---

## 2. Supported Input Patterns

The Quick Add parser should support progressively advanced patterns.

### Pattern A: Basic Quick Add

Structure:

`[Quantity] + [Unit] + [Product Name] + [Optional Price]`

Examples:

| User Input | Parsed Quantity | Unit | Product | Price |
|---|---:|---|---|---:|
| اشتريت ٢ كيلو طماطم ب ٥٠ | 2 | كيلو | طماطم | 50 |
| اشتريت ٢ كيلو بصل | 2 | كيلو | بصل | — |
| ٣ كيلو بطاطس | 3 | كيلو | بطاطس | — |
| ٢ لتر زيت ب ١٢٠ | 2 | لتر | زيت | 120 |
| ٥ أكياس مكرونة | 5 | كيس | مكرونة | — |
| ١ علبة لبن | 1 | علبة | لبن | — |
| ٢ زجاجة مياه ب ٢٠ جنيه | 2 | زجاجة | مياه | 20 |
| ٤ كيلو سكر | 4 | كيلو | سكر | — |
| ٣٠ بيضة | 30 | قطعة | بيض | — |

Requirements:
- Quantity is optional.
- Unit is optional.
- Price is optional.
- Support different word orders where possible.
- Ignore purchase-related words such as اشتريت، جبت، هات، عايز، محتاج.
- If the quantity is missing, use the existing application's default quantity behavior.
- If the unit is missing, use the existing product's default unit or the existing default unit behavior.

### Pattern B: Quick Add with Category

Structure:

`[Quantity] + [Unit] + [Product Name] + [Optional Price] + [Category]`

Examples:

| User Input | Unit | Product | Price | Category |
|---|---|---|---:|---|
| جركن معطر ملابس ب ١٠٠ جنيه من المنظفات | جركن | معطر ملابس | 100 | المنظفات |
| ٢ كيلو طماطم ب ٥٠ من الخضار | كيلو | طماطم | 50 | الخضار |
| ٣ علب تونة ب ١٢٠ من البقالة | علبة | تونة | 120 | البقالة |
| ٢ لتر كلور من المنظفات | لتر | كلور | — | المنظفات |
| ٥ كيلو فراخ من اللحوم | كيلو | فراخ | — | اللحوم |
| ١ علبة مسكن من الصيدلية | علبة | مسكن | — | الصيدلية |
| ٢ زجاجة شامبو من العناية الشخصية | زجاجة | شامبو | — | العناية الشخصية |

Requirements:
- Category can appear at the beginning, middle, or end of the sentence.
- Support category indicators such as:
  - من [Category]
  - قسم [Category]
  - فئة [Category]
  - تصنيف [Category]
- Match the category against existing categories.
- Support Arabic and English category names.
- Support category aliases and approximate matching.
- Do not accidentally include category keywords in the product name.

### Pattern C: Category-First Input

Examples:

- من الخضار ٢ كيلو طماطم ب ٥٠
- المنظفات: جركن معطر ملابس ب ١٠٠
- البقالة ٣ أكياس مكرونة
- الصيدلية: علبة مسكن ب ٤٠

The parser should recognize the category first and then extract the product details.

### Pattern D: Product-First Input

Examples:

- طماطم ٢ كيلو ب ٥٠
- بصل كيلو ونص
- زيت ٢ لتر
- معطر ملابس جركن ب ١٠٠
- لبن ٣ علب

The parser should identify the product even when the quantity and unit appear after its name.

### Pattern E: Price-First or Price-Only Expressions

Examples:

- طماطم ب ٥٠ جنيه
- كيلو بصل ب ٣٠
- ٢ كيلو بطاطس بـ ٤٥ جنيه
- معطر ملابس ١٠٠ جنيه

Requirements:
- Recognize price expressions using:
  - ب ٥٠
  - بـ٥٠
  - بسعر ٥٠
  - السعر ٥٠
  - ٥٠ جنيه
  - ٥٠ ج.م
- Normalize numeric values.
- Recognize EGP as the default currency according to the application's existing currency configuration.
- Do not confuse quantities with prices.

---

## 3. Automatic Category Management

This is an important requirement.

When a user provides a category that does not exist in the database, the application should automatically create it and assign it to the target shopping item.

Example:

Input:

`جركن معطر ملابس ب ١٠٠ جنيه من المنظفات`

Scenario 1: Category exists.

- Find the existing category "المنظفات".
- Reuse its ID.
- Assign it to the new item.

Scenario 2: Category does not exist.

Input:

`٢ كيلو مانجو من الفواكه`

If "الفواكه" does not exist:

1. Create a new category named "الفواكه".
2. Generate its unique ID using the existing category service.
3. Assign the newly created category ID to the mango item.
4. Avoid creating duplicate categories.

Additional requirements:
- Normalize category names before checking for duplicates.
- Support Arabic and English names.
- Check for existing category aliases.
- Preserve the existing category schema, icons, colors, and other required fields.
- Handle concurrent category creation safely.
- Respect offline-first behavior: if offline, use the existing local persistence and synchronization mechanism rather than requiring an immediate Firestore request.
- Avoid creating categories from uncertain or incorrectly parsed text.

---

## 4. Product Recognition and Reuse

The parser should integrate with the existing product catalog.

When a product name is extracted:

1. Search for an existing product.
2. If found, reuse its product ID.
3. If the user provides a different unit, respect the current item's requested unit without unnecessarily changing the product's default unit.
4. If the product does not exist, create it using the existing product creation flow.
5. Preserve product metadata and historical prices.

Examples:

- طماطم
- الطماطم
- Tomatoes

These may refer to the same product if the existing catalog supports aliases or multilingual matching.

Do not create duplicate products because of minor spelling differences.

---

## 5. Unit Recognition

Support common Egyptian shopping units and their variations.

Examples:

| Input Variations | Normalized Unit |
|---|---|
| كيلو، كيلو جرام، كجم، kg | كيلو |
| جرام، جم، g | جرام |
| لتر، لترين، l | لتر |
| مل، ملي، ml | مل |
| كيس، أكياس | كيس |
| علبة، علب | علبة |
| زجاجة، إزازة | زجاجة |
| جركن | جركن |
| باكت، عبوة | عبوة |
| قطعة، حبة | قطعة |
| دستة | دستة |
| كرتونة | كرتونة |
| ربطة | ربطة |
| طبق | طبق |
| فرخة | فرخة |

Requirements:
- Support singular and plural forms.
- Support Arabic and English abbreviations.
- Normalize equivalent expressions.
- Preserve the user's intended unit.
- Do not assume that all units are convertible.

Examples:
- كيلو ونص = 1.5 كيلو.
- نص كيلو = 0.5 كيلو.
- ربع كيلو = 0.25 كيلو.
- لتر ونص = 1.5 لتر.

Use the application's existing unit definitions rather than introducing conflicting unit identifiers.

---

## 6. Number and Price Recognition

Support:
- Arabic-Indic numerals: ١٢٣٤٥٦٧٨٩٠
- Western numerals: 1234567890
- Decimal values: 1.5، ١٫٥، ١,٥
- Fractions: نص، نصف، ربع
- Egyptian currency expressions: جنيه، ج، ج.م، EGP

Examples:

- ٢ كيلو = 2
- كيلو ونص = 1.5
- نص كيلو = 0.5
- ربع كيلو = 0.25
- بـ ١٢٠ جنيه = 120

Be careful to distinguish a price from a quantity.

---

## 7. Smart Parsing Architecture

Do not implement this as a collection of hardcoded string replacements.

Build a reusable parsing layer that separates extraction, normalization, validation, and persistence.

Suggested architecture (adapt to the existing project structure):

`QuickAddInput`
→ `normalizeInput()`
→ `extractPrice()`
→ `extractCategory()`
→ `extractQuantityAndUnit()`
→ `extractProductName()`
→ `resolveProduct()`
→ `resolveCategory()`
→ `validateParsedItem()`
→ `createShoppingItem()`

Suggested parser result:

```ts
interface ParsedQuickAddItem {
  originalText: string;

  productName: string;

  quantity?: number;

  unit?: {
    id?: string;
    name: string;
  };

  price?: number;

  category?: {
    id?: string;
    name: string;
    isNew?: boolean;
  };

  currency?: string;

  confidence: number;

  requiresConfirmation: boolean;

  warnings?: string[];
}
```

Adapt this interface to the actual existing domain models. Do not duplicate existing types unnecessarily.

The parser should be deterministic for supported patterns and easy to extend.

If an AI/LLM-based parser is considered, keep it optional. Basic supported inputs must work without network requests or paid AI APIs.

---

## 8. Parsing Confidence and User Confirmation

Not every sentence will be perfectly clear.

Examples:

- ٢ كيلو بصل: high confidence.
- جركن معطر ملابس ب ١٠٠ من المنظفات: high confidence.
- ٣ ب ٥٠: ambiguous.
- ٢ علبة: missing product name.

Requirements:

- High-confidence results can be added directly, following the existing Quick Add interaction.
- Medium-confidence results should show an editable preview.
- Low-confidence results should request clarification rather than creating an incorrect product or category.
- Never create a category from text that may actually be part of the product name.
- Allow users to correct extracted fields before saving.

---

## 9. Advanced Quick Add UI

Keep the current Quick Add interface familiar.

Enhance it to support multiple input styles:

### Natural Language Mode

One input field:

`مثال: اشتريت ٢ كيلو طماطم ب ٥٠ من الخضار`

The user submits the sentence and the application parses it.

### Structured Advanced Mode

Allow users to enter information manually:

- Product name
- Quantity
- Unit
- Price (optional)
- Category (optional)

The user should be able to switch between natural language and structured input without losing entered information.

### Parsed Preview

Before saving an uncertain result, show an editable summary:

Product: طماطم  
Quantity: 2  
Unit: كيلو  
Price: 50 EGP  
Category: الخضار

If a category is new, clearly indicate that it will be created.

Avoid making the interface unnecessarily complicated for basic usage.

---

## 10. Offline-First and Firebase Compatibility

The application currently uses React Native, TypeScript, Firebase/Firestore, and offline-first synchronization.

Preserve these architectural decisions.

Requirements:

- Reuse existing repository/service abstractions.
- Do not introduce direct Firestore calls inside UI components.
- Ensure local item creation works offline.
- Queue category and product creation where necessary.
- Avoid duplicate records during synchronization.
- Use stable IDs and idempotent operations.
- Ensure category creation and item assignment remain consistent.
- Do not break existing shopping-list synchronization.

---

## 11. Testing Requirements

Implement comprehensive unit and integration tests.

### Basic tests

```ts
[
  "اشتريت ٢ كيلو طماطم ب ٥٠",
  "اشتريت ٢ كيلو بصل",
  "٣ كيلو بطاطس",
  "٢ لتر زيت ب ١٢٠",
  "٥ أكياس مكرونة",
  "نص كيلو سكر",
  "كيلو ونص فراخ"
]
```

### Category tests

```ts
[
  "جركن معطر ملابس ب ١٠٠ جنيه من المنظفات",
  "٢ كيلو طماطم ب ٥٠ من الخضار",
  "من البقالة ٣ أكياس مكرونة",
  "المنظفات: جركن كلور ب ٤٠",
  "٢ كيلو مانجو من الفواكه"
]
```

### Product-first tests

```ts
[
  "طماطم ٢ كيلو ب ٥٠",
  "بصل كيلو ونص",
  "زيت ٢ لتر",
  "معطر ملابس جركن ب ١٠٠"
]
```

### Numeric normalization tests

```ts
[
  "٢ كيلو",
  "2 كيلو",
  "نص كيلو",
  "ربع كيلو",
  "كيلو ونص",
  "١٫٥ لتر",
  "1.5 لتر"
]
```

### Edge cases

- Missing product name.
- Missing quantity.
- Missing unit.
- Missing price.
- Unknown category.
- Existing category with a slightly different spelling.
- Duplicate product names.
- Ambiguous input.
- Multiple price-like numbers.
- Offline category creation.
- Repeated submission of the same input.
- Arabic and English mixed input.

Verify both the parser output and the final persisted shopping item.

---

## 12. Implementation Workflow

Follow these steps:

1. Inspect the current Quick Add implementation.
2. Identify existing models, hooks, services, repositories, and Firestore collections.
3. Document the current behavior and identify what can be reused.
4. Design the parsing and normalization layer.
5. Implement unit and product recognition.
6. Implement optional price extraction.
7. Implement category extraction and automatic category creation.
8. Integrate parsing into the existing Quick Add flow.
9. Add the advanced structured input mode.
10. Implement confidence handling and editable previews.
11. Ensure offline-first compatibility.
12. Add comprehensive tests.
13. Run existing tests and TypeScript checks.
14. Verify that existing Quick Add functionality still works.

## 13. Acceptance Criteria

The feature is complete when:

- [ ] Basic natural-language inputs work.
- [ ] Price is optional.
- [ ] Category is optional.
- [ ] Category can appear in different positions.
- [ ] Unknown categories are created automatically when confidently identified.
- [ ] New categories are assigned to the correct item.
- [ ] Existing categories are reused.
- [ ] Existing products are reused.
- [ ] Arabic and English numerals are supported.
- [ ] Egyptian unit expressions are supported.
- [ ] Different input word orders are supported.
- [ ] Ambiguous input does not create incorrect records.
- [ ] Users can edit parsed information.
- [ ] Structured advanced input remains available.
- [ ] Offline-first behavior is preserved.
- [ ] Existing features and data structures remain compatible.
- [ ] Automated tests cover the supported patterns.

## Important Final Instruction

Do not start by rewriting the Quick Add component.

First analyze the existing implementation and propose a small implementation plan identifying:

- Current components and services to reuse.
- Required parser changes.
- Required data-model changes, if any.
- Required UI changes.
- Potential backward-compatibility issues.

## 14. Item Notes and Product Variants Support

### Objective

Enhance Smart Quick Add to support optional item-specific notes and variant descriptions.

Users should be able to add extra information about a particular product using parentheses.

This is particularly important for products that have different variants, flavors, scents, sizes, colors, or specifications.

### Input Pattern

`[Quantity] + [Unit] + [Product Name] + (Optional Item Note) + [Price] + [Category]`

Examples:

| Input | Product Name | Item Note | Price | Category |
|---|---|---|---:|---|
| معطر ملابس (بريحة النظافة) ب ١٠٠ جنيه من المنظفات | معطر ملابس | بريحة النظافة | 100 | المنظفات |
| شامبو (للشعر الجاف) ب ١٥٠ | شامبو | للشعر الجاف | 150 | — |
| زبادي (لايت) ب ٢٠ | زبادي | لايت | 20 | — |
| جبنة (قريش قليلة الملح) ب ٦٠ | جبنة | قريش قليلة الملح | 60 | — |
| عصير (مانجو بدون سكر) | عصير | مانجو بدون سكر | — | — |
| ٢ كيلو تفاح (أحمر) ب ٨٠ من الفواكه | تفاح | أحمر | 80 | الفواكه |
| ٣ علب تونة (قطع) ب ١٢٠ من البقالة | تونة | قطع | 120 | البقالة |
| ٢ زجاجة مياه (١.٥ لتر) ب ٢٠ | مياه | ١.٥ لتر | 20 | — |

### Parsing Rules

1. Recognize text enclosed in parentheses `(...)` or full-width parentheses `（...）`.
2. Extract parenthetical content into an optional `note` field.
3. Remove the extracted note from the parsing text before extracting product name, quantity, unit, price, and category.
4. Do not include note content in the product name.
5. Do not include note content in category matching.
6. Preserve the original note content, including Arabic text, numbers, and punctuation.
7. Trim unnecessary whitespace without changing the actual note.
8. Support multiple parenthetical groups by combining their contents into one note, separated by a sensible delimiter.
9. Support parentheses in different positions where possible.
10. Handle empty, nested, or unmatched parentheses safely. Never silently discard meaningful text.

### Important Distinction

Notes describe the specific shopping item, not necessarily the global product.

For example:

- Product: معطر ملابس
- Note: بريحة النظافة

The same product may appear multiple times with different notes:

- معطر ملابس (بريحة النظافة)
- معطر ملابس (برائحة اللافندر)
- معطر ملابس (برائحة المسك)

These should normally reuse the same product ID while keeping separate item notes.

Do not create a new product for every note or variant unless the existing product architecture explicitly supports variant entities.

### Data Model

Extend the existing shopping item model only if necessary:

```ts
interface ShoppingItem {
  // Preserve all existing fields

  note?: string;
}
```

The field must be optional to maintain backward compatibility with existing records.

Use the existing item-note field if one already exists instead of introducing a duplicate field.

Ensure notes are preserved through:
- Local persistence.
- Firestore synchronization.
- Shopping-list retrieval.
- Editing existing items.
- Item duplication, where appropriate.

### UI Requirements

Update the parsed preview to display the extracted note separately.

Example:

Input:
معطر ملابس (بريحة النظافة) ب ١٠٠ جنيه من المنظفات

Preview:

- Product: معطر ملابس
- Note: بريحة النظافة
- Price: 100 EGP
- Category: المنظفات

Allow users to edit or remove the note before saving.

Keep notes optional. Existing Quick Add inputs without parentheses must continue working exactly as before.

### Tests

Add parser tests for:

```ts
[
  "معطر ملابس (بريحة النظافة) ب ١٠٠ جنيه من المنظفات",
  "شامبو (للشعر الجاف) ب ١٥٠",
  "زبادي (لايت)",
  "٢ كيلو تفاح (أحمر) ب ٨٠ من الفواكه",
  "٣ علب تونة (قطع) ب ١٢٠ من البقالة",
  "عصير (مانجو بدون سكر)",
  "معطر ملابس (لافندر) (عبوة كبيرة) ب ١٠٠",
  "مياه (١.٥ لتر) ب ٢٠"
]
```

Verify that:
- Product names exclude parenthetical notes.
- Notes are extracted correctly.
- Quantities, units, prices, and categories remain correctly parsed.
- Parenthetical numbers are not mistaken for prices or quantities.
- Existing products are reused regardless of item note.
- Notes are persisted independently for each shopping item.
- Inputs without notes remain unaffected.


## 15. Multi-Item Quick Add and Speech-to-Text Support

### Objective

Extend Smart Quick Add to support multiple shopping items in a single input.

The input may come from:
- Manual typing.
- Mobile speech-to-text.
- Voice transcription.
- Pasted natural-language text.

Users should be able to describe an entire shopping trip in one sentence, and the application should automatically identify and extract individual shopping items.

This is an extension of the existing Quick Add parser, not a separate implementation.

### A. Multi-Item Input Examples

Example 1:

Input:
"اشتريت شامبو للشعر ب ٢٠٠ و ٢ كيلو بطاطس"

Expected output:

```ts
[
  {
    productName: "شامبو للشعر",
    price: 200
  },
  {
    productName: "بطاطس",
    quantity: 2,
    unit: "كيلو"
  }
]
```

Example 2:

Input:
"٢ كيلو طماطم و٣ كيلو بطاطس"

Expected output:

```ts
[
  {
    productName: "طماطم",
    quantity: 2,
    unit: "كيلو"
  },
  {
    productName: "بطاطس",
    quantity: 3,
    unit: "كيلو"
  }
]
```

Example 3:

Input:
"شامبو (للشعر الجاف) ب ١٥٠ وصابون ب ٣٠"

Expected output:

```ts
[
  {
    productName: "شامبو",
    note: "للشعر الجاف",
    price: 150
  },
  {
    productName: "صابون",
    price: 30
  }
]
```

Example 4:

Input:
"جركن معطر ملابس ب ١٠٠ جنيه من المنظفات و٢ كيلو بصل من الخضار"

Expected output:

```ts
[
  {
    productName: "معطر ملابس",
    quantity: 1,
    unit: "جركن",
    price: 100,
    category: {
      name: "المنظفات"
    }
  },
  {
    productName: "بصل",
    quantity: 2,
    unit: "كيلو",
    category: {
      name: "الخضار"
    }
  }
]
```

Example 5:

Input:
"٣ علب تونة و٢ كيس مكرونة وعلبة صلصة"

Expected output:

```ts
[
  {
    productName: "تونة",
    quantity: 3,
    unit: "علبة"
  },
  {
    productName: "مكرونة",
    quantity: 2,
    unit: "كيس"
  },
  {
    productName: "صلصة",
    quantity: 1,
    unit: "علبة"
  }
]
```

### B. Intelligent Arabic Conjunction Detection

The Arabic conjunction "و" is the primary separator for multiple shopping items.

However, DO NOT simply split the input using:

```ts
input.split("و")
```

This will incorrectly split product names and notes.

Examples that must not be incorrectly split:

- شامبو وبلسم
- فول وطعمية
- زيت وخل
- معطر ملابس (برائحة الورد والفانيليا)

The parser must distinguish between:
1. "و" connecting two separate shopping items.
2. "و" connecting words within one product name.
3. "و" appearing inside a parenthetical item note.
4. "و" connecting descriptive phrases.

### C. Proposed Parsing Strategy

Implement multi-item parsing as a separate stage that uses the existing single-item parser.

Suggested flow:

```text
Raw Input
    |
    v
Normalize Input
    |
    v
Protect Parenthetical Notes
    |
    v
Detect Potential Item Boundaries
    |
    v
Split into Candidate Segments
    |
    v
Parse Each Segment Using Existing Single-Item Parser
    |
    v
Validate Each Parsed Item
    |
    v
Return Multiple Parsed Items
    |
    v
Editable Preview
    |
    v
Save All Valid Items
```

Important: Candidate segmentation should use contextual signals, not just string splitting.

Potential boundary signals:

- A new quantity followed by a recognized unit.
- A new price expression following a product description.
- A recognizable product name after the conjunction.
- A purchase-intent phrase starting a new segment.
- A category declaration associated with a new product.
- A new item structure that independently matches an existing supported pattern.

Support both:
- "و ٢ كيلو بطاطس"
- "و٢ كيلو بطاطس"
- "، ٢ كيلو بطاطس"
- "ثم ٢ كيلو بطاطس"

Punctuation can also indicate boundaries.

### D. Reuse Existing Single-Item Parser

Do not duplicate all parsing logic.

The multi-item parser should call the existing single-item parser for every detected segment.

Suggested interface:

```ts
interface MultiItemParseResult {
  items: ParsedQuickAddItem[];

  confidence: number;

  requiresConfirmation: boolean;

  warnings?: string[];

  originalText: string;
}

function parseMultipleQuickAddItems(
  input: string
): MultiItemParseResult;
```

The existing parser should remain responsible for:
- Product name.
- Quantity.
- Unit.
- Price.
- Category.
- Item note.
- Number normalization.
- Product and category resolution.

### E. Speech-to-Text Considerations

Speech-to-text can produce inconsistent formatting.

Handle:
- Missing spaces around "و".
- Repeated conjunctions.
- Different Arabic numeral representations.
- Spoken numbers written as words.
- Missing punctuation.
- Minor transcription errors.
- Natural Egyptian Arabic expressions.

Examples:

- "اشتريت شامبو بمئتين وبطاطس اتنين كيلو"
- "جبت كيلو طماطم وكيلو بصل"
- "عايز تلات علب تونة واتنين كيس مكرونة"
- "شامبو بمية وخمسين وصابون بتلاتين"

Normalize spoken numeric expressions carefully without changing product names.

Do not assume that every spoken number represents a price. Use the surrounding words and item structure to determine whether it represents quantity or price.

### F. Multi-Item Preview UI

After parsing, display all detected items before saving when confirmation is required.

Example:

Input:
"اشتريت شامبو للشعر ب ٢٠٠ و ٢ كيلو بطاطس و٣ علب تونة"

Preview:

- Item 1: شامبو للشعر — 200 EGP
- Item 2: بطاطس — 2 كيلو
- Item 3: تونة — 3 علب

Requirements:

- Display the number of detected items.
- Allow editing each item independently.
- Allow deleting an incorrectly detected item.
- Allow adding a missing item manually.
- Allow editing individual prices, quantities, units, notes, and categories.
- Allow the user to review all items before saving.
- Make it easy to correct a segmentation mistake.

### G. Bulk Saving and Data Integrity

When multiple items are submitted:

1. Validate every item independently.
2. Resolve products and categories using existing services.
3. Create new categories only when confidently identified.
4. Preserve each item's independent note and price.
5. Save using the existing local persistence mechanism.
6. Preserve offline-first synchronization.
7. Prevent duplicate creation if the user submits the same request twice.

Do not allow one invalid item to silently corrupt the other items.

If some items are valid and others are invalid, provide a clear way to correct the invalid items before completing the operation.

### H. Testing Requirements

Add tests for:

```ts
const testInputs = [
  "اشتريت شامبو للشعر ب ٢٠٠ و ٢ كيلو بطاطس",
  "٢ كيلو طماطم و٣ كيلو بطاطس",
  "لبن ب ٤٠ وبيض ب ١٢٠",
  "شامبو (للشعر الجاف) ب ١٥٠ وصابون ب ٣٠",
  "جركن معطر ملابس ب ١٠٠ جنيه من المنظفات و٢ كيلو بصل من الخضار",
  "٣ علب تونة و٢ كيس مكرونة وعلبة صلصة",
  "كيلو طماطم وكيلو بصل وكيلو بطاطس",
  "شامبو وبلسم",
  "فول وطعمية",
  "زيت وخل",
  "معطر ملابس (برائحة الورد والفانيليا)",
  "اشتريت ٢ كيلو طماطم، و٣ كيلو بطاطس، ولبن ب ٤٠"
];
```

For each test verify:
- Correct number of detected items.
- Correct product names.
- Correct quantity and units.
- Correct prices.
- Correct categories.
- Correct item notes.
- No accidental splitting inside product names or notes.

### I. Acceptance Criteria

- [ ] One input can generate multiple shopping items.
- [ ] Arabic "و" is supported as a contextual separator.
- [ ] Commas and other natural separators are supported.
- [ ] Existing single-item parsing remains unchanged.
- [ ] Parenthetical notes work with multi-item parsing.
- [ ] Category detection works independently for each item.
- [ ] Price and quantity are assigned to the correct item.
- [ ] Ambiguous boundaries are flagged instead of silently producing incorrect items.
- [ ] Users can edit each detected item.
- [ ] Multiple items can be saved in one operation.
- [ ] Offline-first behavior remains intact.
- [ ] Automated tests cover both valid boundaries and false-positive splitting.

### Final Implementation Instruction

Treat multi-item parsing as an orchestration layer on top of the existing single-item parser.

Do not build a second independent parsing engine.

Prioritize correct item segmentation over aggressively extracting more items. When the parser is uncertain whether "و" represents a new item or part of a product name, preserve the original text and request confirmation.

Then implement the feature incrementally.

Prioritize reliability, maintainability, and a fast user experience over building an overly complicated NLP system.