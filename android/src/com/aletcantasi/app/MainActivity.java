package com.aletcantasi.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.view.WindowManager;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int PICK = 1, CREATE = 2, PERM = 3;

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingPermission;
    private volatile File outFile;
    private volatile String outMime;
    private OutputStream outStream;
    private File saveSource;
    private TextToSpeech tts;
    private volatile boolean ttsReady;

    private volatile boolean english = !"tr".equals(Locale.getDefault().getLanguage());
    private String say(String tr, String en) { return english ? en : tr; }

    private final List<Uri> shared = new ArrayList<Uri>();

    /** Başka uygulamadan “Paylaş → Kitbag” ile gelen dosyaları alır. */
    private boolean readShare(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;
        List<Uri> found = new ArrayList<Uri>();
        if (Intent.ACTION_SEND.equals(i.getAction())) {
            Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) found.add(u);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(i.getAction())) {
            ArrayList<Uri> all = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (all != null) found.addAll(all);
        }
        // Yalnızca content:// kabul edilir; file:// ile uygulamanın kendi dosyaları okutulamasın
        for (int k = found.size() - 1; k >= 0; k--) {
            Uri u = found.get(k);
            if (u == null || !"content".equals(u.getScheme()) || "com.aletcantasi.app.files".equals(u.getAuthority())) found.remove(k);
        }
        if (found.isEmpty()) return false;
        synchronized (shared) { shared.clear(); shared.addAll(found.subList(0, Math.min(found.size(), 50))); }
        return true;
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        if (readShare(i)) web.evaluateJavascript("window.receiveShared && receiveShared()", null);
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        clearOutputs();
        if (state == null) readShare(getIntent());
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new AssetClient());
        web.setWebChromeClient(new Chrome());
        if (state == null || web.restoreState(state) == null) web.loadUrl("https://" + HOST + "/index.html");
        tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            @Override public void onInit(int status) { ttsReady = status == TextToSpeech.SUCCESS; }
        });
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { if (tts != null) tts.shutdown(); web.destroy(); super.onDestroy(); }

    private void clearOutputs() {
        File[] old = new File(getCacheDir(), "out").listFiles();
        if (old != null) for (File f : old) f.delete();
    }

    private void toast(final String msg) {
        runOnUiThread(new Runnable() { public void run() { Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show(); } });
    }

    /** Uygulama içi dosyaları https adresiyle sunar; dış ağa hiç çıkılmaz. */
    private class AssetClient extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if ("blob".equals(u.getScheme()) || "data".equals(u.getScheme())) return null;
            if (!HOST.equals(u.getHost())) return notFound();
            String p = u.getPath() == null ? "" : u.getPath().replaceFirst("^/+", "");
            if (p.isEmpty()) p = "index.html";
            if (p.contains("..")) return notFound();
            if (p.startsWith("shared/")) {
                try {
                    Uri src;
                    synchronized (shared) { src = shared.get(Integer.parseInt(p.substring(7))); }
                    InputStream in = getContentResolver().openInputStream(src);
                    return in == null ? notFound() : new WebResourceResponse("application/octet-stream", null, in);
                } catch (Exception e) { return notFound(); }
            }
            String ext = p.substring(p.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
            String mime = ext.equals("js") ? "text/javascript" : ext.equals("html") ? "text/html" : ext.equals("css") ? "text/css"
                    : ext.equals("wasm") ? "application/wasm" : ext.equals("png") ? "image/png" : ext.equals("ttf") ? "font/ttf"
                    : "application/octet-stream";
            // aapt ".gz" uzantılı dosyaları açıp yeniden adlandırdığı için ".gzz" olarak paketlenir
            String asset = "www/" + (ext.equals("gz") ? p + "z" : p);
            try {
                InputStream in = getAssets().open(asset);
                return new WebResourceResponse(mime, mime.startsWith("text/") ? "utf-8" : null, in);
            } catch (IOException e) { return notFound(); }
        }
        private WebResourceResponse notFound() {
            WebResourceResponse r = new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
            r.setStatusCodeAndReasonPhrase(404, "Not Found");
            return r;
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return !HOST.equals(Uri.parse(url).getHost()); }
    }

    private class Chrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = cb;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            List<String> types = new ArrayList<String>();
            boolean unknown = false;
            for (String group : params.getAcceptTypes()) for (String a : group.split(",")) {
                a = a.trim();
                if (a.isEmpty()) continue;
                String m = a.startsWith(".") ? MimeTypeMap.getSingleton().getMimeTypeFromExtension(a.substring(1)) : a;
                if (m == null) unknown = true; else types.add(m);
            }
            if (!unknown && types.size() == 1) i.setType(types.get(0));
            else if (!unknown && !types.isEmpty()) i.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try { startActivityForResult(i, PICK); }
            catch (ActivityNotFoundException e) { fileCallback = null; cb.onReceiveValue(null); toast(say("Dosya seçici bulunamadı", "No file picker found")); }
            return true;
        }
        @Override public void onPermissionRequest(final PermissionRequest req) {
            if (!HOST.equals(req.getOrigin().getHost())) { req.deny(); return; }
            List<String> need = new ArrayList<String>();
            for (String r : req.getResources()) {
                String p = PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) ? Manifest.permission.CAMERA
                        : PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) ? Manifest.permission.RECORD_AUDIO : null;
                if (p == null) { req.deny(); return; }
                if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) need.add(p);
            }
            if (need.isEmpty()) { req.grant(req.getResources()); return; }
            if (pendingPermission != null) pendingPermission.deny();
            pendingPermission = req;
            requestPermissions(need.toArray(new String[0]), PERM);
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code != PERM || pendingPermission == null) return;
        boolean ok = results.length > 0;
        for (int r : results) ok &= r == PackageManager.PERMISSION_GRANTED;
        if (ok) pendingPermission.grant(pendingPermission.getResources()); else pendingPermission.deny();
        pendingPermission = null;
    }

    @Override protected void onActivityResult(int code, int result, final Intent data) {
        if (code == PICK && fileCallback != null) {
            Uri[] uris = null;
            if (result == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null) {
                    uris = new Uri[clip.getItemCount()];
                    for (int i = 0; i < uris.length; i++) uris[i] = clip.getItemAt(i).getUri();
                } else if (data.getData() != null) uris = new Uri[]{data.getData()};
            }
            fileCallback.onReceiveValue(uris);
            fileCallback = null;
        } else if (code == CREATE) {
            final File src = saveSource;
            saveSource = null;
            if (result != RESULT_OK || data == null || data.getData() == null || src == null) return;
            new Thread(new Runnable() {
                public void run() {
                    try (InputStream in = new FileInputStream(src); OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                        byte[] buf = new byte[65536];
                        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                        toast(say("Kaydedildi", "Saved"));
                    } catch (Exception e) { toast(say("Kaydedilemedi: ", "Could not save: ") + e.getMessage()); }
                }
            }).start();
        }
    }

    private class Bridge {
        @JavascriptInterface public synchronized void saveBegin(String name, String mime) {
            close();
            File dir = new File(getCacheDir(), "out");
            dir.mkdirs();
            String safe = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
            if (safe.isEmpty() || safe.startsWith(".")) safe = "dosya" + safe;
            if (safe.length() > 120) safe = safe.substring(safe.length() - 120);
            outFile = new File(dir, safe);
            outMime = mime.matches("[\\w.+-]+/[\\w.+-]+") ? mime : "application/octet-stream";
            try { outStream = new FileOutputStream(outFile); } catch (IOException e) { outStream = null; }
        }
        @JavascriptInterface public synchronized boolean saveChunk(String b64) {
            if (outStream == null) return false;
            try { outStream.write(Base64.decode(b64, Base64.DEFAULT)); return true; }
            catch (Exception e) { close(); return false; }
        }
        @JavascriptInterface public synchronized void saveEnd(final boolean share) {
            close();
            final File f = outFile;
            final String mime = outMime;
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        if (share) {
                            Uri u = Uri.parse("content://com.aletcantasi.app.files/" + Uri.encode(f.getName()));
                            Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u)
                                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            i.setClipData(ClipData.newRawUri(f.getName(), u));
                            startActivity(Intent.createChooser(i, say("Paylaş", "Share")));
                        } else {
                            saveSource = f;
                            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                                    .setType(mime).putExtra(Intent.EXTRA_TITLE, f.getName()), CREATE);
                        }
                    } catch (ActivityNotFoundException e) { toast(say("Bu işlem için uygulama bulunamadı", "No app found for this action")); }
                }
            });
        }
        @JavascriptInterface public void setLang(String lang) { english = "en".equals(lang); }
        @JavascriptInterface public String sharedList() {
            List<Uri> list;
            synchronized (shared) { list = new ArrayList<Uri>(shared); }
            JSONArray out = new JSONArray();
            for (int k = 0; k < list.size(); k++) {
                Uri u = list.get(k);
                String name = null;
                try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                    if (c != null && c.moveToFirst()) name = c.getString(0);
                } catch (Exception ignored) { }
                String type = null;
                try { type = getContentResolver().getType(u); } catch (Exception ignored) { }
                if (name == null || name.isEmpty()) {
                    String ext = type == null ? null : MimeTypeMap.getSingleton().getExtensionFromMimeType(type);
                    name = "dosya" + (k + 1) + (ext == null ? "" : "." + ext);
                }
                try { out.put(new JSONObject().put("id", k).put("name", name).put("type", type == null ? "" : type)); }
                catch (JSONException ignored) { }
            }
            return out.toString();
        }
        @JavascriptInterface public void keepAwake(final boolean on) {
            runOnUiThread(new Runnable() { public void run() {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } });
        }
        @JavascriptInterface public boolean speak(String text, String lang) {
            if (!ttsReady || tts.setLanguage(Locale.forLanguageTag(lang)) < TextToSpeech.LANG_AVAILABLE) return false;
            return tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "u") == TextToSpeech.SUCCESS;
        }
        @JavascriptInterface public void stopSpeaking() { if (tts != null) tts.stop(); }
        private synchronized void close() {
            if (outStream != null) try { outStream.close(); } catch (IOException ignored) { }
            outStream = null;
        }
    }
}
