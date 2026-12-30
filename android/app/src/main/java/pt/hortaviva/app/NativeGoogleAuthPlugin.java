package pt.hortaviva.app;

import android.accounts.Account;
import android.accounts.AccountManager;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.util.Log;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.GoogleAuthException;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.UserRecoverableAuthException;
import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@CapacitorPlugin(name = "NativeGoogleAuth")
public class NativeGoogleAuthPlugin extends Plugin {

    private static final String TAG = "HortaVivaGoogleAuth";
    private ActivityResultLauncher<Intent> accountPickerLauncher;
    private ActivityResultLauncher<IntentSenderRequest> authLauncher;
    private ActivityResultLauncher<Intent> recoverableAuthLauncher;
    private PluginCall pendingCall;
    private List<String> pendingScopeStrings;
    private String pendingAccountEmail;
    private boolean pendingAllowResolution;

    @Override
    public void load() {
        super.load();
        try {
            // 1. Seletor nativo de contas Google do Android
            accountPickerLauncher = getActivity().registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    PluginCall call = pendingCall;
                    List<String> scopeStrings = pendingScopeStrings;
                    if (call == null) return;

                    if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                        String chosenEmail = result.getData().getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
                        if (chosenEmail != null && !chosenEmail.trim().isEmpty()) {
                            pendingAccountEmail = chosenEmail.trim();
                            Log.i(TAG, "Conta Google selecionada: " + pendingAccountEmail);
                            Activity activity = getActivity();
                            if (activity == null) {
                                clearPending();
                                call.reject("Atividade Android indisponível.");
                                return;
                            }
                            runAuthorization(
                                activity,
                                call,
                                scopeStrings != null ? scopeStrings : defaultScopeStrings(),
                                pendingAccountEmail,
                                true
                            );
                            return;
                        }
                    }

                    if (result.getResultCode() == Activity.RESULT_CANCELED) {
                        clearPending();
                        call.reject("Seleção de conta Google cancelada.", "USER_CANCELED");
                        return;
                    }

                    Activity activity = getActivity();
                    if (activity == null) {
                        clearPending();
                        call.reject("Atividade Android indisponível.");
                        return;
                    }
                    runAuthorization(
                        activity,
                        call,
                        scopeStrings != null ? scopeStrings : defaultScopeStrings(),
                        null,
                        true
                    );
                }
            );

            // 2. Resultado do AuthorizationClient (Google Identity Services)
            authLauncher = getActivity().registerForActivityResult(
                new ActivityResultContracts.StartIntentSenderForResult(),
                result -> {
                    PluginCall call = pendingCall;
                    String email = pendingAccountEmail;
                    List<String> scopeStrings = pendingScopeStrings;
                    if (call == null) return;

                    Activity activity = getActivity();
                    if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null && activity != null) {
                        clearPending();
                        try {
                            AuthorizationClient client = Identity.getAuthorizationClient(activity);
                            AuthorizationResult authResult = client.getAuthorizationResultFromIntent(result.getData());
                            resolveWithAuthResult(call, authResult, email);
                        } catch (ApiException e) {
                            Log.e(TAG, "Erro ao ler resultado OAuth nativo (codigo=" + e.getStatusCode() + ")", e);
                            call.reject(formatAuthError(e, email), String.valueOf(e.getStatusCode()));
                        } catch (Exception e) {
                            Log.e(TAG, "Falha inesperada no resultado OAuth", e);
                            call.reject("Erro ao concluir o login Google: " + e.getMessage());
                        }
                        return;
                    }

                    // Se o IntentSender fechou com RESULT_CANCELED mas temos email escolhido,
                    // tenta primeiro ler um eventual ApiException escondido no Intent ou faz fallback para GoogleAuthUtil
                    if (result.getData() != null && activity != null) {
                        try {
                            AuthorizationClient client = Identity.getAuthorizationClient(activity);
                            AuthorizationResult maybeRes = client.getAuthorizationResultFromIntent(result.getData());
                            if (maybeRes != null && maybeRes.getAccessToken() != null && !maybeRes.getAccessToken().isEmpty()) {
                                clearPending();
                                resolveWithAuthResult(call, maybeRes, email);
                                return;
                            }
                        } catch (ApiException ae) {
                            Log.w(TAG, "AuthorizationClient devolveu ApiException no cancel/intent: " + ae.getStatusCode(), ae);
                            if (ae.getStatusCode() != CommonStatusCodes.CANCELED && ae.getStatusCode() != 12501 && email != null) {
                                // Tenta fallback clássico com GoogleAuthUtil antes de falhar!
                                runGoogleAuthUtilToken(activity, call, scopeStrings != null ? scopeStrings : defaultScopeStrings(), email, true);
                                return;
                            }
                        } catch (Exception ignored) {}
                    }

                    if (activity != null && email != null && !email.isEmpty()) {
                        Log.i(TAG, "AuthorizationClient devolveu resultCode=" + result.getResultCode() + "; a tentar fluxo nativo GoogleAuthUtil para " + email);
                        runGoogleAuthUtilToken(activity, call, scopeStrings != null ? scopeStrings : defaultScopeStrings(), email, true);
                        return;
                    }

                    clearPending();
                    call.reject("Autorização Google cancelada pelo utilizador.", "USER_CANCELED");
                }
            );

            // 3. Resultado do consentimento nativo do GoogleAuthUtil (UserRecoverableAuthException)
            recoverableAuthLauncher = getActivity().registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    PluginCall call = pendingCall;
                    String email = pendingAccountEmail;
                    List<String> scopeStrings = pendingScopeStrings;
                    if (call == null) return;

                    Activity activity = getActivity();
                    if (result.getResultCode() == Activity.RESULT_OK && activity != null && email != null) {
                        // Utilizador aprovou! Obter agora o accessToken em background
                        runGoogleAuthUtilToken(activity, call, scopeStrings != null ? scopeStrings : defaultScopeStrings(), email, false);
                    } else {
                        clearPending();
                        String sha1 = getCurrentAppSha1();
                        String extra = result.getData() != null && result.getData().getExtras() != null
                            ? " [" + result.getData().getExtras().keySet() + "]"
                            : "";
                        call.reject(
                            "Autorização Google não concluída (código resultado=" + result.getResultCode() + extra + "). "
                                + "Verifica se o cliente Android no Google Cloud Console para 'pt.hortaviva.app' tem exatamente esta SHA-1: " + sha1,
                            "AUTH_NOT_COMPLETED"
                        );
                    }
                }
            );
        } catch (Exception e) {
            Log.e(TAG, "Erro ao registar ActivityResultLaunchers", e);
        }
    }

    @Override
    protected void handleOnDestroy() {
        clearPending();
        super.handleOnDestroy();
    }

    private void clearPending() {
        pendingCall = null;
        pendingScopeStrings = null;
        pendingAccountEmail = null;
        pendingAllowResolution = false;
    }

    private List<String> defaultScopeStrings() {
        List<String> scopes = new ArrayList<>();
        scopes.add("https://www.googleapis.com/auth/drive.appdata");
        scopes.add("https://www.googleapis.com/auth/userinfo.profile");
        scopes.add("https://www.googleapis.com/auth/userinfo.email");
        return scopes;
    }

    private List<String> sanitizeScopes(JSArray scopesArray) {
        List<String> cleaned = new ArrayList<>();
        try {
            if (scopesArray != null && scopesArray.length() > 0) {
                for (int i = 0; i < scopesArray.length(); i++) {
                    String s = scopesArray.getString(i);
                    if (s == null) continue;
                    String trimmed = s.trim();
                    // "openid" NÃO é um scope de API válido para AuthorizationClient / GoogleAuthUtil oauth2:
                    if (trimmed.isEmpty() || "openid".equalsIgnoreCase(trimmed) || "profile".equalsIgnoreCase(trimmed) || "email".equalsIgnoreCase(trimmed)) {
                        continue;
                    }
                    if (!cleaned.contains(trimmed)) {
                        cleaned.add(trimmed);
                    }
                }
            }
        } catch (Exception ignored) {}
        if (cleaned.isEmpty()) {
            return defaultScopeStrings();
        }
        return cleaned;
    }

    @PluginMethod
    public void authorize(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Atividade Android indisponível.");
            return;
        }

        if (pendingCall != null) {
            try {
                pendingCall.reject("Pedido substituído por nova tentativa.", "SUPERSEDED");
            } catch (Exception ignored) {}
            clearPending();
        }

        int playStatus = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(activity);
        if (playStatus != ConnectionResult.SUCCESS) {
            call.reject("Google Play Services indisponível ou desatualizado neste dispositivo (código " + playStatus + ").", "PLAY_SERVICES_UNAVAILABLE");
            return;
        }

        List<String> scopeStrings = sanitizeScopes(call.getArray("scopes"));
        boolean allowResolution = call.getBoolean("allowResolution", true);
        boolean selectAccount = call.getBoolean("selectAccount", allowResolution);
        String accountEmail = call.getString("loginHint");

        if (allowResolution && selectAccount && accountPickerLauncher != null) {
            pendingCall = call;
            pendingScopeStrings = scopeStrings;
            pendingAccountEmail = null;
            pendingAllowResolution = true;

            activity.runOnUiThread(() -> {
                try {
                    Intent chooser = AccountManager.newChooseAccountIntent(
                        null,
                        null,
                        new String[]{"com.google"},
                        null,
                        null,
                        null,
                        null
                    );
                    accountPickerLauncher.launch(chooser);
                } catch (Exception e) {
                    Log.w(TAG, "AccountManager chooser falhou; a usar AuthorizationClient direto.", e);
                    runAuthorization(activity, call, scopeStrings, accountEmail, true);
                }
            });
            return;
        }

        String normalizedEmail = (accountEmail != null && !accountEmail.trim().isEmpty()) ? accountEmail.trim() : null;
        pendingCall = call;
        pendingScopeStrings = scopeStrings;
        pendingAccountEmail = normalizedEmail;
        pendingAllowResolution = allowResolution;
        runAuthorization(activity, call, scopeStrings, normalizedEmail, allowResolution);
    }

    private void runAuthorization(Activity activity, PluginCall call, List<String> scopeStrings, String accountEmail, boolean allowResolution) {
        // Quando temos o email selecionado pelo utilizador, usamos diretamente GoogleAuthUtil (o fluxo mais fiável no Android para Drive OAuth!)
        if (accountEmail != null && !accountEmail.isEmpty()) {
            runGoogleAuthUtilToken(activity, call, scopeStrings, accountEmail, allowResolution);
            return;
        }

        List<Scope> scopes = new ArrayList<>();
        for (String s : scopeStrings) {
            scopes.add(new Scope(s));
        }

        AuthorizationRequest.Builder reqBuilder = AuthorizationRequest.builder()
            .setRequestedScopes(scopes);

        AuthorizationClient client = Identity.getAuthorizationClient(activity);
        client.authorize(reqBuilder.build())
            .addOnSuccessListener(authResult -> {
                if (authResult.hasResolution()) {
                    if (!allowResolution) {
                        clearPending();
                        call.reject("Sessão Google requer confirmação do utilizador.", "INTERACTION_REQUIRED");
                        return;
                    }
                    PendingIntent pendingIntent = authResult.getPendingIntent();
                    if (pendingIntent == null || authLauncher == null) {
                        clearPending();
                        call.reject("Não foi possível abrir o ecrã de autorização Google.");
                        return;
                    }
                    activity.runOnUiThread(() -> {
                        try {
                            IntentSenderRequest request = new IntentSenderRequest.Builder(pendingIntent.getIntentSender()).build();
                            authLauncher.launch(request);
                        } catch (Exception e) {
                            clearPending();
                            Log.e(TAG, "Erro ao abrir IntentSender Google OAuth", e);
                            call.reject("Erro ao abrir o ecrã de permissão Google: " + e.getMessage());
                        }
                    });
                } else {
                    clearPending();
                    resolveWithAuthResult(call, authResult, accountEmail);
                }
            })
            .addOnFailureListener(e -> {
                clearPending();
                Log.e(TAG, "authorize() falhou para conta=" + accountEmail, e);
                if (e instanceof ApiException) {
                    ApiException ae = (ApiException) e;
                    call.reject(formatAuthError(ae, accountEmail), String.valueOf(ae.getStatusCode()));
                } else {
                    call.reject("Não foi possível iniciar sessão com a Google: " + e.getMessage());
                }
            });
    }

    private void runGoogleAuthUtilToken(Activity activity, PluginCall call, List<String> scopeStrings, String accountEmail, boolean allowConsentUi) {
        final StringBuilder sb = new StringBuilder("oauth2:");
        for (int i = 0; i < scopeStrings.size(); i++) {
            if (i > 0) sb.append(" ");
            sb.append(scopeStrings.get(i));
        }
        final String oauthScope = sb.toString();
        final Account account = new Account(accountEmail, "com.google");

        new Thread(() -> {
            try {
                String token = GoogleAuthUtil.getToken(activity.getApplicationContext(), account, oauthScope);
                if (token == null || token.isEmpty()) {
                    clearPending();
                    call.reject("A Google não devolveu um token de acesso válido.");
                    return;
                }
                clearPending();
                JSObject ret = new JSObject();
                ret.put("accessToken", token);
                ret.put("expiresIn", 3500);
                ret.put("email", accountEmail);
                JSArray granted = new JSArray();
                for (String s : scopeStrings) {
                    granted.put(s);
                }
                ret.put("grantedScopes", granted);
                call.resolve(ret);
            } catch (UserRecoverableAuthException e) {
                Intent consentIntent = e.getIntent();
                if (!allowConsentUi || consentIntent == null || recoverableAuthLauncher == null) {
                    clearPending();
                    call.reject("Sessão Google requer confirmação do utilizador.", "INTERACTION_REQUIRED");
                    return;
                }
                pendingCall = call;
                pendingAccountEmail = accountEmail;
                pendingScopeStrings = scopeStrings;
                activity.runOnUiThread(() -> {
                    try {
                        recoverableAuthLauncher.launch(consentIntent);
                    } catch (Exception launchErr) {
                        clearPending();
                        Log.e(TAG, "Falha ao abrir consentimento GoogleAuthUtil", launchErr);
                        call.reject("Erro ao abrir ecrã de autorização Google: " + launchErr.getMessage());
                    }
                });
            } catch (GoogleAuthException e) {
                clearPending();
                Log.e(TAG, "GoogleAuthException para " + accountEmail, e);
                String sha1 = getCurrentAppSha1();
                call.reject(
                    "Erro OAuth Google (" + e.getMessage() + "). Confirma no Google Cloud Console (Cliente Android 'pt.hortaviva.app') se a SHA-1 exata é: " + sha1,
                    "GOOGLE_AUTH_ERROR"
                );
            } catch (Exception e) {
                clearPending();
                Log.e(TAG, "Erro inesperado em GoogleAuthUtil.getToken", e);
                call.reject("Não foi possível ligar à conta Google (" + accountEmail + "): " + e.getMessage());
            }
        }).start();
    }

    private String getCurrentAppSha1() {
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            Signature[] sigs;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                sigs = info.signingInfo != null ? info.signingInfo.getApkContentsSigners() : null;
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                sigs = info.signatures;
            }
            if (sigs != null && sigs.length > 0) {
                MessageDigest md = MessageDigest.getInstance("SHA-1");
                byte[] digest = md.digest(sigs[0].toByteArray());
                StringBuilder hex = new StringBuilder();
                for (int i = 0; i < digest.length; i++) {
                    if (i > 0) hex.append(':');
                    hex.append(String.format(Locale.US, "%02X", digest[i]));
                }
                return hex.toString();
            }
        } catch (Exception ignored) {}
        return "(indisponível)";
    }

    @PluginMethod
    public void revokeAccess(PluginCall call) {
        String token = call.getString("token");
        if (token == null || token.trim().isEmpty()) {
            call.resolve();
            return;
        }
        final String targetToken = token.trim();
        new Thread(() -> {
            try {
                GoogleAuthUtil.clearToken(getContext(), targetToken);
            } catch (Exception ignored) {}
            java.net.HttpURLConnection conn = null;
            try {
                java.net.URL url = new java.net.URL("https://oauth2.googleapis.com/revoke?token=" + java.net.URLEncoder.encode(targetToken, "UTF-8"));
                conn = (java.net.HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.setDoOutput(false);
                conn.getResponseCode();
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
                call.resolve();
            }
        }).start();
    }

    private void resolveWithAuthResult(PluginCall call, AuthorizationResult authResult, String email) {
        String accessToken = authResult.getAccessToken();
        if (accessToken == null || accessToken.isEmpty()) {
            call.reject("A Google não devolveu um token de acesso válido.");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("accessToken", accessToken);
        ret.put("expiresIn", 3500);
        if (email != null && !email.isEmpty()) {
            ret.put("email", email);
        }
        JSArray granted = new JSArray();
        List<String> grantedScopes = authResult.getGrantedScopes();
        if (grantedScopes != null) {
            for (String s : grantedScopes) {
                granted.put(s);
            }
        }
        ret.put("grantedScopes", granted);
        call.resolve(ret);
    }

    private String formatAuthError(ApiException e, String email) {
        int code = e.getStatusCode();
        String acct = (email != null && !email.isEmpty()) ? " (" + email + ")" : "";
        String sha1 = getCurrentAppSha1();
        if (code == CommonStatusCodes.DEVELOPER_ERROR) {
            return "Configuração OAuth Android incompleta (erro 10)" + acct
                + ". Confirma no Google Cloud Console (Cliente Android 'pt.hortaviva.app') se a SHA-1 exata é: " + sha1;
        }
        if (code == CommonStatusCodes.SIGN_IN_REQUIRED) {
            return "É necessário iniciar sessão na conta Google" + acct + ".";
        }
        if (code == CommonStatusCodes.NETWORK_ERROR) {
            return "Sem ligação à internet para contactar a Google.";
        }
        if (code == CommonStatusCodes.CANCELED || code == 12501) {
            return "Login Google cancelado.";
        }
        if (code == 12500) {
            return "Falha na autorização Google (código 12500)" + acct + ". SHA-1 instalada: " + sha1;
        }
        String msg = e.getMessage();
        return msg != null && !msg.isEmpty() ? msg + " (código " + code + ")" : "Erro OAuth Google (código " + code + ").";
    }
}
