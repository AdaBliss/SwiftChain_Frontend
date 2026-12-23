import {
  pushNotificationService,
  PUSH_PROMPT_STORAGE_KEY,
} from '@/services/pushNotificationService';

describe('pushNotificationService prompt storage', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    window.localStorage.clear();
  });

  it('returns null when nothing is stored', () => {
    expect(pushNotificationService.readPromptChoice()).toBeNull();
  });

  it('round-trips a saved choice under the namespaced key', () => {
    pushNotificationService.writePromptChoice('declined');
    expect(window.localStorage.getItem(PUSH_PROMPT_STORAGE_KEY)).toBe('declined');
    expect(pushNotificationService.readPromptChoice()).toBe('declined');
  });

  it('ignores unexpected stored values', () => {
    window.localStorage.setItem(PUSH_PROMPT_STORAGE_KEY, 'garbage');
    expect(pushNotificationService.readPromptChoice()).toBeNull();
  });

  it('does not throw when localStorage access fails', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });

    expect(pushNotificationService.readPromptChoice()).toBeNull();
    expect(() => pushNotificationService.writePromptChoice('enabled')).not.toThrow();
  });
});
