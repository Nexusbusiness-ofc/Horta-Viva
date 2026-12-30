package pt.hortaviva.app;

import android.accounts.Account;
import android.accounts.AccountManager;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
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
import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "NativeGoogleAuth")
public class NativeGoogleAuthPlugin extends Plugin {

    private static final String TAG = "HortaVivaGoogleAuth";
    private ActivityResultLauncher<Intent> accountPickerLauncher;
    private ActivityResultLauncher<IntentSenderRequest> authLauncher;
    private PluginCall pendingCall;
    private List<Scope> pendingScopes;
    private String pendingAccountEmail;

    @Override
    public void load() {
        super.load();
        try {
            accountPickerLauncher = getActivity().registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    PluginCall call = pendingCall;
                    List<Scope> scopes = pendingScopes;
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
                            runAuthorization(activity, call, scopes != null ? scopes : defaultScopes(), pendingAccountEmail, true);
                            return;
                        }
                    }

                    if (result.getResultCode() == Activity.RESULT_CANCELED) {
                        clearPending();
                        call.reject("Seleção de conta Google cancelada.", "USER_CANCELED");
                        return;
                    }

                    // Fallback para o fluxo direto do Play Services se não devolveu o nome da conta
                    Log.w(TAG, "Seletor de contas não devolveu email; a tentar AuthorizationClient direto.");
                    Activity activity = getActivity();
                    if (activity == null) {
                        clearPending();
                        call.reject("Atividade Android indisponível.");
                        return;
                    }
                    runAuthorization(activity, call, scopes != null ? scopes : defaultScopes(), null, true);
                }
            );

            authLauncher = getActivity().registerForActivityResult(
                new ActivityResultContracts.StartIntentSenderForResult(),
                result -> {
                    PluginCall call = pendingCall;
                    String email = pendingAccountEmail;
                    clearPending();
                    if (call == null) return;

                    if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                        try {
                            AuthorizationClient client = Identity.getAuthorizationClient(getActivity());
                            AuthorizationResult authResult = client.getAuthorizationResultFromIntent(result.getData());
                            resolveWithAuthResult(call, authResult, email);
                        } catch (ApiException e) {
                            Log.e(TAG, "Erro ao ler resultado OAuth nativo (codigo=" + e.getStatusCode() + ")", e);
                            call.reject(formatAuthError(e, email), String.valueOf(e.getStatusCode()));
                        } catch (Exception e) {
                            Log.e(TAG, "Falha inesperada no resultado OAuth", e);
                            call.reject("Erro ao concluir o login Google: " + e.getMessage());
                        }
                    } else {
                        call.reject("Autorização Google cancelada.", "USER_CANCELED");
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
        pendingScopes = null;
        pendingAccountEmail = null;
    }

    private List<Scope> defaultScopes() {
        List<Scope> scopes = new ArrayList<>();
        scopes.add(new Scope("https://www.googleapis.com/auth/drive.appdata"));
        scopes.add(new Scope("https://www.googleapis.com/auth/drive.file"));
        scopes.add(new Scope("https://www.googleapis.com/auth/userinfo.profile"));
        scopes.add(new Scope("https://www.googleapis.com/auth/userinfo.email"));
        scopes.add(new Scope("openid"));
        return scopes;
    }

    @PluginMethod
    public void authorize(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Atividade Android indisponível.");
            return;
        }

        // Nunca deixar o botão bloqueado se um pedido anterior ficou preso após mudança de estado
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

        JSArray scopesArray = call.getArray("scopes");
        boolean allowResolution = call.getBoolean("allowResolution", true);
        boolean selectAccount = call.getBoolean("selectAccount", allowResolution);
        String accountEmail = call.getString("loginHint");

        List<Scope> scopes = new ArrayList<>();
        try {
            if (scopesArray != null && scopesArray.length() > 0) {
                for (int i = 0; i < scopesArray.length(); i++) {
                    String s = scopesArray.getString(i);
                    if (s != null && !s.trim().isEmpty()) {
                        scopes.add(new Scope(s.trim()));
                    }
                }
            }
        } catch (Exception e) {
            call.reject("Lista de scopes inválida: " + e.getMessage());
            return;
        }
        if (scopes.isEmpty()) {
            scopes = defaultScopes();
        }

        // Para login interativo, abre SEMPRE o seletor nativo de contas Google do Android primeiro
        if (allowResolution && selectAccount && accountPickerLauncher != null) {
            final List<Scope> chosenScopes = scopes;
            pendingCall = call;
            pendingScopes = chosenScopes;
            pendingAccountEmail = null;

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
                    runAuthorization(activity, call, chosenScopes, accountEmail, true);
                }
            });
            return;
        }

        String normalizedEmail = (accountEmail != null && !accountEmail.trim().isEmpty()) ? accountEmail.trim() : null;
        pendingCall = call;
        pendingScopes = scopes;
        pendingAccountEmail = normalizedEmail;
        runAuthorization(activity, call, scopes, normalizedEmail, allowResolution);
    }

    private void runAuthorization(Activity activity, PluginCall call, List<Scope> scopes, String accountEmail, boolean allowResolution) {
        AuthorizationRequest.Builder reqBuilder = AuthorizationRequest.builder()
            .setRequestedScopes(scopes);

        if (accountEmail != null && !accountEmail.isEmpty()) {
            reqBuilder.setAccount(new Account(accountEmail, "com.google"));
        }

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

    @PluginMethod
    public void revokeAccess(PluginCall call) {
        String token = call.getString("token");
        if (token == null || token.trim().isEmpty()) {
            call.resolve();
            return;
        }
        final String targetToken = token.trim();
        new Thread(() -> {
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
        if (code == CommonStatusCodes.DEVELOPER_ERROR) {
            return "Configuração OAuth Android incompleta na Google Cloud Console (erro 10)" + acct
                + ". Garante que o cliente Android para 'pt.hortaviva.app' tem o SHA-1 da Assinatura de apps do Google Play (Play Console → Integridade da app) e não apenas o SHA-1 de upload.";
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
            return "Falha na autorização Google (código 12500)" + acct + ". Verifica se a conta tem acesso na Google Cloud Console (ecrã de consentimento OAuth) e se a API Google Drive está ativa.";
        }
        String msg = e.getMessage();
        return msg != null && !msg.isEmpty() ? msg + " (código " + code + ")" : "Erro OAuth Google (código " + code + ").";
    }
}
