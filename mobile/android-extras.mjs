// Extra setup the generated android/ project needs. Run after `cap add android`
// (npm run android:init and npm run apk both run it). Safe to run again.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';

// 1. ic_stat_yarn: the small white yarn-ball icon shown in the status bar for reminders.
//    Android draws status-bar icons as a white silhouette, so the coloured app icon would be a grey square.
const dir = 'android/app/src/main/res/drawable';
mkdirSync(dir, { recursive: true });
writeFileSync(
  dir + '/ic_stat_yarn.xml',
  `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp"
    android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#00000000" android:strokeColor="#FFFFFFFF" android:strokeWidth="1.8"
      android:strokeLineCap="round"
      android:pathData="M12,3a9,9 0,1 0,0.01 0z" />
  <path android:fillColor="#00000000" android:strokeColor="#FFFFFFFF" android:strokeWidth="1.8"
      android:strokeLineCap="round"
      android:pathData="M6,7c4,2.5 6.5,6 8,11M18,7c-3.5,3 -5,7 -5.5,11M3.5,14.5c5,-1 9.5,-4 12,-8.5" />
</vector>
`
);

// 2. Gradle's build output outside OneDrive. OneDrive locks files while it syncs them, which
//    makes builds fail with "Unable to delete directory". Override with NIDS_ANDROID_BUILD_DIR.
const gradle = 'android/build.gradle';
const marker = '// nids: build output outside OneDrive';
const text = readFileSync(gradle, 'utf8');
if (!text.includes(marker)) {
  const out = (process.env.NIDS_ANDROID_BUILD_DIR || homedir() + '/nids-android-build').split('\\').join('/');
  const line = 'allprojects { layout.buildDirectory = file("' + out + '/${project.name}") }';
  writeFileSync(gradle, text.trimEnd() + '\n\n' + marker + '\n' + line + '\n');
  console.log('android build output ->', out);
}

console.log('android extras done');
