package org.lepotager.communistworld;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

@CapacitorPlugin(name = "CwsUpdater")
public class CwsUpdater extends Plugin {
    private static final String METADATA = "https://raw.githubusercontent.com/jasmin-abernathy/ussr-simulator/master/web/android-version.json";
    private static final String APK = "https://github.com/jasmin-abernathy/ussr-simulator/releases/download/android-latest/communist-world-simulator.apk";
    private static final String RESULT = "org.lepotager.communistworld.UPDATE_RESULT";
    private static final long MAX_APK = 100L * 1024 * 1024;
    private static final Set<String> HOSTS = new HashSet<>(Arrays.asList(
        "raw.githubusercontent.com", "github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com", "github-releases.githubusercontent.com"));
    private static volatile WeakReference<CwsUpdater> active = new WeakReference<>(null);
    private final AtomicBoolean busy = new AtomicBoolean(false);
    private volatile long preparedVersion = 0;
    private volatile String preparedHash = "";

    @Override public void load() { active = new WeakReference<>(this); }

    private File apkFile() { return new File(getContext().getCacheDir(), "cws-verified-update.apk"); }
    private boolean allowed() {
        return Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls();
    }
    private static long version(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }
    private PackageInfo installed() throws Exception {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), signingFlag());
    }
    @SuppressWarnings("deprecation") private static int signingFlag() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }
    @SuppressWarnings("deprecation") private static Set<String> signers(PackageInfo info) throws Exception {
        Signature[] values = Build.VERSION.SDK_INT >= 28
            ? (info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners()) : info.signatures;
        if (values == null || values.length == 0) throw new SecurityException("No APK signing certificate");
        Set<String> result = new HashSet<>();
        for (Signature value : values) result.add(hex(MessageDigest.getInstance("SHA-256").digest(value.toByteArray())));
        return result;
    }
    private static String hex(byte[] bytes) {
        StringBuilder out = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) out.append(String.format(java.util.Locale.ROOT, "%02x", b & 0xff));
        return out.toString();
    }
    private static HttpURLConnection connect(String address) throws Exception {
        URL url = new URL(address);
        for (int i = 0; i < 6; i++) {
            if (!"https".equals(url.getProtocol()) || !HOSTS.contains(url.getHost()) || url.getUserInfo() != null || (url.getPort() != -1 && url.getPort() != 443))
                throw new SecurityException("Untrusted update URL");
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent", "CommunistWorldSimulator-Updater");
            c.setRequestProperty("Accept-Encoding", "identity");
            int status = c.getResponseCode();
            if (status == 200) return c;
            String location = c.getHeaderField("Location");
            c.disconnect();
            if (status < 300 || status >= 400 || location == null) throw new java.io.IOException("Update HTTP " + status);
            url = new URL(url, location);
        }
        throw new java.io.IOException("Too many redirects");
    }
    private static byte[] readMetadata() throws Exception {
        HttpURLConnection c = connect(METADATA);
        try (InputStream in = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096]; int n; int count = 0;
            while ((n = in.read(buf)) != -1) {
                count += n; if (count > 65536) throw new java.io.IOException("Metadata too large");
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        } finally { c.disconnect(); }
    }
    private static String digest(File file) throws Exception {
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) != -1) sha.update(buf, 0, n);
        }
        return hex(sha.digest());
    }
    private static void download(File file) throws Exception {
        HttpURLConnection c = connect(APK);
        try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(file)) {
            byte[] buf = new byte[65536]; int n; long count = 0;
            while ((n = in.read(buf)) != -1) {
                count += n; if (count > MAX_APK) throw new java.io.IOException("APK too large");
                out.write(buf, 0, n);
            }
            out.getFD().sync();
        } finally { c.disconnect(); }
    }
    private void verify(File file, long expected, String hash) throws Exception {
        if (!hash.matches("[0-9a-f]{64}") || !hash.equals(digest(file))) throw new SecurityException("APK checksum mismatch");
        PackageInfo current = installed();
        PackageInfo archive = getContext().getPackageManager().getPackageArchiveInfo(file.getAbsolutePath(), signingFlag());
        if (archive == null || !current.packageName.equals(archive.packageName)
                || version(archive) != expected || expected <= version(current)
                || !signers(current).equals(signers(archive))) throw new SecurityException("APK identity/version/signing mismatch");
    }
    private static JSObject reply(String status) {
        JSObject result = new JSObject(); result.put("status", status); return result;
    }
    @PluginMethod public void status(PluginCall call) {
        try {
            JSObject result = reply("ok");
            result.put("allowed", allowed()); result.put("versionCode", version(installed())); result.put("busy", busy.get());
            call.resolve(result);
        } catch (Exception e) { call.reject("Cannot check installed version"); }
    }
    @PluginMethod public void requestPermission(PluginCall call) {
        if (allowed()) { call.resolve(reply("allowed")); return; }
        if (Build.VERSION.SDK_INT < 26) { call.reject("Installation permission unavailable"); return; }
        getActivity().runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                getActivity().startActivity(intent);
                call.resolve(reply("settings"));
            } catch (Exception e) { call.reject("Cannot open Android settings"); }
        });
    }
    @PluginMethod public void prepare(PluginCall call) {
        Integer requested = call.getInt("versionCode");
        if (requested == null || requested <= 0) { call.reject("Invalid update version"); return; }
        if (!allowed()) { call.resolve(reply("permission")); return; }
        if (!busy.compareAndSet(false, true)) { call.resolve(reply("busy")); return; }
        new Thread(() -> {
            File file = apkFile();
            preparedVersion = 0; preparedHash = "";
            try {
                if (requested <= version(installed())) { file.delete(); call.resolve(reply("current")); return; }
                JSONObject metadata = new JSONObject(new String(readMetadata(), java.nio.charset.StandardCharsets.UTF_8));
                Object code = metadata.opt("versionCode");
                if (!(code instanceof Integer || code instanceof Long) || ((Number)code).longValue() != requested.longValue())
                    throw new SecurityException("Published version changed");
                String hash = metadata.getString("sha256");
                if (!hash.matches("[0-9a-f]{64}")) throw new SecurityException("Invalid checksum");
                file.delete();
                download(file);
                verify(file, requested, hash);
                preparedVersion = requested; preparedHash = hash;
            } catch (Exception e) {
                file.delete(); call.reject("Update verification or download failed"); return;
            } finally { busy.set(false); }
            call.resolve(reply("ready"));
        }, "cws-update-download").start();
    }
    @PluginMethod public void install(PluginCall call) {
        Integer requested = call.getInt("versionCode");
        if (requested == null || requested <= 0 || !allowed() || preparedVersion != requested.longValue()) {
            call.reject("Update not ready or installation permission missing"); return;
        }
        if (!busy.compareAndSet(false, true)) { call.resolve(reply("busy")); return; }
        new Thread(() -> {
            PackageInstaller installer = getContext().getPackageManager().getPackageInstaller();
            int sessionId = -1; boolean committed = false;
            File file = apkFile();
            try {
                verify(file, requested, preparedHash);
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(getContext().getPackageName());
                params.setSize(file.length());
                if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                sessionId = installer.createSession(params);
                try (PackageInstaller.Session session = installer.openSession(sessionId);
                     InputStream in = new FileInputStream(file)) {
                    try (OutputStream out = session.openWrite("base.apk", 0, file.length())) {
                        byte[] buf = new byte[65536]; int n;
                        while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
                        session.fsync(out);
                    }
                    Intent result = new Intent(getContext(), InstallResultReceiver.class).setAction(RESULT);
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                    if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
                    PendingIntent callback = PendingIntent.getBroadcast(getContext(), sessionId, result, flags);
                    session.commit(callback.getIntentSender());
                    committed = true;
                }
                call.resolve(reply("submitted"));
            } catch (Exception e) {
                if (sessionId >= 0 && !committed) try { installer.abandonSession(sessionId); } catch (Exception ignored) {}
                call.reject("Android could not install update");
            } finally {
                file.delete(); preparedVersion = 0; preparedHash = "";
                if (!committed) busy.set(false);
            }
        }, "cws-update-install").start();
    }

    private void report(String status, boolean finished) {
        if (finished) busy.set(false);
        notifyListeners("installStatus", reply(status));
    }

    public static class InstallResultReceiver extends BroadcastReceiver {
        private void abandonPending(Context context, Intent intent) {
            int id = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1);
            if (id >= 0) try { context.getPackageManager().getPackageInstaller().abandonSession(id); } catch (Exception ignored) {}
        }
        @Override public void onReceive(Context context, Intent intent) {
            if (!RESULT.equals(intent.getAction())) return;
            int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            CwsUpdater plugin = active.get();
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                @SuppressWarnings("deprecation") Intent confirmation = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirmation != null) {
                    try {
                        confirmation.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        context.startActivity(confirmation);
                        if (plugin != null) plugin.report("confirmation", false);
                    } catch (Exception e) {
                        abandonPending(context, intent);
                        if (plugin != null) plugin.report("failed", true);
                    }
                } else {
                    abandonPending(context, intent);
                    if (plugin != null) plugin.report("failed", true);
                }
                return;
            }
            if (plugin != null) plugin.report(status == PackageInstaller.STATUS_SUCCESS ? "installed" : "failed", true);
        }
    }
}
