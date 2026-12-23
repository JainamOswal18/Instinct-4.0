/** Takes a photo, shrinks it, and keeps it as a file until it has been sent. */
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Picker from 'expo-image-picker';
import { Platform } from 'react-native';

export async function takePhoto(): Promise<{ data: string } | null> {
  let shot: Picker.ImagePickerResult | null = null;
  if (Platform.OS !== 'web' && (await Picker.requestCameraPermissionsAsync()).granted) shot = await Picker.launchCameraAsync({ quality: 1 }).catch(() => null);
  // No camera, or no permission: choose a photo already taken.
  shot ??= await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const photo = shot.canceled ? null : shot.assets[0];
  if (!photo) return null;
  const wide = photo.width >= photo.height;
  const work = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > 1400) work.resize(wide ? { width: 1400 } : { height: 1400 });
  const small = await (await work.renderAsync()).saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
  return { data: small.base64!.replace(/^data:[^,]+,/, '') };
}

/** Saves a photo for the queue. Browsers have no files, so previews keep it inline. */
export async function keepFile(data: string): Promise<{ file?: string; data?: string }> {
  if (Platform.OS === 'web') return { data };
  const name = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  // Waits until the photo is really on the phone, so a full disk is reported and never lost quietly.
  await new File(Paths.document, name).write(data, { encoding: 'base64' });
  return { file: name };
}
export const readFile = (name: string) => new File(Paths.document, name).base64();
export function dropFile(name?: string): void {
  if (!name) return;
  const file = new File(Paths.document, name);
  if (file.exists) file.delete();
}
