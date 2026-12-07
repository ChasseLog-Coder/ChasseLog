// Ajustements du projet Android généré par « npx cap add android » :
// autorisations, affichage bord à bord, icônes, écran de démarrage, numéro de version.
// Lancé par le workflow GitHub après « cap add android » et « cap sync ».
import { readFileSync, writeFileSync, existsSync, cpSync, readdirSync, statSync, rmSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), cap = join(here, ".."), root = join(cap, "..");
const app = join(cap, "android", "app"), main = join(app, "src", "main"), res = join(main, "res");
const cfg = JSON.parse(readFileSync(join(cap, "capacitor.config.json"), "utf8"));
const must = (ok, what) => { if (!ok) throw new Error("Ajustement impossible : " + what); };
const edit = (f, fn) => { const a = readFileSync(f, "utf8"), b = fn(a); if (b !== a) writeFileSync(f, b); return b !== a; };

// 1. Autorisations (la caméra n'est volontairement pas déclarée : la photo passe par l'appareil photo du téléphone)
const manifest = join(main, "AndroidManifest.xml");
must(existsSync(manifest), "AndroidManifest.xml introuvable");
const PERMS = [
  '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
  '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
  '<uses-feature android:name="android.hardware.location.gps" android:required="false" />',
  '<uses-permission android:name="android.permission.VIBRATE" />',
  '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
  '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />'
];
edit(manifest, x => {
  for (const p of PERMS) { const name = p.match(/android:name="([^"]+)"/)[1]; if (!x.includes('"' + name + '"')) x = x.replace("</manifest>", "    " + p + "\n</manifest>"); }
  return x;
});

// 1 bis. Liens d'invitation : https://chasselog.be/i.html s'ouvre directement dans l'app (vérifié par chasselog.be/.well-known/assetlinks.json)
edit(manifest, x => {
  if (x.includes('android:host="chasselog.be"')) return x;
  const filt = `
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="chasselog.be" android:pathPrefix="/i" />
            </intent-filter>
`;
  const i = x.indexOf("</activity>");
  must(i > 0, "activité principale introuvable dans AndroidManifest.xml");
  return x.slice(0, i) + filt + "        " + x.slice(i);
});

// 2. Bord à bord (Android 15+) : recommandé par Capacitor quand SystemBars gère les marges
const pkgPath = cfg.appId.split(".");
const act = join(main, "java", ...pkgPath, "MainActivity.java");
must(existsSync(act), "MainActivity.java introuvable (" + act + ")");
for (const f of readdirSync(join(cap, "native")).filter(n => n.endsWith(".java")))
  writeFileSync(join(dirname(act), f), readFileSync(join(cap, "native", f), "utf8").replace(/__PKG__/g, cfg.appId));

// 2 bis. Widget calendrier : récepteur du widget, ajout rapide et réglages (fenêtres par-dessus l'écran d'accueil)
edit(manifest, x => {
  if (x.includes(".CalendarWidget")) return x;
  const w = `
        <receiver android:name=".CalendarWidget" android:exported="false" android:label="ChasseLog">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/chasselog_widget" />
        </receiver>
        <activity android:name=".QuickAddActivity" android:exported="false" android:theme="@style/ChasseLogDialog" android:taskAffinity="" android:excludeFromRecents="true" android:windowSoftInputMode="adjustResize" />
        <activity android:name=".WidgetConfigActivity" android:exported="true" android:theme="@style/ChasseLogDialog" android:taskAffinity="" android:excludeFromRecents="true">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_CONFIGURE" />
            </intent-filter>
        </activity>
`;
  const i = x.lastIndexOf("</application>");
  must(i > 0, "balise </application> introuvable dans AndroidManifest.xml");
  return x.slice(0, i) + w.slice(1) + "    " + x.slice(i);
});

// 2 ter. Demande de note Google Play (API In-App Review)
const appGradle = join(app, "build.gradle");
edit(appGradle, x => {
  if (x.includes("com.google.android.play:review")) return x;
  const i = x.search(/dependencies\s*\{/);
  must(i >= 0, "bloc dependencies introuvable dans app/build.gradle");
  const j = x.indexOf("{", i) + 1;
  return x.slice(0, j) + '\n    implementation "com.google.android.play:review:2.0.2"' + x.slice(j);
});

// 3. Icônes (préparées dans capacitor/res)
cpSync(join(cap, "res"), res, { recursive: true });

// 4. Écran de démarrage : fond crème + logo (remplace les images Capacitor par défaut)
const walk = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
walk(res).filter(p => /[\\/]splash\.png$/.test(p)).forEach(p => rmSync(p));
mkdirSync(join(res, "drawable"), { recursive: true });
writeFileSync(join(res, "drawable", "splash.xml"), `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/splash_bg" />
    <item android:width="140dp" android:height="140dp" android:gravity="center" android:drawable="@mipmap/ic_launcher" />
</layer-list>
`);
writeFileSync(join(res, "values", "chasselog_colors.xml"), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="splash_bg">#F1EFE6</color>
</resources>
`);
const styles = join(res, "values", "styles.xml");
if (existsSync(styles)) edit(styles, x => x.replace(/(<style name="AppTheme\.NoActionBarLaunch"[^>]*parent="Theme\.SplashScreen"[^>]*>)([\s\S]*?)(<\/style>)/, (m, a, body, c) => {
  if (body.includes("windowSplashScreenBackground")) return m;
  return a + body + `    <item name="windowSplashScreenBackground">@color/splash_bg</item>\n        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>\n        <item name="windowSplashScreenIconBackgroundColor">@color/ic_launcher_background</item>\n    ` + c;
}));

// 5. Version : versionCode = numéro de build GitHub, versionName = version de l'app web (APP_V)
const html = readFileSync(join(root, "index.html"), "utf8");
const appV = (html.match(/const APP_V="([^"]+)"/) || [])[1];
must(appV, "APP_V introuvable dans index.html");
const code = parseInt(process.env.VERSION_CODE || "1", 10);
const gradle = join(app, "build.gradle");
must(edit(gradle, x => x.replace(/versionCode(\s*=?\s*)\d+/, "versionCode$1" + code).replace(/versionName(\s*=?\s*)"[^"]*"/, `versionName$1"${appV}"`)) || readFileSync(gradle, "utf8").includes(`"${appV}"`), "version non modifiable dans build.gradle");
// 6. Pas de signature ici : le fichier .aab sort NON signé et est signé hors de GitHub avec la clé d'importation Google Play.
//    (L'ancienne clé de test publique a été retirée le 05/11/2026 : elle ne doit plus jamais servir.)
console.log("Projet Android ajusté :", cfg.appId, "version", appV, "(" + code + ")");
