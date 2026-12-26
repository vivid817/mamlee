import * as ImagePicker from "expo-image-picker";
import { Alert, Linking } from "react-native";

async function ensure(granted: boolean, what: string) {
  if (granted) return true;
  Alert.alert(`${what} permission needed`, "Enable it in Settings to continue.", [
    { text: "Cancel", style: "cancel" },
    { text: "Open Settings", onPress: () => void Linking.openSettings() },
  ]);
  return false;
}

// iOS photo library assets are often HEIC. The backend's image decoder can't read HEIC
// (sharp/libvips on the server isn't built with HEVC support), so ask the picker for the
// most compatible representation, which iOS exports as JPEG instead of passing HEIC through.
const compatibleFormat = {
  preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
} as const;

/** Returns a local image URI, or null if cancelled or permission was denied. */
export async function pickFromLibrary(): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!(await ensure(perm.granted, "Photo library"))) return null;
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, ...compatibleFormat });
  return res.canceled ? null : res.assets[0].uri;
}

export async function takePhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!(await ensure(perm.granted, "Camera"))) return null;
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8, ...compatibleFormat });
  return res.canceled ? null : res.assets[0].uri;
}
