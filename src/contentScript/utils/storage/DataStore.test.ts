import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DataStore, convert1010To106, convert106To1010 } from './DataStore';

const memory: Record<string, unknown> = {};

beforeEach(() => {
  Object.keys(memory).forEach((key) => delete memory[key]);
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async (key?: string) => {
          if (!key) return { ...memory };
          return { [key]: memory[key] };
        },
        set: async (values: Record<string, unknown>) => {
          Object.assign(memory, values);
        },
      },
    },
  });
});

describe('answer storage', () => {
  it('round-trips the existing 1.0.6 and 1.0.10 answer shapes', () => {
    const stored = convert106To1010({
      answer: 'Ada',
      path: {
        section: 'education 1',
        fieldType: 'TextInput',
        fieldName: 'School',
      },
      id: 7,
    });
    expect(stored).toMatchObject({
      answer: 'Ada',
      section: 'education 1',
      fieldType: 'TextInput',
      fieldName: 'School',
      id: 7,
    });
    expect(convert1010To106(stored)).toMatchObject({
      answer: 'Ada',
      id: 7,
      path: {
        section: 'education 1',
        fieldType: 'TextInput',
        fieldName: 'School',
      },
    });
  });

  it('adds, searches, and deletes answers without changing the storage model', async () => {
    const store = new DataStore('answers1010');
    await store.load();
    const saved = store.add({
      answer: 'Boston',
      section: '',
      fieldType: 'TextInput',
      fieldName: 'City',
    });

    expect(saved.id).toBe(0);
    expect(
      store.search({
        section: '',
        fieldType: 'TextInput',
        fieldName: 'City',
      })[0].answer,
    ).toBe('Boston');
    expect(store.delete(saved.id)).toBe(true);
  });

  it('updates an existing answer in place', async () => {
    const store = new DataStore('answers1010');
    await store.load();
    const saved = store.add({
      answer: 'Boston',
      section: '',
      fieldType: 'TextInput',
      fieldName: 'City',
    });

    store.update({
      ...saved,
      answer: 'Cambridge',
    });

    expect(
      store.search({
        section: '',
        fieldType: 'TextInput',
        fieldName: 'City',
      })[0].answer,
    ).toBe('Cambridge');
  });
});
