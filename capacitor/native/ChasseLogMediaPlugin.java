package __PKG__;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

// Range une photo prise avec l'appareil photo dans l'album « ChasseLog » de la galerie (Android 10 et plus).
// Vidéo du tir : choix dans la galerie (sélecteur Android, sans autorisation), lien gardé vers le fichier (pas de copie).
@CapacitorPlugin(name = "ChasseLogMedia")
public class ChasseLogMediaPlugin extends Plugin {
    @PluginMethod
    public void savePhoto(PluginCall call) {
        String data = call.getString("data");
        String name = call.getString("name", "ChasseLog.jpg");
        String mime = call.getString("mime", "image/jpeg");
        if (data == null || data.isEmpty()) { call.reject("Aucune image"); return; }
        if (Build.VERSION.SDK_INT < 29) { call.reject("Android 10 ou plus requis"); return; }
        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            ContentResolver cr = getContext().getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
            v.put(MediaStore.Images.Media.MIME_TYPE, mime);
            v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/ChasseLog");
            v.put(MediaStore.Images.Media.IS_PENDING, 1);
            Uri uri = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (uri == null) { call.reject("Impossible de créer la photo"); return; }
            try (OutputStream out = cr.openOutputStream(uri)) {
                if (out == null) throw new Exception("flux indisponible");
                out.write(bytes);
            }
            v.clear();
            v.put(MediaStore.Images.Media.IS_PENDING, 0);
            cr.update(uri, v, null, null);
            JSObject ret = new JSObject();
            ret.put("uri", uri.toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Photo non enregistrée : " + e.getMessage());
        }
    }

    @PluginMethod
    public void pickVideos(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("video/*");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, Boolean.TRUE.equals(call.getBoolean("multiple", false)));
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, i, "videosPicked");
    }

    @ActivityCallback
    private void videosPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSArray list = new JSArray();
        Intent d = result.getData();
        if (result.getResultCode() == Activity.RESULT_OK && d != null) {
            List<Uri> uris = new ArrayList<>();
            if (d.getClipData() != null) {
                for (int k = 0; k < d.getClipData().getItemCount(); k++) uris.add(d.getClipData().getItemAt(k).getUri());
            } else if (d.getData() != null) uris.add(d.getData());
            ContentResolver cr = getContext().getContentResolver();
            for (Uri u : uris) {
                try { cr.takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception ignored) {}
                JSObject o = new JSObject();
                o.put("uri", u.toString());
                try (Cursor c = cr.query(u, null, null, null, null)) {
                    if (c != null && c.moveToFirst()) {
                        int n = c.getColumnIndex(OpenableColumns.DISPLAY_NAME), s = c.getColumnIndex(OpenableColumns.SIZE), m = c.getColumnIndex(DocumentsContract.Document.COLUMN_LAST_MODIFIED);
                        if (n >= 0) o.put("name", c.getString(n));
                        if (s >= 0 && !c.isNull(s)) o.put("size", c.getLong(s));
                        if (m >= 0 && !c.isNull(m)) o.put("lm", c.getLong(m));
                    }
                } catch (Exception ignored) {}
                MediaMetadataRetriever r = new MediaMetadataRetriever();
                try {
                    r.setDataSource(getContext(), u);
                    String du = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
                    if (du != null) o.put("dur", Math.round(Long.parseLong(du) / 1000.0));
                } catch (Exception ignored) {
                } finally {
                    try { r.release(); } catch (Exception ignored) {}
                }
                list.put(o);
            }
        }
        JSObject ret = new JSObject();
        ret.put("videos", list);
        call.resolve(ret);
    }

    @PluginMethod
    public void releaseVideo(PluginCall call) {
        try {
            getContext().getContentResolver().releasePersistableUriPermission(Uri.parse(call.getString("uri", "")), Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception ignored) {}
        call.resolve();
    }
}
