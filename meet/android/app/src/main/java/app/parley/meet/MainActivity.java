package app.parley.meet;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Shows the meeting site full screen and gives it the phone's camera and microphone. */
public class MainActivity extends Activity {
    private static final String CHANGE_ADDRESS = "app.parley.meet.CHANGE_ADDRESS";
    private static final String ADDRESS = "address";
    private static final int ASK_MEDIA = 1;

    private SharedPreferences prefs;
    private WebView web;
    private View setup;
    private EditText address;
    private TextView error;
    private Button connect;
    private String site;
    private long lastCrash;
    private final List<PermissionRequest> waiting = new ArrayList<>();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.main);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        prefs = getPreferences(MODE_PRIVATE);
        setup = findViewById(R.id.setup);
        address = findViewById(R.id.address);
        error = findViewById(R.id.error);
        connect = findViewById(R.id.connect);
        connect.setOnClickListener(v -> tryAddress());
        address.setOnEditorActionListener((v, action, event) -> {
            tryAddress();
            return true;
        });
        // Android 15 draws apps behind the system bars, so keep clear of them and of the keyboard.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            findViewById(R.id.root).setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        site = prefs.getString(ADDRESS, getString(R.string.server_url));
        if (site.isEmpty() || CHANGE_ADDRESS.equals(getIntent().getAction())) showSetup(null);
        else open();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (CHANGE_ADDRESS.equals(intent.getAction())) showSetup(null);
    }

    @Override
    protected void onDestroy() {
        closeWeb();
        super.onDestroy();
    }

    // ---- address screen

    private void showSetup(String problem) {
        closeWeb();
        address.setText(site);
        showError(problem);
        setBusy(false);
        setup.setVisibility(View.VISIBLE);
    }

    private void showError(String text) {
        error.setText(text);
        error.setVisibility(text == null ? View.GONE : View.VISIBLE);
    }

    private void setBusy(boolean busy) {
        connect.setEnabled(!busy);
        connect.setText(busy ? R.string.connecting : R.string.connect);
    }

    /** Accepts "example.com", a full address, or a pasted invitation link. Returns null if unusable. */
    static String originOf(String input) {
        String text = input.trim();
        if (text.isEmpty()) return null;
        if (!text.contains("://")) text = "https://" + text;
        Uri uri = Uri.parse(text);
        String host = uri.getHost();
        if (host == null || host.isEmpty() || host.contains(" ")) return null;
        boolean local = "localhost".equals(host) && "http".equalsIgnoreCase(uri.getScheme());
        if (!local && !"https".equalsIgnoreCase(uri.getScheme())) return null;
        return (local ? "http://" : "https://") + host.toLowerCase(Locale.ROOT) + (uri.getPort() > 0 ? ":" + uri.getPort() : "");
    }

    private void tryAddress() {
        if (!connect.isEnabled()) return;
        String origin = originOf(address.getText().toString());
        if (origin == null) {
            showError(getString(R.string.bad_address));
            return;
        }
        showError(null);
        setBusy(true);
        new Thread(() -> {
            boolean ok = isParley(origin);
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                setBusy(false);
                if (!ok) {
                    showError(getString(R.string.unreachable));
                    return;
                }
                site = origin;
                prefs.edit().putString(ADDRESS, origin).apply();
                ((InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE))
                        .hideSoftInputFromWindow(address.getWindowToken(), 0);
                open();
            });
        }).start();
    }

    private static boolean isParley(String origin) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(origin + "/api/config").openConnection();
            c.setConnectTimeout(15_000);
            c.setReadTimeout(75_000); // free hosts take a while to wake
            if (c.getResponseCode() != 200) return false;
            byte[] buffer = new byte[4096];
            int n = c.getInputStream().read(buffer);
            return n > 0 && new String(buffer, 0, n, StandardCharsets.UTF_8).contains("iceServers");
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    // ---- meeting site

    private void open() {
        closeWeb();
        setup.setVisibility(View.GONE);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // other people's audio starts when they join
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        ((ViewGroup) findViewById(R.id.web_holder)).addView(web, -1, -1);
        web.loadUrl(site);
    }

    private void closeWeb() {
        waiting.clear();
        if (web == null) return;
        ((ViewGroup) web.getParent()).removeView(web);
        web.destroy();
        web = null;
    }

    private boolean isSite(Uri uri) {
        return uri != null && site.equals(originOf(uri.toString()));
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (isSite(request.getUrl())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
            } catch (ActivityNotFoundException ignored) {
                // nothing on this phone opens it
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError e) {
            if (request.isForMainFrame()) fail();
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse r) {
            if (request.isForMainFrame() && r.getStatusCode() >= 500) fail();
        }

        private void fail() {
            setup.post(() -> showSetup(getString(R.string.unreachable)));
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (view != web) return true;
            long now = SystemClock.elapsedRealtime();
            boolean again = lastCrash > 0 && now - lastCrash < 60_000;
            lastCrash = now;
            // Recover once; if it keeps crashing, stop instead of reopening forever.
            setup.post(() -> {
                if (again) showSetup(getString(R.string.crashed));
                else open();
            });
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            if (!isSite(request.getOrigin())) {
                request.deny();
                return;
            }
            waiting.add(request);
            if (waiting.size() == 1) askNext();
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            // Keep the one on screen: its answer is still coming, and answering a cancelled request is harmless.
            if (waiting.indexOf(request) > 0) waiting.remove(request);
        }
    }

    private static String permissionFor(String resource) {
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
        return null;
    }

    /** Android shows one permission prompt at a time, so requests are handled in order. */
    private void askNext() {
        while (!waiting.isEmpty()) {
            List<String> missing = new ArrayList<>();
            for (String r : waiting.get(0).getResources()) {
                String p = permissionFor(r);
                if (p != null && checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
            }
            if (!missing.isEmpty()) {
                requestPermissions(missing.toArray(new String[0]), ASK_MEDIA);
                return;
            }
            answer(waiting.remove(0));
        }
    }

    /** Passes on exactly what the person allowed. */
    private void answer(PermissionRequest request) {
        List<String> granted = new ArrayList<>();
        for (String r : request.getResources()) {
            String p = permissionFor(r);
            if (p != null && checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) granted.add(r);
        }
        // If only one of two was allowed, refuse the pair: the page then asks for each on its own.
        if (granted.size() == request.getResources().length) request.grant(granted.toArray(new String[0]));
        else request.deny();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        if (!waiting.isEmpty()) answer(waiting.remove(0));
        askNext();
    }

    // ---- back button

    @Override
    public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        web.evaluateJavascript("!document.getElementById('meeting').hidden", inMeeting -> {
            if (web == null) return;
            if ("true".equals(inMeeting)) {
                new AlertDialog.Builder(this)
                        .setTitle(R.string.leave_title)
                        .setPositiveButton(R.string.leave, (d, w) -> {
                            if (web != null) web.evaluateJavascript("document.querySelector('[data-act=leave]').click()", null);
                        })
                        .setNegativeButton(R.string.stay, null)
                        .show();
            } else if (web.canGoBack()) web.goBack();
            else finish();
        });
    }
}
