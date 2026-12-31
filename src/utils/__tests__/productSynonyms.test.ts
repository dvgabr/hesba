import {
  canonicalizeProductName,
  parseProductSynonyms,
  productNameForms,
  productNameQueryVariants,
} from '@/utils/productSynonyms';

describe('product synonyms', () => {
  it('corrects common Arabic spelling variants to the catalogue spelling', () => {
    expect(canonicalizeProductName('توم')).toBe('ثوم');
    expect(canonicalizeProductName('لمون')).toBe('ليمون');
    expect(canonicalizeProductName('كسبرة')).toBe('كزبره');
    expect(canonicalizeProductName('خبز')).toBe('عيش');
    expect(canonicalizeProductName('حليب')).toBe('لبن');
  });

  it('prefers longer phrases and never expands a canonical phrase twice', () => {
    expect(canonicalizeProductName('خبز توست')).toBe('توست');
    expect(canonicalizeProductName('جبنة فيتا')).toBe('جبنه فيتا');
    expect(canonicalizeProductName('صلصة طماطم')).toBe('صلصه طماطم');
    expect(canonicalizeProductName('جوز الهند')).toBe('جوز هند مبشور');
  });

  it('keeps distinct products separate', () => {
    expect(canonicalizeProductName('بطاطس')).toBe('بطاطس');
    expect(canonicalizeProductName('بطاطا')).toBe('بطاطا');
    expect(canonicalizeProductName('بلح')).toBe('بلح');
    expect(canonicalizeProductName('تمر')).toBe('تمر');
  });

  it('handles English alternatives and multi-word terms', () => {
    expect(canonicalizeProductName('aubergine')).toBe('eggplant');
    expect(canonicalizeProductName('spring onion')).toBe('green onion');
    expect(canonicalizeProductName('maize')).toBe('corn');
    expect(canonicalizeProductName('courgette')).toBe('zucchini');
  });

  it('builds raw, corrected and article-stripped name forms', () => {
    expect(productNameForms('الخبز')).toEqual(
      expect.arrayContaining(['الخبز', 'خبز', 'عيش']),
    );
    expect(productNameForms('لمون')).toEqual(['لمون', 'ليمون']);
  });

  it('marks synonym-corrected query variants separately from raw spellings', () => {
    expect(productNameQueryVariants('لمون')).toEqual([
      { value: 'لمون', canonicallyCorrected: false },
      { value: 'ليمون', canonicallyCorrected: true },
    ]);
    expect(productNameQueryVariants('الطماطم')).toEqual([
      { value: 'الطماطم', canonicallyCorrected: false },
      { value: 'طماطم', canonicallyCorrected: false },
    ]);
  });

  it('parses the free-text other-names field into unique aliases', () => {
    expect(parseProductSynonyms(' توم، لمون, ثوم\n بروتين ; توم ')).toEqual([
      'توم',
      'لمون',
      'ثوم',
      'بروتين',
    ]);
    expect(parseProductSynonyms('   ')).toEqual([]);
    expect(parseProductSynonyms(undefined)).toEqual([]);
  });
});
