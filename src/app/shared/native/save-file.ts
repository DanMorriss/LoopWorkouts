import { isNativeApp } from './native-app';

/**
 * Saves `text` as a file called `name`. In a browser it's downloaded; in the app, where a
 * WebView downloads nothing, it's written to the app's cache and handed to the share sheet,
 * to be saved to Files, sent or opened elsewhere. Resolves `false` if the share sheet was
 * closed without doing anything with it.
 */
export async function saveFile(
    document: Document,
    name: string,
    text: string,
    type: string
): Promise<boolean> {
    if (isNativeApp()) {
        return shareFile(name, text);
    }
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    // Leave the download a moment to start before letting the file go
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
}

async function shareFile(name: string, text: string): Promise<boolean> {
    const [{ Directory, Encoding, Filesystem }, { Share }] = await Promise.all([
        import('@capacitor/filesystem'),
        import('@capacitor/share'),
    ]);
    const { uri } = await Filesystem.writeFile({
        path: name,
        data: text,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
    });
    try {
        await Share.share({ title: name, files: [uri] });
        return true;
    } catch {
        // Closed without sharing it
        return false;
    }
}
