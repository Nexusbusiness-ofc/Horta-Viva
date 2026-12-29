package pt.hortaviva.app;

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
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "NativeGoogleAuth")
public class NativeGoogleAuthPlugin extends Plugin {

    private static final String TAG = "HortaVivaGoogleAuth";
    private ActivityResultLauncher<IntentSenderRequest> authLauncher;
    private PluginCall pendingCall;

    @Override
    public void load() {
        super.load();
        authLauncher = getActivity().registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            result -> {
                PluginCall call = pendingCall;
                pendingCall = null;
                if (call == null) return;

                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    try {
                        AuthorizationClient client = Identity.getAuthorizationClient(getActivity());
                        AuthorizationResult authResult = client.getAuthorizationResultFromIntent(result.getData());
                        resolveWithAuthResult(call, authResult);
                    } catch (ApiException e) {
                        Log.e(TAG, "Erro ao ler resultado OAuth nativo", e);
                        call.reject(formatAuthError(e), String.valueOf(e.getStatusCode()));
                    } catch (Exception e) {
                        Log.e(TAG, "Falha inesperada no resultado OAuth", e);
                        call.reject("Erro ao concluir o login Google: " + e.getMessage());
                    }
                } else {
                    call.reject("Autorização Google cancelada.", "USER_CANCELED");
                }
            }
        );
    }

    @PluginMethod
    public void authorize(PluginCall call) {
        if (pendingCall != null) {
            call.reject("Já existe um pedido de login Google em curso.");
            return;
        }

        JSArray scopesArray = call.getArray("scopes");
        boolean allowResolution = call.getBoolean("allowResolution", true);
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
            scopes.add(new Scope("https://www.googleapis.com/auth/drive.appdata"));
            scopes.add(new Scope("https://www.googleapis.com/auth/drive.file"));
            scopes.add(new Scope("https://www.googleapis.com/auth/userinfo.profile"));
            scopes.add(new Scope("https://www.googleapis.com/auth/userinfo.email"));
            scopes.add(new Scope("openid"));
        }

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Atividade Android indisponível.");
            return;
        }

        AuthorizationRequest.Builder reqBuilder = AuthorizationRequest.builder()
            .setRequestedScopes(scopes);

        if (accountEmail != null && !accountEmail.trim().isEmpty() && !allowResolution) {
            reqBuilder.setAccount(new android.accounts.Account(accountEmail.trim(), "com.google"));
        }

        AuthorizationClient client = Identity.getAuthorizationClient(activity);
        client.authorize(reqBuilder.build())
            .addOnSuccessListener(authResult -> {
                if (authResult.hasResolution()) {
                    if (!allowResolution) {
                        call.reject("Sessão Google requer confirmação do utilizador.", "INTERACTION_REQUIRED");
                        return;
                    }
                    PendingIntent pendingIntent = authResult.getPendingIntent();
                    if (pendingIntent == null) {
                        call.reject("Não foi possível abrir o ecrã de login Google.");
                        return;
                    }
                    try {
                        pendingCall = call;
                        IntentSenderRequest request = new IntentSenderRequest.Builder(pendingIntent.getIntentSender()).build();
                        authLauncher.launch(request);
                    } catch (Exception e) {
                        pendingCall = null;
                        Log.e(TAG, "Erro ao abrir IntentSender Google OAuth", e);
                        call.reject("Erro ao abrir o login Google: " + e.getMessage());
                    }
                } else {
                    resolveWithAuthResult(call, authResult);
                }
            })
            .addOnFailureListener(e -> {
                Log.e(TAG, "authorize() falhou", e);
                if (e instanceof ApiException) {
                    ApiException ae = (ApiException) e;
                    call.reject(formatAuthError(ae), String.valueOf(ae.getStatusCode()));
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

    private void resolveWithAuthResult(PluginCall call, AuthorizationResult authResult) {
        String accessToken = authResult.getAccessToken();
        if (accessToken == null || accessToken.isEmpty()) {
            call.reject("A Google não devolveu um token de acesso válido.");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("accessToken", accessToken);
        ret.put("expiresIn", 3500);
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

    private String formatAuthError(ApiException e) {
        int code = e.getStatusCode();
        if (code == CommonStatusCodes.DEVELOPER_ERROR) {
            return "OAuth Android não configurado na Google Cloud Console (erro 10). Adiciona um ID de cliente Android para o pacote pt.hortaviva.app com a impressão digital SHA-1 da app.";
        }
        if (code == CommonStatusCodes.SIGN_IN_REQUIRED) {
            return "É necessário iniciar sessão na conta Google.";
        }
        if (code == CommonStatusCodes.NETWORK_ERROR) {
            return "Sem ligação à internet para contactar a Google.";
        }
        if (code == CommonStatusCodes.CANCELED) {
            return "Login Google cancelado.";
        }
        String msg = e.getMessage();
        return msg != null && !msg.isEmpty() ? msg : "Erro OAuth Google (código " + code + ").";
    }
}
