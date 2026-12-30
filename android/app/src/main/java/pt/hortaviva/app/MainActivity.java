package pt.hortaviva.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.FrameLayout;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int STATUS_BAR_COLOR = Color.parseColor("#064E3B");
    private static final int NAV_BAR_COLOR = Color.parseColor("#FFFFFF");

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PlayBillingPlugin.class);
        registerPlugin(NativeGoogleAuthPlugin.class);
        super.onCreate(savedInstanceState);
        applyEdgeToEdgeInsets();
    }

    private void applyEdgeToEdgeInsets() {
        Window window = getWindow();
        if (window == null) return;

        // Ativar edge-to-edge explícito e compatível com Android 7–16 (API 24–36)
        WindowCompat.setDecorFitsSystemWindows(window, false);

        View decorView = window.getDecorView();
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
        if (controller != null) {
            // Ícones brancos na barra de estado verde-escura (#064E3B)
            controller.setAppearanceLightStatusBars(false);
            // Ícones escuros na barra de navegação clara (#FFFFFF)
            controller.setAppearanceLightNavigationBars(true);
        }

        ViewGroup content = findViewById(android.R.id.content);
        if (content == null || content.getChildCount() == 0) return;

        content.setBackgroundColor(STATUS_BAR_COLOR);
        final View appRoot = content.getChildAt(0);

        final View statusBarScrim = new View(this);
        statusBarScrim.setBackgroundColor(STATUS_BAR_COLOR);
        FrameLayout.LayoutParams statusParams = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            0,
            Gravity.TOP
        );
        content.addView(statusBarScrim, statusParams);

        final View navBarScrim = new View(this);
        navBarScrim.setBackgroundColor(NAV_BAR_COLOR);
        FrameLayout.LayoutParams navParams = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            0,
            Gravity.BOTTOM
        );
        content.addView(navBarScrim, navParams);

        ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {
            Insets sysBars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());

            int topInset = sysBars.top;
            int leftInset = sysBars.left;
            int rightInset = sysBars.right;
            int bottomNavInset = sysBars.bottom;
            int bottomInset = Math.max(bottomNavInset, ime.bottom);

            ViewGroup.LayoutParams rootLp = appRoot.getLayoutParams();
            if (rootLp instanceof ViewGroup.MarginLayoutParams) {
                ViewGroup.MarginLayoutParams mlp = (ViewGroup.MarginLayoutParams) rootLp;
                if (mlp.leftMargin != leftInset || mlp.topMargin != topInset || mlp.rightMargin != rightInset || mlp.bottomMargin != bottomInset) {
                    mlp.setMargins(leftInset, topInset, rightInset, bottomInset);
                    appRoot.setLayoutParams(mlp);
                }
            } else {
                if (appRoot.getPaddingLeft() != leftInset || appRoot.getPaddingTop() != topInset || appRoot.getPaddingRight() != rightInset || appRoot.getPaddingBottom() != bottomInset) {
                    appRoot.setPadding(leftInset, topInset, rightInset, bottomInset);
                }
            }

            ViewGroup.LayoutParams topLp = statusBarScrim.getLayoutParams();
            if (topLp.height != topInset) {
                topLp.height = topInset;
                statusBarScrim.setLayoutParams(topLp);
            }
            statusBarScrim.setVisibility(topInset > 0 ? View.VISIBLE : View.GONE);

            // Se o teclado estiver aberto, esconde o fundo branco extra da barra de navegação
            boolean imeVisible = ime.bottom > bottomNavInset;
            ViewGroup.LayoutParams bottomLp = navBarScrim.getLayoutParams();
            if (bottomLp.height != bottomNavInset) {
                bottomLp.height = bottomNavInset;
                navBarScrim.setLayoutParams(bottomLp);
            }
            navBarScrim.setVisibility((bottomNavInset > 0 && !imeVisible) ? View.VISIBLE : View.GONE);

            return WindowInsetsCompat.CONSUMED;
        });

        ViewCompat.requestApplyInsets(content);
    }
}
