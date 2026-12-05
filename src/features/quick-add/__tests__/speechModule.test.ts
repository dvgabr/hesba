import { getSpeechModule } from '../speechModule';

const usable = {
  addListener: () => ({ remove: () => undefined }),
  start: () => undefined,
};

describe('getSpeechModule', () => {
  it('returns a usable module object', () => {
    expect(getSpeechModule({ ExpoSpeechRecognitionModule: usable })).toBe(usable);
  });

  it('returns null when the package or export is missing', () => {
    expect(getSpeechModule(null)).toBeNull();
    expect(getSpeechModule(undefined)).toBeNull();
    expect(getSpeechModule({})).toBeNull();
    expect(getSpeechModule({ ExpoSpeechRecognitionModule: undefined })).toBeNull();
  });

  it('rejects an empty module object from a binary without the native module', () => {
    expect(getSpeechModule({ ExpoSpeechRecognitionModule: {} })).toBeNull();
  });

  it('rejects a module that cannot register listeners or start recording', () => {
    expect(getSpeechModule({ ExpoSpeechRecognitionModule: { start: () => undefined } })).toBeNull();
    expect(getSpeechModule({ ExpoSpeechRecognitionModule: { addListener: () => undefined } })).toBeNull();
  });
});
