package app.orbi.chat;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Shows the hosted chat full screen. The link is built in, or asked for once on first start. */
public class MainActivity extends Activity {
  // Closes whatever is open in the page; tells us whether there was anything to close.
  private static final String CLOSE_TOP =
      "(()=>{const d=document.querySelector('dialog[open]');if(d){d.close();return true}"
          + "if(document.querySelector('.side-open')){document.querySelector('.scrim').click();return true}return false})()";

  private SharedPreferences prefs;
  private FrameLayout root;
  private WebView web;
  private Uri home;
  private boolean failed;

  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    prefs = getSharedPreferences("app", MODE_PRIVATE);
    root = new FrameLayout(this);
    setContentView(root);
    String link = getString(R.string.server_url);
    if (link.isEmpty()) link = prefs.getString("link", "");
    if (link.isEmpty()) showSetup();
    else showChat(link);
  }

  private void showChat(String link) {
    home = Uri.parse(link);
    web = new WebView(this);
    web.setBackgroundColor(getColor(R.color.bg));
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    web.setWebViewClient(new WebViewClient() {
      @Override
      public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        if ("https".equals(url.getScheme()) && home.getAuthority().equals(url.getAuthority())) return false;
        if ("https".equals(url.getScheme()) || "http".equals(url.getScheme())) {
          try {
            startActivity(new Intent(Intent.ACTION_VIEW, url));
          } catch (ActivityNotFoundException ignored) {
            // No browser installed; staying in the chat is the best we can do.
          }
        }
        return true;
      }

      @Override
      public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (!request.isForMainFrame() || failed) return;
        failed = true;
        root.post(MainActivity.this::showOffline);
      }
    });
    failed = false;
    root.removeAllViews();
    root.addView(web);
    web.loadUrl(link);
  }

  private void closeWeb() {
    if (web == null) return;
    root.removeView(web);
    web.destroy();
    web = null;
  }

  private void showOffline() {
    String link = home.toString();
    closeWeb();
    LinearLayout box = column();
    box.addView(text(R.string.offline, 18));
    box.addView(button(R.string.retry, v -> showChat(link)));
    if (getString(R.string.server_url).isEmpty()) box.addView(button(R.string.change, v -> showSetup()));
  }

  private void showSetup() {
    LinearLayout box = column();
    box.addView(text(R.string.setup_title, 22));
    EditText input = new EditText(this);
    input.setHint(R.string.setup_hint);
    input.setSingleLine(true);
    input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
    input.setText(prefs.getString("link", ""));
    box.addView(input);
    box.addView(button(R.string.setup_button, v -> {
      String link = input.getText().toString().trim();
      if (!link.contains("://")) link = "https://" + link;
      Uri uri = Uri.parse(link);
      if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || !uri.getHost().contains(".")) {
        input.setError(getString(R.string.setup_error));
        return;
      }
      link = uri.normalizeScheme().toString();
      prefs.edit().putString("link", link).apply();
      showChat(link);
    }));
  }

  private LinearLayout column() {
    LinearLayout box = new LinearLayout(this);
    box.setOrientation(LinearLayout.VERTICAL);
    box.setGravity(Gravity.CENTER);
    int pad = Math.round(28 * getResources().getDisplayMetrics().density);
    box.setPadding(pad, pad, pad, pad);
    root.removeAllViews();
    root.addView(box);
    return box;
  }

  private TextView text(int id, int size) {
    TextView view = new TextView(this);
    view.setText(id);
    view.setTextSize(size);
    view.setTextColor(getColor(R.color.text));
    view.setGravity(Gravity.CENTER);
    return view;
  }

  private Button button(int id, View.OnClickListener action) {
    Button view = new Button(this);
    view.setText(id);
    view.setAllCaps(false);
    view.setOnClickListener(action);
    return view;
  }

  @Override
  public void onBackPressed() {
    if (web == null) {
      super.onBackPressed();
      return;
    }
    web.evaluateJavascript(CLOSE_TOP, closed -> {
      if (!"true".equals(closed)) moveTaskToBack(true);
    });
  }

  @Override
  protected void onPause() {
    super.onPause();
    CookieManager.getInstance().flush(); // the sign-in lives in a cookie; write it before Android can stop us
  }

  @Override
  protected void onDestroy() {
    closeWeb();
    super.onDestroy();
  }
}
