export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (error) => reject(error);
  });
}

export type LocalStorageFile = {
  name: string;
  size: number;
  type: string;
  body: string;
  lastModified: number;
};

export const fileToLocalStorage = async (
  file: File,
): Promise<LocalStorageFile> => {
  const { name, size, type, lastModified } = file;
  const body = await fileToBase64(file);
  return { name, size, type, body, lastModified };
};

export function localStorageToFile(storageFile: LocalStorageFile): File {
  const { name, type, body, lastModified } = storageFile;
  const commaIndex = body.indexOf(',');
  const base64 = commaIndex >= 0 ? body.slice(commaIndex + 1) : body;
  const byteString = atob(base64);
  const byteArray = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i++) {
    byteArray[i] = byteString.charCodeAt(i);
  }
  const blob = new Blob([byteArray], { type });
  return new File([blob], name, { type, lastModified });
}

export function downloadFile(file: File) {
  const fileURL = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = fileURL;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(fileURL);
}
