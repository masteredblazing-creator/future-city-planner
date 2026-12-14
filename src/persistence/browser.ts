export const isPreview = import.meta.env.BASE_URL.endsWith('/preview/');

export function browserStorage(): Pick<Storage, 'getItem' | 'setItem'> | undefined {
  try {
    const storage = window.localStorage;
    if (!isPreview) return storage;
    return {
      getItem: key => storage.getItem('preview:' + key),
      setItem: (key, value) => storage.setItem('preview:' + key, value),
    };
  } catch {
    return undefined;
  }
}
